import re

from flask import Blueprint, g, jsonify, request
from flask_jwt_extended import create_access_token
from werkzeug.security import check_password_hash, generate_password_hash

from auth_utils import roles_required
from models import ROLE_ADMIN, ROLE_STAFF, ROLE_TREKKER, StaffProfile, User, db

api = Blueprint('api', __name__, url_prefix='/api')

EMAIL_RE = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')


def _json():
    return request.get_json(silent=True) or {}


def _clean(value):
    return value.strip() if isinstance(value, str) else ''


def _validate_new_account(data):
    username = _clean(data.get('username'))
    email = _clean(data.get('email')).lower()
    password = data.get('password') or ''

    if len(username) < 3:
        return 'Username must be at least 3 characters', None
    if not EMAIL_RE.match(email):
        return 'Enter a valid email address', None
    if len(password) < 6:
        return 'Password must be at least 6 characters', None
    if User.query.filter_by(email=email).first():
        return 'Email already registered', None
    if User.query.filter_by(username=username).first():
        return 'Username already taken', None
    return None, {'username': username, 'email': email, 'password': password}


# ---------------------------------------------------------------- Auth
@api.route('/register', methods=['POST'])
def register():
    error, values = _validate_new_account(_json())
    if error:
        return jsonify({'message': error}), 400

    user = User(
        username=values['username'],
        email=values['email'],
        password=generate_password_hash(values['password']),
        role=ROLE_TREKKER,
    )
    db.session.add(user)
    db.session.commit()
    return jsonify({'message': 'Registration successful. Please log in.'}), 201


@api.route('/login', methods=['POST'])
def login():
    data = _json()
    email = _clean(data.get('email')).lower()
    password = data.get('password') or ''

    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password, password):
        return jsonify({'message': 'Invalid email or password'}), 401
    if not user.is_active:
        return jsonify({'message': 'Your account has been deactivated. Contact the admin.'}), 403

    token = create_access_token(
        identity=str(user.user_id),
        additional_claims={'role': user.role},
    )
    return jsonify({'access_token': token, 'user': user.to_dict()}), 200


@api.route('/me', methods=['GET'])
@roles_required(ROLE_ADMIN, ROLE_STAFF, ROLE_TREKKER)
def me():
    return jsonify(g.current_user.to_dict()), 200


@api.route('/admin/dashboard', methods=['GET'])
@roles_required(ROLE_ADMIN)
def admin_dashboard():
    return jsonify({'message': f'Welcome, {g.current_user.username}', 'role': ROLE_ADMIN}), 200


@api.route('/staff/dashboard', methods=['GET'])
@roles_required(ROLE_STAFF)
def staff_dashboard():
    return jsonify({'message': f'Welcome, {g.current_user.username}', 'role': ROLE_STAFF}), 200


@api.route('/trekker/dashboard', methods=['GET'])
@roles_required(ROLE_TREKKER)
def trekker_dashboard():
    return jsonify({'message': f'Welcome, {g.current_user.username}', 'role': ROLE_TREKKER}), 200

@api.route('/admin/staff', methods=['POST'])
@roles_required(ROLE_ADMIN)
def create_staff():
    data = _json()
    error, values = _validate_new_account(data)
    if error:
        return jsonify({'message': error}), 400

    first_name = _clean(data.get('first_name'))
    last_name = _clean(data.get('last_name'))
    if not first_name or not last_name:
        return jsonify({'message': 'First name and last name are required'}), 400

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
        contact_details=_clean(data.get('contact_details')) or None,
    ))
    db.session.commit()
    return jsonify({'message': 'Trek staff created', 'user': user.to_dict()}), 201