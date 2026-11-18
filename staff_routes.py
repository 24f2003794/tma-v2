from flask import Blueprint, g, jsonify

from auth_utils import roles_required
from cache_utils import clear_cache
from models import ROLE_STAFF, Booking, Trek, db
from routes import get_json_data
from tasks import notify_booking
from trek_utils import complete_trek

staff_api = Blueprint('staff_api', __name__, url_prefix='/api/staff')

ALLOWED_CHANGES = {
    'Approved': ['Open'],
    'Open': ['Closed', 'Ongoing'],
    'Closed': ['Open', 'Ongoing'],
    'Ongoing': ['Completed'],
}


def get_assigned_trek(trek_id):
    trek = db.session.get(Trek, trek_id)
    if not trek:
        return None, (jsonify({'message': 'Trek not found'}), 404)

    profile = g.current_user.staff_profile
    if not profile or trek.staff_id != profile.staff_id:
        return None, (jsonify({'message': 'This trek is not assigned to you'}), 403)
    return trek, None


def registered_bookings(trek):
    return [b for b in trek.bookings if b.status != 'Cancelled']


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
        'completed_on': t.completed_on.strftime('%Y-%m-%d') if t.completed_on else None,
        'registered_count': len(registered_bookings(t)),
        'next_statuses': ALLOWED_CHANGES.get(t.status, []),
    }


@staff_api.route('/dashboard', methods=['GET'])
@roles_required(ROLE_STAFF)
def dashboard():
    profile = g.current_user.staff_profile
    treks = sorted(profile.assigned_treks, key=lambda t: t.start_date) if profile else []
    trek_list = [trek_to_dict(t) for t in treks]

    return jsonify({
        'staff_name': f'{profile.first_name} {profile.last_name}' if profile else g.current_user.username,
        'total_treks': len(trek_list),
        'total_registered': sum(t['registered_count'] for t in trek_list),
        'treks': trek_list,
    }), 200


@staff_api.route('/treks/<int:trek_id>', methods=['GET'])
@roles_required(ROLE_STAFF)
def trek_detail(trek_id):
    trek, error = get_assigned_trek(trek_id)
    if error:
        return error

    data = trek_to_dict(trek)
    data['participants'] = [{
        'booking_id': b.booking_id,
        'username': b.user.username,
        'email': b.user.email,
        'booking_date': b.booking_date.strftime('%Y-%m-%d'),
        'status': b.status,
        'payment_status': b.payment_status,
    } for b in sorted(trek.bookings, key=lambda b: b.booking_date)]
    return jsonify(data), 200


@staff_api.route('/treks/<int:trek_id>/slots', methods=['PUT'])
@roles_required(ROLE_STAFF)
def update_slots(trek_id):
    trek, error = get_assigned_trek(trek_id)
    if error:
        return error
    if trek.status == 'Completed':
        return jsonify({'message': 'A completed trek cannot be changed'}), 400

    try:
        slots = int(get_json_data().get('available_slots'))
    except (TypeError, ValueError):
        return jsonify({'message': 'Available slots must be a number'}), 400
    if slots < 0:
        return jsonify({'message': 'Available slots cannot be negative'}), 400

    trek.available_slots = slots
    db.session.commit()
    clear_cache()
    return jsonify({'message': 'Available slots updated'}), 200


@staff_api.route('/treks/<int:trek_id>/status', methods=['PUT'])
@roles_required(ROLE_STAFF)
def update_status(trek_id):
    trek, error = get_assigned_trek(trek_id)
    if error:
        return error

    new_status = get_json_data().get('status')
    if new_status not in ALLOWED_CHANGES.get(trek.status, []):
        if trek.status == 'Pending':
            return jsonify({'message': 'This trek is still waiting for admin approval'}), 400
        return jsonify({'message': f'A trek that is {trek.status} cannot be changed to {new_status}'}), 400

    if new_status == 'Completed':
        complete_trek(trek)
    else:
        trek.status = new_status

    db.session.commit()
    clear_cache()
    return jsonify({'message': f'Trek status changed to {new_status}'}), 200


@staff_api.route('/treks/<int:trek_id>/participants/<int:booking_id>/remove', methods=['PUT'])
@roles_required(ROLE_STAFF)
def remove_participant(trek_id, booking_id):
    trek, error = get_assigned_trek(trek_id)
    if error:
        return error
    if trek.status in ('Ongoing', 'Completed'):
        return jsonify({'message': 'Participants cannot be removed once the trek has started'}), 400

    booking = db.session.get(Booking, booking_id)
    if not booking or booking.trek_id != trek.trek_id or booking.status != 'Booked':
        return jsonify({'message': 'Participant not found'}), 404

    booking.status = 'Cancelled'
    if booking.payment_status == 'Paid':
        booking.payment_status = 'Refunded'
    trek.available_slots += 1
    db.session.commit()
    clear_cache()
    notify_booking(booking.booking_id, 'removed')
    return jsonify({'message': f'{booking.user.username} was removed from the trek'}), 200