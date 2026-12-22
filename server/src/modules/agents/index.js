import { conflict, notFound } from "../../shared/errors.js";
import { readEmail, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS agents (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE
    )
`;

export function routes(api, db) {
    api.post("/agents", (request, response) => {
        const name = readText(request.body, "name");
        const email = readEmail(request.body, "email");
        try {
            const result = db.prepare("INSERT INTO agents (name, email) VALUES (?, ?)").run(name, email);
            const agent = db.prepare("SELECT id, name, email FROM agents WHERE id = ?").get(Number(result.lastInsertRowid));
            response.status(201).json({ ...agent });
        } catch (error) {
            if (error.code === "ERR_SQLITE_ERROR" && error.message.includes("UNIQUE constraint failed: agents.email")) {
                throw conflict("Email already used");
            }
            throw error;
        }
    });

    api.get("/agents", (_request, response) => {
        const agents = db.prepare("SELECT id, name, email FROM agents ORDER BY name COLLATE NOCASE").all();
        response.json(agents.map((agent) => ({ ...agent })));
    });

    api.get("/agents/:id", (request, response) => {
        const id = readId(request.params, "id");
        const agent = db.prepare("SELECT id, name, email FROM agents WHERE id = ?").get(id);
        if (agent === undefined) {
            throw notFound("Agent not found");
        }
        response.json({ ...agent });
    });
}
