import { conflict, notFound } from "../../shared/errors.js";
import { recordChange } from "../history/index.js";
import { updateRow } from "../../shared/sql.js";
import { readChoice, readChanges, readDate, readId, readText } from "../../shared/validation.js";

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
        recordChange(db, ticket.id, "opened", null, requester);
        response.status(201).json({ ...ticket });
    });

    api.get("/tickets", (_request, response) => {
        const tickets = db.prepare(`
            SELECT id, subject, requester, openedOn, priority, description, status, solvedOn
            FROM tickets ORDER BY openedOn DESC, id DESC
        `).all();
        response.json(tickets.map((ticket) => ({ ...ticket })));
    });

    api.patch("/tickets/:id", (request, response) => {
        const id = readId(request.params, "id");
        const changes = readChanges(request.body, {
            subject: readText,
            requester: readText,
            priority: (body, field) => readChoice(body, field, ["low", "normal", "high", "urgent"]),
            description: (body, field) => readText(body, field, { optional: true }),
        });
        const previous = db.prepare("SELECT subject, requester, priority, description FROM tickets WHERE id = ?").get(id);
        const ticket = updateRow(db, "tickets", id, changes);
        if (ticket === undefined) {
            throw notFound("Ticket not found");
        }
        for (const field of Object.keys(changes)) {
            recordChange(db, id, field, previous[field], ticket[field]);
        }
        response.json({ ...ticket });
    });

    api.post("/tickets/:id/status", (request, response) => {
        const id = readId(request.params, "id");
        const ticket = db.prepare("SELECT id, status FROM tickets WHERE id = ?").get(id);
        if (ticket === undefined) {
            throw notFound("Ticket not found");
        }
        const status = readChoice(request.body, "status", ["open", "pending", "solved"]);
        const allowed = {
            open: ["pending", "solved"],
            pending: ["open", "solved"],
            solved: ["open"],
        };
        if (!allowed[ticket.status]?.includes(status)) {
            throw conflict("Status change not allowed");
        }
        const solvedOn = status === "solved" ? readDate(request.body, "date") : null;
        const updated = updateRow(db, "tickets", id, { status, solvedOn });
        recordChange(db, id, "status", ticket.status, updated.status);
        response.json({ ...updated });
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
