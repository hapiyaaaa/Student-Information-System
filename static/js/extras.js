// Extra features: dashboard summary cards, column sorting helpers and CSV export.
import { STATUSES, STATUS_TONE } from "./resources.js";

/* ---------------- Summary cards ---------------- */

function card(label, value, tone, hint) {
    const el = document.createElement("div");
    el.className = `stat stat-${tone}`;
    const v = document.createElement("strong");
    v.className = "stat-value";
    v.textContent = value.toLocaleString();
    const l = document.createElement("span");
    l.className = "stat-label";
    l.textContent = label;
    el.append(v, l);
    if (hint) {
        const h = document.createElement("small");
        h.className = "stat-hint";
        h.textContent = hint;
        el.append(h);
    }
    return el;
}

export function renderStats(container, stats) {
    const pct = (n) => (stats.total ? `${Math.round((n / stats.total) * 100)}% of all students` : "");
    const topPrograms = Object.entries(stats.by_program)
        .slice(0, 3)
        .map(([code, n]) => `${code} ${n}`)
        .join(" · ");
    const cards = [card("Total students", stats.total, "primary", topPrograms || "No students yet")];
    for (const status of STATUSES) {
        const n = stats.by_status[status] || 0;
        cards.push(card(status, n, STATUS_TONE[status], pct(n)));
    }
    container.replaceChildren(...cards);
}

/* ---------------- Sorting ---------------- */

/** Plain text of a rendered cell (string or DOM node) — used as the sort key. */
export const textOf = (content) => (content instanceof Node ? content.textContent : String(content ?? ""));

export function sortRecords(records, column, direction) {
    if (!column) return records;
    const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
    const key = (r) => (column.sort ? column.sort(r) : textOf(column.render(r)));
    return [...records].sort((a, b) => {
        const x = key(a);
        const y = key(b);
        const result = typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y));
        return direction === "desc" ? -result : result;
    });
}

/* ---------------- CSV export ---------------- */

const csvCell = (value) => {
    const text = String(value ?? "");
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function downloadCsv(filename, headers, rows) {
    const lines = [headers, ...rows].map((row) => row.map(csvCell).join(","));
    // BOM so Excel opens accented names (ñ, é) correctly
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}
