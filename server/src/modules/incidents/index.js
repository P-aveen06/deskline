import { notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readText, readTime } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS incidents (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        impact TEXT NOT NULL CHECK (impact IN ('minor', 'major')),
        startedOn TEXT NOT NULL,
        startedAt TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'investigating'
    )
`;

export function routes(api, db) {
    api.post("/incidents", (request, response) => {
        const { body } = request;
        const title = readText(body, "title");
        const impact = readChoice(body, "impact", ["minor", "major"]);
        const startedOn = readDate(body, "startedOn");
        const startedAt = readTime(body, "startedAt");
        const result = db.prepare(`
            INSERT INTO incidents (title, impact, startedOn, startedAt)
            VALUES (?, ?, ?, ?)
        `).run(title, impact, startedOn, startedAt);
        const incident = db.prepare("SELECT id, title, impact, startedOn, startedAt, status FROM incidents WHERE id = ?")
            .get(Number(result.lastInsertRowid));
        response.status(201).json({ ...incident });
    });

    api.get("/incidents", (_request, response) => {
        const incidents = db.prepare(`
            SELECT id, title, impact, startedOn, startedAt, status
            FROM incidents ORDER BY startedOn DESC, startedAt DESC, id DESC
        `).all();
        response.json(incidents.map((incident) => ({ ...incident })));
    });

    api.get("/incidents/:id", (request, response) => {
        const id = readId(request.params, "id");
        const incident = db.prepare("SELECT id, title, impact, startedOn, startedAt, status FROM incidents WHERE id = ?").get(id);
        if (incident === undefined) {
            throw notFound("Incident not found");
        }
        response.json({ ...incident });
    });
}
