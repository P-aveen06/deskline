import { notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY,
        subject TEXT NOT NULL,
        requester TEXT NOT NULL,
        openedOn TEXT NOT NULL,
        priority TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        solvedOn TEXT
    )
`;

export function routes(api, db) {
    api.post("/tickets", (request, response) => {
        const { body } = request;
        const subject = readText(body, "subject");
        const requester = readText(body, "requester");
        const openedOn = readDate(body, "openedOn");
        const priority = readChoice(body, "priority", ["low", "normal", "high", "urgent"], { fallback: "normal" });
        const description = readText(body, "description", { optional: true });
        const result = db.prepare(`
            INSERT INTO tickets (subject, requester, openedOn, priority, description)
            VALUES (?, ?, ?, ?, ?)
        `).run(subject, requester, openedOn, priority, description);
        const ticket = db.prepare("SELECT id, subject, requester, openedOn, priority, description, status, solvedOn FROM tickets WHERE id = ?")
            .get(Number(result.lastInsertRowid));
        response.status(201).json({ ...ticket });
    });

    api.get("/tickets", (_request, response) => {
        const tickets = db.prepare(`
            SELECT id, subject, requester, openedOn, priority, description, status, solvedOn
            FROM tickets ORDER BY openedOn DESC, id DESC
        `).all();
        response.json(tickets.map((ticket) => ({ ...ticket })));
    });

    api.get("/tickets/:id", (request, response) => {
        const id = readId(request.params, "id");
        const ticket = db.prepare("SELECT id, subject, requester, openedOn, priority, description, status, solvedOn FROM tickets WHERE id = ?")
            .get(id);
        if (ticket === undefined) {
            throw notFound("Ticket not found");
        }
        response.json({ ...ticket });
    });
}
