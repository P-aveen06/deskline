import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const values = { person: "Asha Rao", firstDay: "2027-01-04", lastDay: "2027-01-10" };
const create = (request, overrides = {}) => request("POST", "/api/on-call", { ...values, ...overrides });

test("POST /api/on-call returns a numeric id and inclusive day count", async (t) => {
    const request = await startApp(t);
    const result = await create(request);
    assert.equal(result.status, 201);
    assert.equal(typeof result.body.id, "number");
    assert.deepEqual(result.body, { id: 1, ...values, days: 7 });
    assert.deepEqual(await create(request, { person: "One day", firstDay: "2027-02-01", lastDay: "2027-02-01" }), {
        status: 201, body: { id: 2, person: "One day", firstDay: "2027-02-01", lastDay: "2027-02-01", days: 1 },
    });
});

test("GET /api/on-call lists shifts by earliest first day", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/on-call"), { status: 200, body: [] });
    await create(request, { person: "Mira Sen", firstDay: "2027-03-10", lastDay: "2027-03-12" });
    await create(request, { person: "Noah Kim", firstDay: "2027-03-01", lastDay: "2027-03-03" });
    assert.deepEqual((await request("GET", "/api/on-call")).body.map(({ person }) => person), ["Noah Kim", "Mira Sen"]);
});

test("POST /api/on-call rejects inclusive overlaps and permits adjacent days", async (t) => {
    const request = await startApp(t);
    await create(request, { person: "Ari Shah", firstDay: "2027-04-04", lastDay: "2027-04-10" });
    for (const firstDay of ["2027-04-05", "2027-04-10"]) {
        assert.deepEqual(await create(request, { person: "Bea Lin", firstDay, lastDay: "2027-04-12" }), {
            status: 409, body: { error: "Somebody is already on call then" },
        });
    }
    assert.equal((await create(request, { person: "Bea Lin", firstDay: "2027-04-11", lastDay: "2027-04-12" })).status, 201);
});

test("POST /api/on-call validates person and dates and allows valid boundaries", async (t) => {
    const request = await startApp(t);
    const checks = [
        [{ person: " " }, "person is required"],
        [{ firstDay: "2027-02-30" }, "firstDay must be a real date like 2027-01-31"],
        [{ lastDay: "2027-02-30" }, "lastDay must be a real date like 2027-01-31"],
        [{ firstDay: "2027-05-02", lastDay: "2027-05-01" }, "lastDay must not be before firstDay"],
    ];
    for (const [overrides, error] of checks) {
        assert.deepEqual(await create(request, overrides), { status: 400, body: { error } });
    }
    assert.equal((await create(request, { person: "Valid", firstDay: "2027-05-01", lastDay: "2027-05-02" })).status, 201);
});

test("GET /api/on-call/day returns covered dates inclusively and null when uncovered", async (t) => {
    const request = await startApp(t);
    await create(request);
    for (const date of ["2027-01-04", "2027-01-05", "2027-01-10"]) {
        assert.deepEqual(await request("GET", `/api/on-call/day?date=${date}`), {
            status: 200, body: { date, person: "Asha Rao" },
        });
    }
    assert.deepEqual(await request("GET", "/api/on-call/day?date=2027-01-11"), {
        status: 200, body: { date: "2027-01-11", person: null },
    });
    assert.deepEqual(await request("GET", "/api/on-call/day"), { status: 400, body: { error: "date is required" } });
    assert.deepEqual(await request("GET", "/api/on-call/day?date=2027-02-30"), {
        status: 400, body: { error: "date must be a real date like 2027-01-31" },
    });
});

test("GET /api/on-call/gaps reports inclusive leading and trailing free periods", async (t) => {
    const request = await startApp(t);
    await create(request);
    assert.deepEqual(await request("GET", "/api/on-call/gaps?from=2027-01-01&to=2027-01-12"), {
        status: 200,
        body: [
            { firstDay: "2027-01-01", lastDay: "2027-01-03", days: 3 },
            { firstDay: "2027-01-11", lastDay: "2027-01-12", days: 2 },
        ],
    });
});

test("GET /api/on-call/gaps returns whole-range and empty results", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/on-call/gaps?from=2027-01-01&to=2027-01-12"), {
        status: 200, body: [{ firstDay: "2027-01-01", lastDay: "2027-01-12", days: 12 }],
    });
    await create(request, { firstDay: "2027-01-01", lastDay: "2027-01-12" });
    assert.deepEqual(await request("GET", "/api/on-call/gaps?from=2027-01-01&to=2027-01-12"), { status: 200, body: [] });
});

test("GET /api/on-call/gaps validates required, real, and ordered dates", async (t) => {
    const request = await startApp(t);
    const checks = [
        ["/api/on-call/gaps?to=2027-01-12", "from is required"],
        ["/api/on-call/gaps?from=2027-02-30&to=2027-01-12", "from must be a real date like 2027-01-31"],
        ["/api/on-call/gaps?from=2027-01-01&to=2027-02-30", "to must be a real date like 2027-01-31"],
        ["/api/on-call/gaps?from=2027-01-12&to=2027-01-01", "from must not be after to"],
    ];
    for (const [path, error] of checks) {
        assert.deepEqual(await request("GET", path), { status: 400, body: { error } });
    }
    assert.deepEqual(await request("GET", "/api/on-call/gaps?from=2027-01-01&to=2027-01-12"), {
        status: 200, body: [{ firstDay: "2027-01-01", lastDay: "2027-01-12", days: 12 }],
    });
});

test("DELETE /api/on-call/:id deletes a shift and reports missing shifts", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    const path = `/api/on-call/${created.body.id}`;
    assert.deepEqual(await request("DELETE", path), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", path), { status: 404, body: { error: "Shift not found" } });
});
