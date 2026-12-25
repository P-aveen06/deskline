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

test("GET /api/contacts/:id reads a contact and reports missing contacts", async (t) => {
    const request = await startApp(t);
    const created = await create(request, { company: "Northwind", phone: "555 0144" });
    assert.deepEqual(await request("GET", `/api/contacts/${created.body.id}`), { status: 200, body: created.body });
    assert.deepEqual(await request("GET", "/api/contacts/999"), {
        status: 404, body: { error: "Contact not found" },
    });
});

test("PATCH /api/contacts/:id updates supplied fields and can clear company", async (t) => {
    const request = await startApp(t);
    const created = await create(request, { company: "Northwind", phone: "555 0144" });
    const id = created.body.id;
    const patch = async (body) => request("PATCH", `/api/contacts/${id}`, body);
    assert.deepEqual((await patch({ name: "Updated Name" })).body, {
        ...created.body, name: "Updated Name",
    });
    assert.deepEqual((await patch({ email: "updated@example.test" })).body, {
        ...created.body, name: "Updated Name", email: "updated@example.test",
    });
    assert.deepEqual((await patch({ company: "Beacon" })).body, {
        ...created.body, name: "Updated Name", email: "updated@example.test", company: "Beacon",
    });
    assert.deepEqual((await patch({ phone: "555 0199" })).body, {
        ...created.body, name: "Updated Name", email: "updated@example.test", company: "Beacon", phone: "555 0199",
    });
    assert.deepEqual((await patch({ company: null })).body, {
        ...created.body, name: "Updated Name", email: "updated@example.test", company: null, phone: "555 0199",
    });
});

test("PATCH /api/contacts/:id rejects invalid names and duplicate emails without changes", async (t) => {
    const request = await startApp(t);
    const original = await create(request, { company: "Northwind", phone: "555 0144" });
    await create(request, { name: "Other", email: "other@example.com" });
    const path = `/api/contacts/${original.body.id}`;
    assert.deepEqual(await request("PATCH", path, { name: "  " }), {
        status: 400, body: { error: "name is required" },
    });
    assert.deepEqual((await request("GET", path)).body, original.body);
    assert.deepEqual(await request("PATCH", path, { email: "other@example.com" }), {
        status: 409, body: { error: "Email already used" },
    });
    assert.deepEqual((await request("GET", path)).body, original.body);
});

test("PATCH and DELETE report missing contacts", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("PATCH", "/api/contacts/999", { name: "Missing" }), {
        status: 404, body: { error: "Contact not found" },
    });
    assert.deepEqual(await request("PATCH", "/api/contacts/999", {}), {
        status: 404, body: { error: "Contact not found" },
    });
    assert.deepEqual(await request("DELETE", "/api/contacts/999"), {
        status: 404, body: { error: "Contact not found" },
    });
});

test("GET /api/companies counts named companies in name order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/companies"), { status: 200, body: [] });
    await create(request, { name: "No Company", email: "none@example.test" });
    await create(request, { name: "Ari One", email: "ari@example.test", company: "Acme" });
    await create(request, { name: "Bea One", email: "bea@example.test", company: "Beacon" });
    await create(request, { name: "Ari Two", email: "ari2@example.test", company: "Acme" });
    assert.deepEqual(await request("GET", "/api/companies"), {
        status: 200, body: [{ name: "Acme", contactCount: 2 }, { name: "Beacon", contactCount: 1 }],
    });
});

test("DELETE /api/contacts/:id deletes once and reports missing contact", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    const path = `/api/contacts/${created.body.id}`;
    assert.deepEqual(await request("DELETE", path), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", path), { status: 404, body: { error: "Contact not found" } });
});
