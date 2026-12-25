import { useState } from "react";
import { Link } from "react-router";
import ActionButton from "../../components/ActionButton.jsx";

function BoardCard({ ticket, stage, agents, onStatus, onAssign }) {
    const [showAgents, setShowAgents] = useState(false);
    const actions = {
        new: [
            ["Give to", () => setShowAgents((open) => !open)],
            ["Solve", () => onStatus(ticket, "solved")],
        ],
        working: [
            ["Pause", () => onStatus(ticket, "pending")],
            ["Solve", () => onStatus(ticket, "solved")],
        ],
        waiting: [
            ["Work on", () => onStatus(ticket, "open")],
            ["Solve", () => onStatus(ticket, "solved")],
        ],
        solved: [["Open again", () => onStatus(ticket, "open")]],
    };
    const button = (label, handler) => (
        <ActionButton key={label} onClick={handler}>
            {label} <span className="visually-hidden">{ticket.subject}</span>
        </ActionButton>
    );

    return (
        <li>
            <Link to={`/tickets/${ticket.id}`}>{ticket.subject}</Link>
            <div>{ticket.requester} · {ticket.status}{ticket.agentName ? ` · ${ticket.agentName}` : ""}</div>
            <div className="card-actions">
                {(actions[stage] ?? []).map(([label, handler]) => button(label, handler))}
                {showAgents ? (
                    <fieldset className="card-actions">
                        <legend>Who takes it?</legend>
                        {agents.length ? agents.map((agent) => button(agent.name, () => onAssign(ticket, agent.id))) : <Link to="/teams">Add the first person</Link>}
                    </fieldset>
                ) : null}
            </div>
        </li>
    );
}

export default BoardCard;
