import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

function SavedRepliesPage() {
    const { data: replies = [], error, loading, reload } = useLoad(() => request("GET", "/saved-replies"), []);
    const [actionError, setActionError] = useState(null);

    async function saveReply(values) {
        await request("POST", "/saved-replies", values);
        setActionError(null);
        reload();
    }

    async function deleteReply(reply) {
        await request("DELETE", `/saved-replies/${reply.id}`);
        setActionError(null);
        reload();
    }

    const columns = [
        { header: "Title", render: (reply) => reply.title },
        { header: "Reply text", render: (reply) => reply.text },
        { header: "Actions", render: (reply) => <ActionButton onClick={() => deleteReply(reply)} onError={setActionError}>Delete {reply.title}</ActionButton> },
    ];

    return (
        <section>
            <h1>Saved replies</h1>
            <Notice>{error?.message || actionError?.message}</Notice>
            {loading ? <p>Loading saved replies…</p> : <DataTable columns={columns} rows={replies} emptyText="No saved replies yet" />}
            <h2>Save a reply</h2>
            <Form initialValues={{ title: "", text: "" }} submitLabel="Save reply" onSubmit={saveReply}>
                <Field label="Title" name="title" />
                <Field label="Reply text" name="text" multiline />
            </Form>
        </section>
    );
}

export default {
    menu: { label: "Saved replies", to: "/saved-replies", order: 40 },
    routes: [{ path: "/saved-replies", element: <SavedRepliesPage /> }],
};

export { SavedRepliesPage };
