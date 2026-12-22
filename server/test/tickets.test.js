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

test("PATCH /api/tickets/:id updates supplied fields only and rejects blank subjects", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    for (const [field, value] of Object.entries({
        subject: "Updated printer",
        requester: "Jo Park",
        priority: "urgent",
        description: "Updated floor",
    })) {
        const previous = (await request("GET", `/api/tickets/${created.body.id}`)).body;
        const result = await request("PATCH", `/api/tickets/${created.body.id}`, { [field]: value });
        assert.equal(result.status, 200);
        assert.equal(result.body[field], value);
        for (const unchanged of ["subject", "requester", "priority", "description"].filter((name) => name !== field)) {
            assert.equal(result.body[unchanged], previous[unchanged]);
        }
    }
    const before = await request("GET", `/api/tickets/${created.body.id}`);
    assert.deepEqual(await request("PATCH", `/api/tickets/${created.body.id}`, { subject: " " }), {
        status: 400,
        body: { error: "subject is required" },
    });
    assert.deepEqual((await request("GET", `/api/tickets/${created.body.id}`)).body, before.body);
    assert.deepEqual(await request("PATCH", "/api/tickets/999", { subject: "Missing" }), {
        status: 404,
        body: { error: "Ticket not found" },
    });
});

test("POST /api/tickets/:id/status enforces transitions and solved dates", async (t) => {
    const request = await startApp(t);
    const ticket = await create(request);
    const move = (status, date) => request("POST", `/api/tickets/${ticket.body.id}/status`, { status, ...(date ? { date } : {}) });
    assert.equal((await move("pending")).body.status, "pending");
    assert.equal((await move("open")).body.solvedOn, null);
    const solved = await move("solved", "2027-01-06");
    assert.equal(solved.status, 200);
    assert.equal(solved.body.solvedOn, "2027-01-06");
    assert.equal((await move("open")).body.solvedOn, null);
    for (const [status, expected] of [["open", "pending"], ["pending", "solved"], ["solved", "open"]]) {
        const fresh = await create(request);
        if (status !== "open") await request("POST", `/api/tickets/${fresh.body.id}/status`, { status: "pending" });
        const result = await request("POST", `/api/tickets/${fresh.body.id}/status`, {
            status: expected,
            ...(expected === "solved" ? { date: "2027-01-06" } : {}),
        });
        assert.equal(result.status, 200);
    }
    for (const [initial, target] of [["open", "open"], ["pending", "pending"], ["solved", "solved"], ["solved", "pending"]]) {
        const fresh = await create(request);
        if (initial !== "open") await request("POST", `/api/tickets/${fresh.body.id}/status`, { status: initial, ...(initial === "solved" ? { date: "2027-01-06" } : {}) });
        const result = await request("POST", `/api/tickets/${fresh.body.id}/status`, { status: target });
        assert.deepEqual(result, { status: 409, body: { error: "Status change not allowed" } });
    }
    assert.deepEqual(await move("closed"), { status: 400, body: { error: "status must be one of open, pending, solved" } });
    const noDate = await create(request);
    assert.deepEqual(await request("POST", `/api/tickets/${noDate.body.id}/status`, { status: "solved" }), {
        status: 400, body: { error: "date is required" },
    });
    assert.deepEqual(await request("POST", "/api/tickets/999/status", { status: "solved", date: "2027-01-06" }), {
        status: 404, body: { error: "Ticket not found" },
    });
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
