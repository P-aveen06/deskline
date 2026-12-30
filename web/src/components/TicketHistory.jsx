import { statusNames } from "../status-names.js";

function changeSentence(change) {
    switch (change.kind) {
        case "opened": return `${change.to} opened this ticket`;
        case "status": return `Status changed from ${statusNames[change.from]} to ${statusNames[change.to]}`;
        case "priority": return `Priority changed from ${change.from} to ${change.to}`;
        case "subject": return `Subject changed, it was "${change.from}"`;
        case "requester": return `Requester changed from ${change.from} to ${change.to}`;
        case "description": return "Description changed";
        case "tags": return change.to ? `Tags changed to ${change.to}` : "Tags removed";
        case "agent":
            if (!change.from) return `Assigned to ${change.to}`;
            if (!change.to) return `${change.from} no longer has this ticket`;
            return `Handed from ${change.from} to ${change.to}`;
        default: return "";
    }
}

export default function TicketHistory({ history = [] }) {
    if (!history.length) return null;
    return (
        <section className="history">
            <h2>What happened</h2>
            <ol>{history.map((change) => <li key={change.id}>{changeSentence(change)}</li>)}</ol>
        </section>
    );
}
