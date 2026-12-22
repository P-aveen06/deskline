import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const ticketBody = (overrides = {}) => ({
    subject: "Printer offline",
    requester: "Dev Shah",
    openedOn: "2027-01-04",
    priority: "high",
    description: "Floor 2",
    ...overrides,
});

async function create(request, overrides = {}) {
    return request("POST", "/api/tickets", ticketBody(overrides));
}

test("POST /api/tickets creates a ticket with all supplied fields", async (t) => {
    const request = await startApp(t);
    const result = await create(request);
    assert.equal(result.status, 201);
    assert.deepEqual(result.body, {
        id: 1,
        subject: "Printer offline",
        requester: "Dev Shah",
        openedOn: "2027-01-04",
        priority: "high",
        description: "Floor 2",
        status: "open",
        solvedOn: null,
    });
});

test("POST /api/tickets accepts every priority and defaults omitted values", async (t) => {
    const request = await startApp(t);
    for (const priority of ["low", "normal", "high", "urgent"]) {
        const result = await create(request, { priority });
        assert.equal(result.status, 201);
        assert.equal(result.body.priority, priority);
    }
    const omitted = await create(request, { priority: undefined, description: undefined });
    assert.equal(omitted.body.priority, "normal");
    assert.equal(omitted.body.description, null);
    const supplied = await create(request, { description: "Additional detail" });
    assert.equal(supplied.body.description, "Additional detail");
});

test("POST /api/tickets rejects an invalid priority", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request, { priority: "other" }), {
        status: 400,
        body: { error: "priority must be one of low, normal, high, urgent" },
    });
});

test("POST /api/tickets rejects blank required fields and invalid dates", async (t) => {
    const request = await startApp(t);
    for (const [overrides, error] of [
        [{ subject: " " }, "subject is required"],
        [{ requester: " " }, "requester is required"],
        [{ openedOn: "2027-02-30" }, "openedOn must be a real date like 2027-01-31"],
    ]) {
        const result = await create(request, overrides);
        assert.equal(result.status, 400);
        assert.equal(result.body.error, error);
    }
});

test("GET /api/tickets returns an empty array and sorts by date then id descending", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/tickets"), { status: 200, body: [] });
    await create(request, { subject: "Earlier", openedOn: "2027-01-04" });
    await create(request, { subject: "Latest first", openedOn: "2027-01-05" });
    await create(request, { subject: "Latest second", openedOn: "2027-01-05" });
    const result = await request("GET", "/api/tickets");
    assert.deepEqual(result.body.map(({ subject }) => subject), ["Latest second", "Latest first", "Earlier"]);
});

test("GET /api/tickets/:id returns an existing ticket or a specific 404", async (t) => {
    const request = await startApp(t);
    const created = await create(request, { priority: "normal", description: undefined });
    assert.deepEqual(await request("GET", `/api/tickets/${created.body.id}`), {
        status: 200,
        body: created.body,
    });
    assert.deepEqual(await request("GET", "/api/tickets/999"), {
        status: 404,
        body: { error: "Ticket not found" },
    });
});
