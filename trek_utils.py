from datetime import datetime

BOOKING_FEE = 500


def complete_trek(trek):
    trek.status = 'Completed'
    trek.completed_on = datetime.utcnow()
    for booking in trek.bookings:
        if booking.status == 'Booked':
            booking.status = 'Completed'