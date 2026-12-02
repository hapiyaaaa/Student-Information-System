"""Flask application factory and JSON error handling."""
import logging
import re

import httpx
from flask import Flask, jsonify, request
from postgrest.exceptions import APIError
from werkzeug.exceptions import HTTPException

from .config import Config
from .routes import departments_bp, pages, programs_bp, students_bp, subjects_bp
from .validators import ValidationError

log = logging.getLogger(__name__)

UNIQUE_FIELDS = {"student_no": "student number", "email": "email address",
                 "code": "code", "name": "name",
                 "program_id, code": "subject code (in this program)"}

# Postgres error codes -> friendly messages
PG_ERRORS = {
    "23514": (400, "One of the values breaks a database rule (check lengths, formats and dates)."),
    "22P02": (400, "One of the values has an invalid format."),
}


def create_app():
    app = Flask(__name__, template_folder="../templates", static_folder="../static")
    app.config.from_object(Config)
    app.json.sort_keys = False

    for bp in (pages, students_bp, subjects_bp, programs_bp, departments_bp):
        app.register_blueprint(bp)

    @app.errorhandler(ValidationError)
    def handle_validation(err):
        return jsonify(error="Please correct the highlighted fields.", details=err.errors), 400

    @app.errorhandler(APIError)
    def handle_db_error(err):
        if str(err.code) == "23503":  # foreign-key violation
            status, message = (409, "This record cannot be deleted because other records still use it "
                                    "(e.g. a program that still has students or subjects).") if request.method == "DELETE" \
                else (400, "The selected program or department no longer exists. Refresh and try again.")
        elif str(err.code) == "23505":  # unique violation, e.g. Key (student_no)=(2024-00001) already exists
            match = re.search(r"Key \(([\w, ]+)\)", f"{err.details} {err.message}")
            field = UNIQUE_FIELDS.get(match.group(1), match.group(1)) if match else "value"
            status, message = 409, f"That {field} is already used by another record."
        elif str(err.code) == "42501":  # permission denied: show the database's own reason
            status, message = 500, (f"Database permission denied ({err.message}). Run the GRANT statements "
                                    "from schema.sql, and check that SUPABASE_SERVICE_KEY is the secret key.")
        else:
            status, message = PG_ERRORS.get(str(err.code), (500, "A database error occurred. Please try again."))
        log.warning("Supabase error %s: %s", err.code, err.message)
        return jsonify(error=message), status

    @app.errorhandler(httpx.HTTPError)
    def handle_connection_error(err):
        log.error("Cannot reach Supabase: %s", err)
        return jsonify(error="Cannot connect to the database. Check your internet connection."), 503

    @app.errorhandler(RuntimeError)
    def handle_config_error(err):
        log.error("%s", err)
        return jsonify(error="Server is not configured correctly. See the server log."), 500

    @app.errorhandler(HTTPException)
    def handle_http_error(err):
        if request.path.startswith("/api/"):
            return jsonify(error=err.description), err.code
        return err

    @app.errorhandler(Exception)
    def handle_unexpected(err):
        log.exception("Unexpected error")
        return jsonify(error="Something went wrong on the server."), 500

    return app
