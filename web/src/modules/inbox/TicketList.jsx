import { Link } from "react-router";

function dueText(ticket, today) {
    if (!ticket.answerBy) return null;
    if (ticket.status === "pending") return "waiting";
    if (ticket.answerBy.dueOn === today) return `today, ${ticket.answerBy.dueAt}`;
    if (ticket.answerBy.dueOn < today) return "late";
    return `by ${ticket.answerBy.dueOn}`;
}

export default function TicketList({ tickets, today, view, openId }) {
    if (tickets.length === 0) return <p className="empty">Nothing here. Well done.</p>;

    return <ul className="ticket-list">
        {tickets.map((ticket) => {
            const due = dueText(ticket, today);
            return <li key={ticket.id}>
                <p><span className="ticket-number">#{ticket.id}</span>{due ? <span data-answer={due}>{due}</span> : null}</p>
                <Link className="ticket-link" to={`/inbox/${ticket.id}?view=${view}`} aria-current={String(ticket.id) === String(openId) ? "true" : undefined}>{ticket.subject}</Link>
                <p>{ticket.lastText}</p>
                <p><span className="priority" data-priority={ticket.priority}>{ticket.priority}</span><span>{ticket.requester}</span><span>{ticket.agentName ?? "Nobody yet"}</span></p>
            </li>;
        })}
    </ul>;
}
