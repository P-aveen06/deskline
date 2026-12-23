import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const values = { title: "Email is slow", impact: "minor", startedOn: "2027-01-04", startedAt: "09:30" };
const create = (request, overrides = {}) => request("POST", "/api/incidents", { ...values, ...overrides });

test("incidents are created with minor and major impact", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request), {
        status: 201,
        body: { id: 1, ...values, status: "investigating" },
    });
    const major = await create(request, { title: "Service disruption", impact: "major" });
    assert.equal(major.status, 201);
    assert.equal(major.body.impact, "major");
    assert.equal(typeof major.body.id, "number");
    assert.equal(major.body.status, "investigating");
});

test("incidents reject invalid impact, blank title, time, and calendar date", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request, { impact: "other" }), { status: 400, body: { error: "impact must be one of minor, major" } });
    assert.deepEqual(await create(request, { title: " " }), { status: 400, body: { error: "title is required" } });
    assert.deepEqual(await create(request, { startedAt: "9" }), { status: 400, body: { error: "startedAt must be a 24 hour time like 09:00" } });
    const invalidDate = await create(request, { startedOn: "2027-02-30" });
    assert.equal(invalidDate.status, 400);
    assert.equal(typeof invalidDate.body.error, "string");
    assert.deepEqual(await request("GET", "/api/incidents"), { status: 200, body: [] });
});

test("incidents list empty and order by date, time, and id descending", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/incidents"), { status: 200, body: [] });
    await create(request, { title: "Earlier", startedOn: "2027-01-03", startedAt: "23:59" });
    await create(request, { title: "Earlier time", startedAt: "09:30" });
    await create(request, { title: "Lower id", startedAt: "10:30" });
    await create(request, { title: "Higher id", impact: "major", startedAt: "10:30" });
    assert.deepEqual((await request("GET", "/api/incidents")).body.map(({ title }) => title), [
        "Higher id", "Lower id", "Earlier time", "Earlier",
    ]);
});

test("incidents can be retrieved and missing incidents return 404", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    assert.deepEqual(await request("GET", `/api/incidents/${created.body.id}`), { status: 200, body: created.body });
    assert.deepEqual(await request("GET", "/api/incidents/999"), { status: 404, body: { error: "Incident not found" } });
});
