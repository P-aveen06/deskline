import assert from "node:assert/strict";
import test from "node:test";
import { openDatabase } from "../src/db.js";
import { recordChange, listChanges, tables as historyTables } from "../src/modules/history/index.js";
import { startApp } from "./support.js";

const ticketBody = { subject: "History", requester: "Dev Shah", openedOn: "2028-04-16", priority: "normal", description: "Initial" };

async function makeTicket(request) {
    return (await request("POST", "/api/tickets", ticketBody)).body;
}

test("history schema has expected fields and cascades with its ticket", (t) => {
    const db = openDatabase(":memory:");
    t.after(() => db.close());
    db.exec("CREATE TABLE tickets (id INTEGER PRIMARY KEY)");
    db.exec(historyTables);
    assert.deepEqual(db.prepare("PRAGMA table_info(ticket_events)").all().map(({ name }) => name), ["id", "ticketId", "kind", "fromText", "toText"]);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_list(ticket_events)").all().map(({ table, from, to, on_delete }) => ({ table, from, to, on_delete })), [
        { table: "tickets", from: "ticketId", to: "id", on_delete: "CASCADE" },
    ]);
    db.prepare("INSERT INTO tickets VALUES (1)").run();
    recordChange(db, 1, "subject", "a", "b");
    db.prepare("DELETE FROM tickets WHERE id = 1").run();
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM ticket_events").get().count, 0);
});

test("recordChange skips identical values and listChanges returns exact oldest-first entries", (t) => {
    const db = openDatabase(":memory:");
    t.after(() => db.close());
    db.exec("CREATE TABLE tickets (id INTEGER PRIMARY KEY); CREATE TABLE ticket_events (id INTEGER PRIMARY KEY, ticketId INTEGER, kind TEXT, fromText TEXT, toText TEXT)");
    db.prepare("INSERT INTO tickets VALUES (1)").run();
    recordChange(db, 1, "same", "same", "same");
    recordChange(db, 1, "subject", "old", "new");
    recordChange(db, 1, "priority", "normal", "urgent");
    const rows = listChanges(db, 1);
    assert.deepEqual(rows.map((row) => Object.keys(row)), [["id", "kind", "from", "to"], ["id", "kind", "from", "to"]]);
    assert.deepEqual(rows, [
        { id: 1, kind: "subject", from: "old", to: "new" },
        { id: 2, kind: "priority", from: "normal", to: "urgent" },
    ]);
});

test("history endpoint records all ticket changes and preserves existing responses", async (t) => {
    const request = await startApp(t);
    const created = await makeTicket(request);
    assert.equal(created.requester, "Dev Shah");
    assert.deepEqual((await request("GET", `/api/tickets/${created.id}/history`)).body, [
        { id: 1, kind: "opened", from: null, to: "Dev Shah" },
    ]);
    const patch = await request("PATCH", `/api/tickets/${created.id}`, { subject: "Updated", requester: "Rae Morgan", priority: "urgent", description: "Changed" });
    assert.equal(patch.body.subject, "Updated");
    await request("PATCH", `/api/tickets/${created.id}`, { subject: "Updated", requester: "Rae Morgan", priority: "urgent", description: "Changed" });
    await request("POST", `/api/tickets/${created.id}/status`, { status: "pending" });
    await request("POST", `/api/tickets/${created.id}/replies`, { author: "requester", text: "Following up" });
    const entries = (await request("GET", `/api/tickets/${created.id}/history`)).body;
    assert.deepEqual(entries.map(({ kind, from, to }) => ({ kind, from, to })), [
        { kind: "opened", from: null, to: "Dev Shah" },
        { kind: "subject", from: "History", to: "Updated" },
        { kind: "requester", from: "Dev Shah", to: "Rae Morgan" },
        { kind: "priority", from: "normal", to: "urgent" },
        { kind: "description", from: "Initial", to: "Changed" },
        { kind: "status", from: "open", to: "pending" },
        { kind: "status", from: "pending", to: "open" },
    ]);
    assert.deepEqual(Object.keys(entries[0]), ["id", "kind", "from", "to"]);
    assert.deepEqual(await request("GET", "/api/tickets/99/history"), { status: 404, body: { error: "Ticket not found" } });
});

test("assignment and tag events record real changes only", async (t) => {
    const request = await startApp(t);
    const ticket = await makeTicket(request);
    const agent = (await request("POST", "/api/agents", { name: "Ana Cruz", email: "ana@example.test" })).body;
    const path = `/api/tickets/${ticket.id}`;
    await request("PUT", `${path}/assignment`, { agentId: agent.id });
    await request("PUT", `${path}/assignment`, { agentId: agent.id });
    await request("DELETE", `${path}/assignment`);
    const tags = await request("PUT", `${path}/tags`, { tags: ["printer", "billing"] });
    assert.deepEqual(tags.body.tags, ["billing", "printer"]);
    await request("PUT", `${path}/tags`, { tags: [] });
    const events = (await request("GET", `${path}/history`)).body;
    assert.deepEqual(events.slice(1).map(({ kind, from, to }) => ({ kind, from, to })), [
        { kind: "agent", from: null, to: "Ana Cruz" },
        { kind: "agent", from: "Ana Cruz", to: null },
        { kind: "tags", from: "", to: "billing, printer" },
        { kind: "tags", from: "billing, printer", to: "" },
    ]);
});
