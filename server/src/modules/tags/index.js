import { notFound, badRequest } from "../../shared/errors.js";
import { recordChange } from "../history/index.js";
import { readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS ticket_tags (
        ticketId INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
        tag TEXT NOT NULL,
        PRIMARY KEY (ticketId, tag)
    )
`;

export function routes(api, db) {
    function requireTicket(id) {
        if (db.prepare("SELECT id FROM tickets WHERE id = ?").get(id) === undefined) {
            throw notFound("Ticket not found");
        }
    }

    function tagsFor(id) {
        return db.prepare("SELECT tag FROM ticket_tags WHERE ticketId = ? ORDER BY tag").all(id).map(({ tag }) => tag);
    }

    api.get("/tags", (_request, response) => {
        const tags = db.prepare(`
            SELECT tag AS name, COUNT(*) AS ticketCount
            FROM ticket_tags
            GROUP BY tag
            ORDER BY ticketCount DESC, name
        `).all();
        response.json(tags);
    });

    api.get("/tags/:tag/tickets", (request, response) => {
        const tag = readText(request.params, "tag").toLowerCase();
        const tickets = db.prepare(`
            SELECT tickets.id, tickets.subject, tickets.status, tickets.priority
            FROM tickets
            JOIN ticket_tags ON ticket_tags.ticketId = tickets.id
            WHERE ticket_tags.tag = ?
            ORDER BY tickets.openedOn DESC, tickets.id DESC
        `).all(tag);
        if (tickets.length === 0) {
            throw notFound("Tag not found");
        }
        response.json(tickets);
    });

    api.get("/tickets/:id/tags", (request, response) => {
        const id = readId(request.params, "id");
        requireTicket(id);
        response.json({ ticketId: id, tags: tagsFor(id) });
    });

    api.put("/tickets/:id/tags", (request, response) => {
        const id = readId(request.params, "id");
        requireTicket(id);
        const rawTags = request.body?.tags;
        if (!Array.isArray(rawTags)) {
            throw badRequest("tags must be a list");
        }
        const tags = [...new Set(rawTags.map((value) => {
            const tag = readText({ tag: value }, "tag", { optional: true });
            if (tag === null) throw badRequest("A tag can't be empty");
            return tag.toLowerCase();
        }))].sort((left, right) => left.localeCompare(right));
        if (tags.length > 5) {
            throw badRequest("Use at most 5 tags");
        }
        const previousText = tagsFor(id).join(", ");
        db.prepare("DELETE FROM ticket_tags WHERE ticketId = ?").run(id);
        const insert = db.prepare("INSERT INTO ticket_tags (ticketId, tag) VALUES (?, ?)");
        for (const tag of tags) insert.run(id, tag);
        recordChange(db, id, "tags", previousText, tags.join(", "));
        response.json({ ticketId: id, tags });
    });
}
