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
    assert.deepEqual(await request("GET", `/api/tickets/${ticket.id}/assignment`), {
        status: 200, body: { ticketId: ticket.id, agentId: second.id, agentName: second.name },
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
    for (const method of ["GET", "PUT", "DELETE"]) {
        const result = await request(method, "/api/tickets/999/assignment", method === "PUT" ? { agentId: agent.id } : undefined);
        assert.deepEqual(result, { status: 404, body: { error: "Ticket not found" } });
    }
    assert.deepEqual(await request("PUT", `/api/tickets/${ticket.id}/assignment`, { agentId: 999 }), {
        status: 404, body: { error: "Agent not found" },
    });
    assert.deepEqual(await request("PUT", `/api/tickets/${ticket.id}/assignment`, {}), {
        status: 400, body: { error: "agentId is required" },
    });
    assert.deepEqual((await request("GET", `/api/tickets/${ticket.id}/assignment`)).body,
        { ticketId: ticket.id, agentId: agent.id, agentName: agent.name });
});

test("assignment leaves ticket list responses unchanged", async (t) => {
    const request = await startApp(t);
    const ticket = await createTicket(request);
    const agent = await createAgent(request);
    await request("PUT", `/api/tickets/${ticket.id}/assignment`, { agentId: agent.id });
    assert.deepEqual((await request("GET", "/api/tickets")).body, [ticket]);
});
