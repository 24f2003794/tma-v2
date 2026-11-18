from datetime import date, datetime, time

from flask import Blueprint, jsonify
from sqlalchemy import func

from cache_utils import TREK_LIST_SECONDS, cache_get, cache_set
from models import ROLE_TREKKER, Booking, Trek, User, db

public_api = Blueprint('public_api', __name__, url_prefix='/api/public')


@public_api.route('/stats', methods=['GET'])
def stats():
    cached = cache_get('public-stats')
    if cached is not None:
        return jsonify(cached), 200

    listed = Trek.query.filter(Trek.status != 'Pending')

    booking_count = func.count(Booking.booking_id)
    popular = (db.session.query(Trek.name, booking_count)
               .join(Booking, Booking.trek_id == Trek.trek_id)
               .filter(Booking.status != 'Cancelled')
               .group_by(Trek.trek_id)
               .order_by(booking_count.desc())
               .limit(5)
               .all())

    today = datetime.combine(date.today(), time.min)
    upcoming = (Trek.query
                .filter(Trek.status.in_(['Approved', 'Open']), Trek.start_date >= today)
                .order_by(Trek.start_date)
                .limit(6)
                .all())

    data = {
        'total_treks': listed.count(),
        'open_treks': Trek.query.filter(Trek.status == 'Open').count(),
        'completed_treks': Trek.query.filter(Trek.status == 'Completed').count(),
        'total_trekkers': User.query.filter_by(role=ROLE_TREKKER).count(),
        'popular_treks': [{'name': name, 'bookings': count} for name, count in popular],
        'difficulty': {d: listed.filter(Trek.difficulty == d).count() for d in ['Easy', 'Moderate', 'Hard']},
        'upcoming_treks': [{
            'name': t.name,
            'location': t.location,
            'difficulty': t.difficulty,
            'duration_days': t.duration_days,
            'start_date': t.start_date.strftime('%Y-%m-%d'),
        } for t in upcoming],
    }
    cache_set('public-stats', data, TREK_LIST_SECONDS)
    return jsonify(data), 200