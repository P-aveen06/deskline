import { useState } from "react";
import { Link } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import Form from "../../components/Form.jsx";
import Field from "../../components/Field.jsx";
import Notice from "../../components/Notice.jsx";

const statuses = [
    { value: "any", label: "Any status" },
    { value: "open", label: "Open" },
    { value: "pending", label: "Pending" },
    { value: "solved", label: "Solved" },
];

function searchPath(criteria, page) {
    const query = new URLSearchParams({ page: String(page) });
    if (criteria.words) query.set("q", criteria.words);
    if (criteria.status !== "any") query.set("status", criteria.status);
    return `/ticket-search?${query}`;
}

function SearchPage() {
    const [results, setResults] = useState(null);
    const [criteria, setCriteria] = useState({ words: "", status: "any" });
    const [pageError, setPageError] = useState(null);

    async function search(values) {
        setPageError(null);
        const nextCriteria = { words: values.words, status: values.status };
        const response = await request("GET", searchPath(nextCriteria, 1));
        setCriteria(nextCriteria);
        setResults(response);
    }

    async function changePage(page) {
        setPageError(null);
        try {
            const response = await request("GET", searchPath(criteria, page));
            setResults(response);
        } catch (error) {
            setPageError(error);
        }
    }

    const columns = [
        { header: "Subject", render: (ticket) => <Link to={`/tickets/${ticket.id}`}>{ticket.subject}</Link> },
    ];

    return (
        <section>
            <h1>Search</h1>
            <Form initialValues={{ words: "", status: "any" }} submitLabel="Find tickets" onSubmit={search}>
                <Field label="Words to find" name="words" />
                <ChoiceField label="Status" name="status" choices={statuses} />
            </Form>
            <Notice>{pageError?.message}</Notice>
            {results ? (
                <>
                    <p>{results.total} {results.total === 1 ? "ticket found" : "tickets found"}</p>
                    <DataTable columns={columns} rows={results.tickets} emptyText="No tickets found" />
                    <p>Page {results.page} of {results.pageCount}</p>
                    <ActionButton disabled={results.page <= 1} onClick={() => changePage(results.page - 1)} onError={setPageError}>Previous page</ActionButton>
                    <ActionButton disabled={results.page >= results.pageCount} onClick={() => changePage(results.page + 1)} onError={setPageError}>Next page</ActionButton>
                </>
            ) : null}
        </section>
    );
}

export default { menu: { label: "Search", to: "/search", order: 12 }, routes: [{ path: "/search", element: <SearchPage /> }] };
