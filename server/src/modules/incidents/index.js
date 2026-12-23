import { conflict, notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readText, readTime } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS incidents (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        impact TEXT NOT NULL CHECK (impact IN ('minor', 'major')),
        startedOn TEXT NOT NULL,
        startedAt TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'investigating'
    );
    CREATE TABLE IF NOT EXISTS incident_updates (
        id INTEGER PRIMARY KEY,
        incidentId INTEGER NOT NULL REFERENCES incidents(id),
        status TEXT NOT NULL,
        text TEXT NOT NULL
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

    api.post("/incidents/:id/updates", (request, response) => {
        const id = readId(request.params, "id");
        const incident = db.prepare("SELECT status FROM incidents WHERE id = ?").get(id);
        if (incident === undefined) throw notFound("Incident not found");
        if (incident.status === "resolved") throw conflict("Incident is already resolved");
        const status = readChoice(request.body, "status", ["investigating", "monitoring", "resolved"]);
        const text = readText(request.body, "text");
        const result = db.prepare("INSERT INTO incident_updates (incidentId, status, text) VALUES (?, ?, ?)")
            .run(id, status, text);
        db.prepare("UPDATE incidents SET status = ? WHERE id = ?").run(status, id);
        response.status(201).json({ id: Number(result.lastInsertRowid), status, text });
    });

    api.get("/incidents/:id/updates", (request, response) => {
        const id = readId(request.params, "id");
        if (db.prepare("SELECT id FROM incidents WHERE id = ?").get(id) === undefined) {
            throw notFound("Incident not found");
        }
        const updates = db.prepare("SELECT id, status, text FROM incident_updates WHERE incidentId = ? ORDER BY id DESC").all(id);
        response.json(updates.map((update) => ({ ...update })));
    });

    api.get("/service-status", (_request, response) => {
        const counts = db.prepare("SELECT COUNT(*) AS openCount, SUM(CASE WHEN impact = 'major' THEN 1 ELSE 0 END) AS majorCount FROM incidents WHERE status != 'resolved'").get();
        let status = "all good";
        if (counts.majorCount > 0) status = "major problems";
        else if (counts.openCount > 0) status = "minor problems";
        response.json({ status, openCount: counts.openCount });
    });
}
