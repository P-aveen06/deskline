import { notFound } from "../../shared/errors.js";
import { readId } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS ticket_events (
        id INTEGER PRIMARY KEY,
        ticketId INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        fromText TEXT,
        toText TEXT
    )
`;

export function recordChange(db, ticketId, kind, from, to) {
    if (from === to) return;
    db.prepare("INSERT INTO ticket_events (ticketId, kind, fromText, toText) VALUES (?, ?, ?, ?)")
        .run(ticketId, kind, from, to);
}

export function listChanges(db, ticketId) {
    return db.prepare(`SELECT id, kind, fromText AS "from", toText AS "to" FROM ticket_events WHERE ticketId = ? ORDER BY id`)
        .all(ticketId).map((row) => ({ ...row }));
}

export function routes(api, db) {
    api.get("/tickets/:id/history", (request, response) => {
        const ticketId = readId(request.params, "id");
        if (db.prepare("SELECT id FROM tickets WHERE id = ?").get(ticketId) === undefined) {
            throw notFound("Ticket not found");
        }
        response.json(listChanges(db, ticketId));
    });
}
