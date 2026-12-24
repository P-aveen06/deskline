import { Link } from "react-router";

export default function ReadingLinks({ tickets, currentId, view }) {
    const index = tickets.findIndex((ticket) => String(ticket.id) === currentId);
    const firstId = tickets[0] ? String(tickets[0].id) : null;
    let nextId = null;
    if (index >= 0 && index < tickets.length - 1) nextId = String(tickets[index + 1].id);
    else if (index < 0) nextId = firstId;
    const linkTo = (id) => `/inbox?view=${view}&ticket=${id}`;

    return <nav className="link-row" aria-label="Tickets in this view">
        <Link className="back" to={`/inbox?view=${view}`}>Back to the list</Link>
        {index > 0 ? <Link to={linkTo(tickets[index - 1].id)}>Previous ticket</Link> : null}
        {nextId !== null ? <Link to={linkTo(nextId)}>Next ticket</Link> : null}
        {index >= 0 ? <span>{index + 1} of {tickets.length}</span> : null}
    </nav>;
}
