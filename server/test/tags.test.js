import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function ticket(request) {
    const result = await request("POST", "/api/tickets", {
        subject: "Printer offline", requester: "Dev Shah", openedOn: "2027-01-04",
    });
    return result.body.id;
}

test("ticket tags can be replaced, normalized, sorted, and removed", async (t) => {
    const request = await startApp(t);
    const id = await ticket(request);
    assert.deepEqual(await request("GET", `/api/tickets/${id}/tags`), { status: 200, body: { ticketId: id, tags: [] } });
    assert.deepEqual(await request("PUT", `/api/tickets/${id}/tags`, { tags: [" Printer ", "printer", "Floor 2"] }), {
        status: 200, body: { ticketId: id, tags: ["floor 2", "printer"] },
    });
    assert.deepEqual(await request("GET", `/api/tickets/${id}/tags`), { status: 200, body: { ticketId: id, tags: ["floor 2", "printer"] } });
    assert.deepEqual(await request("PUT", `/api/tickets/${id}/tags`, { tags: [] }), { status: 200, body: { ticketId: id, tags: [] } });
});

test("tags do not change ticket responses and five distinct tags are accepted", async (t) => {
    const request = await startApp(t);
    const id = await ticket(request);
    const before = await request("GET", "/api/tickets");
    assert.equal((await request("PUT", `/api/tickets/${id}/tags`, { tags: ["e", "d", "c", "b", "a", " A "] })).status, 200);
    assert.deepEqual(await request("GET", "/api/tickets"), before);
    const saved = await request("GET", `/api/tickets/${id}/tags`);
    assert.deepEqual(saved.body.tags, ["a", "b", "c", "d", "e"]);
    for (const [tags, error] of [
        [["a", "b", "c", "d", "e", "f"], "Use at most 5 tags"],
        [["  "], "A tag can't be empty"],
        ["d", "tags must be a list"],
    ]) {
        assert.deepEqual(await request("PUT", `/api/tickets/${id}/tags`, { tags }), { status: 400, body: { error } });
        assert.deepEqual((await request("GET", `/api/tickets/${id}/tags`)).body.tags, saved.body.tags);
    }
});

test("in-use tags return counts ordered by count then name and exclude removed tags", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/tags"), { status: 200, body: [] });
    const first = await ticket(request);
    const second = await ticket(request);
    const third = await ticket(request);
    await request("PUT", `/api/tickets/${first}/tags`, { tags: ["dispatch", "intake"] });
    await request("PUT", `/api/tickets/${second}/tags`, { tags: ["dispatch", "intake"] });
    await request("PUT", `/api/tickets/${third}/tags`, { tags: ["watch"] });
    assert.deepEqual((await request("GET", "/api/tags")).body, [
        { name: "dispatch", ticketCount: 2 },
        { name: "intake", ticketCount: 2 },
        { name: "watch", ticketCount: 1 },
    ]);
    await request("PUT", `/api/tickets/${first}/tags`, { tags: ["dispatch"] });
    assert.deepEqual((await request("GET", "/api/tags")).body, [
        { name: "dispatch", ticketCount: 2 },
        { name: "intake", ticketCount: 1 },
        { name: "watch", ticketCount: 1 },
    ]);
});

test("tag tickets are case-insensitive and ordered by opened date then id", async (t) => {
    const request = await startApp(t);
    const older = await ticket(request);
    const sameDayFirst = await ticket(request);
    const sameDayLast = await ticket(request);
    await request("PUT", `/api/tickets/${older}/tags`, { tags: ["printer"] });
    await request("PUT", `/api/tickets/${sameDayFirst}/tags`, { tags: ["printer"] });
    await request("PUT", `/api/tickets/${sameDayLast}/tags`, { tags: ["printer"] });
    const expected = [sameDayLast, sameDayFirst, older].map((id) => ({
        id, subject: "Printer offline", status: "open", priority: "normal",
    }));
    assert.deepEqual((await request("GET", "/api/tags/PRINTER/tickets")).body, expected);
    assert.deepEqual((await request("GET", "/api/tags/printer/tickets")).body, expected);
    assert.deepEqual(await request("GET", "/api/tags/missing-index/tickets"), {
        status: 404, body: { error: "Tag not found" },
    });
});

test("tag routes return the specified missing-ticket error", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/tickets/999/tags"), { status: 404, body: { error: "Ticket not found" } });
    assert.deepEqual(await request("PUT", "/api/tickets/999/tags", { tags: [] }), { status: 404, body: { error: "Ticket not found" } });
});
