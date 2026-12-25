import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const itemBody = (overrides = {}) => ({ tag: "LAP-001", kind: "laptop", model: "ThinkPad T14", ...overrides });
const create = (request, overrides = {}) => request("POST", "/api/equipment", itemBody(overrides));

 test("POST /api/equipment creates equipment with a numeric id and null holder", async (t) => {
    const request = await startApp(t);
    const result = await create(request);
    assert.equal(result.status, 201);
    assert.equal(typeof result.body.id, "number");
    assert.deepEqual(result.body, { id: 1, tag: "LAP-001", kind: "laptop", model: "ThinkPad T14", holder: null });
});

test("equipment accepts all allowed kinds and rejects another kind", async (t) => {
    const request = await startApp(t);
    for (const kind of ["laptop", "phone", "monitor", "other"]) {
        const result = await create(request, { tag: `KIND-${kind}`, kind });
        assert.equal(result.status, 201);
        assert.equal(result.body.kind, kind);
    }
    assert.deepEqual(await create(request, { tag: "KIND-INVALID", kind: "router" }), {
        status: 400, body: { error: "kind must be one of laptop, phone, monitor, other" },
    });
});

test("GET /api/equipment lists by tag and filters by kind", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/equipment"), { status: 200, body: [] });
    assert.deepEqual(await request("GET", "/api/equipment?kind=laptop"), { status: 200, body: [] });
    await create(request, { tag: "T-02", model: "Model T" });
    await create(request, { tag: "A-01", model: "Model A" });
    await create(request, { tag: "M-03", kind: "phone", model: "Model M" });
    const result = await request("GET", "/api/equipment");
    assert.deepEqual(result.body.map(({ tag }) => tag), ["A-01", "M-03", "T-02"]);
    assert.deepEqual(result.body[0], { id: 2, tag: "A-01", kind: "laptop", model: "Model A", holder: null });
    const filtered = await request("GET", "/api/equipment?kind=laptop");
    assert.deepEqual(filtered.body.map(({ tag }) => tag), ["A-01", "T-02"]);
});

test("equipment requires tag and model and rejects case-insensitive duplicate tags", async (t) => {
    const request = await startApp(t);
    assert.equal((await create(request, { tag: "lap-001" })).status, 201);
    assert.deepEqual(await create(request, { tag: "LAP-001", model: "Model B" }), {
        status: 409, body: { error: "Tag already used" },
    });
    assert.deepEqual(await create(request, { tag: " " }), {
        status: 400, body: { error: "tag is required" },
    });
    assert.deepEqual(await create(request, { tag: "LAP-002", model: " " }), {
        status: 400, body: { error: "model is required" },
    });
});

test("hand-out and take-back track the active holder and reject invalid assignment transitions", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    const id = created.body.id;
    assert.deepEqual(await request("POST", `/api/equipment/${id}/hand-out`, { person: "Dev Shah", date: "2027-01-04" }), {
        status: 200, body: { ...created.body, holder: "Dev Shah" },
    });
    assert.deepEqual(await request("POST", `/api/equipment/${id}/hand-out`, { person: "Mina Patel", date: "2027-01-05" }), {
        status: 409, body: { error: "Somebody already has this item" },
    });
    assert.deepEqual(await request("POST", `/api/equipment/${id}/take-back`, { date: "2027-01-03" }), {
        status: 400, body: { error: "date must not be before the hand-out" },
    });
    assert.deepEqual(await request("POST", `/api/equipment/${id}/take-back`, { date: "2027-01-20" }), {
        status: 200, body: { ...created.body, holder: null },
    });
    assert.deepEqual(await request("POST", `/api/equipment/${id}/take-back`, { date: "2027-01-21" }), {
        status: 409, body: { error: "Nobody has this item" },
    });
});

test("history is empty initially and returned latest-first with active holder data", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    const id = created.body.id;
    assert.deepEqual(await request("GET", `/api/equipment/${id}/history`), { status: 200, body: [] });
    await request("POST", `/api/equipment/${id}/hand-out`, { person: "Dev Shah", date: "2027-01-04" });
    await request("POST", `/api/equipment/${id}/take-back`, { date: "2027-01-20" });
    await request("POST", `/api/equipment/${id}/hand-out`, { person: "Mina Patel", date: "2027-01-21" });
    assert.deepEqual(await request("GET", `/api/equipment/${id}/history`), { status: 200, body: [
        { person: "Mina Patel", fromDate: "2027-01-21", toDate: null },
        { person: "Dev Shah", fromDate: "2027-01-04", toDate: "2027-01-20" },
    ] });
    assert.equal((await request("GET", `/api/equipment/${id}`)).body.holder, "Mina Patel");
    assert.equal((await request("GET", "/api/equipment")).body[0].holder, "Mina Patel");
});

test("hand-out and take-back validate person and dates", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    const id = created.body.id;
    assert.deepEqual(await request("POST", `/api/equipment/${id}/hand-out`, { person: " ", date: "2027-01-04" }), {
        status: 400, body: { error: "person is required" },
    });
    assert.equal((await request("POST", `/api/equipment/${id}/hand-out`, { person: "Dev", date: "not-a-date" })).status, 400);
    assert.equal((await request("POST", `/api/equipment/${id}/take-back`, { date: "not-a-date" })).status, 400);
    assert.equal((await request("POST", `/api/equipment/${id}/hand-out`, { person: "Dev Shah", date: "2027-01-04" })).status, 200);
    assert.equal((await request("POST", `/api/equipment/${id}/take-back`, { date: "2027-01-20" })).status, 200);
});

test("assignment and history routes report a missing item", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("POST", "/api/equipment/999/hand-out", { person: "Dev Shah", date: "2027-01-04" }), {
        status: 404, body: { error: "Item not found" },
    });
    assert.deepEqual(await request("POST", "/api/equipment/999/take-back", { date: "2027-01-20" }), {
        status: 404, body: { error: "Item not found" },
    });
    assert.deepEqual(await request("GET", "/api/equipment/999/history"), {
        status: 404, body: { error: "Item not found" },
    });
});

test("GET /api/equipment/:id retrieves an item or reports a missing item", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    assert.deepEqual(await request("GET", `/api/equipment/${created.body.id}`), { status: 200, body: created.body });
    assert.deepEqual(await request("GET", "/api/equipment/999"), {
        status: 404, body: { error: "Item not found" },
    });
});
