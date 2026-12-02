# Student Information System

A web app for managing **students**, the **subjects** taught in each program, the **programs** students are enrolled in, and the **departments** that offer them. It supports full Create, Read, Update and Delete for all four tables.

Final Practical Activity, Advanced Database, ISUFST San Enrique Campus.

## Tech stack

| Layer     | Technology                                                    |
|-----------|---------------------------------------------------------------|
| Front-end | HTML, CSS, JavaScript (ES modules, no framework)              |
| Back-end  | Python 3.10+ with Flask 3 (REST API)                          |
| Database  | Supabase (PostgreSQL), accessed through the `supabase` Python client |

The browser only talks to the Flask API (`/api/...`). It never talks to Supabase directly.

## Project structure

```
student-info-system/
├── app/
│   ├── __init__.py      # Flask app factory + JSON error handlers
│   ├── config.py        # loads settings from .env
│   ├── db.py            # single, reused Supabase client
│   ├── repository.py    # generic data-access class (one per table)
│   ├── routes.py        # REST routes (CRUD blueprint factory)
│   └── validators.py    # server-side validation rules
├── static/
│   ├── css/style.css
│   └── js/
│       ├── api.js       # fetch wrapper for the back-end
│       ├── resources.js # fields/columns definition for each table
│       ├── ui.js        # toasts, dialogs, form building, validation
│       ├── extras.js    # summary cards, sorting, CSV export
│       └── app.js       # main controller (CRUD flow)
├── templates/index.html
├── schema.sql           # tables, foreign keys, RLS, grants, sample data
├── requirements.txt
├── .env.example
├── run.py
├── setup.bat            # Windows: one-time install
└── run.bat              # Windows: start the server
```

## Database design (4 linked tables)

```
departments 1 ──< programs 1 ──< students
                           1 ──< subjects
```

| Table         | Purpose                         | Fields |
|---------------|---------------------------------|--------|
| `departments` | Colleges of the campus          | `id`, `code` (unique), `name` (unique), `dean`, `created_at` |
| `programs`    | Degree programs per department  | `id`, `code` (unique), `name`, `department_id` → departments, `created_at` |
| `subjects`    | Courses taught in a program     | `id`, `code`, `title`, `units` (1–6), `year_level` (1–5), `semester`, `program_id` → programs, `created_at` (code is unique within a program) |
| `students` (main) | Student records             | `id`, `student_no` (unique, `YYYY-NNNNN`), `first_name`, `middle_name`, `last_name`, `sex`, `birthdate`, `email` (unique), `contact_number`, `program_id` → programs, `year_level` (1–5), `status`, `created_at`, `updated_at` |

- Foreign keys use **ON DELETE RESTRICT**: a department that still has programs, or a program that still has students or subjects, cannot be deleted.
- CHECK constraints enforce the student-number format, email format, sex, status, year level (1–5) and a birthdate in the past.
- A trigger keeps `students.updated_at` current.

## Setup

### 1. Create the Supabase database

1. Sign in at <https://supabase.com> and open (or create) a project.
2. Open **SQL Editor → New query**, paste the whole contents of `schema.sql`, and click **Run**. It is safe to run again: existing tables and sample rows are skipped. This creates the four tables (with sample subjects for every department), turns on row-level security, grants the back-end access, and adds sample data.
3. Go to **Project Settings → API Keys** and copy the **secret key** (`sb_secret_...`). On older projects, use the `service_role` key under *Legacy API keys*. Also copy the **Project URL**.

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in:

```
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_KEY=sb_secret_...
FLASK_SECRET_KEY=<any long random text>
```

`.env` is listed in `.gitignore`, so it is never committed.

### 3. Install and run

**Quick way (Windows):** double-click `setup.bat` once, then double-click `run.bat` whenever you want to start the app.

**Manual way:**

```bash
python -m venv venv
# Windows:      venv\Scripts\activate
# macOS/Linux:  source venv/bin/activate
pip install -r requirements.txt
python run.py
```

Open <http://127.0.0.1:5000>.

## REST API

`students`, `subjects`, `programs` and `departments` each have the same five endpoints:

| Method   | Endpoint                   | Description | Success | Errors |
|----------|----------------------------|-------------|---------|--------|
| `GET`    | `/api/<resource>`          | List records (search + filters) | 200 | 400 |
| `GET`    | `/api/<resource>/<id>`     | One record  | 200 | 404 |
| `POST`   | `/api/<resource>`          | Create      | 201 + new record | 400, 409 |
| `PUT`    | `/api/<resource>/<id>`     | Update only that record | 200 + updated record | 400, 404, 409 |
| `DELETE` | `/api/<resource>/<id>`     | Delete      | 200 | 404, 409 |

Extra endpoint: `GET /api/students/stats` returns student counts by status, year level and program for the dashboard cards.

Search and filters:
- `/api/students?search=dela&program_id=1&year_level=3&status=Enrolled` (search matches student number, first name or last name)
- `/api/subjects?search=database&program_id=1&year_level=3&semester=1st%20Semester`
- `/api/programs?search=bsit&department_id=1`
- `/api/departments?search=cici`
- `/api/students?department_id=1`, `/api/subjects?department_id=1` and `/api/students/stats?department_id=1` show one department only

Error responses look like `{"error": "message", "details": {"field": "message"}}`.

## Security

- Supabase keys are loaded from environment variables (`.env`) and never written in the source code.
- **Row-level security is enabled** on all tables with no policies for `anon`/`authenticated`, so the public (publishable) key cannot read or change data. Only the back-end, using the secret key, has access, which is granted explicitly in `schema.sql`.
- All input is validated on the server (required fields, types, lengths, formats, allowed values, age range) before it reaches the database. Database errors become clear messages with proper status codes, and no stack traces are sent to the browser.

## Features checklist

- **Create**: form with required-field markers, client- and server-side validation, and resets after saving. The new record appears immediately.
- **Read**: table of all records, a single-record **View** dialog (including the student's age), search, filters by program, year level, status and department, and an empty-state message.
- **Update**: **Edit** pre-fills the form with the current values. There is a Cancel option, and the list refreshes after saving.
- **Delete**: per-row Delete button with a confirmation dialog. The list refreshes after deleting.
- Success and error toasts for every operation, including friendly messages for duplicate student numbers or emails.
- **Sidebar navigation**: Students, Subjects, Programs and Departments with icons and record counts, plus a top bar showing the current page and today's date. On phones and tablets it becomes a ☰ slide-in menu.
- **Browse by department**: the sidebar lists every department. Picking one narrows Students, Subjects, Programs, the summary cards, the dropdowns and the sidebar counts to that department. The × chip or *All departments* shows everything again.
- **Dashboard cards**: total students and counts per status (Enrolled, On Leave, Graduated, Dropped), with the biggest programs. They update after every change.
- **Sortable columns**: click a column header to sort ascending, and click again for descending.
- **Pagination**: 10 records per page with Previous/Next.
- **Export CSV**: downloads the records currently shown (after search, filters and sorting). The file opens in Excel.
- **Related counts**: the Programs tab shows how many students and subjects each program has, and the Departments tab shows how many programs each department has. Deleting one that is still in use is blocked with a clear message.
- Responsive layout: on phones the table becomes cards.
