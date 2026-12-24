import { notFound } from "../../shared/errors.js";
import { recordChange } from "../history/index.js";
import { readChoice, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS replies (
        id INTEGER PRIMARY KEY,
        ticketId INTEGER NOT NULL REFERENCES tickets(id),
        author TEXT,
        text TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'reply'
    )
`;

export function routes(api, db) {
    const columns = db.prepare("PRAGMA table_info(replies)").all();
    if (!columns.some((column) => column.name === "kind")) {
        db.exec("ALTER TABLE replies ADD COLUMN kind TEXT NOT NULL DEFAULT 'reply'");
    }
    api.post("/tickets/:id/replies", (request, response) => {
        const ticketId = readId(request.params, "id");
        const ticket = db.prepare("SELECT id, status FROM tickets WHERE id = ?").get(ticketId);
        if (ticket === undefined) {
            throw notFound("Ticket not found");
        }
        const author = readChoice(request.body, "author", ["agent", "requester"]);
        const text = readText(request.body, "text");
        const result = db.prepare("INSERT INTO replies (ticketId, author, text, kind) VALUES (?, ?, ?, 'reply')")
            .run(ticketId, author, text);
        if (author === "requester" && ["pending", "solved"].includes(ticket.status)) {
            db.prepare("UPDATE tickets SET status = ?, solvedOn = ? WHERE id = ?").run("open", null, ticketId);
            recordChange(db, ticketId, "status", ticket.status, "open");
        }
        const reply = db.prepare("SELECT id, ticketId, author, text FROM replies WHERE id = ?")
            .get(Number(result.lastInsertRowid));
        response.status(201).json({ ...reply });
    });

    api.post("/tickets/:id/notes", (request, response) => {
        const ticketId = readId(request.params, "id");
        if (db.prepare("SELECT id FROM tickets WHERE id = ?").get(ticketId) === undefined) {
            throw notFound("Ticket not found");
        }
        const text = readText(request.body, "text");
        const result = db.prepare("INSERT INTO replies (ticketId, author, text, kind) VALUES (?, NULL, ?, 'note')")
            .run(ticketId, text);
        response.status(201).json({ id: Number(result.lastInsertRowid), ticketId, text });
    });

    api.get("/tickets/:id/conversation", (request, response) => {
        const ticketId = readId(request.params, "id");
        if (db.prepare("SELECT id FROM tickets WHERE id = ?").get(ticketId) === undefined) {
            throw notFound("Ticket not found");
        }
        const requesterView = request.query.view === "requester";
        const items = db.prepare(`SELECT id, ticketId, kind, text, author FROM replies
            WHERE ticketId = ? ${requesterView ? "AND kind = 'reply'" : ""} ORDER BY id`).all(ticketId);
        response.json(items.map((item) => ({ ...item })));
    });

    api.get("/tickets/:id/replies", (request, response) => {
        const ticketId = readId(request.params, "id");
        const ticket = db.prepare("SELECT id FROM tickets WHERE id = ?").get(ticketId);
        if (ticket === undefined) {
            throw notFound("Ticket not found");
        }
        const replies = db.prepare("SELECT id, ticketId, author, text FROM replies WHERE ticketId = ? AND kind = 'reply' ORDER BY id")
            .all(ticketId);
        response.json(replies.map((reply) => ({ ...reply })));
    });
}
