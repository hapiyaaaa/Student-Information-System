// Thin wrapper around fetch(). Every request goes to the Flask back-end,
// never to the database directly.

export class ApiError extends Error {
    constructor(message, status = 0, details = null) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

async function request(method, url, body) {
    let response;
    try {
        response = await fetch(url, {
            method,
            headers: body ? { "Content-Type": "application/json" } : {},
            body: body ? JSON.stringify(body) : undefined,
        });
    } catch {
        throw new ApiError("Cannot reach the server. Make sure the back-end is running.");
    }

    let payload = null;
    try {
        payload = await response.json();
    } catch {
        /* response had no JSON body */
    }

    if (!response.ok) {
        throw new ApiError(
            payload?.error || `Request failed (HTTP ${response.status}).`,
            response.status,
            payload?.details || null,
        );
    }
    return payload;
}

export const api = {
    list(resource, params = {}) {
        const query = new URLSearchParams(
            Object.entries(params).filter(([, value]) => value !== "" && value != null),
        );
        const qs = query.toString();
        return request("GET", `/api/${resource}${qs ? `?${qs}` : ""}`);
    },
    get: (resource, id) => request("GET", `/api/${resource}/${id}`),
    stats: (departmentId) =>
        request("GET", `/api/students/stats${departmentId ? `?department_id=${departmentId}` : ""}`),
    create: (resource, data) => request("POST", `/api/${resource}`, data),
    update: (resource, id, data) => request("PUT", `/api/${resource}/${id}`, data),
    remove: (resource, id) => request("DELETE", `/api/${resource}/${id}`),
};
