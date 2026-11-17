import csv
import os
from datetime import date, datetime, time, timedelta

from celery import shared_task
from flask import render_template

from celery_app import redis_is_running
from mail_utils import send_email
from models import ROLE_ADMIN, Booking, Trek, User, db

EXPORT_FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'exports')
REMINDER_DAYS = 3


@shared_task(name='tasks.send_daily_reminders')
def send_daily_reminders():
    today = datetime.combine(date.today(), time.min)
    last_day = today + timedelta(days=REMINDER_DAYS + 1)

    bookings = (Booking.query
                .join(Trek, Booking.trek_id == Trek.trek_id)
                .filter(Booking.status == 'Booked',
                        Trek.start_date >= today,
                        Trek.start_date < last_day)
                .all())

    sent = 0
    for booking in bookings:
        user = booking.user
        trek = booking.trek
        if not user.is_active:
            continue

        days_left = (trek.start_date.date() - today.date()).days
        if days_left == 0:
            when = 'today'
        elif days_left == 1:
            when = 'tomorrow'
        else:
            when = f'in {days_left} days'

        body = (
            f'Hi {user.username},\n\n'
            f'Your trek {trek.name} ({trek.location}) starts on '
            f'{trek.start_date.strftime("%d %b %Y")}, which is {when}.\n\n'
            'Instructions:\n'
            '- Carry a valid photo ID.\n'
            '- Pack warm clothes, a water bottle and comfortable trekking shoes.\n'
            '- Reach the meeting point 30 minutes before the start time.\n\n'
            'Happy trekking!\n'
        )
        if send_email(user.email, f'Reminder: {trek.name} starts {when}', body):
            sent += 1
    return sent


@shared_task(name='tasks.send_monthly_report')
def send_monthly_report():
    this_month = datetime.combine(date.today().replace(day=1), time.min)
    last_month = (this_month - timedelta(days=1)).replace(day=1)

    treks = Trek.query.filter(Trek.status == 'Completed',
                              Trek.completed_on >= last_month,
                              Trek.completed_on < this_month).all()

    rows = []
    for trek in treks:
        participants = sum(1 for b in trek.bookings if b.status == 'Completed')
        rows.append({'name': trek.name, 'location': trek.location, 'participants': participants})
    rows.sort(key=lambda row: row['participants'], reverse=True)

    month_name = last_month.strftime('%B %Y')
    html = render_template(
        'monthly_report.html',
        month=month_name,
        treks_conducted=len(rows),
        participants=sum(row['participants'] for row in rows),
        popular=rows[:5],
    )

    admin = User.query.filter_by(role=ROLE_ADMIN).first()
    return send_email(admin.email, f'Monthly trekking report: {month_name}',
                      'Please open this email in an HTML viewer.', html=html)


@shared_task(bind=True, name='tasks.export_booking_history')
def export_booking_history(self, user_id):
    user = db.session.get(User, user_id)
    bookings = (Booking.query.filter_by(user_id=user_id)
                .order_by(Booking.booking_date.desc()).all())

    os.makedirs(EXPORT_FOLDER, exist_ok=True)
    path = os.path.join(EXPORT_FOLDER, f'{self.request.id}.csv')
    with open(path, 'w', newline='', encoding='utf-8') as file:
        writer = csv.writer(file)
        writer.writerow(['User ID', 'Trek Name', 'Location', 'Booking Status',
                         'Booking Date', 'Start Date', 'End Date'])
        for booking in bookings:
            writer.writerow([
                user_id,
                booking.trek.name,
                booking.trek.location,
                booking.status,
                booking.booking_date.strftime('%Y-%m-%d'),
                booking.trek.start_date.strftime('%Y-%m-%d'),
                booking.trek.end_date.strftime('%Y-%m-%d'),
            ])

    with open(path, encoding='utf-8') as file:
        content = file.read()
    send_email(user.email, 'Your trekking history export is ready',
               f'Hi {user.username},\n\nYour trekking history export is attached.\n',
               attachment=('trekking_history.csv', content))
    return {'user_id': user_id}


@shared_task(name='tasks.send_booking_notification')
def send_booking_notification(booking_id, event):
    booking = db.session.get(Booking, booking_id)
    user = booking.user
    trek = booking.trek
    dates = f'{trek.start_date.strftime("%d %b %Y")} to {trek.end_date.strftime("%d %b %Y")}'

    messages = {
        'confirmed': (
            f'Booking confirmed: {trek.name}',
            f'Your booking for {trek.name} ({trek.location}) is confirmed.\n'
            f'Dates: {dates}\n\nWe will remind you before the trek starts.',
        ),
        'cancelled': (
            f'Booking cancelled: {trek.name}',
            f'Your booking for {trek.name} ({trek.location}) has been cancelled.',
        ),
        'removed': (
            f'Booking cancelled: {trek.name}',
            f'Your booking for {trek.name} ({trek.location}) was cancelled by the trek staff. '
            'Please contact them if you have any questions.',
        ),
    }
    subject, text = messages[event]
    return send_email(user.email, subject, f'Hi {user.username},\n\n{text}\n')


def notify_booking(booking_id, event):
    if redis_is_running():
        send_booking_notification.delay(booking_id, event)