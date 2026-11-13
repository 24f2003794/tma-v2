import re

from flask import Blueprint, g, jsonify, request
from flask_jwt_extended import create_access_token
from werkzeug.security import check_password_hash, generate_password_hash

from auth_utils import roles_required
from models import ROLE_ADMIN, ROLE_STAFF, ROLE_TREKKER, User, db

api = Blueprint('api', __name__, url_prefix='/api')

EMAIL_RE = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')


def get_json_data():
    return request.get_json(silent=True) or {}


def clean(value):
    return value.strip() if isinstance(value, str) else ''


def validate_new_account(data):
    username = clean(data.get('username'))
    email = clean(data.get('email')).lower()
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


@api.route('/register', methods=['POST'])
def register():
    error, values = validate_new_account(get_json_data())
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
    data = get_json_data()
    email = clean(data.get('email')).lower()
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


@api.route('/staff/dashboard', methods=['GET'])
@roles_required(ROLE_STAFF)
def staff_dashboard():
    return jsonify({'message': f'Welcome, {g.current_user.username}', 'role': ROLE_STAFF}), 200


@api.route('/trekker/dashboard', methods=['GET'])
@roles_required(ROLE_TREKKER)
def trekker_dashboard():
    return jsonify({'message': f'Welcome, {g.current_user.username}', 'role': ROLE_TREKKER}), 200