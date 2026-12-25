import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const values = { text: "Office closed on Friday", showFrom: "2027-01-04", showUntil: "2027-01-08" };
const create = (request, overrides = {}) => request("POST", "/api/announcements", { ...values, ...overrides });

test("announcements are created with default unpinned state and validate text and dates", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request), { status: 201, body: { id: 1, ...values, pinned: false } });
    for (const body of [
        { text: " ", showFrom: values.showFrom, showUntil: values.showUntil },
        { showFrom: values.showFrom, showUntil: values.showUntil },
    ]) assert.deepEqual((await request("POST", "/api/announcements", body)).body, { error: "text is required" });
    for (const [field, body] of [
        ["showFrom", { text: "Valid", showUntil: values.showUntil }],
        ["showFrom", { text: "Valid", showFrom: "2027-02-30", showUntil: values.showUntil }],
        ["showUntil", { text: "Valid", showFrom: values.showFrom }],
        ["showUntil", { text: "Valid", showFrom: values.showFrom, showUntil: "2027-02-30" }],
    ]) {
        const result = await request("POST", "/api/announcements", body);
        assert.equal(result.status, 400);
        assert.match(result.body.error, new RegExp(field));
    }
    assert.deepEqual(await create(request, { showFrom: "2027-01-08", showUntil: "2027-01-08" }), { status: 201, body: { id: 2, text: values.text, showFrom: "2027-01-08", showUntil: "2027-01-08", pinned: false } });
    assert.deepEqual(await create(request, { showFrom: "2027-01-09", showUntil: "2027-01-10" }), { status: 201, body: { id: 3, text: values.text, showFrom: "2027-01-09", showUntil: "2027-01-10", pinned: false } });
    assert.deepEqual(await create(request, { showFrom: "2027-01-09", showUntil: "2027-01-08" }), { status: 400, body: { error: "showUntil must not be before showFrom" } });
});

test("date-filtered listing includes both boundaries and sorts pinned, date, and id", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/announcements?on=2027-01-05"), { status: 200, body: [] });
    assert.equal((await request("GET", "/api/announcements")).status, 400);
    assert.equal((await request("GET", "/api/announcements?on=2027-02-30")).status, 400);
    await create(request, { text: "Old", showFrom: "2027-01-01", showUntil: "2027-01-10" });
    await create(request, { text: "New first", showFrom: "2027-01-04", showUntil: "2027-01-08" });
    await create(request, { text: "New second", showFrom: "2027-01-04", showUntil: "2027-01-05" });
    const pinned = await create(request, { text: "Pinned older", showFrom: "2027-01-01", showUntil: "2027-01-05" });
    await request("PATCH", `/api/announcements/${pinned.body.id}`, { pinned: true });
    assert.deepEqual((await request("GET", "/api/announcements?on=2027-01-05")).body.map(({ text }) => text), ["Pinned older", "New second", "New first", "Old"]);
    assert.deepEqual((await request("GET", "/api/announcements?on=2027-01-01")).body.map(({ text }) => text), ["Pinned older", "Old"]);
    assert.deepEqual((await request("GET", "/api/announcements?on=2027-01-10")).body.map(({ text }) => text), ["Old"]);
    assert.deepEqual((await request("GET", "/api/announcements?on=2026-12-31")).body, []);
    assert.deepEqual((await request("GET", "/api/announcements?on=2027-01-11")).body, []);
});

test("pinned updates require booleans and deletion reports missing announcements", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    const path = `/api/announcements/${created.body.id}`;
    assert.deepEqual((await request("PATCH", path, { pinned: true })).body, { ...created.body, pinned: true });
    assert.deepEqual((await request("PATCH", path, { pinned: false })).body, created.body);
    assert.deepEqual(await request("PATCH", path, { pinned: "yes" }), { status: 400, body: { error: "pinned must be true or false" } });
    assert.deepEqual(await request("PATCH", "/api/announcements/999", { pinned: true }), { status: 404, body: { error: "Announcement not found" } });
    assert.deepEqual(await request("DELETE", path), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", path), { status: 404, body: { error: "Announcement not found" } });
});
