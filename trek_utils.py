from datetime import datetime


def complete_trek(trek):
    trek.status = 'Completed'
    trek.completed_on = datetime.utcnow()
    for booking in trek.bookings:
        if booking.status == 'Booked':
            booking.status = 'Completed'