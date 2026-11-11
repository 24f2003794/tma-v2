from functools import wraps

from flask import g, jsonify
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from models import db, User


def roles_required(*allowed_roles):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            user = db.session.get(User, int(get_jwt_identity()))

            if user is None:
                return jsonify({'message': 'User no longer exists'}), 401
            if not user.is_active:
                return jsonify({'message': 'Your account has been deactivated'}), 403
            if user.role not in allowed_roles:
                return jsonify({'message': 'You do not have permission to access this resource'}), 403

            g.current_user = user
            return fn(*args, **kwargs)
        return wrapper
    return decorator