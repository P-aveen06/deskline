import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const ticket = {
    subject: "Printer offline",
    requester: "Dev Shah",
    openedOn: "2027-01-04",
    priority: "high",
    description: "Floor 2",
};

async function create(request, body = ticket) {
    return request("POST", "/api/tickets", body);
}

test("POST /api/tickets creates a ticket with open defaults", async (t) => {
    const request = await startApp(t);
    const response = await create(request);
    assert.equal(response.status, 201);
    assert.deepEqual(response.body, { id: 1, ...ticket, status: "open", solvedOn: null });
    assert.equal(typeof response.body.id, "number");
});

test("POST /api/tickets accepts every priority", async (t) => {
    const request = await startApp(t);
    for (const priority of ["low", "normal", "high", "urgent"]) {
        const response = await create(request, { ...ticket, priority });
        assert.equal(response.status, 201);
        assert.equal(response.body.priority, priority);
    }
});

test("POST /api/tickets defaults priority and omitted description", async (t) => {
    const request = await startApp(t);
    const body = { subject: ticket.subject, requester: ticket.requester, openedOn: ticket.openedOn };
    const response = await create(request, body);
    assert.equal(response.status, 201);
    assert.equal(response.body.priority, "normal");
    assert.equal(response.body.description, null);
});

test("POST /api/tickets validates priority and required fields", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request, { ...ticket, priority: "other" }), {
        status: 400, body: { error: "priority must be one of low, normal, high, urgent" },
    });
    assert.deepEqual(await create(request, { ...ticket, subject: " " }), {
        status: 400, body: { error: "subject is required" },
    });
    assert.deepEqual(await create(request, { ...ticket, requester: " " }), {
        status: 400, body: { error: "requester is required" },
    });
    assert.equal((await create(request, { ...ticket, openedOn: "2027-02-30" })).status, 400);
});

test("GET /api/tickets returns an empty list and orders by date then ID", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/tickets"), { status: 200, body: [] });
    await create(request, { ...ticket, subject: "Older", openedOn: "2027-01-03" });
    await create(request, { ...ticket, subject: "Newer lower ID" });
    await create(request, { ...ticket, subject: "Newer higher ID" });
    const result = await request("GET", "/api/tickets");
    assert.deepEqual(result.body.map(({ id, subject }) => ({ id, subject })), [
        { id: 3, subject: "Newer higher ID" },
        { id: 2, subject: "Newer lower ID" },
        { id: 1, subject: "Older" },
    ]);
});

test("GET /api/tickets/:id returns a ticket or a specific missing error", async (t) => {
    const request = await startApp(t);
    await create(request);
    assert.deepEqual(await request("GET", "/api/tickets/1"), {
        status: 200, body: { id: 1, ...ticket, status: "open", solvedOn: null },
    });
    assert.deepEqual(await request("GET", "/api/tickets/999"), {
        status: 404, body: { error: "Ticket not found" },
    });
});
