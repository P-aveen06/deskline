import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

const storageKey = "deskline.article-ids";

function savedIds() {
    try {
        return JSON.parse(localStorage.getItem(storageKey) || "[]");
    } catch {
        return [];
    }
}

function HelpPage() {
    const { data: articles = [], error, loading } = useLoad(() => request("GET", "/help"), []);
    const [results, setResults] = useState(null);
    const [actionError, setActionError] = useState(null);
    const [voted, setVoted] = useState([]);

    async function search(values) {
        setActionError(null);
        const matches = await request("GET", `/help?q=${encodeURIComponent(values.query)}`);
        setResults(matches);
    }

    async function vote(article, helpful) {
        setActionError(null);
        await request("POST", `/help/${article.id}/votes`, { helpful });
        setVoted((current) => [...new Set([...current, `${article.id}-${helpful}`])]);
    }

    const shown = results ?? articles;
    const columns = [
        { header: "Title", render: (article) => article.title },
        { header: "Body", render: (article) => article.body },
        { header: "Feedback", render: (article) => <>
            <ActionButton onClick={() => vote(article, true)} onError={setActionError}>{article.title} helped</ActionButton>{" "}
            <ActionButton onClick={() => vote(article, false)} onError={setActionError}>{article.title} didn't help</ActionButton>
            {voted.includes(`${article.id}-true`) || voted.includes(`${article.id}-false`) ? <p>Thanks for your answer</p> : null}
        </> },
    ];

    return <section>
        <h1>Help center</h1>
        <Notice>{error?.message || actionError?.message}</Notice>
        <Form initialValues={{ query: "" }} submitLabel="Search" onSubmit={search}>
            <Field label="Search help" name="query" />
        </Form>
        {loading ? <p>Loading help articles…</p> : <DataTable columns={columns} rows={shown} emptyText={results === null ? "No help articles yet" : "Nothing found"} />}
    </section>;
}

function ArticlesPage() {
    const [ids, setIds] = useState(savedIds);
    const [actionError, setActionError] = useState(null);
    const { data: articles = [], error, loading, reload } = useLoad(async () => {
        const published = await request("GET", "/articles");
        const known = ids.filter((id) => !published.some((article) => article.id === id));
        const restored = await Promise.all(known.map((id) => request("GET", `/articles/${id}`)));
        return [...published, ...restored].sort((a, b) => a.title.localeCompare(b.title));
    }, [ids]);

    async function saveArticle(values) {
        const article = await request("POST", "/articles", values);
        const nextIds = [...new Set([...ids, article.id])];
        localStorage.setItem(storageKey, JSON.stringify(nextIds));
        setIds(nextIds);
        setActionError(null);
    }

    async function changeStatus(article, status) {
        await request("PATCH", `/articles/${article.id}`, { status });
        setActionError(null);
        reload();
    }

    const columns = [
        { header: "Title", render: (article) => article.title },
        { header: "Status", render: (article) => article.status },
        { header: "Actions", render: (article) => article.status === "draft"
            ? <ActionButton onClick={() => changeStatus(article, "published")} onError={setActionError}>Publish {article.title}</ActionButton>
            : <ActionButton onClick={() => changeStatus(article, "draft")} onError={setActionError}>Unpublish {article.title}</ActionButton> },
    ];

    return <section>
        <h1>Articles</h1>
        <Notice>{error?.message || actionError?.message}</Notice>
        {loading ? <p>Loading articles…</p> : <DataTable columns={columns} rows={articles} emptyText="No articles yet" emptyHint="Write the answer to a question you hear often." />}
        <h2>Write an article</h2>
        <Form initialValues={{ title: "", body: "" }} submitLabel="Save article" onSubmit={saveArticle}>
            <Field label="Article title" name="title" />
            <Field label="Article body" name="body" multiline />
        </Form>
    </section>;
}

export default { menu: { label: "Articles", to: "/articles", order: 50 }, menuEntries: [{ label: "Help center", to: "/help", order: 55 }], routes: [{ path: "/articles", element: <ArticlesPage /> }, { path: "/help", element: <HelpPage /> }] };
export { ArticlesPage };
