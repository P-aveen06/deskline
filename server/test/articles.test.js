import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const values = { title: "Connect to the Wi-Fi", body: "Choose Office and enter the code." };
const create = (request, overrides = {}) => request("POST", "/api/articles", { ...values, ...overrides });

test("articles are created as drafts and only published articles are listed in case-insensitive order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/articles"), { status: 200, body: [] });
    assert.deepEqual(await create(request), { status: 201, body: { id: 1, ...values, status: "draft" } });
    const zulu = await create(request, { title: "zulu" });
    const alpha = await create(request, { title: "Alpha" });
    const bravo = await create(request, { title: "bRavo" });
    for (const article of [zulu, alpha, bravo]) {
        assert.equal((await request("PATCH", `/api/articles/${article.body.id}`, { status: "published" })).status, 200);
    }
    assert.deepEqual((await request("GET", "/api/articles")).body.map(({ title }) => title), ["Alpha", "bRavo", "zulu"]);
});

test("articles can be retrieved and missing articles return 404", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    assert.deepEqual(await request("GET", `/api/articles/${created.body.id}`), { status: 200, body: created.body });
    assert.deepEqual(await request("GET", "/api/articles/999"), { status: 404, body: { error: "Article not found" } });
});

test("patch updates each field and accepts only draft or published status", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    const path = `/api/articles/${created.body.id}`;
    assert.deepEqual((await request("PATCH", path, { title: "Updated title" })).body, { ...created.body, title: "Updated title" });
    assert.deepEqual((await request("PATCH", path, { body: "Updated body" })).body, { ...created.body, title: "Updated title", body: "Updated body" });
    assert.equal((await request("PATCH", path, { status: "published" })).body.status, "published");
    assert.equal((await request("PATCH", path, { status: "draft" })).body.status, "draft");
    assert.deepEqual(await request("PATCH", path, { status: "archived" }), { status: 400, body: { error: "status must be one of draft, published" } });
});

test("blank creation fields and updates are rejected without changing existing articles", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request, { title: " " }), { status: 400, body: { error: "title is required" } });
    assert.deepEqual(await create(request, { body: " " }), { status: 400, body: { error: "body is required" } });
    assert.deepEqual(await request("GET", "/api/articles"), { status: 200, body: [] });
    const created = await create(request);
    const path = `/api/articles/${created.body.id}`;
    await request("PATCH", path, { status: "published" });
    for (const update of [{ title: " " }, { body: " " }, { title: " ", body: values.body }]) {
        const field = update.title === " " ? "title" : "body";
        assert.deepEqual(await request("PATCH", path, update), { status: 400, body: { error: `${field} is required` } });
        assert.deepEqual(await request("GET", path), { status: 200, body: { ...created.body, status: "published" } });
    }
});
