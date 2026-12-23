import { readChoice, readText } from "../../shared/validation.js";

const statuses = ["open", "pending", "solved"];
const priorities = ["low", "normal", "high", "urgent"];
const ticketColumns = "id, subject, requester, openedOn, priority, description, status, solvedOn";

export function routes(api, db) {
    api.get("/ticket-search", (request, response) => {
        const query = request.query;
        const q = readText(query, "q", { optional: true });
        const status = query.status === undefined ? null : readChoice(query, "status", statuses);
        const priority = query.priority === undefined ? null : readChoice(query, "priority", priorities);
        const conditions = [];
        const values = [];
        if (q !== null) {
            const escaped = q.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
            conditions.push("(subject LIKE ? ESCAPE '\\' COLLATE NOCASE OR description LIKE ? ESCAPE '\\' COLLATE NOCASE OR requester LIKE ? ESCAPE '\\' COLLATE NOCASE)");
            const pattern = `%${escaped}%`;
            values.push(pattern, pattern, pattern);
        }
        if (status !== null) {
            conditions.push("status = ?");
            values.push(status);
        }
        if (priority !== null) {
            conditions.push("priority = ?");
            values.push(priority);
        }
        const where = conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`;
        const total = db.prepare(`SELECT COUNT(*) AS total FROM tickets ${where}`).get(...values).total;
        const tickets = db.prepare(`SELECT ${ticketColumns} FROM tickets ${where} ORDER BY openedOn DESC, id DESC`)
            .all(...values).map((ticket) => ({ ...ticket }));
        response.json({ total, tickets });
    });
}
