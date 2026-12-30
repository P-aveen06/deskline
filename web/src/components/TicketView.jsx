import { Link } from "react-router";
import { useState } from "react";
import { request } from "../api.js";
import { useLoad } from "../hooks/use-load.js";
import ActionButton from "./ActionButton.jsx";
import Field from "./Field.jsx";
import Form from "./Form.jsx";
import Notice from "./Notice.jsx";
import TicketChoices from "./TicketChoices.jsx";
import ReplyForm from "./ReplyForm.jsx";
import TicketHistory from "./TicketHistory.jsx";
import { statusNames } from "../status-names.js";
import { todayText } from "../today.js";

function messageKind(message, requester) {
    if (message.kind !== "reply") return message.kind;
    return message.author === requester ? "requester" : "agent";
}

function messageLabel(kind, author, requester) {
    if (kind === "agent") return "Our answer";
    if (kind === "note") return "Internal note";
    return author || requester;
}

export default function TicketView({ id, titleTag: Title = "h1", onChange }) {
    const { data, error, loading, reload } = useLoad(() => request("GET", `/tickets/${id}/details`), [id]);
    const [actionError, setActionError] = useState(null);
    const [success, setSuccess] = useState(null);

    function choicesSaved(message) {
        setSuccess(message);
        setActionError(null);
        reload();
        onChange?.();
    }

    async function changeStatus(status, date) {
        setActionError(null);
        await request("POST", `/tickets/${id}/status`, status === "solved" ? { status, date } : { status });
        reload();
        onChange?.();
    }

    if (loading) return <p>Loading ticket…</p>;
    if (!data) return <Notice>{error?.message}</Notice>;

    const { ticket, agent, answerBy, tags, conversation, history, otherTickets } = data;
    const messages = [
        { id: "description", kind: "requester", author: ticket.requester, text: ticket.description || "No description", date: ticket.openedOn },
        ...conversation.map((message) => ({ ...message, kind: messageKind(message, ticket.requester) })),
    ];
    return (
        <div className="ticket-view">
            <p className="ticket-number">#{ticket.id}</p>
            <Title>{ticket.subject}</Title>
            <p className="marks"><span className="priority" data-priority={ticket.priority}>{ticket.priority}</span>{tags.map((tag) => <span className="badge" key={tag}>{tag}</span>)}</p>
            <Notice>{error?.message ?? actionError?.message ?? success}</Notice>
            <div className="ticket-columns">
                <div className="messages">
                    <div className="conversation">
                        {messages.map((message, index) => (
                            <article className="message" data-kind={message.kind} key={message.id}>
                                <header><strong>{messageLabel(message.kind, message.author, ticket.requester)}</strong>{index === 0 ? <span>{message.date}</span> : null}</header>
                                <p>{message.text}</p>
                            </article>
                        ))}
                    </div>
                    <TicketHistory history={history} />
                </div>
                <aside className="ticket-side">
                    <h2>Details</h2>
                    <dl>
                        <dt>Status</dt><dd>{statusNames[ticket.status]}</dd>
                                                <dt>Opened</dt><dd>{ticket.openedOn}</dd>
                        <dt>Answer by</dt><dd>{answerBy ? `${answerBy.dueOn}, ${answerBy.dueAt}` : "—"}</dd>
                        {ticket.status === "solved" ? <><dt>Solved</dt><dd>{ticket.solvedOn}</dd></> : null}
                    </dl>
                    <div key={ticket.status}>
                        {ticket.status === "open" ? <ActionButton onClick={() => changeStatus("pending")} onError={setActionError}>Mark as pending</ActionButton> : null}
                        {ticket.status !== "solved" ? <Form initialValues={{ date: todayText() }} submitLabel="Mark as solved" onSubmit={({ date }) => changeStatus("solved", date)}><Field label="Date solved" name="date" type="date" /></Form> : null}
                        {ticket.status !== "open" ? <ActionButton onClick={() => changeStatus("open")} onError={setActionError}>Open again</ActionButton> : null}
                    </div>
                    <TicketChoices ticket={ticket} agent={agent} onSaved={choicesSaved} onError={setActionError} />
                    <h2>More from {ticket.requester}</h2>
                    {otherTickets.length ? <ul>{otherTickets.map((other) => <li key={other.id}><Link to={`/tickets/${other.id}`}>{other.subject}</Link> — {statusNames[other.status]}</li>)}</ul> : <p>No other tickets</p>}
                </aside>
            </div>
            <ReplyForm id={id} status={ticket.status} onSent={reload} />
        </div>
    );
}
