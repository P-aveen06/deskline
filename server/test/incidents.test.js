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

test("incident updates validate, update status, and list newest first", async (t) => {
    const request = await startApp(t);
    const incident = await create(request);
    const path = `/api/incidents/${incident.body.id}/updates`;
    assert.deepEqual(await request("GET", path), { status: 200, body: [] });
    assert.deepEqual(await request("POST", path, { status: "degraded", text: "Invalid" }), { status: 400, body: { error: "status must be one of investigating, monitoring, resolved" } });
    assert.deepEqual(await request("POST", path, { status: "monitoring", text: " " }), { status: 400, body: { error: "text is required" } });
    const first = await request("POST", path, { status: "monitoring", text: "A fix is in place" });
    assert.deepEqual(first, { status: 201, body: { id: 1, status: "monitoring", text: "A fix is in place" } });
    assert.equal((await request("GET", `/api/incidents/${incident.body.id}`)).body.status, "monitoring");
    await request("POST", path, { status: "investigating", text: "Investigating" });
    assert.deepEqual((await request("GET", path)).body.map(({ status }) => status), ["investigating", "monitoring"]);
    await request("POST", path, { status: "resolved", text: "Resolved" });
    assert.deepEqual(await request("POST", path, { status: "monitoring", text: "Follow-up" }), { status: 409, body: { error: "Incident is already resolved" } });
});

test("update routes reject missing incidents and service status counts unresolved incidents", async (t) => {
    const request = await startApp(t);
    const missing = "/api/incidents/9000/updates";
    assert.deepEqual(await request("GET", missing), { status: 404, body: { error: "Incident not found" } });
    assert.deepEqual(await request("POST", missing, { status: "investigating", text: "Update" }), { status: 404, body: { error: "Incident not found" } });
    const status = async () => (await request("GET", "/api/service-status")).body;
    assert.deepEqual(await status(), { status: "all good", openCount: 0 });
    const minor = await create(request);
    assert.deepEqual(await status(), { status: "minor problems", openCount: 1 });
    const major = await create(request, { impact: "major" });
    assert.deepEqual(await status(), { status: "major problems", openCount: 2 });
    await request("POST", `/api/incidents/${major.body.id}/updates`, { status: "resolved", text: "Resolved" });
    assert.deepEqual(await status(), { status: "minor problems", openCount: 1 });
    await request("POST", `/api/incidents/${minor.body.id}/updates`, { status: "resolved", text: "Resolved" });
    assert.deepEqual(await status(), { status: "all good", openCount: 0 });
});
