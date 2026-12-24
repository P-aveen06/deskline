import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const contactBody = (overrides = {}) => ({ name: "Dev Shah", email: "dev@example.com", ...overrides });
const create = (request, overrides = {}) => request("POST", "/api/contacts", contactBody(overrides));

test("POST /api/contacts creates contacts with optional fields", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request, { company: "Northwind", phone: "555 0144" }), {
        status: 201,
        body: { id: 1, name: "Dev Shah", email: "dev@example.com", company: "Northwind", phone: "555 0144" },
    });
    const omitted = await create(request, { name: "Other", email: "other@example.com" });
    assert.deepEqual(omitted.body, {
        id: 2, name: "Other", email: "other@example.com", company: null, phone: null,
    });
});

test("POST /api/contacts validates fields and duplicate email case-insensitively", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request, { name: " " }), {
        status: 400, body: { error: "name is required" },
    });
    assert.deepEqual(await create(request, { email: "dev" }), {
        status: 400, body: { error: "email must be an email address" },
    });
    assert.equal((await create(request, { email: "Dev@Example.com" })).status, 201);
    assert.equal((await create(request, { email: "other@example.com" })).status, 201);
    assert.deepEqual(await create(request, { email: "dev@example.com" }), {
        status: 409, body: { error: "Email already used" },
    });
});

test("GET /api/contacts lists in case-insensitive name order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/contacts"), { status: 200, body: [] });
    await create(request, { name: "willow creek", email: "willow@example.test" });
    await create(request, { name: "Ember Vale", email: "ember@example.test" });
    await create(request, { name: "cyrus field", email: "cyrus@example.test" });
    assert.deepEqual((await request("GET", "/api/contacts")).body.map(({ name }) => name), [
        "cyrus field", "Ember Vale", "willow creek",
    ]);
});

test("GET /api/contacts searches name, email, and company without casing sensitivity", async (t) => {
    const request = await startApp(t);
    await create(request, { name: "North Name", email: "name@example.test" });
    await create(request, { name: "Email Match", email: "mail-NORTH@example.test" });
    await create(request, { name: "Company Match", email: "company@example.test", company: "NORTHWIND" });
    await create(request, { name: "Unrelated", email: "unrelated@example.test", company: "Other" });
    await create(request, { name: "No Company", email: "none@example.test" });
    const result = await request("GET", "/api/contacts?q=nOrTh");
    assert.deepEqual(result.body.map(({ name }) => name), ["Company Match", "Email Match", "North Name"]);
});
