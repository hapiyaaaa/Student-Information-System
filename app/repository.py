"""Generic data-access layer. One Repository instance per table."""
from .db import get_db


class Repository:
    def __init__(self, table, select="*", search_columns=("name",), order=("created_at", True)):
        self.table = table
        self.select = select
        self.search_columns = search_columns
        self.order_column, self.order_desc = order

    def _query(self):
        return get_db().table(self.table)

    def list(self, search=None, filters=None, in_filters=None):
        query = self._query().select(self.select)
        if search:
            # strip characters that have special meaning in PostgREST/LIKE patterns
            safe = "".join(ch for ch in search if ch not in "%_,()*.:")
            if safe:
                query = query.or_(",".join(f"{col}.ilike.%{safe}%" for col in self.search_columns))
        for column, value in (filters or {}).items():
            query = query.eq(column, value)
        for column, values in (in_filters or {}).items():
            query = query.in_(column, values)
        return query.order(self.order_column, desc=self.order_desc).execute().data

    def get(self, record_id):
        result = self._query().select(self.select).eq("id", record_id).limit(1).execute()
        return result.data[0] if result.data else None

    def create(self, data):
        result = self._query().insert(data).execute()
        return self.get(result.data[0]["id"])

    def update(self, record_id, data):
        """Updates only the row with this id. Returns None if the id does not exist."""
        result = self._query().update(data).eq("id", record_id).execute()
        if not result.data:
            return None
        return self.get(record_id)

    def delete(self, record_id):
        """Returns True if a row was deleted, False if the id does not exist."""
        result = self._query().delete().eq("id", record_id).execute()
        return bool(result.data)


students = Repository(
    "students",
    select="*, program:programs(id, code, name)",
    search_columns=("student_no", "first_name", "last_name"),
    order=("last_name", False),
)
programs = Repository(
    "programs",
    select="*, department:departments(id, code, name), students(count), subjects(count)",
    search_columns=("code", "name"),
    order=("code", False),
)
subjects = Repository(
    "subjects",
    select="*, program:programs(id, code, name)",
    search_columns=("code", "title"),
    order=("code", False),
)
departments = Repository("departments", select="*, programs(count)",
                         search_columns=("code", "name"), order=("code", False))


def program_ids_for_department(department_id):
    """IDs of every program offered by one department (used to scope students/subjects)."""
    rows = get_db().table("programs").select("id").eq("department_id", department_id).execute().data
    return [row["id"] for row in rows]


def student_stats(program_ids=None):
    """Counts of students by status, year level and program (for the dashboard cards).
    Pass program_ids to count only one department's students."""
    query = get_db().table("students").select("status, year_level, program:programs(code)")
    if program_ids is not None:
        if not program_ids:
            return {"total": 0, "by_status": {}, "by_year": {}, "by_program": {}}
        query = query.in_("program_id", program_ids)
    rows = query.execute().data
    by_status, by_year, by_program = {}, {}, {}
    for row in rows:
        by_status[row["status"]] = by_status.get(row["status"], 0) + 1
        by_year[str(row["year_level"])] = by_year.get(str(row["year_level"]), 0) + 1
        code = (row.get("program") or {}).get("code", "None")
        by_program[code] = by_program.get(code, 0) + 1
    return {"total": len(rows), "by_status": by_status, "by_year": by_year,
            "by_program": dict(sorted(by_program.items(), key=lambda kv: -kv[1]))}
