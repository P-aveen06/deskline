import { conflict, notFound } from "../../shared/errors.js";
import { readEmail, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS agents (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE
    );
    CREATE TABLE IF NOT EXISTS teams (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE
    );
    CREATE TABLE IF NOT EXISTS team_agents (
        teamId INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        agentId INTEGER NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
        PRIMARY KEY (teamId, agentId)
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

    const agentsForTeam = (teamId) => db.prepare(`
        SELECT agents.id, agents.name
        FROM team_agents JOIN agents ON agents.id = team_agents.agentId
        WHERE team_agents.teamId = ?
        ORDER BY agents.name COLLATE NOCASE
    `).all(teamId).map((agent) => ({ ...agent }));

    api.post("/teams", (request, response) => {
        const name = readText(request.body, "name");
        try {
            const result = db.prepare("INSERT INTO teams (name) VALUES (?)").run(name);
            response.status(201).json({ id: Number(result.lastInsertRowid), name, agents: [] });
        } catch (error) {
            if (error.code === "ERR_SQLITE_ERROR" && error.message.includes("UNIQUE constraint failed: teams.name")) {
                throw conflict("Team already exists");
            }
            throw error;
        }
    });

    api.put("/teams/:id/agents", (request, response) => {
        const id = readId(request.params, "id");
        const agentIds = request.body?.agentIds;
        if (!Array.isArray(agentIds) || agentIds.some((agentId) => !Number.isSafeInteger(agentId) || agentId < 1)) {
            throw notFound("Agent not found");
        }
        const team = db.prepare("SELECT id, name FROM teams WHERE id = ?").get(id);
        if (team === undefined) {
            throw notFound("Team not found");
        }
        const findAgent = db.prepare("SELECT id FROM agents WHERE id = ?");
        if (agentIds.some((agentId) => findAgent.get(agentId) === undefined)) {
            throw notFound("Agent not found");
        }
        db.exec("BEGIN");
        try {
            db.prepare("DELETE FROM team_agents WHERE teamId = ?").run(id);
            const addAgent = db.prepare("INSERT INTO team_agents (teamId, agentId) VALUES (?, ?)");
            for (const agentId of new Set(agentIds)) {
                addAgent.run(id, agentId);
            }
            db.exec("COMMIT");
        } catch (error) {
            db.exec("ROLLBACK");
            throw error;
        }
        response.json({ id: team.id, name: team.name, agents: agentsForTeam(id) });
    });

    api.get("/teams", (_request, response) => {
        const teams = db.prepare("SELECT id, name FROM teams ORDER BY name COLLATE NOCASE").all();
        response.json(teams.map((team) => ({ ...team, agents: agentsForTeam(team.id) })));
    });
}
