import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS saved_replies (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL COLLATE NOCASE UNIQUE,
        text TEXT NOT NULL,
        uses INTEGER NOT NULL DEFAULT 0
    )
`;

export function routes(api, db) {
    api.post("/saved-replies", (request, response) => {
        const title = readText(request.body, "title");
        const text = readText(request.body, "text");
        if (text.length > 1000) {
            throw badRequest("text must be at most 1000 characters");
        }
        try {
            const result = db.prepare("INSERT INTO saved_replies (title, text) VALUES (?, ?)").run(title, text);
            const reply = db.prepare("SELECT id, title, text, uses FROM saved_replies WHERE id = ?").get(Number(result.lastInsertRowid));
            response.status(201).json({ ...reply });
        } catch (error) {
            if (error.code === "ERR_SQLITE_ERROR" && error.message.includes("UNIQUE constraint failed: saved_replies.title")) {
                throw conflict("Title already used");
            }
            throw error;
        }
    });

    api.get("/saved-replies", (_request, response) => {
        const replies = db.prepare("SELECT id, title, text, uses FROM saved_replies ORDER BY title COLLATE NOCASE").all();
        response.json(replies.map((reply) => ({ ...reply })));
    });

    api.delete("/saved-replies/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM saved_replies WHERE id = ?").run(id);
        if (result.changes === 0) {
            throw notFound("Saved reply not found");
        }
        response.status(204).end();
    });
}

