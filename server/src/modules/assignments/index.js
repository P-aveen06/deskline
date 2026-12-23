import { notFound } from "../../shared/errors.js";
import { readId, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS ticket_assignments (
        ticketId INTEGER PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
        agentId INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE
    )
`;

export function routes(api, db) {
    const findTicket = (ticketId) => {
        const ticket = db.prepare("SELECT id FROM tickets WHERE id = ?").get(ticketId);
        if (ticket === undefined) {
            throw notFound("Ticket not found");
        }
    };
    const assignmentFor = db.prepare(`
        SELECT tickets.id AS ticketId, ticket_assignments.agentId, agents.name AS agentName
        FROM tickets
        LEFT JOIN ticket_assignments ON ticket_assignments.ticketId = tickets.id
        LEFT JOIN agents ON agents.id = ticket_assignments.agentId
        WHERE tickets.id = ?
    `);

    api.put("/tickets/:id/assignment", (request, response) => {
        const ticketId = readId(request.params, "id");
        findTicket(ticketId);
        const agentId = readWholeNumber(request.body, "agentId", { min: 1 });
        const agent = db.prepare("SELECT id, name FROM agents WHERE id = ?").get(agentId);
        if (agent === undefined) {
            throw notFound("Agent not found");
        }
        db.prepare(`
            INSERT INTO ticket_assignments (ticketId, agentId) VALUES (?, ?)
            ON CONFLICT(ticketId) DO UPDATE SET agentId = excluded.agentId
        `).run(ticketId, agentId);
        response.json({ ticketId, agentId: agent.id, agentName: agent.name });
    });

    api.get("/tickets/:id/assignment", (request, response) => {
        const ticketId = readId(request.params, "id");
        findTicket(ticketId);
        response.json({ ...assignmentFor.get(ticketId) });
    });

    api.delete("/tickets/:id/assignment", (request, response) => {
        const ticketId = readId(request.params, "id");
        findTicket(ticketId);
        db.prepare("DELETE FROM ticket_assignments WHERE ticketId = ?").run(ticketId);
        response.status(204).end();
    });
}
