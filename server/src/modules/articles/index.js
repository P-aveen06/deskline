import { notFound } from "../../shared/errors.js";
import { readBoolean, readChanges, readChoice, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS articles (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
        yes_votes INTEGER NOT NULL DEFAULT 0,
        no_votes INTEGER NOT NULL DEFAULT 0
    )
`;

export function routes(api, db) {
    api.get("/help", (request, response) => {
        const query = readText(request.query, "q", { optional: true });
        const articles = query === null
            ? db.prepare("SELECT id, title, body FROM articles WHERE status = 'published' ORDER BY title COLLATE NOCASE").all()
            : db.prepare("SELECT id, title, body FROM articles WHERE status = 'published' AND (LOWER(title) LIKE LOWER(?) OR LOWER(body) LIKE LOWER(?)) ORDER BY CASE WHEN LOWER(title) LIKE LOWER(?) THEN 0 ELSE 1 END, title COLLATE NOCASE").all(`%${query}%`, `%${query}%`, `%${query}%`);
        response.json(articles.map((article) => ({ ...article })));
    });

    api.post("/help/:id/votes", (request, response) => {
        const id = readId(request.params, "id");
        const helpful = readBoolean(request.body, "helpful");
        const article = db.prepare("SELECT id FROM articles WHERE id = ? AND status = 'published'").get(id);
        if (article === undefined) throw notFound("Article not found");
        const column = helpful ? "yes_votes" : "no_votes";
        const counts = db.prepare(`UPDATE articles SET ${column} = ${column} + 1 WHERE id = ? RETURNING yes_votes, no_votes`).get(id);
        response.status(201).json({ yes: counts.yes_votes, no: counts.no_votes });
    });

    api.post("/articles", (request, response) => {
        const title = readText(request.body, "title");
        const body = readText(request.body, "body");
        const result = db.prepare("INSERT INTO articles (title, body) VALUES (?, ?)").run(title, body);
        const article = db.prepare("SELECT id, title, body, status FROM articles WHERE id = ?").get(Number(result.lastInsertRowid));
        response.status(201).json({ ...article });
    });

    api.get("/articles", (_request, response) => {
        const articles = db.prepare("SELECT id, title, body, status FROM articles WHERE status = 'published' ORDER BY title COLLATE NOCASE").all();
        response.json(articles.map((article) => ({ ...article })));
    });

    api.get("/articles/:id", (request, response) => {
        const id = readId(request.params, "id");
        const article = db.prepare("SELECT id, title, body, status FROM articles WHERE id = ?").get(id);
        if (article === undefined) {
            throw notFound("Article not found");
        }
        response.json({ ...article });
    });

    api.patch("/articles/:id", (request, response) => {
        const id = readId(request.params, "id");
        const existing = db.prepare("SELECT id FROM articles WHERE id = ?").get(id);
        if (existing === undefined) {
            throw notFound("Article not found");
        }
        const changes = readChanges(request.body, {
            title: readText,
            body: readText,
            status: (body, field) => readChoice(body, field, ["draft", "published"]),
        });
        const fields = Object.keys(changes);
        if (fields.length > 0) {
            const assignments = fields.map((field) => `${field} = ?`).join(", ");
            db.prepare(`UPDATE articles SET ${assignments} WHERE id = ?`).run(...fields.map((field) => changes[field]), id);
        }
        const article = db.prepare("SELECT id, title, body, status FROM articles WHERE id = ?").get(id);
        response.json({ ...article });
    });
}
