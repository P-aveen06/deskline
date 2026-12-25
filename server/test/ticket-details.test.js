import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function newTicket(request, subject, requester = "Rory Ames") {
    const result = await request("POST", "/api/tickets", { subject, requester, openedOn: "2027-01-04" });
    assert.equal(result.status, 201);
    return result.body;
}

test("ticket details assemble related records and history", async (t) => {
    const request = await startApp(t);
    const ticket = await newTicket(request, "Details all");
    const agent = (await request("POST", "/api/agents", { name: "Casey Rowe", email: "casey@example.test" })).body;
    await request("PUT", `/api/tickets/${ticket.id}/assignment`, { agentId: agent.id });
    await request("PUT", `/api/tickets/${ticket.id}/tags`, { tags: ["violet", "amber"] });
    await request("POST", `/api/tickets/${ticket.id}/replies`, { author: "agent", text: "Reply" });
    await request("POST", `/api/tickets/${ticket.id}/notes`, { text: "Note" });
    const result = await request("GET", `/api/tickets/${ticket.id}/details`);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.ticket, { id: ticket.id, subject: "Details all", requester: "Rory Ames", openedOn: "2027-01-04", priority: "normal", description: null, status: "open", solvedOn: null });
    assert.deepEqual(result.body.agent, { id: agent.id, name: "Casey Rowe" });
    assert.deepEqual(result.body.answerBy, { dueOn: "2027-01-04", dueAt: "17:00" });
    assert.deepEqual(result.body.tags, ["amber", "violet"]);
    assert.deepEqual(result.body.conversation, [{ id: 1, kind: "reply", author: "agent", text: "Reply" }, { id: 2, kind: "note", author: null, text: "Note" }]);
    assert.deepEqual(result.body.history, [{ id: 1, kind: "opened", from: null, to: "Rory Ames" }, { id: 2, kind: "agent", from: null, to: "Casey Rowe" }, { id: 3, kind: "tags", from: "", to: "amber, violet" }]);
});

test("new ticket details have empty related records and other tickets sort newest first", async (t) => {
    const request = await startApp(t);
    const one = await newTicket(request, "First");
    assert.deepEqual((await request("GET", `/api/tickets/${one.id}/details`)).body, {
        ticket: { ...one, description: null, status: "open", solvedOn: null }, agent: null,
        answerBy: { dueOn: "2027-01-04", dueAt: "17:00" }, tags: [], conversation: [],
        history: [{ id: 1, kind: "opened", from: null, to: "Rory Ames" }], otherTickets: [],
    });
    const two = await newTicket(request, "Second");
    await newTicket(request, "Third");
    assert.deepEqual((await request("GET", `/api/tickets/${one.id}/details`)).body.otherTickets.map(({ subject }) => subject), ["Third", "Second"]);
    assert.deepEqual((await request("GET", `/api/tickets/${two.id}/details`)).body.otherTickets.map(({ subject }) => subject), ["Third", "First"]);
});

test("only open tickets have answerBy and unknown tickets return 404", async (t) => {
    const request = await startApp(t);
    const pending = await newTicket(request, "Pending");
    await request("POST", `/api/tickets/${pending.id}/status`, { status: "pending" });
    assert.equal((await request("GET", `/api/tickets/${pending.id}/details`)).body.answerBy, null);
    const solved = await newTicket(request, "Solved");
    await request("POST", `/api/tickets/${solved.id}/status`, { status: "solved", date: "2027-01-04" });
    const solvedDetails = (await request("GET", `/api/tickets/${solved.id}/details`)).body;
    assert.equal(solvedDetails.answerBy, null);
    assert.equal(solvedDetails.ticket.solvedOn, "2027-01-04");
    assert.deepEqual(await request("GET", "/api/tickets/99/details"), { status: 404, body: { error: "Ticket not found" } });
});
