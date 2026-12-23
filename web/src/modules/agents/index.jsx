import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

function AgentsPage() {
    const { data: agents = [], error, loading, reload } = useLoad(() => request("GET", "/agents"), []);

    async function createAgent(values) {
        await request("POST", "/agents", values);
        reload();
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
                <Field label="Agent name" name="name" />
                <Field label="Agent email" name="email" type="email" />
            </Form>
        </section>
    );
}

export default {
    menu: { label: "Agents", to: "/agents", order: 20 },
    routes: [{ path: "/agents", element: <AgentsPage /> }],
};
