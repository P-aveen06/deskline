import { badRequest } from "../../shared/errors.js";
import { readDate } from "../../shared/validation.js";

export function routes(api, db) {
    api.get("/board", (request, response) => {
        if (request.query.since === undefined) throw badRequest("since is required");
        const since = readDate(request.query, "since");
        const tickets = db.prepare(`
            SELECT tickets.id, tickets.subject, tickets.requester, tickets.openedOn,
                tickets.priority, tickets.status, ticket_assignments.agentId, agents.name AS agentName,
                CASE
                    WHEN tickets.status = 'solved' THEN 'solved'
                    WHEN tickets.status = 'pending' THEN 'waiting'
                    WHEN ticket_assignments.agentId IS NOT NULL THEN 'working'
                    ELSE 'new'
                END AS stage
            FROM tickets
            LEFT JOIN ticket_assignments ON ticket_assignments.ticketId = tickets.id
            LEFT JOIN agents ON agents.id = ticket_assignments.agentId
            WHERE tickets.status != 'solved' OR tickets.solvedOn >= ?
            ORDER BY CASE tickets.priority
                WHEN 'urgent' THEN 0
                WHEN 'high' THEN 1
                WHEN 'normal' THEN 2
                WHEN 'low' THEN 3
            END, tickets.openedOn, tickets.id
        `).all(since);
        response.json(tickets.map((ticket) => ({ ...ticket })));
    });
}

export const tables = undefined;
