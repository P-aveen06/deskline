import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Notice from "../../components/Notice.jsx";

function AssignmentsPage() {
    const { data = { agents: [], unassigned: [] }, error, loading, reload } = useLoad(() => request("GET", "/workload"), []);
    const [agentName, setAgentName] = useState("");
    const [actionError, setActionError] = useState(null);

    async function assign(ticket) {
        const agent = data.agents.find((candidate) => candidate.name === agentName);
        if (!agent) {
            setActionError(new Error("No agent with that name"));
            return;
        }
        setActionError(null);
        try {
            await request("PUT", `/tickets/${ticket.id}/assignment`, { agentId: agent.agentId });
            setAgentName("");
            reload();
        } catch (failure) {
            setActionError(failure);
        }
    }

    const ticketColumns = [
        { header: "Subject", render: (ticket) => ticket.subject },
        { header: "Actions", render: (ticket) => <ActionButton onClick={() => assign(ticket)} onError={setActionError}>Assign {ticket.subject}</ActionButton> },
    ];
    const agentColumns = [
        { header: "Agent", render: (agent) => agent.name },
        { header: "Open workload", render: (agent) => `${agent.openCount} open` },
    ];

    return (
        <section>
            <h1>Assignments</h1>
            <Notice>{error?.message || actionError?.message}</Notice>
            <h2>Nobody has these</h2>
            {loading ? <p>Loading assignments…</p> : <DataTable columns={ticketColumns} rows={data.unassigned} emptyText="Every ticket has somebody" />}
            <Field label="Agent" name="agent" value={agentName} onChange={setAgentName} suggestions={data.agents.map((agent) => agent.name)} />
            <h2>Work per agent</h2>
            {loading ? <p>Loading workload…</p> : <DataTable columns={agentColumns} rows={data.agents} emptyText="No agents yet" />}
        </section>
    );
}

export default {
    menu: { label: "Assignments", to: "/assignments", order: 25 },
    routes: [{ path: "/assignments", element: <AssignmentsPage /> }],
};
