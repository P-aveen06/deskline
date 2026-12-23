import { notFound } from "../../shared/errors.js";
import { readChanges, readChoice, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS articles (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published'))
    )
`;

export function routes(api, db) {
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
