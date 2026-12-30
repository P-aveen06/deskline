import { Link } from "react-router";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import Notice from "../../components/Notice.jsx";
import { mondayText } from "../../today.js";

const stages = [
    { stage: "new", title: "New" },
    { stage: "working", title: "Working on it" },
    { stage: "waiting", title: "Waiting for a reply" },
    { stage: "solved", title: "Solved this week" },
];

function Column({ stage, title, tickets }) {
    return (
        <section className="board-column" data-stage={stage}>
            <h2>{title} <span>{tickets.length}</span></h2>
            <ul>
                {tickets.map((ticket) => (
                    <li className="board-card" data-priority={ticket.priority} key={ticket.id}>
                        <p className="card-line"><span>#{ticket.id}</span><span>{ticket.priority}</span></p>
                        <Link className="ticket-link" to={`/tickets/${ticket.id}`}>{ticket.subject}</Link>
                        <p className="card-line"><span>{ticket.requester}</span><span>{ticket.agentName || "Nobody yet"}</span></p>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function BoardPage() {
    const { data: tickets = [], error } = useLoad(() => request("GET", `/board?since=${mondayText()}`), []);
    return (
        <section>
            <h1>Board</h1>
            <Notice>{error?.message}</Notice>
            <div className="board">
                {stages.map(({ stage, title }) => (
                    <Column key={stage} stage={stage} title={title} tickets={tickets.filter((ticket) => ticket.stage === stage)} />
                ))}
            </div>
        </section>
    );
}

export default {
    menu: { label: "Board", to: "/board", order: 6 },
    routes: [{ path: "/board", element: <BoardPage /> }],
};
