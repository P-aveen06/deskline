import { conflict, notFound } from "../../shared/errors.js";
import { readChanges, readEmail, readId, readText } from "../../shared/validation.js";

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

    api.get("/contacts/:id", (request, response) => {
        const id = readId(request.params, "id");
        const contact = db.prepare("SELECT id, name, email, company, phone FROM contacts WHERE id = ?").get(id);
        if (!contact) {
            throw notFound("Contact not found");
        }
        response.json({ ...contact });
    });

    api.patch("/contacts/:id", (request, response) => {
        const id = readId(request.params, "id");
        const changes = readChanges(request.body, {
            name: readText,
            email: readEmail,
            company: (body, field) => body[field] === null ? null : readText(body, field),
            phone: readText,
        });
        if (Object.keys(changes).length === 0) {
            const current = db.prepare("SELECT id, name, email, company, phone FROM contacts WHERE id = ?").get(id);
            if (!current) {
                throw notFound("Contact not found");
            }
            response.json({ ...current });
            return;
        }
        try {
            const assignments = Object.keys(changes).map((field) => `${field} = ?`).join(", ");
            const result = db.prepare(`UPDATE contacts SET ${assignments} WHERE id = ?`).run(...Object.values(changes), id);
            if (result.changes === 0) {
                throw notFound("Contact not found");
            }
        } catch (error) {
            if (error.code === "ERR_SQLITE_ERROR" && error.message.includes("UNIQUE constraint failed: contacts.email")) {
                throw conflict("Email already used");
            }
            throw error;
        }
        response.json({ ...db.prepare("SELECT id, name, email, company, phone FROM contacts WHERE id = ?").get(id) });
    });

    api.delete("/contacts/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM contacts WHERE id = ?").run(id);
        if (result.changes === 0) {
            throw notFound("Contact not found");
        }
        response.status(204).end();
    });

    api.get("/companies", (_request, response) => {
        const companies = db.prepare(`
            SELECT company AS name, COUNT(*) AS contactCount FROM contacts
            WHERE company IS NOT NULL GROUP BY company ORDER BY company COLLATE NOCASE
        `).all();
        response.json(companies.map((company) => ({ ...company })));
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
