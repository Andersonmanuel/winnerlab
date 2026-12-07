import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, "public");
const HOST = process.env.RENDER === "true" ? "0.0.0.0" : "127.0.0.1";

function loadLocalEnvironment() {
  if (process.env.GEMINI_API_KEY) return;
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const name = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (name === "GEMINI_API_KEY" && value && !process.env.GEMINI_API_KEY) process.env.GEMINI_API_KEY = value;
    if (name === "GEMINI_TEXT_MODEL" && value) process.env.GEMINI_TEXT_MODEL = value;
    if (name === "GEMINI_IMAGE_MODEL" && value) process.env.GEMINI_IMAGE_MODEL = value;
    if (name === "APP_ACCESS_PASSWORD" && value && !process.env.APP_ACCESS_PASSWORD) process.env.APP_ACCESS_PASSWORD = value;
    if (name === "PORT" && value) process.env.PORT = value;
  }
}
loadLocalEnvironment();

const PORT = Number(process.env.PORT || 4173);
const TEXT_MODEL = process.env.GEMINI_TEXT_MODEL || "gemini-3.8-flash";
const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";
const STRATEGY_SCHEMA = {
  type: "object",
  properties: {
    positioning: { type: "string" },
    valueProposition: { type: "string" },
    audiences: { type: "array", items: { type: "string" } },
    funnel: { type: "array", items: { type: "object", properties: {
      stage: { type: "string" }, goal: { type: "string" }, content: { type: "string" }, format: { type: "string" }, cta: { type: "string" }
    }, required: ["stage", "goal", "content", "format", "cta"] } },
    ads: { type: "array", items: { type: "object", properties: {
      angle: { type: "string" }, headline: { type: "string" }, copy: { type: "string" }, cta: { type: "string" }
    }, required: ["angle", "headline", "copy", "cta"] } },
    objections: { type: "array", items: { type: "object", properties: {
      objection: { type: "string" }, response: { type: "string" }
    }, required: ["objection", "response"] } },
    testPlan: { type: "array", items: { type: "object", properties: {
      day: { type: "string" }, action: { type: "string" }, metric: { type: "string" }, decisionRule: { type: "string" }
    }, required: ["day", "action", "metric", "decisionRule"] } },
    creativePrompt: { type: "string" },
    riskNotes: { type: "array", items: { type: "string" } }
  },
  required: ["positioning", "valueProposition", "audiences", "funnel", "ads", "objections", "testPlan", "creativePrompt", "riskNotes"]
};
const mimeTypes = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
const requestCounts = new Map();

function sendJson(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  });
  response.end(JSON.stringify(body));
}

function readJson(request, limitBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", chunk => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(Object.assign(new Error("El archivo es demasiado grande."), { status: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch { reject(Object.assign(new Error("Solicitud inválida."), { status: 400 })); }
    });
    request.on("error", reject);
  });
}

function allowSameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const localOrigin = (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
      && Number(parsed.port || (parsed.protocol === "https:" ? 443 : 80)) === PORT;
    const requestHost = String(request.headers.host || "").toLowerCase();
    return localOrigin || Boolean(requestHost && parsed.host.toLowerCase() === requestHost);
  } catch { return false; }
}

function withinRateLimit(request) {
  const now = Date.now();
  const address = request.socket.remoteAddress || "local";
  const current = requestCounts.get(address) || { start: now, count: 0 };
  if (now - current.start > 600000) {
    current.start = now;
    current.count = 0;
  }
  current.count += 1;
  requestCounts.set(address, current);
  return current.count <= 18;
}

function hasValidAccess(request) {
  const password = process.env.APP_ACCESS_PASSWORD;
  if (!password) return process.env.RENDER !== "true";
  const match = /^Basic\s+([A-Za-z0-9+/]+={0,2})$/i.exec(request.headers.authorization || "");
  if (!match) return false;
  let credentials;
  try { credentials = Buffer.from(match[1], "base64").toString("utf8"); }
  catch { return false; }
  const separator = credentials.indexOf(":");
  if (separator < 0 || credentials.slice(0, separator) !== "winnerlab") return false;
  const actual = Buffer.from(credentials.slice(separator + 1));
  const expected = Buffer.from(password);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function requireAccess(request, response) {
  if (hasValidAccess(request)) return true;
  if (!process.env.APP_ACCESS_PASSWORD && process.env.RENDER === "true") {
    sendJson(response, 503, { error: "Configura APP_ACCESS_PASSWORD en las variables del servicio." });
    return false;
  }
  if (!withinRateLimit(request)) {
    sendJson(response, 429, { error: "Demasiados intentos. Espera unos minutos." });
    return false;
  }
  response.writeHead(401, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "WWW-Authenticate": 'Basic realm="WinnerLab", charset="UTF-8"'
  });
  response.end("WinnerLab requiere una contraseña de acceso.");
  return false;
}

async function callGemini(model, input, responseFormat) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw Object.assign(new Error("Configura GEMINI_API_KEY en las variables del servicio."), { status: 503 });
  const payload = { model, input };
  if (responseFormat) payload.response_format = responseFormat;
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(90000)
  });
  if (!response.ok) {
    const error = new Error(response.status === 429 ? "Límite de Gemini alcanzado." : "Gemini no pudo completar la solicitud.");
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }
  return response.json();
}

function outputText(result) {
  if (typeof result.output_text === "string") return result.output_text;
  return (result.steps || []).flatMap(step => step.content || []).filter(part => typeof part.text === "string").map(part => part.text).join("\n").trim();
}

function outputImage(result) {
  if (result.output_image && result.output_image.data) return result.output_image;
  for (const step of result.steps || []) {
    const found = (step.content || []).find(part => part.type === "image" && part.data);
    if (found) return { data: found.data, mime_type: found.mime_type || "image/png" };
  }
  return null;
}

function strategyPrompt(product) {
  return [
    "Eres estratega de ecommerce y creatividad de respuesta directa para pequeñas marcas latinoamericanas.",
    "Responde en español con solo JSON válido, sin markdown.",
    "No inventes ventas, reseñas, certificaciones, resultados, beneficios clínicos, garantías ni datos de mercado.",
    "Usa los hechos compartidos. Si falta evidencia, dilo y recomienda una prueba pequeña.",
    "No cambies los cálculos de margen y CPA, que ya hace la aplicación.",
    "Devuelve exactamente este esquema:",
    '{"positioning":"string","valueProposition":"string","audiences":["string"],"funnel":[{"stage":"Descubrimiento|Consideración|Conversión","goal":"string","content":"string","format":"string","cta":"string"}],"ads":[{"angle":"string","headline":"string","copy":"string","cta":"string"}],"objections":[{"objection":"string","response":"string"}],"testPlan":[{"day":"string","action":"string","metric":"string","decisionRule":"string"}],"creativePrompt":"string","riskNotes":["string"]}',
    "Incluye tres públicos, las tres etapas del embudo, tres anuncios, tres objeciones y una prueba de cinco días.",
    "Cada paso de la prueba debe incluir una métrica observable y regla concreta para continuar, ajustar o parar.",
    "Copies breves, listos para el canal seleccionado, CTA claro y sin urgencia falsa.",
    "Información entregada por el usuario:",
    JSON.stringify(product)
  ].join("\n");
}

async function handleApi(request, response, route) {
  if (!allowSameOrigin(request)) return sendJson(response, 403, { error: "Origen no permitido." });
  if (!withinRateLimit(request)) return sendJson(response, 429, { error: "Demasiadas solicitudes. Espera unos minutos." });
  if (route === "/api/status" && request.method === "GET") return sendJson(response, 200, { configured: Boolean(process.env.GEMINI_API_KEY) });
  if (request.method !== "POST") return sendJson(response, 405, { error: "Método no permitido." });
  try {
    if (route === "/api/strategy") {
      const body = await readJson(request, 96 * 1024);
      if (!body.product || typeof body.product.name !== "string" || !body.product.name.trim()) return sendJson(response, 400, { error: "Escribe el nombre del producto." });
      const result = await callGemini(TEXT_MODEL, strategyPrompt(body.product), { type: "text", mime_type: "application/json", schema: STRATEGY_SCHEMA });
      const raw = outputText(result).replace(/^\s*\x60{3}(?:json)?/i, "").replace(/\x60{3}\s*$/i, "").trim();
      try { return sendJson(response, 200, { strategy: JSON.parse(raw) }); }
      catch { return sendJson(response, 502, { error: "La respuesta llegó incompleta. Genera la estrategia otra vez." }); }
    }
    if (route === "/api/flyer-image") {
      const body = await readJson(request, 7 * 1024 * 1024);
      const product = body.product || {};
      const prompt = [
        "Create a premium photorealistic commercial campaign visual for a Latin American social media advertisement.",
        "Show the product as the focal point, styled tastefully for its real use case, portrait composition with clean space for text.",
        "No lettering, logos, watermark, invented certification, packaging text, or unsupported claims.",
        "Product: " + String(product.name || "product").slice(0, 100),
        "Facts and materials: " + String(product.description || "").slice(0, 500),
        "Audience: " + String(product.audience || "").slice(0, 240),
        "Art direction: " + String(product.creativePrompt || "").slice(0, 600)
      ].join("\n");
      const input = [{ type: "text", text: prompt }];
      if (typeof body.referenceData === "string" && /^[A-Za-z0-9+/]{1,4000000}={0,2}$/.test(body.referenceData)) {
        const mime = ["image/png", "image/jpeg", "image/webp"].includes(body.referenceMime) ? body.referenceMime : "image/jpeg";
        input.push({ type: "image", mime_type: mime, data: body.referenceData });
      }
      const ratio = ["4:5", "9:16", "1:1"].includes(body.aspectRatio) ? body.aspectRatio : "4:5";
      const result = await callGemini(IMAGE_MODEL, input, { type: "image", aspect_ratio: ratio, image_size: "1K" });
      const image = outputImage(result);
      if (!image) return sendJson(response, 502, { error: "Gemini no devolvió una imagen." });
      return sendJson(response, 200, { image: "data:" + image.mime_type + ";base64," + image.data });
    }
    return sendJson(response, 404, { error: "Ruta no encontrada." });
  } catch (error) {
    const status = Number(error.status) || (error.name === "TimeoutError" ? 504 : 500);
    const message = status === 503
      ? "Configura GEMINI_API_KEY en las variables del servicio para activar Gemini."
      : status === 429
        ? "Gemini alcanzó el límite temporal. Revisa tu cuota e inténtalo más tarde."
        : status === 504
          ? "La solicitud tardó demasiado. Intenta de nuevo."
          : status === 413
            ? "La solicitud es muy grande. Usa una imagen más pequeña."
            : error.message || "Ocurrió un error al generar el contenido.";
    return sendJson(response, status, { error: message });
  }
}

const server = http.createServer((request, response) => {
  if (!requireAccess(request, response)) return;
  let url;
  try { url = new URL(request.url, "http://" + HOST); }
  catch { response.writeHead(400); response.end("Solicitud inválida"); return; }
  if (url.pathname.startsWith("/api/")) {
    void handleApi(request, response, url.pathname);
    return;
  }
  let relative;
  try { relative = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, ""); }
  catch { response.writeHead(400); response.end("Ruta inválida"); return; }
  const filePath = path.resolve(PUBLIC, relative);
  if (!filePath.startsWith(PUBLIC + path.sep) && filePath !== path.join(PUBLIC, "index.html")) {
    response.writeHead(403); response.end("Forbidden"); return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) { response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); response.end("No encontrado"); return; }
    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    });
    response.end(data);
  });
});
server.listen(PORT, HOST, () => console.log("WinnerLab listo en http://" + HOST + ":" + PORT));

