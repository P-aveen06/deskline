import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("inbox views, counts, ticket fields, and sorting", async (t) => {
    const request = await startApp(t);
    const agent = await request("POST", "/api/agents", { name: "Inbox Agent", email: "inbox.agent@example.test" });
    const normal = await request("POST", "/api/tickets", { subject: "Normal open ticket", requester: "Normal requester", openedOn: "2027-01-04", priority: "normal", description: "Normal description" });
    await request("PUT", `/api/tickets/${normal.body.id}/assignment`, { agentId: agent.body.id });
    await request("POST", "/api/tickets", { subject: "Urgent open ticket", requester: "Urgent requester", openedOn: "2027-01-05", priority: "urgent", description: "Urgent description" });
    const pending = await request("POST", "/api/tickets", { subject: "Pending low ticket", requester: "Pending requester", openedOn: "2027-01-04", priority: "low", description: "Pending description" });
    await request("POST", `/api/tickets/${pending.body.id}/status`, { status: "pending" });
    const solved = await request("POST", "/api/tickets", { subject: "Solved ticket", requester: "Solved requester", openedOn: "2027-01-04", priority: "high", description: "Solved description" });
    await request("POST", `/api/tickets/${solved.body.id}/status`, { status: "solved", date: "2027-01-05" });

    const result = await request("GET", "/api/inbox?view=unsolved&date=2027-01-05");
    assert.deepEqual(result.body.counts, { unsolved: 3, nobody: 2, urgent: 1, pending: 1, due: 2 });
    assert.deepEqual(result.body.tickets.map(({ subject }) => subject), ["Urgent open ticket", "Normal open ticket", "Pending low ticket"]);
    assert.deepEqual(Object.keys(result.body.tickets[0]), ["id", "subject", "requester", "openedOn", "priority", "status", "agentName", "lastText", "answerBy"]);
    assert.deepEqual(Object.keys(result.body.tickets[0].answerBy), ["dueOn", "dueAt"]);
    assert.equal(result.body.tickets[1].agentName, "Inbox Agent");
    for (const [view, expected] of [["nobody", ["Urgent open ticket", "Pending low ticket"]], ["urgent", ["Urgent open ticket"]], ["pending", ["Pending low ticket"]], ["due", ["Urgent open ticket", "Normal open ticket"]]]) {
        const response = await request("GET", `/api/inbox?view=${view}&date=2027-01-05`);
        assert.equal(response.body.view, view);
        assert.deepEqual(response.body.tickets.map(({ subject }) => subject), expected);
    }
});

test("inbox sorts priority, opening date, and id; uses newest conversation text", async (t) => {
    const request = await startApp(t);
    const subjects = ["Urgent order", "High order", "Normal old one", "Normal old two", "Normal new", "Low order"];
    const values = [["urgent", "2027-01-05"], ["high", "2027-01-05"], ["normal", "2027-01-04"], ["normal", "2027-01-04"], ["normal", "2027-01-05"], ["low", "2027-01-04"]];
    const created = [];
    for (let index = 0; index < subjects.length; index += 1) {
        created.push(await request("POST", "/api/tickets", { subject: subjects[index], requester: "Order requester", openedOn: values[index][1], priority: values[index][0], description: "description" }));
    }
    await request("POST", `/api/tickets/${created[3].body.id}/replies`, { author: "agent", text: "reply" });
    await request("POST", `/api/tickets/${created[3].body.id}/notes`, { text: "newest note" });
    const response = await request("GET", "/api/inbox?view=unsolved&date=2027-01-05");
    assert.deepEqual(response.body.tickets.map(({ subject }) => subject), subjects);
    assert.equal(response.body.tickets[3].lastText, "newest note");
    assert.equal(response.body.tickets[0].lastText, "description");

    const empty = await startApp(t);
    const emptyResponse = await empty("GET", "/api/inbox?view=unsolved&date=2027-01-05");
    assert.deepEqual(emptyResponse.body.counts, { unsolved: 0, nobody: 0, urgent: 0, pending: 0, due: 0 });
    assert.deepEqual(emptyResponse.body.tickets, []);
});

test("inbox validates view and date", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/inbox?view=everything&date=2027-01-05"), { status: 400, body: { error: "view must be one of unsolved, nobody, urgent, pending, due" } });
    assert.deepEqual(await request("GET", "/api/inbox?view=unsolved"), { status: 400, body: { error: "date is required" } });
});
