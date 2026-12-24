import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function create(request, overrides = {}) {
    return request("POST", "/api/tickets", {
        subject: "Ticket", requester: "Requester", openedOn: "2027-01-04", priority: "normal", ...overrides,
    });
}

test("GET /api/board returns stages, expected fields, and excludes old solved tickets", async (t) => {
    const request = await startApp(t);
    const agent = await request("POST", "/api/agents", { name: "Ana Cruz", email: "ana@board.test" });
    const fresh = await create(request);
    const working = await create(request, { subject: "Working", priority: "urgent" });
    await request("PUT", `/api/tickets/${working.body.id}/assignment`, { agentId: agent.body.id });
    const waiting = await create(request, { subject: "Waiting" });
    await request("POST", `/api/tickets/${waiting.body.id}/status`, { status: "pending" });
    const solved = await create(request, { subject: "Solved" });
    await request("POST", `/api/tickets/${solved.body.id}/status`, { status: "solved", date: "2027-01-11" });
    const old = await create(request, { subject: "Old solved" });
    await request("POST", `/api/tickets/${old.body.id}/status`, { status: "solved", date: "2027-01-10" });
    const result = await request("GET", "/api/board?since=2027-01-11");
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.map(({ id, stage, agentId, agentName }) => ({ id, stage, agentId, agentName })), [
        { id: working.body.id, stage: "working", agentId: agent.body.id, agentName: "Ana Cruz" },
        { id: fresh.body.id, stage: "new", agentId: null, agentName: null },
        { id: waiting.body.id, stage: "waiting", agentId: null, agentName: null },
        { id: solved.body.id, stage: "solved", agentId: null, agentName: null },
    ]);
    assert.deepEqual(Object.keys(result.body[0]).sort(), ["agentId", "agentName", "id", "openedOn", "priority", "requester", "stage", "status", "subject"].sort());
    assert.equal(result.body.some(({ id }) => id === old.body.id), false);
});

test("GET /api/board orders by priority, opened date, then id", async (t) => {
    const request = await startApp(t);
    for (const [subject, priority, openedOn] of [
        ["Low", "low", "2027-01-02"], ["Normal", "normal", "2027-01-03"],
        ["High", "high", "2027-01-02"], ["Urgent", "urgent", "2027-01-05"],
        ["Earlier", "low", "2027-01-01"],
    ]) await create(request, { subject, priority, openedOn });
    const result = await request("GET", "/api/board?since=2027-01-01");
    assert.deepEqual(result.body.map(({ subject }) => subject), ["Urgent", "High", "Normal", "Earlier", "Low"]);
});

test("GET /api/board requires since", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/board"), { status: 400, body: { error: "since is required" } });
});
