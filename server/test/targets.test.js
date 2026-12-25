import assert from "node:assert/strict";
import test from "node:test";
import { startApp, withTempFolder } from "./support.js";
import { createApp } from "../src/app.js";
import { openDatabase } from "../src/db.js";
import { answerBy, tables } from "../src/modules/targets/index.js";
import { once } from "node:events";
import { join } from "node:path";

const defaults = [
    { priority: "urgent", hours: 1 },
    { priority: "high", hours: 4 },
    { priority: "normal", hours: 8 },
    { priority: "low", hours: 24 },
];

test("targets list in priority order and update independently", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/targets"), { status: 200, body: defaults });
    assert.deepEqual(await request("PUT", "/api/targets/high", { hours: 6 }), {
        status: 200, body: { priority: "high", hours: 6 },
    });
    assert.deepEqual((await request("GET", "/api/targets")).body, [
        defaults[0], { priority: "high", hours: 6 }, defaults[2], defaults[3],
    ]);
});

test("targets accept boundary hours and reject invalid hours", async (t) => {
    const request = await startApp(t);
    for (const hours of [1, 200]) {
        assert.deepEqual(await request("PUT", "/api/targets/high", { hours }), {
            status: 200, body: { priority: "high", hours },
        });
    }
    for (const [hours, error] of [
        [0, "hours must be at least 1"],
        [201, "hours must be at most 200"],
        [1.5, "hours must be a whole number"],
        ["6", "hours must be a whole number"],
        [undefined, "hours is required"],
    ]) {
        const body = hours === undefined ? {} : { hours };
        assert.deepEqual(await request("PUT", "/api/targets/high", body), {
            status: 400, body: { error },
        });
    }
});

test("due calculations use weekday working hours", async (t) => {
    const request = await startApp(t);
    await request("PUT", "/api/targets/high", { hours: 4 });
    const cases = [
        ["2027-01-04", "10:00", "2027-01-04", "14:00"],
        ["2027-01-04", "15:00", "2027-01-05", "11:00"],
        ["2027-01-08", "16:00", "2027-01-11", "12:00"],
        ["2027-01-09", "12:00", "2027-01-11", "13:00"],
        ["2027-01-04", "13:00", "2027-01-04", "17:00"],
        ["2027-01-04", "08:59", "2027-01-04", "13:00"],
        ["2027-01-04", "09:00", "2027-01-04", "13:00"],
        ["2027-01-04", "16:59", "2027-01-05", "12:59"],
        ["2027-01-04", "17:00", "2027-01-05", "13:00"],
    ];
    for (const [date, time, dueOn, dueAt] of cases) {
        const result = await request("GET", `/api/targets/due?priority=high&date=${date}&time=${time}`);
        assert.deepEqual(result, { status: 200, body: { priority: "high", hours: 4, dueOn, dueAt } });
    }
});

test("due endpoint validates priority, date, and time", async (t) => {
    const request = await startApp(t);
    await request("PUT", "/api/targets/high", { hours: 4 });
    for (const [query, error] of [
        ["priority=unknown&date=2027-01-04&time=10:00", "priority must be one of low, normal, high, urgent"],
        ["priority=high&time=10:00", "date is required"],
        ["priority=high&date=&time=10:00", "date is required"],
        ["priority=high&date=2027-02-30&time=10:00", "date must be a real date like 2027-01-31"],
        ["priority=high&date=2027-01-04&time=25:00", "time must be a 24 hour time like 09:00"],
    ]) {
        assert.deepEqual(await request("GET", `/api/targets/due?${query}`), {
            status: 400, body: { error },
        });
    }
});

test("answerBy uses the ticket priority, opened date, and 09:00", () => {
    const db = openDatabase(":memory:");
    db.exec(tables);
    db.prepare("INSERT INTO target_hours (priority, hours) VALUES (?, ?)").run("normal", 4);
    assert.deepEqual(answerBy(db, { priority: "normal", openedOn: "2027-01-04" }), { dueOn: "2027-01-04", dueAt: "13:00" });
    db.close();
});

test("changed target hours persist across server starts", async (t) => {
    await withTempFolder(t, "targets-", async (folder) => {
        const file = join(folder, "test.sqlite");
        const start = async () => {
            const db = openDatabase(file);
            const server = createApp({ db, log: () => {} }).listen(0, "127.0.0.1");
            await once(server, "listening");
            const port = server.address().port;
            const request = async (method, path, body) => {
                const response = await fetch(`http://127.0.0.1:${port}${path}`, {
                    method, headers: body === undefined ? {} : { "content-type": "application/json" },
                    body: body === undefined ? undefined : JSON.stringify(body),
                });
                return { status: response.status, body: await response.json() };
            };
            return { request, close: async () => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); db.close(); } };
        };
        const first = await start();
        assert.deepEqual(await first.request("PUT", "/api/targets/high", { hours: 7 }), { status: 200, body: { priority: "high", hours: 7 } });
        await first.close();
        const second = await start();
        t.after(() => second.close());
        assert.deepEqual((await second.request("GET", "/api/targets")).body.find(({ priority }) => priority === "high"), { priority: "high", hours: 7 });
    });
});

test("unknown target priority returns 404", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("PUT", "/api/targets/other", { hours: 6 }), {
        status: 404, body: { error: "Priority not found" },
    });
});
