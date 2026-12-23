import { notFound } from "../../shared/errors.js";
import { readChoice, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS replies (
        id INTEGER PRIMARY KEY,
        ticketId INTEGER NOT NULL REFERENCES tickets(id),
        author TEXT NOT NULL,
        text TEXT NOT NULL
    )
`;

export function routes(api, db) {
    api.post("/tickets/:id/replies", (request, response) => {
        const ticketId = readId(request.params, "id");
        const ticket = db.prepare("SELECT id, status FROM tickets WHERE id = ?").get(ticketId);
        if (ticket === undefined) {
            throw notFound("Ticket not found");
        }
        const author = readChoice(request.body, "author", ["agent", "requester"]);
        const text = readText(request.body, "text");
        const result = db.prepare("INSERT INTO replies (ticketId, author, text) VALUES (?, ?, ?)")
            .run(ticketId, author, text);
        if (author === "requester" && ["pending", "solved"].includes(ticket.status)) {
            db.prepare("UPDATE tickets SET status = ?, solvedOn = ? WHERE id = ?").run("open", null, ticketId);
        }
        const reply = db.prepare("SELECT id, ticketId, author, text FROM replies WHERE id = ?")
            .get(Number(result.lastInsertRowid));
        response.status(201).json({ ...reply });
    });

    api.get("/tickets/:id/replies", (request, response) => {
        const ticketId = readId(request.params, "id");
        const ticket = db.prepare("SELECT id FROM tickets WHERE id = ?").get(ticketId);
        if (ticket === undefined) {
            throw notFound("Ticket not found");
        }
        const replies = db.prepare("SELECT id, ticketId, author, text FROM replies WHERE ticketId = ? ORDER BY id")
            .all(ticketId);
        response.json(replies.map((reply) => ({ ...reply })));
    });
}
