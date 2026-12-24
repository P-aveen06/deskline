import { useState } from "react";
import { request } from "../api.js";
import ActionButton from "./ActionButton.jsx";
import ChoiceField from "./ChoiceField.jsx";
import Field from "./Field.jsx";
import Notice from "./Notice.jsx";
import { todayText } from "../today.js";

const kinds = [
    { value: "agent", label: "Our answer" },
    { value: "requester", label: "Their answer" },
    { value: "note", label: "Internal note" },
];

export default function ReplyForm({ id, status, onSent }) {
    const [kind, setKind] = useState("agent");
    const [text, setText] = useState("");
    const [error, setError] = useState(null);

    async function send(solve = false) {
        setError(null);
        try {
            if (!text.trim()) throw new Error("text is required");
            if (kind === "note") await request("POST", `/tickets/${id}/notes`, { text });
            else await request("POST", `/tickets/${id}/replies`, { author: kind, text });
            if (solve) await request("POST", `/tickets/${id}/status`, { status: "solved", date: todayText() });
            setText("");
            onSent();
        } catch (failure) {
            setError(failure);
        }
    }

    return <section className="reply" aria-label="Write">
        <ChoiceField label="What to write" name="reply-kind" choices={kinds} value={kind} onChange={setKind} />
        <Field label="Message" name="message" value={text} onChange={setText} multiline />
        <Notice>{error?.message}</Notice>
        <div className="form-actions">
            <ActionButton variant="primary" onClick={() => send()}>{kind === "agent" ? "Send" : "Save"}</ActionButton>
            {kind === "agent" && status !== "solved" ? <ActionButton onClick={() => send(true)}>Send and solve</ActionButton> : null}
        </div>
    </section>;
}
