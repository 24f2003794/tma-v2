import os
import smtplib
from email.message import EmailMessage

MAIL_SERVER = os.environ.get('MAIL_SERVER', 'localhost')
MAIL_PORT = int(os.environ.get('MAIL_PORT', 1025))
MAIL_USERNAME = os.environ.get('MAIL_USERNAME', '')
MAIL_PASSWORD = os.environ.get('MAIL_PASSWORD', '')
MAIL_SENDER = os.environ.get('MAIL_SENDER', 'Trekking Management <no-reply@tma.com>')


def send_email(to, subject, body, html=None, attachment=None):
    message = EmailMessage()
    message['From'] = MAIL_SENDER
    message['To'] = to
    message['Subject'] = subject
    message.set_content(body)
    if html:
        message.add_alternative(html, subtype='html')
    if attachment:
        filename, content = attachment
        message.add_attachment(content, subtype='csv', filename=filename)

    try:
        with smtplib.SMTP(MAIL_SERVER, MAIL_PORT, timeout=10) as server:
            if MAIL_USERNAME:
                server.starttls()
                server.login(MAIL_USERNAME, MAIL_PASSWORD)
            server.send_message(message)
        return True
    except (OSError, smtplib.SMTPException) as error:
        print(f'Email to {to} failed: {error}')
        return False