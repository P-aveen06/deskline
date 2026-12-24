const statuses = [
    { name: "new", title: "New" },
    { name: "working", title: "Working" },
    { name: "waiting", title: "Waiting" },
    { name: "solved", title: "Solved" },
];

const priorities = ["urgent", "high", "normal", "low"].map((name) => ({
    name,
    title: name[0].toUpperCase() + name.slice(1),
}));

export const columnsBy = {
    status(tickets) {
        return statuses.map((column) => ({
            ...column,
            tickets: tickets.filter((ticket) => {
                if (column.name === "new") return ticket.status === "open" && !ticket.agentName;
                if (column.name === "working") return ticket.status === "open" && Boolean(ticket.agentName);
                if (column.name === "waiting") return ticket.status === "pending";
                return ticket.status === "solved";
            }),
        }));
    },
    person(tickets, agents) {
        const activeTickets = tickets.filter((ticket) => ticket.status !== "solved");
        return [
            { name: "nobody", title: "Nobody yet", tickets: activeTickets.filter((ticket) => !ticket.agentName) },
            ...agents.map((agent) => ({
                name: String(agent.id),
                title: agent.name,
                tickets: activeTickets.filter((ticket) => ticket.agentName === agent.name),
            })),
        ];
    },
    priority(tickets) {
        const activeTickets = tickets.filter((ticket) => ticket.status !== "solved");
        return priorities.map((column) => ({
            ...column,
            tickets: activeTickets.filter((ticket) => ticket.priority === column.name),
        }));
    },
};
