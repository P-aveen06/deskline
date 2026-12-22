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
        status TEXT NOT NULL,
        solvedOn TEXT
    )
`;

const priorities = ["low", "normal", "high", "urgent"];

export function routes(api, db) {
    api.post("/tickets", (request, response) => {
        const subject = readText(request.body, "subject");
        const requester = readText(request.body, "requester");
        const openedOn = readDate(request.body, "openedOn");
        const priority = readChoice(request.body, "priority", priorities, { fallback: "normal" });
        const description = readText(request.body, "description", { optional: true });
        const result = db.prepare(`
            INSERT INTO tickets (subject, requester, openedOn, priority, description, status, solvedOn)
            VALUES (?, ?, ?, ?, ?, 'open', NULL)
        `).run(subject, requester, openedOn, priority, description);
        const ticket = db.prepare("SELECT * FROM tickets WHERE id = ?").get(Number(result.lastInsertRowid));
        response.status(201).json({ ...ticket, id: Number(ticket.id) });
    });

    api.get("/tickets", (_request, response) => {
        const tickets = db.prepare("SELECT * FROM tickets ORDER BY openedOn DESC, id DESC").all();
        response.json(tickets.map((ticket) => ({ ...ticket, id: Number(ticket.id) })));
    });

    api.get("/tickets/:id", (request, response) => {
        const id = readId(request.params, "id");
        const ticket = db.prepare("SELECT * FROM tickets WHERE id = ?").get(id);
        if (!ticket) {
            throw notFound("Ticket not found");
        }
        response.json({ ...ticket, id: Number(ticket.id) });
    });
}
