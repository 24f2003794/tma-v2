# Trekking Management Application V2 (TMA-V2)

TMA-V2 is a comprehensive, role-based web application designed to streamline trek organization, participant tracking, and booking workflows for administrators, trek staff, and trekkers. Built with a Flask REST API backend and a reactive Vue 3 Single Page Application frontend, it features JWT authentication, Redis-backed caching, and automated background tasks via Celery.

---

## Prerequisites

Ensure you have the following installed on your local machine (Linux/WSL Ubuntu recommended):
- **Python 3.10+** (Python 3.12 is fully compatible)
- **Redis Server** (required for caching and Celery broker)
- **pip** (Python package manager)

---

## Project Setup & Installation

### 1. Clone or Navigate to the Project Directory
Open your terminal and navigate to your project folder:
```bash
cd ~/projects/tma-v2
```

### 2. Create and Activate a Python Virtual Environment
```bash
python3 -m venv venv
source venv/bin/activate
```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

---

## Running the Application

To run TMA-V2 properly, you need **three separate terminal tabs or windows** running concurrently:

### Terminal 1: Start Redis Server
Ensure your Redis server is active:
```bash
redis-server
```
*(Alternatively, on Linux you can run `sudo service redis-server start`)*

### Terminal 2: Start Celery Worker & Beat (Background Tasks)
Activate your virtual environment and start the Celery worker combined with Celery Beat for scheduled jobs (like daily reminders and monthly reports):
```bash
source venv/bin/activate
celery -A app:celery worker --beat --loglevel=info
```

### Terminal 3: Start the Flask Web Server
Activate your virtual environment and run the Flask application:
```bash
source venv/bin/activate
python app.py
```
The application will start running at **`http://localhost:5000`**.

---

## Accessing the Application

Open your browser and navigate to:
**`http://localhost:5000`**

### Default Accounts / Roles:
- **Admin**: Created automatically on first run. You can log in using the administrator credentials initialized in your backend configuration.
- **Trek Staff & Trekkers**: Can self-register via the registration portal or be created directly through the Admin panel.

---

## Testing & Verification Commands

### 1. Test Redis Caching & Search Keys
Log into the application as a Trekker, browse the treks or perform a search, then inspect the Redis cache keys:
```bash
redis-cli -n 1 keys 'tma:*'
```

### 2. Check Database via SQLite
To inspect users, treks, or bookings directly:
```bash
sqlite3 instance/tma.sqlite3 "SELECT trek_id, name, status FROM treks;"
```