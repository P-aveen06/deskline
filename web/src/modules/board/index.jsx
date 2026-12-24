import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import Notice from "../../components/Notice.jsx";
import { todayText } from "../../today.js";
import BoardCard from "./BoardCard.jsx";

const columns = [
    { status: "new", title: "New" },
    { status: "working", title: "Working" },
    { status: "waiting", title: "Waiting" },
    { status: "solved", title: "Solved" },
];

function ticketsForColumn(tickets, status) {
    if (status === "new") return tickets.filter((ticket) => ticket.status === "open" && !ticket.agentName);
    if (status === "working") return tickets.filter((ticket) => ticket.status === "open" && ticket.agentName);
    if (status === "waiting") return tickets.filter((ticket) => ticket.status === "pending");
    return tickets.filter((ticket) => ticket.status === status);
}

function BoardPage() {
    const { data, error, loading, reload } = useLoad(async () => {
        const [tickets, agents] = await Promise.all([request("GET", "/tickets"), request("GET", "/agents")]);
        const assignedTickets = await Promise.all(tickets.map(async (ticket) => {
            const assignment = await request("GET", `/tickets/${ticket.id}/assignment`);
            return { ...ticket, agentName: assignment.agentName };
        }));
        return { tickets: assignedTickets, agents };
    }, []);
    const [actionError, setActionError] = useState(null);
    const tickets = data?.tickets ?? [];
    const agents = data?.agents ?? [];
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
            <Notice>{error?.message || actionError?.message}</Notice>
            <p>Solved this week {solvedThisWeek}</p>
            {loading ? <p>Loading board…</p> : (
                <div className="board">
                    {columns.map((column) => (
                        <section key={column.status}>
                            <h2>{column.title}</h2>
                            <ul className="ticket-list">
                                {ticketsForColumn(tickets, column.status).map((ticket) => (
                                    <BoardCard key={ticket.id} ticket={ticket} stage={column.status} agents={agents} onStatus={changeStatus} onAssign={assign} />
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
