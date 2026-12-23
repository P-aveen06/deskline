import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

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

test("unknown target priority returns 404", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("PUT", "/api/targets/other", { hours: 6 }), {
        status: 404, body: { error: "Priority not found" },
    });
});
