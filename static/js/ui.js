// Small reusable UI helpers: toasts, dialogs, form building and validation.

export function toast(message, type = "success") {
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.setAttribute("role", type === "error" ? "alert" : "status");
    el.textContent = message;
    document.getElementById("toasts").append(el);
    setTimeout(() => el.classList.add("is-leaving"), 3500);
    setTimeout(() => el.remove(), 4000);
}

export function setupDialogs() {
    document.querySelectorAll("dialog").forEach((dialog) => {
        dialog.addEventListener("click", (event) => {
            // close on [data-close] buttons or on a click on the backdrop
            if (event.target.closest("[data-close]") || event.target === dialog) dialog.close();
        });
    });
}

export function setBusy(button, busy, busyText = "Saving…") {
    if (busy) {
        button.dataset.label = button.textContent;
        button.textContent = busyText;
    } else if (button.dataset.label) {
        button.textContent = button.dataset.label;
    }
    button.disabled = busy;
}

function fillOptions(select, options, placeholder) {
    select.replaceChildren(new Option(placeholder, ""));
    options.forEach(({ value, text }) => select.append(new Option(text, value)));
}

/** Build labelled inputs for every field definition. */
export function buildFields(container, fields, lookups) {
    container.replaceChildren();
    for (const field of fields) {
        const wrap = document.createElement("div");
        wrap.className = `field${field.full ? " field-full" : ""}`;

        const label = document.createElement("label");
        label.htmlFor = `f-${field.name}`;
        label.textContent = field.label;
        if (field.required) label.insertAdjacentHTML("beforeend", ' <span class="req">*</span>');

        let input;
        if (field.type === "select") {
            input = document.createElement("select");
            const options = field.optionsFrom
                ? lookups[field.optionsFrom].map((r) => ({ value: r.id, text: r.code ? `${r.code} — ${r.name}` : r.name }))
                : field.options.map((o) => ({ value: o, text: o }));
            fillOptions(input, options, field.placeholder || `Select ${field.label.toLowerCase()}…`);
        } else if (field.type === "textarea") {
            input = document.createElement("textarea");
            input.rows = 3;
        } else {
            input = document.createElement("input");
            input.type = field.type;
            if (field.type === "number") {
                input.step = field.integer ? "1" : "any";
                if (field.min != null) input.min = field.min;
                if (field.max != null) input.max = field.max;
            }
        }
        input.id = `f-${field.name}`;
        input.name = field.name;
        input.className = "input";
        if (field.maxLength) input.maxLength = field.maxLength;
        if (field.placeholder && field.type !== "select") input.placeholder = field.placeholder;

        const error = document.createElement("small");
        error.className = "field-error";
        error.id = `e-${field.name}`;

        wrap.append(label, input, error);
        container.append(wrap);
    }
}

export function setFormValues(form, fields, values) {
    for (const field of fields) {
        const value = values[field.name];
        form.elements[field.name].value = value == null ? "" : String(value);
    }
}

export function readFormValues(form, fields) {
    const values = {};
    for (const field of fields) {
        const raw = form.elements[field.name].value.trim();
        if (raw === "") values[field.name] = null;
        else if (field.numeric || field.type === "number") values[field.name] = Number(raw);
        else values[field.name] = raw;
    }
    return values;
}

/** Client-side validation that mirrors the server rules. Returns {field: message}. */
export function validateValues(values, fields, crossCheck) {
    const errors = {};
    for (const f of fields) {
        const v = values[f.name];
        if (v == null) {
            if (f.required) errors[f.name] = `${f.label} is required.`;
            continue;
        }
        if (typeof v === "number") {
            if (Number.isNaN(v)) errors[f.name] = `${f.label} must be a number.`;
            else if (f.integer && !Number.isInteger(v)) errors[f.name] = `${f.label} must be a whole number.`;
            else if (f.min != null && v < f.min) errors[f.name] = `${f.label} must be at least ${f.min}.`;
            else if (f.max != null && v > f.max) errors[f.name] = `${f.label} must be at most ${f.max.toLocaleString()}.`;
        } else {
            if (f.minLength && v.length < f.minLength) errors[f.name] = `${f.label} must be at least ${f.minLength} characters.`;
            else if (f.maxLength && v.length > f.maxLength) errors[f.name] = `${f.label} must be at most ${f.maxLength} characters.`;
            else if (f.pattern && !f.pattern.test(v)) errors[f.name] = f.patternMsg;
            else if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) errors[f.name] = `${f.label} must be a valid date.`;
            else if (f.options && !f.options.includes(v)) errors[f.name] = `Choose a valid ${f.label.toLowerCase()}.`;
        }
    }
    if (crossCheck) Object.assign(errors, Object.fromEntries(
        Object.entries(crossCheck(values)).filter(([k]) => !errors[k]),
    ));
    return errors;
}

export function showFieldErrors(form, fields, errors) {
    for (const field of fields) {
        const message = errors?.[field.name] || "";
        form.querySelector(`#e-${field.name}`).textContent = message;
        form.elements[field.name].classList.toggle("is-invalid", Boolean(message));
        form.elements[field.name].setAttribute("aria-invalid", message ? "true" : "false");
    }
    const first = fields.find((f) => errors?.[f.name]);
    if (first) form.elements[first.name].focus();
}
