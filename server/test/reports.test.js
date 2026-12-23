import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function create(request, openedOn, priority = "normal") {
    const result = await request("POST", "/api/tickets", {
        subject: "Report ticket", requester: "Range check", openedOn, priority,
    });
    assert.equal(result.status, 201);
    return result.body;
}

async function solve(request, ticket, date) {
    return request("POST", `/api/tickets/${ticket.id}/status`, { status: "solved", date });
}

const range = "/api/reports/tickets?from=2027-01-01&to=2027-01-31";

test("GET /api/reports/tickets counts inclusive opened and solved ranges and priority order", async (t) => {
    const request = await startApp(t);
    const start = await create(request, "2027-01-01", "urgent");
    const end = await create(request, "2027-01-31", "high");
    await create(request, "2027-01-15", "normal");
    await create(request, "2027-01-15", "low");
    await create(request, "2026-12-31", "urgent");
    await solve(request, start, "2027-01-31");
    await solve(request, end, "2027-02-01");

    assert.deepEqual((await request("GET", range)).body, {
        openedCount: 4,
        solvedCount: 1,
        averageDays: 30,
        byPriority: [
            { priority: "urgent", count: 1 }, { priority: "high", count: 1 },
            { priority: "normal", count: 1 }, { priority: "low", count: 1 },
        ],
    });
});

test("GET /api/reports/tickets rounds average resolution days and returns null when none solved", async (t) => {
    const request = await startApp(t);
    for (const days of [2, 2, 3]) {
        const ticket = await create(request, "2027-01-01");
        await solve(request, ticket, `2027-01-0${1 + days}`);
    }
    assert.equal((await request("GET", range)).body.averageDays, 2.3);
    const empty = await request("GET", "/api/reports/tickets?from=2028-01-01&to=2028-01-31");
    assert.deepEqual(empty.body, {
        openedCount: 0, solvedCount: 0, averageDays: null,
        byPriority: ["urgent", "high", "normal", "low"].map((priority) => ({ priority, count: 0 })),
    });
});

test("GET /api/reports/days returns inclusive ordered counts and zero days", async (t) => {
    const request = await startApp(t);
    const ticket = await create(request, "2027-01-04");
    await solve(request, ticket, "2027-01-06");
    await create(request, "2027-01-06");
    assert.deepEqual((await request("GET", "/api/reports/days?from=2027-01-04&to=2027-01-06")).body, [
        { date: "2027-01-04", openedCount: 1, solvedCount: 0 },
        { date: "2027-01-05", openedCount: 0, solvedCount: 0 },
        { date: "2027-01-06", openedCount: 1, solvedCount: 1 },
    ]);
});

test("GET /api/reports/days crosses month boundaries and enforces 92 days inclusively", async (t) => {
    const request = await startApp(t);
    const result = await request("GET", "/api/reports/days?from=2027-01-30&to=2027-02-02");
    assert.deepEqual(result.body.map(({ date }) => date), ["2027-01-30", "2027-01-31", "2027-02-01", "2027-02-02"]);
    assert.deepEqual(await request("GET", "/api/reports/days?from=2027-01-01&to=2027-04-02").then(({ status, body }) => ({ status, length: body.length })), { status: 200, length: 92 });
    assert.deepEqual(await request("GET", "/api/reports/days?from=2027-01-01&to=2027-04-03"), {
        status: 400, body: { error: "Choose at most 92 days" },
    });
});

test("GET /api/reports/days validates required, invalid, and reversed dates", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/reports/days?to=2027-01-06"), {
        status: 400, body: { error: "from is required" },
    });
    for (const path of [
        "/api/reports/days?from=2027-02-30&to=2027-03-01",
        "/api/reports/days?from=2027-01-01&to=2027-02-30",
    ]) {
        const result = await request("GET", path);
        assert.equal(result.status, 400);
        assert.equal(typeof result.body.error, "string");
    }
    assert.deepEqual(await request("GET", "/api/reports/days?from=2027-01-06&to=2027-01-04"), {
        status: 400, body: { error: "from must not be after to" },
    });
});

test("GET /api/reports/tickets validates required, invalid, and reversed dates", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/reports/tickets?to=2027-01-31"), {
        status: 400, body: { error: "from is required" },
    });
    for (const path of [
        "/api/reports/tickets?from=2027-02-30&to=2027-03-01",
        "/api/reports/tickets?from=2027-01-01&to=2027-02-30",
    ]) {
        const result = await request("GET", path);
        assert.equal(result.status, 400);
        assert.equal(typeof result.body.error, "string");
    }
    assert.deepEqual(await request("GET", "/api/reports/tickets?from=2027-02-01&to=2027-01-31"), {
        status: 400, body: { error: "from must not be after to" },
    });
});
