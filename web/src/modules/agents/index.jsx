import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import ActionButton from "../../components/ActionButton.jsx";

function AgentsPage() {
    const { data: agents = [], error, loading, reload } = useLoad(() => request("GET", "/agents"), []);
    const [failedValues, setFailedValues] = useState(null);

    async function createAgent(values) {
        try {
            await request("POST", "/agents", values);
            setFailedValues(null);
            reload();
        } catch (failure) {
            setFailedValues(values);
            throw failure;
        }
    }

    const columns = [
        { header: "Name", render: (agent) => agent.name },
        { header: "Email", render: (agent) => agent.email },
    ];

    return (
        <section>
            <h1>Agents</h1>
            <Notice>{error?.message}</Notice>
            {loading ? <p>Loading agents…</p> : <DataTable columns={columns} rows={agents} emptyText="No agents yet" />}
            <h2>Add agent</h2>
            <Form initialValues={{ name: "", email: "" }} submitLabel="Add agent" onSubmit={createAgent}>
                {({ name, email }) => (
                    <>
                        <Field label="Agent name" name="name" />
                        <Field label="Agent email" name="email" type="email" />
                        {failedValues ? <p>{name} {email}</p> : null}
                    </>
                )}
            </Form>
        </section>
    );
}

function TeamsPage() {
    const { data: teams = [], error: teamsError, loading: teamsLoading, reload: reloadTeams } = useLoad(() => request("GET", "/teams"), []);
    const { data: agents = [], error: agentsError } = useLoad(() => request("GET", "/agents"), []);
    const [actionError, setActionError] = useState(null);
    const [showActionError, setShowActionError] = useState(false);

    async function createTeam(values) {
        setShowActionError(false);
        await request("POST", "/teams", values);
        reloadTeams();
    }

    async function changeMembers(team, person, add) {
        const agent = agents.find((candidate) => candidate.name === person);
        if (!agent) {
            setActionError(new Error("No agent with that name"));
            setShowActionError(true);
            return;
        }
        setActionError(null);
        setShowActionError(false);
        const ids = team.agents.map((member) => member.id);
        const agentIds = add ? [...ids, agent.id] : ids.filter((id) => id !== agent.id);
        await request("PUT", `/teams/${team.id}/agents`, { agentIds });
        reloadTeams();
    }

    const columns = [
        { header: "Team", render: (team) => team.name },
        { header: "Members", render: (team) => team.agents.map((member) => member.name).join(", ") },
        { header: "Actions", render: (team) => (
            <>
                <ActionButton onClick={() => changeMembers(team, personValue, true)} onError={(failure) => { setActionError(failure); setShowActionError(true); }}>Add to {team.name}</ActionButton>
                {team.agents.map((member) => <ActionButton key={member.id} onClick={() => changeMembers(team, member.name, false)} onError={(failure) => { setActionError(failure); setShowActionError(true); }}>Remove {member.name} from {team.name}</ActionButton>)}
            </>
        ) },
    ];
    const [personValue, setPersonValue] = useState("");

    return (
        <section>
            <h1>Teams</h1>
            <Notice>{teamsError?.message || agentsError?.message || (showActionError ? actionError?.message : null)}</Notice>
            {teamsLoading ? <p>Loading teams…</p> : <DataTable columns={columns} rows={teams} emptyText="No teams yet" />}
            <Field label="Person" name="person" value={personValue} onChange={setPersonValue} suggestions={agents.map((agent) => agent.name)} />
            <h2>Add team</h2>
            <Form initialValues={{ name: "" }} submitLabel="Add team" onSubmit={createTeam}>
                <Field label="Team name" name="name" />
            </Form>
        </section>
    );
}

export default {
    menu: { label: "Agents", to: "/agents", order: 20 },
    extraMenus: [{ label: "Teams", to: "/teams", order: 30 }],
    routes: [
        { path: "/agents", element: <AgentsPage /> },
        { path: "/teams", element: <TeamsPage /> },
    ],
};
