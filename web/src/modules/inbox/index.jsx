import { useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import Notice from "../../components/Notice.jsx";
import { todayText } from "../../today.js";
import TicketList from "./TicketList.jsx";
import TicketView from "../../components/TicketView.jsx";
import ReadingLinks from "./ReadingLinks.jsx";

const views = [
    { value: "unsolved", label: "Not solved" },
    { value: "nobody", label: "Nobody has it" },
    { value: "urgent", label: "Urgent and high" },
    { value: "pending", label: "Waiting for a reply" },
    { value: "due", label: "Due today" },
];

function InboxPage() {
    const [searchParams] = useSearchParams();
    const { id: selectedId } = useParams();
    const view = searchParams.get("view") || "unsolved";
    const today = todayText();
    const { data, error, loading, reload } = useLoad(() => {
        const query = new URLSearchParams({ view, date: today });
        return request("GET", `/inbox?${query}`);
    }, [view, today]);

    useEffect(() => {
        const timer = setInterval(reload, 1000);
        return () => clearInterval(timer);
    }, [reload]);

    return <section>
        <h1>Inbox</h1>
        <Notice>{error?.message}</Notice>
        <div className="inbox" data-reading={selectedId ? "yes" : "no"}>
            <nav className="views" aria-label="Views">
                {views.map(({ value, label }) => <Link key={value} className="view-link" to={`/inbox?view=${value}`} aria-current={view === value ? "true" : undefined}>
                    {label}<span>{data?.counts?.[value] ?? 0}</span>
                </Link>)}
            </nav>
            {loading ? <p>Loading tickets…</p> : <><TicketList tickets={data?.tickets ?? []} today={today} view={view} selectedId={selectedId} />{selectedId ? <div><p className="back"><Link to={`/inbox?view=${view}`}>Back to the list</Link></p><ReadingLinks tickets={data?.tickets ?? []} currentId={selectedId} view={view} /><TicketView key={selectedId} id={selectedId} titleTag="h2" onChange={reload} /></div> : null}</>}
        </div>
    </section>;
}

export default {
    menu: { label: "Inbox", to: "/inbox", order: 5 },
    routes: [{ path: "/inbox", element: <InboxPage /> }, { path: "/inbox/:id", element: <InboxPage /> }],
};
