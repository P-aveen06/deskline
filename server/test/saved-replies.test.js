import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const body = (overrides = {}) => ({ title: "Password reset", text: "Hi {name}, we sent you a link.", ...overrides });
const create = (request, overrides = {}) => request("POST", "/api/saved-replies", body(overrides));

test("saved replies can be created and listed in case-insensitive title order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/saved-replies"), { status: 200, body: [] });
    const created = await create(request);
    assert.deepEqual(created, { status: 201, body: { id: 1, ...body(), uses: 0 } });
    await create(request, { title: "zulu" });
    await create(request, { title: "Alpha" });
    await create(request, { title: "bRavo" });
    assert.deepEqual((await request("GET", "/api/saved-replies")).body.map(({ title }) => title), ["Alpha", "bRavo", "Password reset", "zulu"]);
});

test("saved reply title and text are required and text is limited to 1000 characters", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request, { title: " " }), { status: 400, body: { error: "title is required" } });
    assert.deepEqual(await create(request, { text: " " }), { status: 400, body: { error: "text is required" } });
    assert.deepEqual(await create(request, { title: "Too long", text: "a".repeat(1001) }), {
        status: 400, body: { error: "text must be at most 1000 characters" },
    });
    const accepted = await create(request, { title: "Exact", text: "a".repeat(1000) });
    assert.equal(accepted.status, 201);
    assert.equal(accepted.body.text.length, 1000);
});

test("saved reply titles are unique regardless of case", async (t) => {
    const request = await startApp(t);
    assert.equal((await create(request, { title: "Billing" })).status, 201);
    assert.deepEqual(await create(request, { title: "bILLING" }), { status: 409, body: { error: "Title already used" } });
    assert.equal((await create(request, { title: "Support" })).status, 201);
});

test("saved replies can be deleted and missing replies return not found", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    assert.deepEqual(await request("DELETE", `/api/saved-replies/${created.body.id}`), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", `/api/saved-replies/${created.body.id}`), { status: 404, body: { error: "Saved reply not found" } });
});
