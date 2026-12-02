"""Entry point for hosting platforms (Vercel looks for a top-level `app` in wsgi.py)."""
from app import create_app

app = create_app()
