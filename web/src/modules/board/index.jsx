import { useState } from "react";
import { useLocation } from "react-router";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import Notice from "../../components/Notice.jsx";
import { todayText } from "../../today.js";
import BoardCard from "./BoardCard.jsx";
import BoardLinks from "./BoardLinks.jsx";
import { columnsBy } from "./columns.js";

const ways = ["status", "person", "priority"];

function stageForTicket(ticket) {
    if (ticket.status === "pending") return "waiting";
    if (ticket.status === "solved") return "solved";
    return ticket.agentName ? "working" : "new";
}

function BoardPage() {
    const location = useLocation();
    const requestedWay = new URLSearchParams(location.search).get("by");
    const way = ways.includes(requestedWay) ? requestedWay : "status";
    const requestedWho = new URLSearchParams(location.search).get("who");
    const { data, error, loading, reload } = useLoad(async () => {
        const [tickets, agents] = await Promise.all([request("GET", "/tickets"), request("GET", "/agents")]);
        const assignedTickets = await Promise.all(tickets.map(async (ticket) => {
            const assignment = await request("GET", `/tickets/${ticket.id}/assignment`);
            return { ...ticket, agentName: assignment.agentName };
        }));
        return { tickets: assignedTickets, agents };
    }, []);
    const [actionError, setActionError] = useState(null);
    const allTickets = data?.tickets ?? [];
    const agents = data?.agents ?? [];
    const who = requestedWho === "nobody" || agents.some((agent) => String(agent.id) === requestedWho) ? requestedWho : "all";
    const selectedAgent = agents.find((agent) => String(agent.id) === who);
    let tickets = allTickets;
    if (who === "nobody") tickets = allTickets.filter((ticket) => !ticket.agentName);
    if (selectedAgent) tickets = allTickets.filter((ticket) => ticket.agentName === selectedAgent.name);
    const today = todayText();
    const day = new Date(`${today}T00:00:00`);
    const weekStart = new Date(day);
    weekStart.setDate(day.getDate() - ((day.getDay() + 6) % 7));
    const weekStartText = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, "0")}-${String(weekStart.getDate()).padStart(2, "0")}`;
    const solvedThisWeek = tickets.filter((ticket) => ticket.status === "solved" && ticket.solvedOn >= weekStartText && ticket.solvedOn <= today).length;

    async function changeStatus(ticket, status) {
        setActionError(null);
        try {
            await request("POST", `/tickets/${ticket.id}/status`, status === "solved" ? { status, date: todayText() } : { status });
            reload();
        } catch (failure) {
            setActionError(failure);
        }
    }

    async function assign(ticket, agentId) {
        setActionError(null);
        try {
            await request("PUT", `/tickets/${ticket.id}/assignment`, { agentId });
            reload();
        } catch (failure) {
            setActionError(failure);
        }
    }

    return (
        <section>
            <h1>Board</h1>
            <BoardLinks way={way} who={who} agents={agents} whoExplicit={requestedWho !== null} />
            <Notice>{error?.message || actionError?.message}</Notice>
            <p>Solved this week {solvedThisWeek}</p>
            {loading ? <p>Loading board…</p> : (
                <div className="board">
                    {columnsBy[way](tickets, agents).map((column) => (
                        <section key={column.name}>
                            <h2 title={`${column.title} ${column.tickets.length}`}>{column.title}</h2>
                            <ul className="ticket-list">
                                {column.tickets.map((ticket) => (
                                    <BoardCard key={ticket.id} ticket={ticket} stage={stageForTicket(ticket)} agents={agents} onStatus={changeStatus} onAssign={assign} />
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
            )}
        </section>
    );
}

export default {
    menu: { label: "Board", to: "/board", order: 15 },
    routes: [{ path: "/board", element: <BoardPage /> }],
};
