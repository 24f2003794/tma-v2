from flask import Flask
from models import db, User

app = Flask(__name__)

app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///tma.sqlite3'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db.init_app(app)

def setup_database():
    with app.app_context():
        db.create_all()
        
        admin_exists = User.query.filter_by(role='Admin').first()
        if not admin_exists:
            admin_user = User(
                username='SuperAdmin',
                email='admin@tma.com',
                password='adminpassword',
                role='Admin'
            )
            db.session.add(admin_user)
            db.session.commit()
            print("Database created and Admin user successfully initialized.")
        else:
            print("Database already exists and Admin is present.")

if __name__ == '__main__':
    setup_database()
    app.run(debug=True)