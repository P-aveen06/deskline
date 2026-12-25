import { notFound } from "../../shared/errors.js";
import { recordChange } from "../history/index.js";
import { readId, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS ticket_assignments (
        ticketId INTEGER PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
        agentId INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE
    )
`;

export function routes(api, db) {
    api.get("/workload", (_request, response) => {
        const agents = db.prepare(`
            SELECT agents.id AS agentId, agents.name,
                COUNT(CASE WHEN tickets.status = 'open' THEN 1 END) AS openCount,
                COUNT(CASE WHEN tickets.status = 'pending' THEN 1 END) AS pendingCount
            FROM agents
            LEFT JOIN ticket_assignments ON ticket_assignments.agentId = agents.id
            LEFT JOIN tickets ON tickets.id = ticket_assignments.ticketId
            GROUP BY agents.id, agents.name
            ORDER BY agents.name, agents.id
        `).all();
        const unassigned = db.prepare(`
            SELECT tickets.id, tickets.subject, tickets.priority
            FROM tickets
            LEFT JOIN ticket_assignments ON ticket_assignments.ticketId = tickets.id
            WHERE ticket_assignments.ticketId IS NULL AND tickets.status IN ('open', 'pending')
            ORDER BY CASE tickets.priority
                WHEN 'urgent' THEN 0
                WHEN 'high' THEN 1
                WHEN 'normal' THEN 2
                WHEN 'low' THEN 3
            END, tickets.id
        `).all();
        response.json({
            agents: agents.map((agent) => ({ ...agent })),
            unassigned: unassigned.map((ticket) => ({ ...ticket })),
        });
    });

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

    const assignTicket = (request, response) => {
        const ticketId = readId(request.params, "id");
        findTicket(ticketId);
        const previous = assignmentFor.get(ticketId);
        const agentId = readWholeNumber(request.body, "agentId", { min: 1 });
        const agent = db.prepare("SELECT id, name FROM agents WHERE id = ?").get(agentId);
        if (agent === undefined) {
            throw notFound("Agent not found");
        }
        db.prepare(`
            INSERT INTO ticket_assignments (ticketId, agentId) VALUES (?, ?)
            ON CONFLICT(ticketId) DO UPDATE SET agentId = excluded.agentId
        `).run(ticketId, agentId);
        recordChange(db, ticketId, "agent", previous.agentName, agent.name);
        response.json({ ticketId, agentId: agent.id, agentName: agent.name });
    };
    api.put("/tickets/:id/assignment", assignTicket);
    api.post("/tickets/:id/assignment", assignTicket);

    api.get("/tickets/:id/assignment", (request, response) => {
        const ticketId = readId(request.params, "id");
        findTicket(ticketId);
        response.json({ ...assignmentFor.get(ticketId) });
    });

    api.delete("/tickets/:id/assignment", (request, response) => {
        const ticketId = readId(request.params, "id");
        findTicket(ticketId);
        const previous = assignmentFor.get(ticketId);
        db.prepare("DELETE FROM ticket_assignments WHERE ticketId = ?").run(ticketId);
        recordChange(db, ticketId, "agent", previous.agentName, null);
        response.status(204).end();
    });
}
