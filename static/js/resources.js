// Describes each table once: its form fields, table columns, filters and
// detail view. app.js builds the whole UI from these definitions.

export const SEXES = ["Male", "Female"];
export const STATUSES = ["Enrolled", "On Leave", "Graduated", "Dropped"];
export const YEAR_LEVELS = [1, 2, 3, 4, 5];
export const SEMESTERS = ["1st Semester", "2nd Semester", "Summer"];

/** Text shown for a program/department in dropdowns, e.g. "BSIT — Bachelor of …" */
export const lookupLabel = (r) => (r.code ? `${r.code} — ${r.name}` : r.name);

export function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
    return date.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(value) {
    if (!value) return "—";
    return new Date(value).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
}

function ageOf(birthdate) {
    const born = new Date(`${birthdate}T00:00:00`);
    const today = new Date();
    let age = today.getFullYear() - born.getFullYear();
    const m = today.getMonth() - born.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < born.getDate())) age -= 1;
    return age;
}

export const ordinal = (n) => `${n}${["st", "nd", "rd"][n - 1] || "th"} Year`;

const fullName = (s) =>
    `${s.last_name}, ${s.first_name}${s.middle_name ? ` ${s.middle_name.charAt(0)}.` : ""}`;

function badge(text, tone = "neutral") {
    const span = document.createElement("span");
    span.className = `badge badge-${tone}`;
    span.textContent = text;
    return span;
}

/** Supabase returns embedded counts as [{ count: n }] */
export const countOf = (list) => (Array.isArray(list) && list[0] ? list[0].count : 0);

export const STATUS_TONE = { Enrolled: "success", "On Leave": "warn", Graduated: "info", Dropped: "danger" };

export const RESOURCES = {
    students: {
        label: "Student",
        title: "Students",
        searchPlaceholder: "Search by name or student number…",
        nameOf: fullName,
        requires: { lookup: "programs", message: "Add at least one program before adding students." },
        fields: [
            {
                name: "student_no", label: "Student number", type: "text", required: true, maxLength: 10,
                pattern: /^\d{4}-\d{4,5}$/, patternMsg: "Use the format 2024-00123.", placeholder: "2024-00123",
            },
            { name: "status", label: "Status", type: "select", required: true, options: STATUSES },
            { name: "first_name", label: "First name", type: "text", required: true, maxLength: 50 },
            { name: "middle_name", label: "Middle name", type: "text", maxLength: 50 },
            { name: "last_name", label: "Last name", type: "text", required: true, maxLength: 50 },
            { name: "sex", label: "Sex", type: "select", required: true, options: SEXES },
            { name: "birthdate", label: "Birthdate", type: "date", required: true },
            {
                name: "contact_number", label: "Contact number", type: "tel", maxLength: 20,
                pattern: /^[0-9+()\- ]{7,20}$/, patternMsg: "Use 7–20 digits, spaces, +, - or parentheses.",
                placeholder: "09171234567",
            },
            {
                name: "email", label: "Email", type: "email", maxLength: 100, full: true,
                pattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, patternMsg: "Enter a valid email address.",
                placeholder: "name@example.com",
            },
            { name: "program_id", label: "Program", type: "select", required: true, optionsFrom: "programs", numeric: true },
            { name: "year_level", label: "Year level", type: "select", required: true, options: YEAR_LEVELS.map(String), numeric: true },
        ],
        defaults: () => ({ status: "Enrolled", year_level: 1 }),
        crossCheck(values) {
            if (!values.birthdate) return {};
            const today = new Date().toLocaleDateString("en-CA");
            if (values.birthdate >= today) return { birthdate: "Birthdate must be in the past." };
            const age = ageOf(values.birthdate);
            if (age < 12 || age > 100) return { birthdate: "Student age must be between 12 and 100." };
            return {};
        },
        filters: [
            { param: "program_id", label: "All programs", optionsFrom: "programs", short: true },
            { param: "year_level", label: "All year levels", options: YEAR_LEVELS.map(String), format: (y) => ordinal(Number(y)) },
            { param: "status", label: "All statuses", options: STATUSES },
        ],
        csv: [
            ["Student number", (r) => r.student_no],
            ["Last name", (r) => r.last_name],
            ["First name", (r) => r.first_name],
            ["Middle name", (r) => r.middle_name],
            ["Sex", (r) => r.sex],
            ["Birthdate", (r) => r.birthdate],
            ["Email", (r) => r.email],
            ["Contact number", (r) => r.contact_number],
            ["Program", (r) => r.program?.code],
            ["Year level", (r) => r.year_level],
            ["Status", (r) => r.status],
        ],
        columns: [
            { label: "Student No.", render: (r) => r.student_no },
            { label: "Name", render: fullName },
            { label: "Program", render: (r) => (r.program ? badge(r.program.code, "info") : "—") },
            { label: "Year", render: (r) => ordinal(r.year_level) },
            { label: "Sex", render: (r) => r.sex },
            { label: "Status", render: (r) => badge(r.status, STATUS_TONE[r.status]) },
            { label: "Email", render: (r) => r.email || "—" },
        ],
        details: [
            ["Student number", (r) => r.student_no],
            ["Full name", (r) => [r.first_name, r.middle_name, r.last_name].filter(Boolean).join(" ")],
            ["Sex", (r) => r.sex],
            ["Birthdate", (r) => `${formatDate(r.birthdate)} (${ageOf(r.birthdate)} years old)`],
            ["Email", (r) => r.email || "—"],
            ["Contact number", (r) => r.contact_number || "—"],
            ["Program", (r) => (r.program ? lookupLabel(r.program) : "—")],
            ["Year level", (r) => ordinal(r.year_level)],
            ["Status", (r) => r.status],
            ["Created", (r) => formatDateTime(r.created_at)],
            ["Last updated", (r) => formatDateTime(r.updated_at)],
        ],
    },

    subjects: {
        label: "Subject",
        title: "Subjects",
        searchPlaceholder: "Search by subject code or title…",
        nameOf: (r) => `${r.code} — ${r.title}`,
        requires: { lookup: "programs", message: "Add at least one program before adding subjects." },
        fields: [
            { name: "code", label: "Subject code", type: "text", required: true, minLength: 2, maxLength: 15, placeholder: "IT 301" },
            { name: "units", label: "Units", type: "number", required: true, min: 1, max: 6, integer: true },
            { name: "title", label: "Subject title", type: "text", required: true, minLength: 3, maxLength: 120, full: true,
              placeholder: "Advanced Database Systems" },
            { name: "program_id", label: "Program", type: "select", required: true, optionsFrom: "programs", numeric: true, full: true },
            { name: "year_level", label: "Year level", type: "select", required: true, options: YEAR_LEVELS.map(String), numeric: true },
            { name: "semester", label: "Semester", type: "select", required: true, options: SEMESTERS },
        ],
        defaults: () => ({ units: 3, year_level: 1, semester: "1st Semester" }),
        filters: [
            { param: "program_id", label: "All programs", optionsFrom: "programs", short: true },
            { param: "year_level", label: "All year levels", options: YEAR_LEVELS.map(String), format: (y) => ordinal(Number(y)) },
            { param: "semester", label: "All semesters", options: SEMESTERS },
        ],
        columns: [
            { label: "Code", render: (r) => badge(r.code, "info") },
            { label: "Subject title", render: (r) => r.title },
            { label: "Units", render: (r) => String(r.units) },
            { label: "Program", render: (r) => r.program?.code || "—" },
            { label: "Year", render: (r) => ordinal(r.year_level) },
            { label: "Semester", render: (r) => r.semester },
        ],
        details: [
            ["Code", (r) => r.code],
            ["Subject title", (r) => r.title],
            ["Units", (r) => String(r.units)],
            ["Program", (r) => (r.program ? lookupLabel(r.program) : "—")],
            ["Year level", (r) => ordinal(r.year_level)],
            ["Semester", (r) => r.semester],
            ["Added", (r) => formatDateTime(r.created_at)],
        ],
    },

    programs: {
        label: "Program",
        title: "Programs",
        searchPlaceholder: "Search by program code or name…",
        nameOf: (r) => `${r.code} — ${r.name}`,
        requires: { lookup: "departments", message: "Add at least one department before adding programs." },
        deleteBlocked: (r) => {
            const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
            const parts = [];
            if (countOf(r.students)) parts.push(plural(countOf(r.students), "student"));
            if (countOf(r.subjects)) parts.push(plural(countOf(r.subjects), "subject"));
            return parts.length
                ? `${r.code} still has ${parts.join(" and ")}. Move or delete them before deleting this program.`
                : null;
        },
        fields: [
            { name: "code", label: "Program code", type: "text", required: true, minLength: 2, maxLength: 15, placeholder: "BSIT" },
            { name: "department_id", label: "Department", type: "select", required: true, optionsFrom: "departments", numeric: true },
            { name: "name", label: "Program name", type: "text", required: true, minLength: 3, maxLength: 120, full: true,
              placeholder: "Bachelor of Science in Information Technology" },
        ],
        defaults: () => ({}),
        filters: [{ param: "department_id", label: "All departments", optionsFrom: "departments", short: true }],
        columns: [
            { label: "Code", render: (r) => badge(r.code, "info") },
            { label: "Program name", render: (r) => r.name },
            { label: "Department", render: (r) => r.department?.code || "—" },
            { label: "Students", render: (r) => String(countOf(r.students)) },
            { label: "Subjects", render: (r) => String(countOf(r.subjects)) },
            { label: "Added", render: (r) => formatDate(r.created_at) },
        ],
        details: [
            ["Code", (r) => r.code],
            ["Program name", (r) => r.name],
            ["Department", (r) => (r.department ? lookupLabel(r.department) : "—")],
            ["Students enrolled", (r) => String(countOf(r.students))],
            ["Subjects offered", (r) => String(countOf(r.subjects))],
            ["Added", (r) => formatDateTime(r.created_at)],
        ],
    },

    departments: {
        label: "Department",
        title: "Departments",
        searchPlaceholder: "Search by department code or name…",
        nameOf: (r) => `${r.code} — ${r.name}`,
        deleteBlocked: (r) => {
            const n = countOf(r.programs);
            return n ? `${r.code} still has ${n} program${n === 1 ? "" : "s"}. Move or delete them before deleting this department.` : null;
        },
        fields: [
            { name: "code", label: "Department code", type: "text", required: true, minLength: 2, maxLength: 10, placeholder: "CICI" },
            { name: "dean", label: "Dean", type: "text", maxLength: 100 },
            { name: "name", label: "Department name", type: "text", required: true, minLength: 3, maxLength: 100, full: true },
        ],
        defaults: () => ({}),
        filters: [],
        columns: [
            { label: "Code", render: (r) => badge(r.code, "info") },
            { label: "Department name", render: (r) => r.name },
            { label: "Dean", render: (r) => r.dean || "—" },
            { label: "Programs", render: (r) => String(countOf(r.programs)) },
            { label: "Added", render: (r) => formatDate(r.created_at) },
        ],
        details: [
            ["Code", (r) => r.code],
            ["Department name", (r) => r.name],
            ["Dean", (r) => r.dean || "—"],
            ["Programs offered", (r) => String(countOf(r.programs))],
            ["Added", (r) => formatDateTime(r.created_at)],
        ],
    },
};
