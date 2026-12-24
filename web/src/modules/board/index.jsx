import { Link } from "react-router";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import Notice from "../../components/Notice.jsx";
import { mondayText } from "../../today.js";

const columns = [
    ["new", "New"],
    ["working", "Working on it"],
    ["waiting", "Waiting for a reply"],
    ["solved", "Solved this week"],
];

function BoardColumn({ stage, title, tickets }) {
    return <section className="board-column" data-stage={stage}>
        <h2>{title} <span>{tickets.length}</span></h2>
        <ul>{tickets.map((ticket) => <li className="board-card" data-priority={ticket.priority} key={ticket.id}>
            <p className="card-line"><span className="ticket-number">#{ticket.id}</span><span className="priority" data-priority={ticket.priority}>{ticket.priority}</span></p>
            <Link className="ticket-link" to={`/tickets/${ticket.id}`}>{ticket.subject}</Link>
            <p className="card-line"><span>{ticket.requester}</span><span>{ticket.agentName ?? "Nobody yet"}</span></p>
        </li>)}</ul>
    </section>;
}

function BoardPage() {
    const since = mondayText();
    const { data = [], error, loading } = useLoad(() => request("GET", `/board?since=${since}`), [since]);
    return <section>
        <h1>Board</h1>
        <Notice>{error?.message}</Notice>
        {loading ? <p>Loading board…</p> : <div className="board">{columns.map(([stage, title]) => <BoardColumn key={stage} stage={stage} title={title} tickets={data.filter((ticket) => ticket.stage === stage)} />)}</div>}
    </section>;
}

export default {
    menu: { label: "Board", to: "/board", order: 6 },
    routes: [{ path: "/board", element: <BoardPage /> }],
};
