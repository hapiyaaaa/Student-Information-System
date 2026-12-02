"""Supabase connection. The client is created once and reused by every request."""
from supabase import Client, create_client

from .config import Config

_client: Client | None = None


def get_db() -> Client:
    global _client
    if _client is None:
        Config.check()
        _client = create_client(Config.SUPABASE_URL, Config.SUPABASE_KEY)
    return _client
