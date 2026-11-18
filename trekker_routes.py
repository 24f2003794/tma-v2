import os

from celery.result import AsyncResult
from flask import Blueprint, g, jsonify, request, send_file
from werkzeug.security import check_password_hash, generate_password_hash

from auth_utils import roles_required
from cache_utils import TREK_LIST_SECONDS, cache_get, cache_set, clear_cache
from celery_app import redis_is_running
from models import ROLE_TREKKER, Booking, Trek, User, db
from routes import EMAIL_RE, clean, get_json_data
from tasks import EXPORT_FOLDER, export_booking_history, notify_booking
from trek_utils import BOOKING_FEE

trekker_api = Blueprint('trekker_api', __name__, url_prefix='/api/trekker')

DURATION_RANGES = {'short': (1, 3), 'medium': (4, 7), 'long': (8, 999)}
PAYMENT_METHODS = ['UPI', 'Card', 'Net banking']


@trekker_api.route('/dashboard', methods=['GET'])
@roles_required(ROLE_TREKKER)
def dashboard():
    user_id = g.current_user.user_id
    return jsonify({
        'open_treks': Trek.query.filter(Trek.status == 'Open', Trek.available_slots > 0).count(),
        'booked_treks': Booking.query.filter_by(user_id=user_id, status='Booked').count(),
        'completed_treks': Booking.query.filter_by(user_id=user_id, status='Completed').count(),
    }), 200


@trekker_api.route('/treks', methods=['GET'])
@roles_required(ROLE_TREKKER)
def list_treks():
    q = clean(request.args.get('q'))
    location = clean(request.args.get('location'))
    difficulty = clean(request.args.get('difficulty'))
    duration = clean(request.args.get('duration'))

    cache_key = f'trekker-treks:{q.lower()}|{location.lower()}|{difficulty}|{duration}'
    treks = cache_get(cache_key)

    if treks is None:
        query = Trek.query.filter(Trek.status.in_(['Approved', 'Open']))
        if q:
            query = query.filter(Trek.name.ilike(f'%{q}%'))
        if location:
            query = query.filter(Trek.location.ilike(f'%{location}%'))
        if difficulty:
            query = query.filter(Trek.difficulty == difficulty)
        if duration in DURATION_RANGES:
            low, high = DURATION_RANGES[duration]
            query = query.filter(Trek.duration_days.between(low, high))

        treks = [{
            'trek_id': t.trek_id,
            'name': t.name,
            'location': t.location,
            'description': t.description,
            'difficulty': t.difficulty,
            'duration_days': t.duration_days,
            'available_slots': t.available_slots,
            'status': t.status,
            'start_date': t.start_date.strftime('%Y-%m-%d'),
            'end_date': t.end_date.strftime('%Y-%m-%d'),
        } for t in query.order_by(Trek.start_date).all()]
        cache_set(cache_key, treks, TREK_LIST_SECONDS)

    my_bookings = Booking.query.filter(Booking.user_id == g.current_user.user_id,
                                       Booking.status != 'Cancelled').all()
    booked_ids = {b.trek_id for b in my_bookings}
    for t in treks:
        t['booked'] = t['trek_id'] in booked_ids

    return jsonify(treks), 200


@trekker_api.route('/treks/<int:trek_id>/book', methods=['POST'])
@roles_required(ROLE_TREKKER)
def book_trek(trek_id):
    trek = db.session.get(Trek, trek_id)
    if not trek:
        return jsonify({'message': 'Trek not found'}), 404

    if trek.status != 'Open':
        return jsonify({'message': 'Bookings are not open for this trek'}), 400

    already = Booking.query.filter(Booking.user_id == g.current_user.user_id,
                                   Booking.trek_id == trek_id,
                                   Booking.status != 'Cancelled').first()
    if already:
        return jsonify({'message': 'You have already booked this trek'}), 400

    slot_taken = Trek.query.filter(Trek.trek_id == trek_id, Trek.available_slots > 0).update(
        {'available_slots': Trek.available_slots - 1}, synchronize_session=False)
    if not slot_taken:
        return jsonify({'message': 'Sorry, this trek is full'}), 400

    booking = Booking(user_id=g.current_user.user_id, trek_id=trek_id)
    db.session.add(booking)
    db.session.commit()
    clear_cache()
    notify_booking(booking.booking_id, 'confirmed')
    return jsonify({'message': f'Booking confirmed: {trek.name}'}), 201


@trekker_api.route('/bookings', methods=['GET'])
@roles_required(ROLE_TREKKER)
def my_bookings():
    bookings = (Booking.query.filter_by(user_id=g.current_user.user_id)
                .order_by(Booking.booking_date.desc()).all())

    return jsonify([{
        'booking_id': b.booking_id,
        'trek_name': b.trek.name,
        'location': b.trek.location,
        'difficulty': b.trek.difficulty,
        'duration_days': b.trek.duration_days,
        'start_date': b.trek.start_date.strftime('%Y-%m-%d'),
        'end_date': b.trek.end_date.strftime('%Y-%m-%d'),
        'booking_date': b.booking_date.strftime('%Y-%m-%d'),
        'status': b.status,
        'payment_status': b.payment_status,
        'fee': BOOKING_FEE,
        'trek_status': b.trek.status,
        'completed_on': b.trek.completed_on.strftime('%Y-%m-%d') if b.trek.completed_on else None,
        'can_cancel': b.status == 'Booked' and b.trek.status not in ('Ongoing', 'Completed'),
    } for b in bookings]), 200


@trekker_api.route('/bookings/<int:booking_id>/cancel', methods=['PUT'])
@roles_required(ROLE_TREKKER)
def cancel_booking(booking_id):
    booking = db.session.get(Booking, booking_id)
    if not booking or booking.user_id != g.current_user.user_id:
        return jsonify({'message': 'Booking not found'}), 404
    if booking.status != 'Booked':
        return jsonify({'message': f'A {booking.status.lower()} booking cannot be cancelled'}), 400
    if booking.trek.status in ('Ongoing', 'Completed'):
        return jsonify({'message': 'You cannot cancel once the trek has started'}), 400

    booking.status = 'Cancelled'
    if booking.payment_status == 'Paid':
        booking.payment_status = 'Refunded'
    booking.trek.available_slots += 1
    db.session.commit()
    clear_cache()
    notify_booking(booking.booking_id, 'cancelled')
    return jsonify({'message': f'Booking cancelled: {booking.trek.name}'}), 200


@trekker_api.route('/bookings/<int:booking_id>/pay', methods=['PUT'])
@roles_required(ROLE_TREKKER)
def pay_booking(booking_id):
    booking = db.session.get(Booking, booking_id)
    if not booking or booking.user_id != g.current_user.user_id:
        return jsonify({'message': 'Booking not found'}), 404
    if booking.status != 'Booked':
        return jsonify({'message': 'Only booked treks can be paid for'}), 400
    if booking.payment_status == 'Paid':
        return jsonify({'message': 'This booking is already paid'}), 400
    if get_json_data().get('method') not in PAYMENT_METHODS:
        return jsonify({'message': 'Choose a payment method'}), 400

    booking.payment_status = 'Paid'
    db.session.commit()
    clear_cache()
    return jsonify({'message': f'Payment of ₹{BOOKING_FEE} received for {booking.trek.name}'}), 200


@trekker_api.route('/export', methods=['POST'])
@roles_required(ROLE_TREKKER)
def start_export():
    if not redis_is_running():
        return jsonify({'message': 'Could not start the export. Is Redis running?'}), 503
    task = export_booking_history.delay(g.current_user.user_id)
    return jsonify({'task_id': task.id,
                    'message': 'Your export has started. You will also get an email when it is ready.'}), 202


@trekker_api.route('/export/<task_id>', methods=['GET'])
@roles_required(ROLE_TREKKER)
def export_status(task_id):
    if not redis_is_running():
        return jsonify({'message': 'Redis is not running'}), 503
    result = AsyncResult(task_id)
    if result.state == 'FAILURE':
        return jsonify({'status': 'failed'}), 200
    if result.state == 'SUCCESS':
        if result.result.get('user_id') != g.current_user.user_id:
            return jsonify({'message': 'Export not found'}), 404
        return jsonify({'status': 'done'}), 200
    return jsonify({'status': 'pending'}), 200


@trekker_api.route('/export/<task_id>/download', methods=['GET'])
@roles_required(ROLE_TREKKER)
def download_export(task_id):
    if not redis_is_running():
        return jsonify({'message': 'Redis is not running'}), 503
    result = AsyncResult(task_id)
    if result.state != 'SUCCESS' or result.result.get('user_id') != g.current_user.user_id:
        return jsonify({'message': 'Export not found'}), 404
    path = os.path.join(EXPORT_FOLDER, f'{task_id}.csv')
    return send_file(path, as_attachment=True, download_name='trekking_history.csv')


@trekker_api.route('/profile', methods=['PUT'])
@roles_required(ROLE_TREKKER)
def update_profile():
    user = g.current_user
    data = get_json_data()
    username = clean(data.get('username'))
    email = clean(data.get('email')).lower()
    new_password = data.get('new_password') or ''

    if len(username) < 3 or len(username) > 80:
        return jsonify({'message': 'Username must be between 3 and 80 characters'}), 400
    if not EMAIL_RE.match(email) or len(email) > 120:
        return jsonify({'message': 'Enter a valid email address'}), 400
    if User.query.filter(User.email == email, User.user_id != user.user_id).first():
        return jsonify({'message': 'Email already registered'}), 400
    if User.query.filter(User.username == username, User.user_id != user.user_id).first():
        return jsonify({'message': 'Username already taken'}), 400

    if new_password:
        if len(new_password) < 6:
            return jsonify({'message': 'New password must be at least 6 characters'}), 400
        if not check_password_hash(user.password, data.get('current_password') or ''):
            return jsonify({'message': 'Current password is incorrect'}), 400
        user.password = generate_password_hash(new_password)

    user.username = username
    user.email = email
    db.session.commit()
    return jsonify({'message': 'Profile updated', 'user': user.to_dict()}), 200