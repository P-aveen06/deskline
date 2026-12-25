import { useState } from "react";
import { Link, useParams } from "react-router";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

function SavedReplyDetailPage() {
    const { id } = useParams();
    const { data: replies = [], error, loading } = useLoad(() => request("GET", "/saved-replies"), []);
    const reply = replies.find((item) => String(item.id) === id);
    const [result, setResult] = useState(null);

    async function fillReply(values) {
        if (!values.name) {
            setResult({ text: reply.text, missing: ["name"] });
            return;
        }
        const filled = await request("POST", `/saved-replies/${id}/fill`, { values: { name: values.name } });
        setResult(filled);
    }

    let content;
    if (loading) {
        content = <p>Loading saved reply…</p>;
    } else if (reply) {
        content = <>
            <h1>{reply.title}</h1>
            <Form initialValues={{ name: "" }} submitLabel="Fill in reply" onSubmit={fillReply}>
                <Field label="Name" name="name" />
            </Form>
            <Notice>{error?.message}</Notice>
            {result ? <><p>{result.text}</p>{result.missing.length ? <p>Still missing: name</p> : null}</> : null}
        </>;
    } else {
        content = error ? <Notice>{error.message}</Notice> : <p>Saved reply not found</p>;
    }

    return <section>{content}</section>;
}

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
        { header: "Title", render: (reply) => <Link to={`/saved-replies/${reply.id}`}>{reply.title}</Link> },
        { header: "Reply text", render: (reply) => reply.text },
        { header: "Actions", render: (reply) => <ActionButton onClick={() => deleteReply(reply)} onError={setActionError}>Delete {reply.title}</ActionButton> },
    ];

    return (
        <section>
            <h1>Saved replies</h1>
            <Notice>{error?.message || actionError?.message}</Notice>
            {loading ? <p>Loading saved replies…</p> : <DataTable columns={columns} rows={replies} emptyText="No saved replies yet" emptyHint="Save a text that you send again and again." />}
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
    routes: [
        { path: "/saved-replies", element: <SavedRepliesPage /> },
        { path: "/saved-replies/:id", element: <SavedReplyDetailPage /> },
    ],
};

export { SavedRepliesPage };
