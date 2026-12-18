import { evaluateContextWar } from "../src/engine.js";

/**
 * Vercel / Node HTTP compatible handler for POST /api/context-war
 */
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ error: "Method not allowed. Use POST /api/context-war." }));
  }

  try {
    let body = req.body;
    if (!body || typeof body === "string") {
      body = body ? JSON.parse(body) : await readJsonBody(req);
    }

    const caseId = body.caseId ?? body.case_id ?? "case-1";
    const question = body.question ?? body.query ?? "";
    const documents = body.documents ?? body.records ?? [];

    if (!Array.isArray(documents)) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ error: "`documents` must be an array of records." }));
    }

    const result = evaluateContextWar({ caseId, question, documents });
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify(result));
  } catch (err) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ error: err?.message || "Invalid JSON payload." }));
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}
