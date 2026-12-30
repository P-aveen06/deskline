import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function create(request, subject, openedOn, priority = "normal") {
    return request("POST", "/api/tickets", { subject, requester: "Requester", openedOn, priority });
}

test("GET /api/board filters solved tickets, assigns stages, and sorts results", async (t) => {
    const request = await startApp(t);
    const agent = await request("POST", "/api/agents", { name: "Ana Cruz", email: "ana@board.test" });
    const created = {};
    created.new = await create(request, "new", "2027-01-04", "normal");
    created.working = await create(request, "working", "2027-01-05", "urgent");
    created.waiting = await create(request, "waiting", "2027-01-03", "high");
    created.solved = await create(request, "solved", "2027-01-04", "low");
    created.old = await create(request, "old", "2027-01-01", "low");
    await request("PUT", `/api/tickets/${created.working.body.id}/assignment`, { agentId: agent.body.id });
    await request("POST", `/api/tickets/${created.waiting.body.id}/status`, { status: "pending" });
    await request("POST", `/api/tickets/${created.solved.body.id}/status`, { status: "solved", date: "2027-01-11" });
    await request("POST", `/api/tickets/${created.old.body.id}/status`, { status: "solved", date: "2027-01-10" });
    const result = await request("GET", "/api/board?since=2027-01-11");
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.map(({ subject, agentName, stage }) => [subject, agentName, stage]), [
        ["working", "Ana Cruz", "working"], ["waiting", null, "waiting"], ["new", null, "new"], ["solved", null, "solved"],
    ]);
    assert.equal(result.body[0].agentId, agent.body.id);
    assert.equal(result.body.some(({ subject }) => subject === "old"), false);
});

test("GET /api/board requires since", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/board"), { status: 400, body: { error: "since is required" } });
});

test("GET /api/board sorts by priority, opened date, then id", async (t) => {
    const request = await startApp(t);
    const rows = [];
    for (const [subject, openedOn, priority] of [
        ["normal later", "2027-01-05", "normal"],
        ["low", "2027-01-01", "low"],
        ["urgent", "2027-01-09", "urgent"],
        ["high", "2027-01-09", "high"],
        ["normal earlier", "2027-01-04", "normal"],
        ["same date first id", "2027-01-04", "normal"],
    ]) rows.push(await create(request, subject, openedOn, priority));
    const result = await request("GET", "/api/board?since=2027-01-01");
    assert.deepEqual(result.body.map(({ id }) => id), [rows[2].body.id, rows[3].body.id, rows[4].body.id, rows[5].body.id, rows[0].body.id, rows[1].body.id]);
});
