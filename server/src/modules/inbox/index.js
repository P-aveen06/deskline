import { answerBy } from "../targets/index.js";
import { readChoice, readDate } from "../../shared/validation.js";

const views = ["unsolved", "nobody", "urgent", "pending", "due"];
const priorityOrder = { urgent: 0, high: 1, normal: 2, low: 3 };

export function routes(api, db) {
    api.get("/inbox", (request, response) => {
        const view = readChoice(request.query, "view", views);
        const date = readDate(request.query, "date");
        const tickets = db.prepare(`
            SELECT tickets.id, tickets.subject, tickets.requester, tickets.openedOn,
                tickets.priority, tickets.description, tickets.status,
                agents.name AS agentName, ticket_assignments.agentId,
                (SELECT replies.text FROM replies WHERE replies.ticketId = tickets.id ORDER BY replies.id DESC LIMIT 1) AS latestText
            FROM tickets
            LEFT JOIN ticket_assignments ON ticket_assignments.ticketId = tickets.id
            LEFT JOIN agents ON agents.id = ticket_assignments.agentId
            WHERE tickets.status != 'solved'
        `).all().map((row) => {
            const answer = answerBy(db, row);
            return {
                id: row.id,
                subject: row.subject,
                requester: row.requester,
                openedOn: row.openedOn,
                priority: row.priority,
                status: row.status,
                agentName: row.agentName,
                lastText: row.latestText ?? row.description ?? "",
                answerBy: answer,
                assigned: row.agentId !== null,
            };
        });
        const matches = {
            unsolved: () => true,
            nobody: (ticket) => !ticket.assigned,
            urgent: (ticket) => ticket.priority === "urgent" || ticket.priority === "high",
            pending: (ticket) => ticket.status === "pending",
            due: (ticket) => ticket.status === "open" && ticket.answerBy.dueOn <= date,
        };
        const counts = Object.fromEntries(views.map((name) => [name, tickets.filter(matches[name]).length]));
        const selected = tickets.filter(matches[view]).sort((left, right) =>
            priorityOrder[left.priority] - priorityOrder[right.priority]
            || left.openedOn.localeCompare(right.openedOn)
            || left.id - right.id);
        response.json({
            view,
            counts,
            tickets: selected.map(({ assigned: _assigned, ...ticket }) => ticket),
        });
    });
}
