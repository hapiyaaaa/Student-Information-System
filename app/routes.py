"""REST API routes. One blueprint factory builds full CRUD for each table.

    GET    /api/<resource>              list (supports ?search= and filters)
    GET    /api/<resource>/<id>         single record
    GET    /api/students/stats          summary counts for the dashboard

Students, subjects and stats also accept ?department_id= to show one department only.
    POST   /api/<resource>              create
    PUT    /api/<resource>/<id>         update
    DELETE /api/<resource>/<id>         delete
"""
from flask import Blueprint, jsonify, render_template, request

from . import repository as repo
from .validators import (DEPARTMENT_RULES, PROGRAM_RULES, STUDENT_RULES, SUBJECT_RULES,
                         check_student, uppercase_code, validate)

pages = Blueprint("pages", __name__)


@pages.get("/")
def index():
    return render_template("index.html")


def department_program_ids():
    """Reads ?department_id= and returns (program_ids or None, error_response or None)."""
    raw = request.args.get("department_id", "").strip()
    if not raw:
        return None, None
    if not raw.isdigit():
        return None, (jsonify(error="Filter 'department_id' must be a positive whole number."), 400)
    return repo.program_ids_for_department(int(raw)), None


def crud_blueprint(name, repository, rules, label, int_filters=(), str_filters=(), extra_check=None,
                   department_scoped=False):
    """department_scoped=True: the list also accepts ?department_id= and keeps only
    records whose program belongs to that department (used by students and subjects)."""
    bp = Blueprint(name, __name__, url_prefix=f"/api/{name}")

    def not_found(record_id):
        return jsonify(error=f"{label} with ID {record_id} was not found."), 404

    @bp.get("")
    def list_records():
        filters = {}
        for param in int_filters:
            raw = request.args.get(param, "").strip()
            if raw:
                if not raw.isdigit():
                    return jsonify(error=f"Filter '{param}' must be a positive whole number."), 400
                filters[param] = int(raw)
        for param in str_filters:
            raw = request.args.get(param, "").strip()
            if raw:
                filters[param] = raw
        in_filters = {}
        if department_scoped:
            program_ids, error = department_program_ids()
            if error:
                return error
            if program_ids is not None:
                if not program_ids:   # department has no programs -> nothing to show
                    return jsonify(data=[], count=0)
                in_filters["program_id"] = program_ids
        search = request.args.get("search", "").strip()[:100]
        data = repository.list(search=search or None, filters=filters, in_filters=in_filters)
        return jsonify(data=data, count=len(data))

    @bp.get("/<int:record_id>")
    def get_record(record_id):
        record = repository.get(record_id)
        return jsonify(data=record) if record else not_found(record_id)

    @bp.post("")
    def create_record():
        data = validate(request.get_json(silent=True), rules, extra_check)
        record = repository.create(data)
        return jsonify(data=record, message=f"{label} added successfully."), 201

    @bp.put("/<int:record_id>")
    def update_record(record_id):
        data = validate(request.get_json(silent=True), rules, extra_check)
        record = repository.update(record_id, data)
        if record is None:
            return not_found(record_id)
        return jsonify(data=record, message=f"{label} updated successfully.")

    @bp.delete("/<int:record_id>")
    def delete_record(record_id):
        if not repository.delete(record_id):
            return not_found(record_id)
        return jsonify(message=f"{label} deleted successfully.", id=record_id)

    return bp


students_bp = crud_blueprint("students", repo.students, STUDENT_RULES, "Student",
                             int_filters=("program_id", "year_level"), str_filters=("status",),
                             extra_check=check_student, department_scoped=True)
programs_bp = crud_blueprint("programs", repo.programs, PROGRAM_RULES, "Program",
                             int_filters=("department_id",), extra_check=uppercase_code)

subjects_bp = crud_blueprint("subjects", repo.subjects, SUBJECT_RULES, "Subject",
                             int_filters=("program_id", "year_level"), str_filters=("semester",),
                             extra_check=uppercase_code, department_scoped=True)
departments_bp = crud_blueprint("departments", repo.departments, DEPARTMENT_RULES, "Department",
                                extra_check=uppercase_code)


@students_bp.get("/stats")
def student_stats():
    program_ids, error = department_program_ids()
    if error:
        return error
    return jsonify(data=repo.student_stats(program_ids))
