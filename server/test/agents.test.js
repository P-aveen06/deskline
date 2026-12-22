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
