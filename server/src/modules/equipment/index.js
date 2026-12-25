import { conflict, notFound } from "../../shared/errors.js";
import { readChoice, readId, readText } from "../../shared/validation.js";

const KINDS = ["laptop", "phone", "monitor", "other"];

export const tables = `
    CREATE TABLE IF NOT EXISTS equipment (
        id INTEGER PRIMARY KEY,
        tag TEXT NOT NULL COLLATE NOCASE UNIQUE,
        kind TEXT NOT NULL,
        model TEXT NOT NULL
    )
`;

function equipmentRow(row) {
    return { ...row, holder: null };
}

export function routes(api, db) {
    api.post("/equipment", (request, response) => {
        const tag = readText(request.body, "tag");
        const kind = readChoice(request.body, "kind", KINDS);
        const model = readText(request.body, "model");
        try {
            const result = db.prepare("INSERT INTO equipment (tag, kind, model) VALUES (?, ?, ?)").run(tag, kind, model);
            const item = db.prepare("SELECT id, tag, kind, model FROM equipment WHERE id = ?").get(Number(result.lastInsertRowid));
            response.status(201).json(equipmentRow(item));
        } catch (error) {
            if (error.code === "ERR_SQLITE_ERROR" && error.message.includes("UNIQUE constraint failed: equipment.tag")) {
                throw conflict("Tag already used");
            }
            throw error;
        }
    });

    api.get("/equipment", (request, response) => {
        const kind = readChoice(request.query, "kind", KINDS, { fallback: null });
        const items = kind === null
            ? db.prepare("SELECT id, tag, kind, model FROM equipment ORDER BY tag COLLATE NOCASE").all()
            : db.prepare("SELECT id, tag, kind, model FROM equipment WHERE kind = ? ORDER BY tag COLLATE NOCASE").all(kind);
        response.json(items.map(equipmentRow));
    });

    api.get("/equipment/:id", (request, response) => {
        const id = readId(request.params, "id");
        const item = db.prepare("SELECT id, tag, kind, model FROM equipment WHERE id = ?").get(id);
        if (item === undefined) {
            throw notFound("Item not found");
        }
        response.json(equipmentRow(item));
    });
}
