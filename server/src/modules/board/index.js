import { readDate } from "../../shared/validation.js";

function stageFor(ticket) {
    if (ticket.status === "solved") return "solved";
    if (ticket.status === "pending") return "waiting";
    return ticket.agentId === null ? "new" : "working";
}

export function routes(api, db) {
    api.get("/board", (request, response) => {
        const since = readDate(request.query, "since");
        const tickets = db.prepare(`
            SELECT tickets.id, tickets.subject, tickets.requester, tickets.priority, tickets.status,
                ticket_assignments.agentId, agents.name AS agentName, tickets.openedOn
            FROM tickets
            LEFT JOIN ticket_assignments ON ticket_assignments.ticketId = tickets.id
            LEFT JOIN agents ON agents.id = ticket_assignments.agentId
            WHERE tickets.status != 'solved' OR tickets.solvedOn >= ?
            ORDER BY CASE tickets.priority
                WHEN 'urgent' THEN 0
                WHEN 'high' THEN 1
                WHEN 'normal' THEN 2
                WHEN 'low' THEN 3
            END, tickets.openedOn ASC, tickets.id ASC
        `).all(since);
        response.json(tickets.map((ticket) => ({
            id: ticket.id,
            subject: ticket.subject,
            requester: ticket.requester,
            priority: ticket.priority,
            status: ticket.status,
            agentId: ticket.agentId,
            agentName: ticket.agentName,
            stage: stageFor(ticket),
        })));
    });
}
