import os
from datetime import timedelta

from flask import Flask, jsonify, render_template
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from werkzeug.security import generate_password_hash

from admin_routes import admin_api
from celery_app import make_celery
from models import ROLE_ADMIN, User, db
from public_routes import public_api
from routes import api
from staff_routes import staff_api
from trekker_routes import trekker_api

app = Flask(__name__)
CORS(app)

app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///tma.sqlite3'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['JWT_SECRET_KEY'] = os.environ.get('JWT_SECRET_KEY', 'change-me-in-production-please')
app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(hours=8)

db.init_app(app)
celery = make_celery(app)
jwt = JWTManager(app)
app.register_blueprint(api)
app.register_blueprint(admin_api)
app.register_blueprint(staff_api)
app.register_blueprint(trekker_api)
app.register_blueprint(public_api)


@jwt.unauthorized_loader
def missing_token(reason):
    return jsonify({'message': 'Login required'}), 401


@jwt.invalid_token_loader
def invalid_token(reason):
    return jsonify({'message': 'Invalid token. Please log in again.'}), 401


@jwt.expired_token_loader
def expired_token(jwt_header, jwt_payload):
    return jsonify({'message': 'Session expired. Please log in again.'}), 401


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/service-worker.js')
def service_worker():
    return app.send_static_file('service-worker.js')


def setup_database():
    with app.app_context():
        db.create_all()
        if not User.query.filter_by(role=ROLE_ADMIN).first():
            admin_password = os.environ.get('ADMIN_PASSWORD', 'Admin@123')
            db.session.add(User(
                username='SuperAdmin',
                email='admin@tma.com',
                password=generate_password_hash(admin_password),
                role=ROLE_ADMIN,
            ))
            db.session.commit()
            print('Database created and Admin user initialized.')
        else:
            print('Database ready; Admin already exists.')


if __name__ == '__main__':
    setup_database()
    app.run(debug=True)