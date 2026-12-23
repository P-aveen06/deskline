import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function createTicket(request) {
    const result = await request("POST", "/api/tickets", {
        subject: "Reply request", requester: "Requester Example", openedOn: "2027-03-08", priority: "normal",
    });
    assert.equal(result.status, 201);
    return result.body;
}

test("POST replies accepts agent and requester authors and returns the created reply", async (t) => {
    const request = await startApp(t);
    const ticket = await createTicket(request);
    for (const author of ["agent", "requester"]) {
        const result = await request("POST", `/api/tickets/${ticket.id}/replies`, { author, text: `${author} reply` });
        assert.equal(result.status, 201);
        assert.equal(typeof result.body.id, "number");
        assert.equal(result.body.ticketId, ticket.id);
        assert.equal(result.body.author, author);
        assert.equal(result.body.text, `${author} reply`);
    }
});

test("POST replies validates author and nonblank text", async (t) => {
    const request = await startApp(t);
    const ticket = await createTicket(request);
    assert.deepEqual(await request("POST", `/api/tickets/${ticket.id}/replies`, { author: "other", text: "A reply" }), {
        status: 400, body: { error: "author must be one of agent, requester" },
    });
    assert.deepEqual(await request("POST", `/api/tickets/${ticket.id}/replies`, { author: "agent", text: " " }), {
        status: 400, body: { error: "text is required" },
    });
});

test("GET replies returns empty then oldest-first replies", async (t) => {
    const request = await startApp(t);
    const ticket = await createTicket(request);
    const path = `/api/tickets/${ticket.id}/replies`;
    assert.deepEqual(await request("GET", path), { status: 200, body: [] });
    for (const [author, text] of [["agent", "First reply"], ["requester", "Second reply"]]) {
        assert.equal((await request("POST", path, { author, text })).status, 201);
    }
    const result = await request("GET", path);
    assert.deepEqual(result.body.map(({ author, text }) => ({ author, text })), [
        { author: "agent", text: "First reply" }, { author: "requester", text: "Second reply" },
    ]);
});

test("requester replies reopen pending and solved tickets; agent replies preserve status", async (t) => {
    const request = await startApp(t);
    for (const status of ["pending", "solved"]) {
        const ticket = await createTicket(request);
        await request("POST", `/api/tickets/${ticket.id}/status`, {
            status, ...(status === "solved" ? { date: "2027-03-09" } : {}),
        });
        await request("POST", `/api/tickets/${ticket.id}/replies`, { author: "requester", text: "Following up" });
        const updated = await request("GET", `/api/tickets/${ticket.id}`);
        assert.equal(updated.body.status, "open");
        assert.equal(updated.body.solvedOn, null);
    }
    for (const status of ["open", "pending", "solved"]) {
        const ticket = await createTicket(request);
        if (status !== "open") {
            await request("POST", `/api/tickets/${ticket.id}/status`, {
                status, ...(status === "solved" ? { date: "2027-03-09" } : {}),
            });
        }
        await request("POST", `/api/tickets/${ticket.id}/replies`, { author: "agent", text: "Working on it" });
        assert.equal((await request("GET", `/api/tickets/${ticket.id}`)).body.status, status);
    }
});

test("GET and POST replies return not found for missing tickets", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/tickets/1/replies"), {
        status: 404, body: { error: "Ticket not found" },
    });
    assert.deepEqual(await request("POST", "/api/tickets/1/replies", { author: "agent", text: "A reply" }), {
        status: 404, body: { error: "Ticket not found" },
    });
});
