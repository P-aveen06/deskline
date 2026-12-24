import { conflict } from "../../shared/errors.js";
import { readEmail, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS contacts (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        company TEXT,
        phone TEXT
    )
`;

export function routes(api, db) {
    api.post("/contacts", (request, response) => {
        const name = readText(request.body, "name");
        const email = readEmail(request.body, "email");
        const company = readText(request.body, "company", { optional: true });
        const phone = readText(request.body, "phone", { optional: true });
        try {
            const result = db.prepare("INSERT INTO contacts (name, email, company, phone) VALUES (?, ?, ?, ?)")
                .run(name, email, company, phone);
            response.status(201).json({
                id: Number(result.lastInsertRowid), name, email, company, phone,
            });
        } catch (error) {
            if (error.code === "ERR_SQLITE_ERROR" && error.message.includes("UNIQUE constraint failed: contacts.email")) {
                throw conflict("Email already used");
            }
            throw error;
        }
    });

    api.get("/contacts", (request, response) => {
        const query = typeof request.query.q === "string" ? request.query.q.trim() : "";
        const contacts = query === ""
            ? db.prepare("SELECT id, name, email, company, phone FROM contacts ORDER BY name COLLATE NOCASE").all()
            : db.prepare(`
                SELECT id, name, email, company, phone FROM contacts
                WHERE name LIKE ? COLLATE NOCASE OR email LIKE ? COLLATE NOCASE OR company LIKE ? COLLATE NOCASE
                ORDER BY name COLLATE NOCASE
            `).all(`%${query}%`, `%${query}%`, `%${query}%`);
        response.json(contacts.map((contact) => ({ ...contact })));
    });
}
