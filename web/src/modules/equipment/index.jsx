import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import { useLoad } from "../../hooks/use-load.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

const kinds = ["Laptop", "Phone", "Monitor", "Other"];

function EquipmentPage() {
    const { data: equipment = [], error, loading, reload } = useLoad(() => request("GET", "/equipment"), []);

    async function createEquipment(values) {
        await request("POST", "/equipment", { tag: values.tag, kind: values.kind.toLocaleLowerCase(), model: values.model });
        reload();
    }

    const columns = [
        { header: "Tag", render: (item) => <Link to={`/equipment/${item.id}`}>{item.tag}</Link> },
        { header: "Kind", render: (item) => item.kind },
        { header: "Model", render: (item) => item.model },
        { header: "Holder", render: (item) => item.holder || "In the cupboard" },
    ];

    return (
        <section>
            <h1>Equipment</h1>
            <Notice>{error?.message}</Notice>
            {loading ? <p>Loading equipment…</p> : <DataTable columns={columns} rows={equipment} emptyText="No equipment yet" />}
            <h2>Add equipment</h2>
            <Form initialValues={{ tag: "", kind: "Laptop", model: "" }} submitLabel="Add item" onSubmit={createEquipment}>
                <Field label="Tag" name="tag" />
                <ChoiceField label="Kind" name="kind" choices={kinds.map((kind) => ({ value: kind, label: kind }))} />
                <Field label="Model" name="model" />
            </Form>
        </section>
    );
}

function EquipmentDetailPage() {
    const { id } = useParams();
    const { data: item, error: itemError, loading: itemLoading, reload: reloadItem } = useLoad(() => request("GET", `/equipment/${id}`), [id]);
    const { data: history = [], error: historyError, loading: historyLoading, reload: reloadHistory } = useLoad(() => request("GET", `/equipment/${id}/history`), [id]);

    async function handOut(values) {
        if (!values.person.trim()) throw new Error("person is required");
        await request("POST", `/equipment/${id}/hand-out`, { person: values.person, date: values.date });
        reloadItem();
        reloadHistory();
    }

    async function takeBack(values) {
        await request("POST", `/equipment/${id}/take-back`, { date: values.date });
        reloadItem();
        reloadHistory();
    }

    const sortedHistory = [...history].sort((a, b) => new Date(`${b.fromDate}T00:00:00`) - new Date(`${a.fromDate}T00:00:00`));
    const columns = [
        { header: "History", render: (entry) => `${entry.person}, ${entry.fromDate} to ${entry.toDate ?? ""}` },
    ];
    let itemContent;
    if (itemLoading) itemContent = <p>Loading equipment…</p>;
    else if (item) itemContent = <>
        <h1>{item.tag}</h1>
        <p>{item.holder ? `With ${item.holder}` : "In the cupboard"}</p>
        <Notice>{itemError?.message}</Notice>
        {item.holder ? (
            <Form key={`back-${id}`} initialValues={{ date: "" }} submitLabel="Take back" onSubmit={takeBack} resetOnSubmit={false}>
                <Field label="Date" name="date" type="date" />
            </Form>
        ) : (
            <Form key={`out-${id}`} initialValues={{ person: "", date: "" }} submitLabel="Hand out" onSubmit={handOut} resetOnSubmit={false}>
                <Field label="Person" name="person" />
                <Field label="Date" name="date" type="date" />
            </Form>
        )}
    </>;
    else itemContent = <Notice>{itemError?.message}</Notice>;

    return (
        <section>
            {itemContent}
            <h2>History</h2>
            <Notice>{historyError?.message}</Notice>
            {historyLoading ? <p>Loading history…</p> : <DataTable columns={columns} rows={sortedHistory} emptyText="Nobody had this yet" />}
        </section>
    );
}

export default {
    menu: { label: "Equipment", to: "/equipment", order: 90 },
    routes: [
        { path: "/equipment", element: <EquipmentPage /> },
        { path: "/equipment/:id", element: <EquipmentDetailPage /> },
    ],
};
