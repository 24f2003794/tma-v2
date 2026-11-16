import json
import os

import redis

CACHE_URL = os.environ.get('CACHE_URL', 'redis://localhost:6379/1')
KEY_PREFIX = 'tma:'
TREK_LIST_SECONDS = 60
DASHBOARD_SECONDS = 120

client = redis.Redis.from_url(CACHE_URL, decode_responses=True,
                              socket_connect_timeout=1, socket_timeout=1)


def cache_get(key):
    try:
        value = client.get(KEY_PREFIX + key)
    except redis.exceptions.RedisError:
        return None
    return None if value is None else json.loads(value)


def cache_set(key, data, seconds):
    try:
        client.setex(KEY_PREFIX + key, seconds, json.dumps(data))
    except redis.exceptions.RedisError:
        pass


def clear_cache():
    try:
        for key in client.scan_iter(KEY_PREFIX + '*'):
            client.delete(key)
    except redis.exceptions.RedisError:
        pass