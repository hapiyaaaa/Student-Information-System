// Main controller: loads records, renders the table, and wires up
// Create / Read / Update / Delete for whichever tab is active.
import { api, ApiError } from "./api.js";
import { downloadCsv, renderStats, sortRecords } from "./extras.js";
import { lookupLabel, RESOURCES } from "./resources.js";
import {
    buildFields, readFormValues, setBusy, setFormValues, setupDialogs,
    showFieldErrors, toast, validateValues,
} from "./ui.js";

const $ = (id) => document.getElementById(id);
const PAGE_SIZE = 10;

const state = {
    resource: "students",
    records: [],
    lookups: { programs: [], departments: [], subjects: [] },
    department: null,  // id of the department picked in the sidebar (null = all)
    editingId: null,   // null = creating, number = updating that record
    viewingId: null,
    deletingId: null,
    loadToken: 0,      // ignores responses from outdated requests
    sort: { index: null, dir: "asc" },   // column index being sorted
    page: 1,
};

const current = () => RESOURCES[state.resource];

/* ---------------- Department scope ---------------- */

/** Resources that can be narrowed to one department. */
const SCOPED = new Set(["students", "subjects", "programs"]);
const isScoped = () => state.department !== null && SCOPED.has(state.resource);
const selectedDepartment = () => state.lookups.departments.find((d) => d.id === state.department) || null;

/** Programs belonging to the selected department (or all programs). */
function visiblePrograms() {
    if (state.department === null) return state.lookups.programs;
    return state.lookups.programs.filter((p) => p.department_id === state.department);
}

/** Lookups as seen inside the current department, for dropdowns. */
function scopedLookups() {
    return { ...state.lookups, programs: visiblePrograms() };
}

/* ---------------- Loading data ---------------- */

async function loadLookups() {
    try {
        const [programs, departments, subjects] = await Promise.all([
            api.list("programs"), api.list("departments"), api.list("subjects"),
        ]);
        state.lookups.programs = programs.data;
        state.lookups.departments = departments.data;
        state.lookups.subjects = subjects.data;
        // the selected department may have just been deleted
        if (state.department !== null && !selectedDepartment()) state.department = null;
        renderDeptNav();
        updateNavCounts();
    } catch (err) {
        toast(`Could not load programs/departments/subjects: ${err.message}`, "error");
    }
}

function currentParams() {
    const params = { search: $("search").value.trim() };
    $("filters").querySelectorAll("select").forEach((s) => { params[s.name] = s.value; });
    return params;
}

/** Params sent to the API: the user's filters plus the sidebar department. */
function requestParams() {
    const params = currentParams();
    if (isScoped()) params.department_id = state.department;
    return params;
}

async function loadRecords() {
    const token = ++state.loadToken;
    $("loading").hidden = false;
    $("empty-state").hidden = true;
    try {
        const { data } = await api.list(state.resource, requestParams());
        if (token !== state.loadToken) return;
        state.records = data;
        state.page = 1;
        renderTable();
    } catch (err) {
        if (token !== state.loadToken) return;
        state.records = [];
        renderTable(err.message);
        toast(err.message, "error");
    } finally {
        if (token === state.loadToken) $("loading").hidden = true;
    }
}

/** Summary cards (Students page) + the student count in the sidebar (every page). */
async function loadStats() {
    const box = $("stats");
    const onStudents = state.resource === "students";
    box.hidden = !onStudents;
    try {
        const { data } = await api.stats(state.department);
        $("nav-count-students").textContent = data.total || "";
        if (onStudents) renderStats(box, data);
    } catch {
        box.hidden = true;   // the table already shows any connection error
    }
}

/* ---------------- Rendering ---------------- */

function renderFilters() {
    const container = $("filters");
    container.replaceChildren();
    for (const filter of current().filters) {
        // the sidebar already picks the department, so hide the duplicate dropdown
        if (filter.param === "department_id" && isScoped()) continue;
        const select = document.createElement("select");
        select.name = filter.param;
        select.className = "input";
        select.setAttribute("aria-label", filter.label);
        select.append(new Option(filter.label, ""));
        const options = filter.optionsFrom
            ? scopedLookups()[filter.optionsFrom].map((r) => [r.id, filter.short ? r.code : lookupLabel(r)])
            : filter.options.map((o) => [o, filter.format ? filter.format(o) : o]);
        options.forEach(([value, text]) => select.append(new Option(text, value)));
        select.addEventListener("change", loadRecords);
        container.append(select);
    }
}

function cell(content, label) {
    const td = document.createElement("td");
    td.dataset.label = label;
    if (content instanceof Node) td.append(content);
    else td.textContent = content ?? "—";
    return td;
}

function actionButton(text, action, id, tone = "ghost") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn btn-sm btn-${tone}`;
    btn.textContent = text;
    btn.dataset.action = action;
    btn.dataset.id = id;
    return btn;
}

function renderHead(config) {
    const headRow = document.createElement("tr");
    config.columns.forEach((col, index) => {
        const th = document.createElement("th");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "th-sort";
        btn.dataset.sort = index;
        const active = state.sort.index === index;
        btn.textContent = col.label;
        const arrow = document.createElement("span");
        arrow.className = "sort-arrow";
        arrow.textContent = active ? (state.sort.dir === "asc" ? "▲" : "▼") : "↕";
        btn.append(arrow);
        th.setAttribute("aria-sort", active ? (state.sort.dir === "asc" ? "ascending" : "descending") : "none");
        th.append(btn);
        headRow.append(th);
    });
    const actionsTh = document.createElement("th");
    actionsTh.textContent = "Actions";
    headRow.append(actionsTh);
    $("table-head").replaceChildren(headRow);
}

/** Records after sorting — used by both the table and the CSV export. */
function sortedRecords() {
    const column = current().columns[state.sort.index];
    return sortRecords(state.records, column, state.sort.dir);
}

function renderPager(total) {
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const first = total ? (state.page - 1) * PAGE_SIZE + 1 : 0;
    const last = Math.min(state.page * PAGE_SIZE, total);
    $("pager").hidden = total === 0;
    $("pager-info").textContent = `Showing ${first}–${last} of ${total}`;
    $("pager-page").textContent = `Page ${state.page} of ${pages}`;
    $("btn-prev").disabled = state.page <= 1;
    $("btn-next").disabled = state.page >= pages;
}

function renderTable(errorMessage = null) {
    const config = current();
    renderHead(config);

    const all = sortedRecords();
    renderPager(all.length);
    const pageRecords = all.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);

    const rows = pageRecords.map((record) => {
        const tr = document.createElement("tr");
        config.columns.forEach((col) => tr.append(cell(col.render(record), col.label)));
        const actions = document.createElement("div");
        actions.className = "row-actions";
        actions.append(
            actionButton("View", "view", record.id),
            actionButton("Edit", "edit", record.id),
            actionButton("Delete", "delete", record.id, "danger-ghost"),
        );
        tr.append(cell(actions, "Actions"));
        return tr;
    });
    $("table-body").replaceChildren(...rows);

    const count = state.records.length;
    $("record-count").textContent = `${count} ${count === 1 ? "record" : "records"} found`;
    $("btn-export").disabled = count === 0;

    const empty = $("empty-state");
    empty.hidden = count > 0;
    if (count === 0) {
        const filtered = Object.values(currentParams()).some(Boolean);
        const dept = isScoped() ? selectedDepartment() : null;
        empty.textContent = errorMessage
            ? `Could not load records. ${errorMessage}`
            : filtered
                ? "No records match your search or filters."
                : dept
                    ? `${dept.code} has no ${config.title.toLowerCase()} yet. Click “+ Add ${config.label.toLowerCase()}” to create one.`
                : `No ${config.title.toLowerCase()} yet. Click “+ Add ${config.label.toLowerCase()}” to create one.`;
    }
}

function exportCsv() {
    const config = current();
    const columns = config.csv || config.details;   // students have raw-value CSV columns
    const headers = columns.map(([label]) => label);
    const rows = sortedRecords().map((r) =>
        columns.map(([, render]) => {
            const value = render(r);
            return value === "—" ? "" : value;
        }));
    const today = new Date().toLocaleDateString("en-CA");
    const dept = isScoped() ? `-${selectedDepartment().code.toLowerCase()}` : "";
    downloadCsv(`${state.resource}${dept}-${today}.csv`, headers, rows);
    toast(`Exported ${rows.length} ${rows.length === 1 ? "record" : "records"} to CSV.`);
}

/* ---------------- Create / Update ---------------- */

function openForm(record = null) {
    const config = current();
    const form = $("record-form");
    state.editingId = record ? record.id : null;

    buildFields($("form-fields"), config.fields, isScoped() ? scopedLookups() : state.lookups);
    form.reset();
    const defaults = config.defaults();
    if (isScoped() && config.fields.some((f) => f.name === "department_id")) defaults.department_id = state.department;
    setFormValues(form, config.fields, record ?? defaults);
    showFieldErrors(form, config.fields, {});
    $("form-error").hidden = true;
    $("form-title").textContent = record ? `Edit ${config.label.toLowerCase()} #${record.id}` : `Add ${config.label.toLowerCase()}`;
    $("btn-save").textContent = record ? "Save changes" : `Add ${config.label.toLowerCase()}`;

    $("form-dialog").showModal();
    form.elements[config.fields[0].name].focus();
}

async function openEdit(id) {
    try {
        const { data } = await api.get(state.resource, id);   // fresh copy from the server
        openForm(data);
    } catch (err) {
        toast(err.message, "error");
        if (err.status === 404) loadRecords();
    }
}

async function handleSubmit(event) {
    event.preventDefault();
    const config = current();
    const form = $("record-form");
    const values = readFormValues(form, config.fields);

    const errors = validateValues(values, config.fields, config.crossCheck);
    showFieldErrors(form, config.fields, errors);
    if (Object.keys(errors).length) {
        $("form-error").textContent = "Please correct the highlighted fields.";
        $("form-error").hidden = false;
        return;
    }
    $("form-error").hidden = true;

    const saveBtn = $("btn-save");
    setBusy(saveBtn, true);
    try {
        const result = state.editingId
            ? await api.update(state.resource, state.editingId, values)
            : await api.create(state.resource, values);
        toast(result.message);
        form.reset();
        $("form-dialog").close();
        await afterChange();
    } catch (err) {
        if (err instanceof ApiError && err.details) showFieldErrors(form, config.fields, err.details);
        $("form-error").textContent = err.message;
        $("form-error").hidden = false;
        if (err.status === 404) loadRecords();
    } finally {
        setBusy(saveBtn, false);
    }
}

/* ---------------- Read single ---------------- */

async function openView(id) {
    const config = current();
    try {
        const { data } = await api.get(state.resource, id);
        state.viewingId = data.id;
        $("view-title").textContent = `${config.label}: ${config.nameOf(data)}`;
        const rows = config.details.flatMap(([label, render]) => {
            const dt = document.createElement("dt");
            dt.textContent = label;
            const dd = document.createElement("dd");
            dd.textContent = render(data);
            return [dt, dd];
        });
        $("view-body").replaceChildren(...rows);
        $("view-dialog").showModal();
    } catch (err) {
        toast(err.message, "error");
        if (err.status === 404) loadRecords();
    }
}

/* ---------------- Delete ---------------- */

function openConfirm(id) {
    const config = current();
    const record = state.records.find((r) => r.id === id);
    const blocked = record && config.deleteBlocked?.(record);
    if (blocked) {
        toast(blocked, "error");
        return;
    }
    state.deletingId = id;
    let text = `“${record ? config.nameOf(record) : `#${id}`}” will be permanently deleted. This cannot be undone.`;
    $("confirm-text").textContent = text;
    $("confirm-dialog").showModal();
}

async function confirmDelete() {
    const btn = $("btn-confirm-delete");
    setBusy(btn, true, "Deleting…");
    try {
        const result = await api.remove(state.resource, state.deletingId);
        toast(result.message);
        $("confirm-dialog").close();
        await afterChange();
    } catch (err) {
        toast(err.message, "error");
        $("confirm-dialog").close();
        if (err.status === 404) loadRecords();
    } finally {
        setBusy(btn, false);
        state.deletingId = null;
    }
}

/* ---------------- Navigation & wiring ---------------- */

function setMenu(open) {
    document.body.classList.toggle("nav-open", open);
    $("nav-backdrop").hidden = !open;
    $("btn-menu").setAttribute("aria-expanded", String(open));
}
const closeMenu = () => setMenu(false);

/** Record counts shown next to each item in the sidebar (within the selected department). */
function updateNavCounts() {
    const programIds = new Set(visiblePrograms().map((p) => p.id));
    const subjects = state.lookups.subjects.filter((s) => programIds.has(s.program_id));
    $("nav-count-programs").textContent = programIds.size || "";
    $("nav-count-subjects").textContent = subjects.length || "";
    $("nav-count-departments").textContent = state.lookups.departments.length || "";
}

/** Sidebar list: "All departments" + one button per department. */
function renderDeptNav() {
    const nav = $("dept-nav");
    const button = (id, code, name) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dept-link";
        btn.dataset.dept = id ?? "";
        btn.title = name;
        const badge = document.createElement("span");
        badge.className = "dept-code";
        badge.textContent = code;
        const label = document.createElement("span");
        label.className = "dept-name";
        label.textContent = name;
        btn.append(badge, label);
        const active = (id ?? null) === state.department;
        btn.classList.toggle("is-active", active);
        if (active) btn.setAttribute("aria-current", "true");
        return btn;
    };
    nav.replaceChildren(
        button(null, "ALL", "All departments"),
        ...[...state.lookups.departments]
            .sort((a, b) => a.code.localeCompare(b.code))
            .map((d) => button(d.id, d.code, d.name)),
    );
}

/** Heading, breadcrumb and chip that show which department is being viewed. */
function renderScope() {
    const config = current();
    const dept = isScoped() ? selectedDepartment() : null;
    $("section-title").textContent = dept ? `${config.title} · ${dept.code}` : config.title;
    $("crumb-dept").hidden = !dept;
    $("crumb-dept").textContent = dept ? `${dept.code} /` : "";
    $("scope-chip").hidden = !dept;
    $("scope-text").textContent = dept ? dept.name : "";
}

async function selectDepartment(id) {
    state.department = id;
    renderDeptNav();
    updateNavCounts();
    renderScope();
    renderFilters();
    closeMenu();
    await Promise.all([loadRecords(), loadStats()]);
}

async function afterChange() {
    if (state.resource !== "students") {
        await loadLookups();   // dropdown options and sidebar counts
    }
    await Promise.all([loadRecords(), loadStats()]);
}

async function switchTab(resource) {
    state.resource = resource;
    const config = current();
    document.querySelectorAll(".tab").forEach((tab) => {
        const active = tab.dataset.resource === resource;
        tab.classList.toggle("is-active", active);
        if (active) tab.setAttribute("aria-current", "page");
        else tab.removeAttribute("aria-current");
    });
    $("crumb").textContent = config.title;
    renderScope();
    document.title = `${config.title} · Student Information System`;
    closeMenu();
    $("btn-add").textContent = `+ Add ${config.label.toLowerCase()}`;
    $("search").value = "";
    $("search").placeholder = config.searchPlaceholder;
    state.sort = { index: null, dir: "asc" };
    renderFilters();
    await Promise.all([loadRecords(), loadStats()]);
}

function debounce(fn, ms) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}

function init() {
    setupDialogs();

    document.querySelectorAll(".tab").forEach((tab) =>
        tab.addEventListener("click", () => switchTab(tab.dataset.resource)));

    $("btn-menu").addEventListener("click", () => setMenu(!document.body.classList.contains("nav-open")));
    $("nav-backdrop").addEventListener("click", closeMenu);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
    $("today").textContent = new Date().toLocaleDateString("en-PH", {
        weekday: "long", year: "numeric", month: "long", day: "numeric",
    });

    $("dept-nav").addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-dept]");
        if (btn) selectDepartment(btn.dataset.dept ? Number(btn.dataset.dept) : null);
    });
    $("btn-scope-clear").addEventListener("click", () => selectDepartment(null));

    $("btn-add").addEventListener("click", () => {
        const req = current().requires;
        const available = isScoped() ? scopedLookups() : state.lookups;
        if (req && available[req.lookup].length === 0) {
            const dept = isScoped() ? selectedDepartment() : null;
            toast(dept && req.lookup === "programs"
                ? `${dept.code} has no programs yet. Add a program to ${dept.code} first.`
                : req.message, "error");
            return;
        }
        openForm();
    });
    $("record-form").addEventListener("submit", handleSubmit);
    $("form-dialog").addEventListener("close", () => { state.editingId = null; });
    $("search").addEventListener("input", debounce(loadRecords, 300));
    $("btn-clear").addEventListener("click", () => {
        $("search").value = "";
        $("filters").querySelectorAll("select").forEach((s) => { s.value = ""; });
        loadRecords();
    });

    $("table-head").addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-sort]");
        if (!btn) return;
        const index = Number(btn.dataset.sort);
        state.sort = state.sort.index === index && state.sort.dir === "asc"
            ? { index, dir: "desc" }
            : { index, dir: "asc" };
        state.page = 1;
        renderTable();
    });
    $("btn-prev").addEventListener("click", () => { state.page -= 1; renderTable(); });
    $("btn-next").addEventListener("click", () => { state.page += 1; renderTable(); });
    $("btn-export").addEventListener("click", exportCsv);

    $("table-body").addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-action]");
        if (!btn) return;
        const id = Number(btn.dataset.id);
        if (btn.dataset.action === "view") openView(id);
        if (btn.dataset.action === "edit") openEdit(id);
        if (btn.dataset.action === "delete") openConfirm(id);
    });

    $("btn-view-edit").addEventListener("click", () => {
        $("view-dialog").close();
        openEdit(state.viewingId);
    });
    $("btn-confirm-delete").addEventListener("click", confirmDelete);

    loadLookups().then(() => switchTab("students"));
}

init();
