"""Application settings, loaded once from environment variables (.env)."""
import os

from dotenv import load_dotenv

load_dotenv()


class Config:
    SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
    SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
    SECRET_KEY = os.getenv("FLASK_SECRET_KEY", "change-me")
    JSON_SORT_KEYS = False

    @classmethod
    def check(cls):
        """Fail early with a clear message if the database settings are missing."""
        missing = [name for name, value in (
            ("SUPABASE_URL", cls.SUPABASE_URL),
            ("SUPABASE_SERVICE_KEY", cls.SUPABASE_KEY),
        ) if not value]
        if missing:
            raise RuntimeError(
                "Missing environment variable(s): " + ", ".join(missing)
                + ". Copy .env.example to .env and fill in your Supabase values."
            )
