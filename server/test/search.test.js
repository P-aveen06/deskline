import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const body = (overrides = {}) => ({
    subject: "Printer offline",
    requester: "Alex Smith",
    openedOn: "2027-01-01",
    priority: "normal",
    description: "Power issue",
    ...overrides,
});

async function create(request, overrides) {
    const result = await request("POST", "/api/tickets", body(overrides));
    assert.equal(result.status, 201);
    return result.body;
}

test("ticket search finds subject, description, and requester case-insensitively", async (t) => {
    const request = await startApp(t);
    await create(request, { subject: "PRINTER offline" });
    await create(request, { subject: "Connection issue", description: "Printer disconnected" });
    await create(request, { subject: "Account issue", requester: "pRiNtEr owner" });
    await create(request, { subject: "Keyboard issue", description: "Keys stick", requester: "Casey" });
    const result = await request("GET", "/api/ticket-search?q=printer");
    assert.equal(result.body.total, 3);
    assert.deepEqual(result.body.tickets.map(({ subject }) => subject), ["Account issue", "Connection issue", "PRINTER offline"]);
    assert.deepEqual((await request("GET", "/api/ticket-search?q=absent")).body, { page: 1, pageCount: 1, total: 0, tickets: [] });
});

test("ticket search applies status, priority, and combined filters; no filters include all", async (t) => {
    const request = await startApp(t);
    const openHigh = await create(request, { subject: "Open high", priority: "high" });
    const pendingHigh = await create(request, { subject: "Pending high", priority: "high" });
    await create(request, { subject: "Open normal", priority: "normal" });
    await request("POST", `/api/tickets/${pendingHigh.id}/status`, { status: "pending" });
    assert.deepEqual((await request("GET", "/api/ticket-search?status=open&priority=high")).body.tickets.map((row) => row.id), [openHigh.id]);
    assert.equal((await request("GET", "/api/ticket-search?status=open")).body.total, 2);
    assert.equal((await request("GET", "/api/ticket-search?priority=high")).body.total, 2);
    assert.equal((await request("GET", "/api/ticket-search")).body.total, 3);
});

test("ticket search orders by opened date then id and validates filter choices", async (t) => {
    const request = await startApp(t);
    await create(request, { subject: "Earlier", openedOn: "2027-01-01" });
    await create(request, { subject: "Latest first", openedOn: "2027-01-02" });
    await create(request, { subject: "Latest second", openedOn: "2027-01-02" });
    assert.deepEqual((await request("GET", "/api/ticket-search")).body.tickets.map(({ subject }) => subject), ["Latest second", "Latest first", "Earlier"]);
    assert.deepEqual(await request("GET", "/api/ticket-search?status=unknown"), {
        status: 400, body: { error: "status must be one of open, pending, solved" },
    });
    assert.deepEqual(await request("GET", "/api/ticket-search?priority=unknown"), {
        status: 400, body: { error: "priority must be one of low, normal, high, urgent" },
    });
});

test("ticket search treats percent and underscore as literal characters", async (t) => {
    const request = await startApp(t);
    await create(request, { subject: "100% safe" });
    await create(request, { subject: "100x safe" });
    await create(request, { subject: "Code A_B" });
    await create(request, { subject: "Code A-B" });
    assert.deepEqual((await request("GET", "/api/ticket-search?q=%25")).body.tickets.map(({ subject }) => subject), ["100% safe"]);
    assert.deepEqual((await request("GET", "/api/ticket-search?q=%5F")).body.tickets.map(({ subject }) => subject), ["Code A_B"]);
});

test("ticket search paginates results, preserves filtered totals, and validates page", async (t) => {
    const request = await startApp(t);
    for (let index = 1; index <= 20; index += 1) {
        await create(request, { subject: `Target ${String(index).padStart(2, "0")}`, priority: index <= 11 ? "high" : "normal" });
    }
    const pageTwo = await request("GET", "/api/ticket-search?q=Target&page=2");
    assert.equal(pageTwo.body.page, 2);
    assert.equal(pageTwo.body.pageCount, 2);
    assert.equal(pageTwo.body.total, 20);
    assert.deepEqual(pageTwo.body.tickets.map(({ subject }) => subject), ["Target 10", "Target 09", "Target 08", "Target 07", "Target 06", "Target 05", "Target 04", "Target 03", "Target 02", "Target 01"]);
    const firstPage = await request("GET", "/api/ticket-search?q=Target");
    assert.equal(firstPage.body.page, 1);
    assert.deepEqual(firstPage.body.tickets.map(({ subject }) => subject), ["Target 20", "Target 19", "Target 18", "Target 17", "Target 16", "Target 15", "Target 14", "Target 13", "Target 12", "Target 11"]);
    assert.deepEqual((await request("GET", "/api/ticket-search?q=Target&page=3")).body, { page: 3, pageCount: 2, total: 20, tickets: [] });
    assert.deepEqual(await request("GET", "/api/ticket-search?page=0"), { status: 400, body: { error: "page must be at least 1" } });
    assert.deepEqual(await request("GET", "/api/ticket-search?page=x"), { status: 400, body: { error: "page must be a whole number" } });
});

test("ticket search filters are applied before pagination", async (t) => {
    const request = await startApp(t);
    for (let index = 1; index <= 11; index += 1) {
        await create(request, { subject: `Target ${String(index).padStart(2, "0")}`, priority: "high" });
    }
    const pending = await create(request, { subject: "Target pending", priority: "high" });
    await create(request, { subject: "Target normal", priority: "normal" });
    await request("POST", `/api/tickets/${pending.id}/status`, { status: "pending" });
    const first = await request("GET", "/api/ticket-search?q=Target&status=open&priority=high&page=1");
    const second = await request("GET", "/api/ticket-search?q=Target&status=open&priority=high&page=2");
    assert.equal(first.body.total, 11);
    assert.equal(first.body.pageCount, 2);
    assert.equal(first.body.tickets.length, 10);
    assert.deepEqual(second.body.tickets.map(({ subject }) => subject), ["Target 01"]);
});

test("ticket search accepts no filters and an empty optional text query", async (t) => {
    const request = await startApp(t);
    await create(request);
    assert.equal((await request("GET", "/api/ticket-search?q=%20")).body.total, 1);
});
