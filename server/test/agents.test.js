import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const agentBody = (overrides = {}) => ({ name: "Asha Rao", email: "asha@example.com", ...overrides });
const create = (request, overrides = {}) => request("POST", "/api/agents", agentBody(overrides));

test("POST /api/agents creates an agent", async (t) => {
    const request = await startApp(t);
    const result = await create(request);
    assert.equal(result.status, 201);
    assert.equal(typeof result.body.id, "number");
    assert.equal(result.body.name, "Asha Rao");
    assert.equal(result.body.email, "asha@example.com");
});

test("POST /api/agents validates required name and email", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request, { name: "   " }), { status: 400, body: { error: "name is required" } });
    assert.deepEqual(await create(request, { email: "asha" }), { status: 400, body: { error: "email must be an email address" } });
});

test("POST /api/agents rejects duplicate email regardless of casing", async (t) => {
    const request = await startApp(t);
    assert.equal((await create(request, { email: "Mina@Example.com" })).status, 201);
    assert.equal((await create(request, { email: "other@example.com" })).status, 201);
    assert.deepEqual(await create(request, { email: "mina@example.com" }), {
        status: 409,
        body: { error: "Email already used" },
    });
});

test("GET /api/agents lists agents by case-insensitive name", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/agents"), { status: 200, body: [] });
    await create(request, { name: "willow creek", email: "willow@sample.test" });
    await create(request, { name: "Ember Vale", email: "ember@sample.test" });
    await create(request, { name: "cyrus field", email: "cyrus@sample.test" });
    const result = await request("GET", "/api/agents");
    assert.deepEqual(result.body.map(({ name }) => name), ["cyrus field", "Ember Vale", "willow creek"]);
});

test("GET /api/agents/:id retrieves an agent or reports a missing agent", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    assert.deepEqual(await request("GET", `/api/agents/${created.body.id}`), { status: 200, body: created.body });
    assert.deepEqual(await request("GET", "/api/agents/999"), { status: 404, body: { error: "Agent not found" } });
});

test("teams can be created and reject blank or duplicate names", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/teams", { name: "Billing" });
    assert.equal(created.status, 201);
    assert.equal(typeof created.body.id, "number");
    assert.deepEqual(created.body, { id: 1, name: "Billing", agents: [] });
    assert.deepEqual(await request("POST", "/api/teams", { name: " " }), {
        status: 400, body: { error: "name is required" },
    });
    assert.equal((await request("POST", "/api/teams", { name: "Support" })).status, 201);
    assert.deepEqual(await request("POST", "/api/teams", { name: "bIlLiNg" }), {
        status: 409, body: { error: "Team already exists" },
    });
});

test("team members are replaced and ordered by name", async (t) => {
    const request = await startApp(t);
    const team = await request("POST", "/api/teams", { name: "Roster" });
    const bea = await create(request, { name: "Bea", email: "bea@example.test" });
    const zoe = await create(request, { name: "Zoe", email: "zoe@example.test" });
    const amy = await create(request, { name: "Amy", email: "amy@example.test" });
    await request("PUT", `/api/teams/${team.body.id}/agents`, { agentIds: [bea.body.id] });
    const replaced = await request("PUT", `/api/teams/${team.body.id}/agents`, { agentIds: [zoe.body.id, amy.body.id] });
    assert.deepEqual(replaced.body, {
        id: team.body.id, name: "Roster", agents: [{ id: amy.body.id, name: "Amy" }, { id: zoe.body.id, name: "Zoe" }],
    });
});

test("teams list in name order and failed assignments preserve membership", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/teams"), { status: 200, body: [] });
    const one = await request("POST", "/api/teams", { name: "One" });
    const two = await request("POST", "/api/teams", { name: "Two" });
    const three = await request("POST", "/api/teams", { name: "Three" });
    const lee = await create(request, { name: "Lee", email: "lee@example.test" });
    await request("PUT", `/api/teams/${one.body.id}/agents`, { agentIds: [lee.body.id] });
    assert.deepEqual(await request("PUT", `/api/teams/${one.body.id}/agents`, { agentIds: [999] }), {
        status: 404, body: { error: "Agent not found" },
    });
    assert.deepEqual(await request("PUT", "/api/teams/999/agents", { agentIds: [] }), {
        status: 404, body: { error: "Team not found" },
    });
    assert.deepEqual((await request("GET", "/api/teams")).body, [
        { id: one.body.id, name: "One", agents: [{ id: lee.body.id, name: "Lee" }] },
        { id: three.body.id, name: "Three", agents: [] },
        { id: two.body.id, name: "Two", agents: [] },
    ]);
});
