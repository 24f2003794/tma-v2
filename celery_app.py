import os

import redis
from celery import Celery, Task
from celery.schedules import crontab

REDIS_URL = os.environ.get('REDIS_URL', 'redis://localhost:6379/0')


def redis_is_running():
    try:
        redis.Redis.from_url(REDIS_URL, socket_connect_timeout=1).ping()
        return True
    except redis.exceptions.RedisError:
        return False


def make_celery(app):
    class FlaskTask(Task):
        def __call__(self, *args, **kwargs):
            with app.app_context():
                return self.run(*args, **kwargs)

    celery = Celery(app.name, task_cls=FlaskTask)
    celery.conf.update(
        broker_url=REDIS_URL,
        result_backend=REDIS_URL,
        timezone='Asia/Kolkata',
        beat_schedule={
            'daily-trek-reminders': {
                'task': 'tasks.send_daily_reminders',
                'schedule': crontab(hour=8, minute=0),
            },
            'monthly-admin-report': {
                'task': 'tasks.send_monthly_report',
                'schedule': crontab(day_of_month=1, hour=7, minute=0),
            },
        },
    )
    celery.set_default()
    return celery