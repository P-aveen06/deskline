import { notFound } from "../../shared/errors.js";
import { readId } from "../../shared/validation.js";
import { listChanges } from "../history/index.js";
import { answerBy } from "../targets/index.js";

export function routes(api, db) {
    api.get("/tickets/:id/details", (request, response) => {
        const id = readId(request.params, "id");
        const ticket = db.prepare(`SELECT id, subject, requester, openedOn, priority, description, status, solvedOn
            FROM tickets WHERE id = ?`).get(id);
        if (ticket === undefined) throw notFound("Ticket not found");

        const assignment = db.prepare(`SELECT agents.id, agents.name FROM ticket_assignments
            JOIN agents ON agents.id = ticket_assignments.agentId WHERE ticket_assignments.ticketId = ?`).get(id);
        const tags = db.prepare("SELECT tag FROM ticket_tags WHERE ticketId = ? ORDER BY tag").all(id).map(({ tag }) => tag);
        const conversation = db.prepare(`SELECT id, kind, author, text FROM replies
            WHERE ticketId = ? ORDER BY id`).all(id).map((item) => ({ ...item }));
        const otherTickets = db.prepare(`SELECT id, subject, status FROM tickets
            WHERE requester = ? AND id != ? ORDER BY openedOn DESC, id DESC`).all(ticket.requester, id)
            .map((item) => ({ ...item }));

        response.json({
            ticket: { ...ticket },
            agent: assignment === undefined ? null : { ...assignment },
            answerBy: ticket.status === "open" ? answerBy(db, ticket) : null,
            tags,
            conversation,
            history: listChanges(db, id),
            otherTickets,
        });
    });
}
