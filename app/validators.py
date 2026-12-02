"""Server-side validation rules for every table, plus a small rule engine."""
import re
from datetime import date

SEXES = ["Male", "Female"]
STATUSES = ["Enrolled", "On Leave", "Graduated", "Dropped"]
SEMESTERS = ["1st Semester", "2nd Semester", "Summer"]


class ValidationError(Exception):
    def __init__(self, errors):
        super().__init__("Validation failed")
        self.errors = errors


STUDENT_RULES = {
    "student_no":     {"label": "Student number", "type": "str", "required": True,
                       "pattern": r"^\d{4}-\d{4,5}$",
                       "pattern_msg": "Student number must look like 2024-00123."},
    "first_name":     {"label": "First name", "type": "str", "required": True, "max_len": 50},
    "middle_name":    {"label": "Middle name", "type": "str", "max_len": 50},
    "last_name":      {"label": "Last name", "type": "str", "required": True, "max_len": 50},
    "sex":            {"label": "Sex", "type": "str", "required": True, "choices": SEXES},
    "birthdate":      {"label": "Birthdate", "type": "date", "required": True},
    "email":          {"label": "Email", "type": "str", "max_len": 100,
                       "pattern": r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
                       "pattern_msg": "Enter a valid email address."},
    "contact_number": {"label": "Contact number", "type": "str", "max_len": 20,
                       "pattern": r"^[0-9+()\- ]{7,20}$",
                       "pattern_msg": "Contact number may only contain digits, spaces, +, - and parentheses (7–20 characters)."},
    "program_id":     {"label": "Program", "type": "int", "required": True, "min": 1},
    "year_level":     {"label": "Year level", "type": "int", "required": True, "min": 1, "max": 5},
    "status":         {"label": "Status", "type": "str", "required": True, "choices": STATUSES},
}

PROGRAM_RULES = {
    "code":          {"label": "Program code", "type": "str", "required": True, "min_len": 2, "max_len": 15},
    "name":          {"label": "Program name", "type": "str", "required": True, "min_len": 3, "max_len": 120},
    "department_id": {"label": "Department", "type": "int", "required": True, "min": 1},
}

SUBJECT_RULES = {
    "code":       {"label": "Subject code", "type": "str", "required": True, "min_len": 2, "max_len": 15},
    "title":      {"label": "Subject title", "type": "str", "required": True, "min_len": 3, "max_len": 120},
    "units":      {"label": "Units", "type": "int", "required": True, "min": 1, "max": 6},
    "year_level": {"label": "Year level", "type": "int", "required": True, "min": 1, "max": 5},
    "semester":   {"label": "Semester", "type": "str", "required": True, "choices": SEMESTERS},
    "program_id": {"label": "Program", "type": "int", "required": True, "min": 1},
}

DEPARTMENT_RULES = {
    "code": {"label": "Department code", "type": "str", "required": True, "min_len": 2, "max_len": 10},
    "name": {"label": "Department name", "type": "str", "required": True, "min_len": 3, "max_len": 100},
    "dean": {"label": "Dean", "type": "str", "max_len": 100},
}


def check_student(clean, errors):
    birthdate = clean.get("birthdate")
    if birthdate and "birthdate" not in errors:
        born = date.fromisoformat(birthdate)
        today = date.today()
        age = today.year - born.year - ((today.month, today.day) < (born.month, born.day))
        if born >= today:
            errors["birthdate"] = "Birthdate must be in the past."
        elif age < 12 or age > 100:
            errors["birthdate"] = "Student age must be between 12 and 100."
    if clean.get("email"):
        clean["email"] = clean["email"].lower()


def uppercase_code(clean, errors):
    if clean.get("code"):
        clean["code"] = clean["code"].upper()


def _coerce(value, rule):
    label, kind = rule["label"], rule["type"]

    if kind == "str":
        if not isinstance(value, str):
            raise ValueError(f"{label} must be text.")
        if len(value) < rule.get("min_len", 0):
            raise ValueError(f"{label} must be at least {rule['min_len']} characters.")
        if "max_len" in rule and len(value) > rule["max_len"]:
            raise ValueError(f"{label} must be at most {rule['max_len']} characters.")
        if "choices" in rule and value not in rule["choices"]:
            raise ValueError(f"{label} must be one of: {', '.join(rule['choices'])}.")
        if "pattern" in rule and not re.fullmatch(rule["pattern"], value):
            raise ValueError(rule.get("pattern_msg", f"{label} has an invalid format."))
        return value

    if kind == "int":
        if isinstance(value, bool):
            raise ValueError(f"{label} must be a whole number.")
        if isinstance(value, float) and value.is_integer():
            value = int(value)
        if isinstance(value, str) and re.fullmatch(r"-?\d+", value):
            value = int(value)
        if not isinstance(value, int):
            raise ValueError(f"{label} must be a whole number.")
        if "min" in rule and value < rule["min"]:
            raise ValueError(f"{label} must be at least {rule['min']}.")
        if "max" in rule and value > rule["max"]:
            raise ValueError(f"{label} must be at most {rule['max']}.")
        return value

    if kind == "date":
        try:
            return date.fromisoformat(str(value)).isoformat()
        except ValueError:
            raise ValueError(f"{label} must be a valid date (YYYY-MM-DD).") from None

    raise ValueError(f"Unknown rule type for {label}.")


def validate(payload, rules, extra_check=None):
    """Return a cleaned dict containing only known fields, or raise ValidationError."""
    if not isinstance(payload, dict):
        raise ValidationError({"_body": "Request body must be a JSON object."})

    clean, errors = {}, {}
    for field, rule in rules.items():
        value = payload.get(field)
        if isinstance(value, str):
            value = value.strip()
        if value is None or value == "":
            if rule.get("required"):
                errors[field] = f"{rule['label']} is required."
            else:
                clean[field] = None
            continue
        try:
            clean[field] = _coerce(value, rule)
        except ValueError as exc:
            errors[field] = str(exc)

    if extra_check:
        extra_check(clean, errors)
    if errors:
        raise ValidationError(errors)
    return clean
