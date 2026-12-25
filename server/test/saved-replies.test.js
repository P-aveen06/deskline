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

test("saved replies fill supplied and unresolved placeholders and count every fill", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    const path = `/api/saved-replies/${created.body.id}/fill`;
    assert.deepEqual(await request("POST", path, { values: { name: "Dev" } }), {
        status: 200, body: { text: "Hi Dev, we sent you a link.", missing: [] },
    });
    assert.deepEqual(await request("POST", path, {}), {
        status: 200, body: { text: "Hi {name}, we sent you a link.", missing: ["name"] },
    });
    const repeated = await create(request, { title: "Repeated", text: "Hi {name}, {name}!" });
    const repeatedPath = `/api/saved-replies/${repeated.body.id}/fill`;
    assert.deepEqual(await request("POST", repeatedPath, { values: { name: "Dev" } }), {
        status: 200, body: { text: "Hi Dev, Dev!", missing: [] },
    });
    assert.deepEqual(await request("POST", repeatedPath, {}), {
        status: 200, body: { text: "Hi {name}, {name}!", missing: ["name"] },
    });
    assert.deepEqual((await request("GET", "/api/saved-replies")).body.map(({ uses }) => uses), [2, 2]);
});

test("saved reply fill rejects non-object values but accepts an object", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    const path = `/api/saved-replies/${created.body.id}/fill`;
    for (const values of ["Dev", ["Dev"], null, 3]) {
        assert.deepEqual(await request("POST", path, { values }), {
            status: 400, body: { error: "values must be an object" },
        });
    }
    assert.equal((await request("POST", path, { values: { name: "Dev" } })).status, 200);
});

test("filling a missing saved reply returns not found", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    await request("DELETE", `/api/saved-replies/${created.body.id}`);
    assert.deepEqual(await request("POST", `/api/saved-replies/${created.body.id}/fill`, { values: { name: "Dev" } }), {
        status: 404, body: { error: "Saved reply not found" },
    });
});

test("saved replies can be deleted and missing replies return not found", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    assert.deepEqual(await request("DELETE", `/api/saved-replies/${created.body.id}`), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", `/api/saved-replies/${created.body.id}`), { status: 404, body: { error: "Saved reply not found" } });
});
