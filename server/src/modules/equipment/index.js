import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readText } from "../../shared/validation.js";

const KINDS = ["laptop", "phone", "monitor", "other"];

export const tables = `
    CREATE TABLE IF NOT EXISTS equipment (
        id INTEGER PRIMARY KEY,
        tag TEXT NOT NULL COLLATE NOCASE UNIQUE,
        kind TEXT NOT NULL,
        model TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS equipment_history (
        id INTEGER PRIMARY KEY,
        equipmentId INTEGER NOT NULL REFERENCES equipment(id),
        person TEXT NOT NULL,
        fromDate TEXT NOT NULL,
        toDate TEXT
    )
`;

function equipmentRow(row, db) {
    const active = db.prepare("SELECT person FROM equipment_history WHERE equipmentId = ? AND toDate IS NULL").get(row.id);
    return { ...row, holder: active?.person ?? null };
}

function getItem(db, id) {
    const item = db.prepare("SELECT id, tag, kind, model FROM equipment WHERE id = ?").get(id);
    if (item === undefined) throw notFound("Item not found");
    return item;
}

export function routes(api, db) {
    api.post("/equipment", (request, response) => {
        const tag = readText(request.body, "tag");
        const kind = readChoice(request.body, "kind", KINDS);
        const model = readText(request.body, "model");
        try {
            const result = db.prepare("INSERT INTO equipment (tag, kind, model) VALUES (?, ?, ?)").run(tag, kind, model);
            const item = db.prepare("SELECT id, tag, kind, model FROM equipment WHERE id = ?").get(Number(result.lastInsertRowid));
            response.status(201).json(equipmentRow(item, db));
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
        response.json(items.map((item) => equipmentRow(item, db)));
    });

    api.get("/equipment/:id", (request, response) => {
        const id = readId(request.params, "id");
        const item = db.prepare("SELECT id, tag, kind, model FROM equipment WHERE id = ?").get(id);
        if (item === undefined) {
            throw notFound("Item not found");
        }
        response.json(equipmentRow(item, db));
    });

    api.post("/equipment/:id/hand-out", (request, response) => {
        const id = readId(request.params, "id");
        const person = readText(request.body, "person");
        const date = readDate(request.body, "date");
        const item = getItem(db, id);
        const active = db.prepare("SELECT id FROM equipment_history WHERE equipmentId = ? AND toDate IS NULL").get(id);
        if (active !== undefined) throw conflict("Somebody already has this item");
        db.prepare("INSERT INTO equipment_history (equipmentId, person, fromDate, toDate) VALUES (?, ?, ?, NULL)").run(id, person, date);
        response.json(equipmentRow(item, db));
    });

    api.post("/equipment/:id/take-back", (request, response) => {
        const id = readId(request.params, "id");
        const date = readDate(request.body, "date");
        const item = getItem(db, id);
        const active = db.prepare("SELECT id, fromDate FROM equipment_history WHERE equipmentId = ? AND toDate IS NULL").get(id);
        if (active === undefined) throw conflict("Nobody has this item");
        if (date < active.fromDate) throw badRequest("date must not be before the hand-out");
        db.prepare("UPDATE equipment_history SET toDate = ? WHERE id = ?").run(date, active.id);
        response.json(equipmentRow(item, db));
    });

    api.get("/equipment/:id/history", (request, response) => {
        const id = readId(request.params, "id");
        getItem(db, id);
        const history = db.prepare("SELECT person, fromDate, toDate FROM equipment_history WHERE equipmentId = ? ORDER BY fromDate DESC, id DESC").all(id);
        response.json(history);
    });
}
