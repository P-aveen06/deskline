import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function createTicket(request) {
    const result = await request("POST", "/api/tickets", {
        subject: "Printer issue", requester: "Sam Lee", openedOn: "2027-01-04", priority: "high", description: "Needs attention",
    });
    assert.equal(result.status, 201);
    return result.body;
}

async function createAgent(request, name = "Ari Vega") {
    const result = await request("POST", "/api/agents", { name, email: `${name.toLowerCase().replace(" ", ".")}@example.test` });
    assert.equal(result.status, 201);
    return result.body;
}

test("assignments can be read, replaced, and deleted", async (t) => {
    const request = await startApp(t);
    const ticket = await createTicket(request);
    const first = await createAgent(request);
    const second = await createAgent(request, "Bea Lin");
    assert.deepEqual(await request("GET", `/api/tickets/${ticket.id}/assignment`), {
        status: 200, body: { ticketId: ticket.id, agentId: null, agentName: null },
    });
    assert.deepEqual(await request("PUT", `/api/tickets/${ticket.id}/assignment`, { agentId: first.id }), {
        status: 200, body: { ticketId: ticket.id, agentId: first.id, agentName: first.name },
    });
    assert.deepEqual(await request("PUT", `/api/tickets/${ticket.id}/assignment`, { agentId: second.id }), {
        status: 200, body: { ticketId: ticket.id, agentId: second.id, agentName: second.name },
    });
    assert.deepEqual(await request("POST", `/api/tickets/${ticket.id}/assignment`, { agentId: first.id }), {
        status: 200, body: { ticketId: ticket.id, agentId: first.id, agentName: first.name },
    });
    assert.deepEqual(await request("GET", `/api/tickets/${ticket.id}/assignment`), {
        status: 200, body: { ticketId: ticket.id, agentId: first.id, agentName: first.name },
    });
    assert.deepEqual(await request("DELETE", `/api/tickets/${ticket.id}/assignment`), { status: 204, body: undefined });
    assert.deepEqual((await request("GET", `/api/tickets/${ticket.id}/assignment`)).body,
        { ticketId: ticket.id, agentId: null, agentName: null });
});

test("missing resources and agentId return errors without changing assignments", async (t) => {
    const request = await startApp(t);
    const ticket = await createTicket(request);
    const agent = await createAgent(request);
    await request("PUT", `/api/tickets/${ticket.id}/assignment`, { agentId: agent.id });
    for (const method of ["GET", "PUT", "POST", "DELETE"]) {
        const result = await request(method, "/api/tickets/999/assignment", ["PUT", "POST"].includes(method) ? { agentId: agent.id } : undefined);
        assert.deepEqual(result, { status: 404, body: { error: "Ticket not found" } });
    }
    for (const method of ["PUT", "POST"]) {
        assert.deepEqual(await request(method, `/api/tickets/${ticket.id}/assignment`, { agentId: 999 }), {
            status: 404, body: { error: "Agent not found" },
        });
        assert.deepEqual(await request(method, `/api/tickets/${ticket.id}/assignment`, {}), {
            status: 400, body: { error: "agentId is required" },
        });
        assert.deepEqual(await request(method, `/api/tickets/${ticket.id}/assignment`, { agentId: "invalid" }), {
            status: 400, body: { error: "agentId must be a whole number" },
        });
    }
    assert.deepEqual((await request("GET", `/api/tickets/${ticket.id}/assignment`)).body,
        { ticketId: ticket.id, agentId: agent.id, agentName: agent.name });
});

test("workload reports ordered agent counts and unassigned open and pending tickets", async (t) => {
    const request = await startApp(t);
    const zed = await createAgent(request, "Zed Agent");
    const ada = await createAgent(request, "Ada Agent");
    const idle = await createAgent(request, "Mina Agent");
    const createWith = async (subject, priority, status, agentId) => {
        const ticket = await createTicket(request);
        await request("PATCH", `/api/tickets/${ticket.id}`, { subject, priority });
        if (status !== "open") await request("POST", `/api/tickets/${ticket.id}/status`, { status, date: "2027-01-06" });
        if (agentId !== undefined) await request("PUT", `/api/tickets/${ticket.id}/assignment`, { agentId });
        return ticket.id;
    };
    await createWith("Zed open", "normal", "open", zed.id);
    await createWith("Zed pending", "low", "pending", zed.id);
    await createWith("Zed solved", "urgent", "solved", zed.id);
    const urgent = await createWith("Urgent", "urgent", "open");
    const highOpen = await createWith("High open", "high", "open");
    const highPending = await createWith("High pending", "high", "pending");
    const normal = await createWith("Normal", "normal", "pending");
    const low = await createWith("Low", "low", "open");
    await createWith("Solved unassigned", "low", "solved");

    assert.deepEqual((await request("GET", "/api/workload")).body, {
        agents: [
            { agentId: ada.id, name: ada.name, openCount: 0, pendingCount: 0 },
            { agentId: idle.id, name: idle.name, openCount: 0, pendingCount: 0 },
            { agentId: zed.id, name: zed.name, openCount: 1, pendingCount: 1 },
        ],
        unassigned: [
            { id: urgent, subject: "Urgent", priority: "urgent" },
            { id: highOpen, subject: "High open", priority: "high" },
            { id: highPending, subject: "High pending", priority: "high" },
            { id: normal, subject: "Normal", priority: "normal" },
            { id: low, subject: "Low", priority: "low" },
        ],
    });
});

test("workload is empty when there are no agents or tickets", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/workload")).body, { agents: [], unassigned: [] });
});

test("assignment leaves ticket list responses unchanged", async (t) => {
    const request = await startApp(t);
    const ticket = await createTicket(request);
    const agent = await createAgent(request);
    await request("PUT", `/api/tickets/${ticket.id}/assignment`, { agentId: agent.id });
    assert.deepEqual((await request("GET", "/api/tickets")).body, [ticket]);
});
