from datetime import date, datetime

from flask import Blueprint, jsonify, request
from sqlalchemy import func, or_
from werkzeug.security import generate_password_hash

from auth_utils import roles_required
from cache_utils import DASHBOARD_SECONDS, TREK_LIST_SECONDS, cache_get, cache_set, clear_cache
from models import (ROLE_ADMIN, ROLE_STAFF, ROLE_TREKKER,
                    Booking, StaffProfile, Trek, User, db)
from routes import clean, get_json_data, validate_new_account
from trek_utils import BOOKING_FEE, complete_trek

admin_api = Blueprint('admin_api', __name__, url_prefix='/api/admin')

DIFFICULTIES = ['Easy', 'Moderate', 'Hard']
TREK_STATUSES = ['Pending', 'Approved', 'Open', 'Closed', 'Ongoing', 'Completed']
BOOKING_STATUSES = ['Booked', 'Cancelled', 'Completed']


def search_filter(q, id_column, *name_columns):
    conditions = [col.ilike(f'%{q}%') for col in name_columns]
    if q.isdigit():
        conditions.append(id_column == int(q))
    return or_(*conditions)


def trek_to_dict(t):
    return {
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
        'staff_id': t.staff_id,
        'staff_name': f'{t.staff.first_name} {t.staff.last_name}' if t.staff else None,
        'booking_count': sum(1 for b in t.bookings if b.status != 'Cancelled'),
    }


def staff_to_dict(s):
    return {
        'staff_id': s.staff_id,
        'user_id': s.user_id,
        'username': s.user.username,
        'email': s.user.email,
        'first_name': s.first_name,
        'last_name': s.last_name,
        'contact_details': s.contact_details,
        'is_active': s.user.is_active,
        'assigned_treks': [t.name for t in s.assigned_treks],
    }


def read_trek_data(data):
    name = clean(data.get('name'))
    location = clean(data.get('location'))
    difficulty = data.get('difficulty')
    status = data.get('status') or 'Pending'

    if not name or not location:
        return 'Trek name and location are required', None
    if len(name) > 80 or len(location) > 120:
        return 'Trek name can have at most 80 characters and location at most 120', None
    if difficulty not in DIFFICULTIES:
        return 'Difficulty must be Easy, Moderate or Hard', None
    if status not in TREK_STATUSES:
        return 'Invalid trek status', None

    try:
        slots = int(data.get('available_slots'))
    except (TypeError, ValueError):
        return 'Available slots must be a number', None
    if slots < 0:
        return 'Available slots cannot be negative', None

    try:
        start = datetime.strptime(data.get('start_date') or '', '%Y-%m-%d')
        end = datetime.strptime(data.get('end_date') or '', '%Y-%m-%d')
    except (TypeError, ValueError):
        return 'Enter valid start and end dates', None
    if end < start:
        return 'End date cannot be before start date', None

    return None, {
        'name': name,
        'location': location,
        'description': clean(data.get('description')) or None,
        'difficulty': difficulty,
        'available_slots': slots,
        'status': status,
        'start_date': start,
        'end_date': end,
        'duration_days': (end - start).days + 1,
    }


@admin_api.route('/dashboard', methods=['GET'])
@roles_required(ROLE_ADMIN)
def dashboard():
    cached = cache_get('admin-dashboard')
    if cached is not None:
        return jsonify(cached), 200

    treks_by_status = {s: Trek.query.filter_by(status=s).count() for s in TREK_STATUSES}
    bookings_by_status = {s: Booking.query.filter_by(status=s).count() for s in BOOKING_STATUSES}

    booking_count = func.count(Booking.booking_id)
    rows = (db.session.query(Trek.name, booking_count)
            .join(Booking, Booking.trek_id == Trek.trek_id)
            .filter(Booking.status != 'Cancelled')
            .group_by(Trek.trek_id)
            .order_by(booking_count.desc())
            .limit(5)
            .all())

    data = {
        'total_treks': Trek.query.count(),
        'total_users': User.query.filter_by(role=ROLE_TREKKER).count(),
        'total_staff': StaffProfile.query.count(),
        'total_bookings': Booking.query.count(),
        'treks_by_status': treks_by_status,
        'bookings_by_status': bookings_by_status,
        'popular_treks': [{'name': name, 'bookings': count} for name, count in rows],
    }
    cache_set('admin-dashboard', data, DASHBOARD_SECONDS)
    return jsonify(data), 200


@admin_api.route('/treks', methods=['GET'])
@roles_required(ROLE_ADMIN)
def list_treks():
    q = clean(request.args.get('q'))
    cache_key = f'admin-treks:{q.lower()}'
    cached = cache_get(cache_key)
    if cached is not None:
        return jsonify(cached), 200

    query = Trek.query
    if q:
        query = query.filter(search_filter(q, Trek.trek_id, Trek.name))
    treks = query.order_by(Trek.trek_id.desc()).all()
    data = [trek_to_dict(t) for t in treks]
    cache_set(cache_key, data, TREK_LIST_SECONDS)
    return jsonify(data), 200


@admin_api.route('/treks', methods=['POST'])
@roles_required(ROLE_ADMIN)
def create_trek():
    error, values = read_trek_data(get_json_data())
    if error:
        return jsonify({'message': error}), 400

    trek = Trek(**values)
    db.session.add(trek)
    db.session.commit()
    clear_cache()
    return jsonify({'message': 'Trek created', 'trek': trek_to_dict(trek)}), 201


@admin_api.route('/treks/<int:trek_id>', methods=['PUT'])
@roles_required(ROLE_ADMIN)
def update_trek(trek_id):
    trek = db.session.get(Trek, trek_id)
    if not trek:
        return jsonify({'message': 'Trek not found'}), 404

    error, values = read_trek_data(get_json_data())
    if error:
        return jsonify({'message': error}), 400

    new_status = values.pop('status')
    if trek.status == 'Completed' and new_status != 'Completed':
        return jsonify({'message': 'A completed trek cannot be reopened'}), 400

    for field, value in values.items():
        setattr(trek, field, value)
    if new_status == 'Completed' and trek.status != 'Completed':
        complete_trek(trek)
    else:
        trek.status = new_status
    db.session.commit()
    clear_cache()
    return jsonify({'message': 'Trek updated', 'trek': trek_to_dict(trek)}), 200


@admin_api.route('/treks/<int:trek_id>', methods=['DELETE'])
@roles_required(ROLE_ADMIN)
def delete_trek(trek_id):
    trek = db.session.get(Trek, trek_id)
    if not trek:
        return jsonify({'message': 'Trek not found'}), 404
    if trek.bookings:
        return jsonify({'message': 'This trek has bookings, so it cannot be deleted. '
                                   'Set its status to Closed or Completed instead.'}), 400

    db.session.delete(trek)
    db.session.commit()
    clear_cache()
    return jsonify({'message': 'Trek deleted'}), 200


@admin_api.route('/treks/<int:trek_id>/assign', methods=['PUT'])
@roles_required(ROLE_ADMIN)
def assign_staff(trek_id):
    trek = db.session.get(Trek, trek_id)
    if not trek:
        return jsonify({'message': 'Trek not found'}), 404

    staff_id = get_json_data().get('staff_id')
    if staff_id in (None, ''):
        trek.staff_id = None
        message = 'Staff unassigned'
    else:
        try:
            staff = db.session.get(StaffProfile, int(staff_id))
        except (TypeError, ValueError):
            staff = None
        if not staff:
            return jsonify({'message': 'Staff member not found'}), 404
        if not staff.user.is_active:
            return jsonify({'message': 'This staff member is blacklisted and cannot be assigned'}), 400
        trek.staff_id = staff.staff_id
        message = f'{staff.first_name} {staff.last_name} assigned to {trek.name}'

    db.session.commit()
    clear_cache()
    return jsonify({'message': message}), 200


@admin_api.route('/staff', methods=['GET'])
@roles_required(ROLE_ADMIN)
def list_staff():
    q = clean(request.args.get('q'))
    query = StaffProfile.query.join(User)
    if q:
        query = query.filter(search_filter(q, StaffProfile.staff_id, StaffProfile.first_name,
                                           StaffProfile.last_name, User.username))
    staff = query.order_by(StaffProfile.staff_id).all()
    return jsonify([staff_to_dict(s) for s in staff]), 200


@admin_api.route('/staff', methods=['POST'])
@roles_required(ROLE_ADMIN)
def create_staff():
    data = get_json_data()
    error, values = validate_new_account(data)
    if error:
        return jsonify({'message': error}), 400

    first_name = clean(data.get('first_name'))
    last_name = clean(data.get('last_name'))
    if not first_name or not last_name:
        return jsonify({'message': 'First name and last name are required'}), 400
    if len(first_name) > 80 or len(last_name) > 80 or len(clean(data.get('contact_details'))) > 120:
        return jsonify({'message': 'Names can have at most 80 characters and contact details at most 120'}), 400

    user = User(
        username=values['username'],
        email=values['email'],
        password=generate_password_hash(values['password']),
        role=ROLE_STAFF,
    )
    db.session.add(user)
    db.session.flush()

    db.session.add(StaffProfile(
        user_id=user.user_id,
        first_name=first_name,
        last_name=last_name,
        contact_details=clean(data.get('contact_details')) or None,
    ))
    db.session.commit()
    clear_cache()
    return jsonify({'message': 'Trek staff created'}), 201


@admin_api.route('/staff/<int:staff_id>', methods=['PUT'])
@roles_required(ROLE_ADMIN)
def update_staff(staff_id):
    staff = db.session.get(StaffProfile, staff_id)
    if not staff:
        return jsonify({'message': 'Staff member not found'}), 404

    data = get_json_data()
    first_name = clean(data.get('first_name'))
    last_name = clean(data.get('last_name'))
    if not first_name or not last_name:
        return jsonify({'message': 'First name and last name are required'}), 400
    if len(first_name) > 80 or len(last_name) > 80 or len(clean(data.get('contact_details'))) > 120:
        return jsonify({'message': 'Names can have at most 80 characters and contact details at most 120'}), 400

    staff.first_name = first_name
    staff.last_name = last_name
    staff.contact_details = clean(data.get('contact_details')) or None
    db.session.commit()
    clear_cache()
    return jsonify({'message': 'Staff details updated'}), 200


@admin_api.route('/users', methods=['GET'])
@roles_required(ROLE_ADMIN)
def list_users():
    q = clean(request.args.get('q'))
    query = User.query.filter_by(role=ROLE_TREKKER)
    if q:
        query = query.filter(search_filter(q, User.user_id, User.username))
    users = query.order_by(User.user_id).all()

    result = []
    for u in users:
        item = u.to_dict()
        item['joined'] = u.created_at.strftime('%Y-%m-%d')
        item['booking_count'] = len(u.bookings)
        result.append(item)
    return jsonify(result), 200


@admin_api.route('/users/<int:user_id>/toggle', methods=['PUT'])
@roles_required(ROLE_ADMIN)
def toggle_user(user_id):
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'message': 'User not found'}), 404
    if user.role == ROLE_ADMIN:
        return jsonify({'message': 'The admin account cannot be blacklisted'}), 400

    user.is_active = not user.is_active
    db.session.commit()
    action = 'reactivated' if user.is_active else 'blacklisted'
    return jsonify({'message': f'{user.username} has been {action}'}), 200


@admin_api.route('/bookings', methods=['GET'])
@roles_required(ROLE_ADMIN)
def list_bookings():
    q = clean(request.args.get('q'))
    status = clean(request.args.get('status'))

    query = (Booking.query
             .join(User, Booking.user_id == User.user_id)
             .join(Trek, Booking.trek_id == Trek.trek_id))
    if status in BOOKING_STATUSES:
        query = query.filter(Booking.status == status)
    if q:
        query = query.filter(search_filter(q, Booking.booking_id, User.username, Trek.name))
    bookings = query.order_by(Booking.booking_date.desc()).all()

    return jsonify([{
        'booking_id': b.booking_id,
        'username': b.user.username,
        'trek_name': b.trek.name,
        'location': b.trek.location,
        'booking_date': b.booking_date.strftime('%Y-%m-%d'),
        'status': b.status,
        'payment_status': b.payment_status,
        'trek_status': b.trek.status,
        'completed_on': b.trek.completed_on.strftime('%Y-%m-%d') if b.trek.completed_on else None,
    } for b in bookings]), 200


def last_months(count):
    today = date.today()
    year, month = today.year, today.month
    months = []
    for _ in range(count):
        months.append((year, month))
        year, month = (year - 1, 12) if month == 1 else (year, month - 1)
    return months[::-1]


@admin_api.route('/analytics', methods=['GET'])
@roles_required(ROLE_ADMIN)
def analytics():
    cached = cache_get('admin-analytics')
    if cached is not None:
        return jsonify(cached), 200

    monthly = []
    for year, month in last_months(6):
        start = datetime(year, month, 1)
        end = datetime(year + 1, 1, 1) if month == 12 else datetime(year, month + 1, 1)
        monthly.append({
            'month': start.strftime('%b %Y'),
            'bookings': Booking.query.filter(Booking.booking_date >= start,
                                             Booking.booking_date < end).count(),
            'treks_completed': Trek.query.filter(Trek.status == 'Completed',
                                                 Trek.completed_on >= start,
                                                 Trek.completed_on < end).count(),
            'participants': (Booking.query
                             .join(Trek, Booking.trek_id == Trek.trek_id)
                             .filter(Booking.status == 'Completed',
                                     Trek.completed_on >= start,
                                     Trek.completed_on < end)
                             .count()),
        })

    rows = []
    for trek in Trek.query.all():
        registered = sum(1 for b in trek.bookings if b.status != 'Cancelled')
        capacity = registered + trek.available_slots
        rows.append({
            'name': trek.name,
            'status': trek.status,
            'registered': registered,
            'completed': sum(1 for b in trek.bookings if b.status == 'Completed'),
            'cancelled': sum(1 for b in trek.bookings if b.status == 'Cancelled'),
            'slots_left': trek.available_slots,
            'filled': round(100 * registered / capacity) if capacity else 0,
        })
    rows.sort(key=lambda row: row['registered'], reverse=True)

    paid_bookings = Booking.query.filter_by(payment_status='Paid').count()
    data = {
        'monthly': monthly,
        'participation': rows[:10],
        'popular_treks': [{'name': r['name'], 'bookings': r['registered']} for r in rows[:5] if r['registered'] > 0],
        'bookings_by_status': {s: Booking.query.filter_by(status=s).count() for s in BOOKING_STATUSES},
        'paid_bookings': paid_bookings,
        'revenue': paid_bookings * BOOKING_FEE,
    }
    cache_set('admin-analytics', data, DASHBOARD_SECONDS)
    return jsonify(data), 200