import { useEffect, useState } from "react";
import { request } from "../api.js";
import ChoiceField from "./ChoiceField.jsx";

export default function TicketChoices({ ticket, agent, onSaved, onError }) {
    const [agents, setAgents] = useState([]);
    const [priority, setPriority] = useState(ticket.priority);
    const [agentId, setAgentId] = useState(agent ? String(agent.id) : "");

    useEffect(() => {
        let active = true;
        request("GET", "/agents").then((result) => {
            if (active) setAgents(result);
        }).catch(onError);
        return () => { active = false; };
    }, [onError]);

    async function changePriority(value) {
        try {
            await request("PATCH", `/tickets/${ticket.id}`, { priority: value });
            setPriority(value);
            onSaved(`Priority changed from ${ticket.priority} to ${value}`);
        } catch (error) {
            onError(error);
        }
    }

    async function changeAgent(value) {
        const previousAgent = agents.find((candidate) => String(candidate.id) === agentId) ?? agent;
        try {
            if (!value) {
                await request("DELETE", `/tickets/${ticket.id}/assignment`);
                setAgentId("");
                onSaved(previousAgent ? `${previousAgent.name} no longer has this ticket` : "Assignment removed");
            } else {
                const selected = agents.find((candidate) => String(candidate.id) === value);
                await request("PUT", `/tickets/${ticket.id}/assignment`, { agentId: Number(value) });
                setAgentId(value);
                onSaved(`Assigned to ${selected.name}`);
            }
        } catch (error) {
            onError(error);
        }
    }

    return <div className="ticket-choices">
        <ChoiceField label="Priority" name="ticket-priority" choices={[{ value: "low", label: "Low" }, { value: "normal", label: "Normal" }, { value: "high", label: "High" }, { value: "urgent", label: "Urgent" }]} value={priority} onChange={changePriority} />
        <ChoiceField label="Assigned to" name="ticket-agent" choices={[{ value: "", label: "Nobody" }, ...agents.map((candidate) => ({ value: String(candidate.id), label: candidate.name }))]} value={agentId} onChange={changeAgent} />
    </div>;
}
