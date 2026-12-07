const form = document.getElementById("product-form");
const canvas = document.getElementById("flyer-canvas");
const ctx = canvas.getContext("2d");
const toast = document.getElementById("toast");
let strategy = null;
let flyerFormat = "4:5";
let referenceData = "";
let referenceMime = "";
let generatedImage = null;
let toastTimer;
const CURRENCIES = {
  PEN: { symbol: "S/", locale: "es-PE", digits: 2 },
  MXN: { symbol: "MX$", locale: "es-MX", digits: 2 },
  COP: { symbol: "COP$", locale: "es-CO", digits: 0 },
  CLP: { symbol: "CLP$", locale: "es-CL", digits: 0 },
  USD: { symbol: "US$", locale: "en-US", digits: 2 }
};
let activeMarket = CURRENCIES.PEN;
const byId = id => document.getElementById(id);
const money = value => Number.isFinite(value) ? activeMarket.symbol + " " + value.toLocaleString(activeMarket.locale, { minimumFractionDigits: activeMarket.digits, maximumFractionDigits: activeMarket.digits }) : "—";
const compact = value => Number.isFinite(value) ? value.toLocaleString("es-PE", { maximumFractionDigits: value < 10 ? 1 : 0 }) : "—";

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 4200);
}
function readForm() {
  const el = form.elements;
  activeMarket = CURRENCIES[el.currency.value] || CURRENCIES.PEN;
  document.querySelectorAll(".with-prefix > span").forEach(symbol => { symbol.textContent = activeMarket.symbol; });
  return {
    name: el.name.value.trim(), audience: el.audience.value.trim(), market: el.market.value, currency: el.currency.value,
    description: el.description.value.trim(), difference: el.difference.value.trim(),
    proof: el.proof.value, demand: el.demand.value, shipping: el.shipping.value,
    price: Number(el.price.value) || 0, unitCost: Number(el.unitCost.value) || 0,
    shippingCost: Number(el.shippingCost.value) || 0, fulfillmentCost: Number(el.fulfillmentCost.value) || 0,
    otherCost: Number(el.otherCost.value) || 0,
    feeRate: (Number(el.feeRate.value) || 0) / 100, dailyBudget: Number(el.dailyBudget.value) || 0,
    targetProfit: Number(el.targetProfit.value) || 0, channel: el.channel.value, duration: Number(el.duration.value) || 5,
    cpm: Number(el.cpm.value) || 0, ctr: (Number(el.ctr.value) || 0) / 100, cvr: (Number(el.cvr.value) || 0) / 100
  };
}
function scoreProduct(data) {
  const contribution = data.price - data.unitCost - data.shippingCost - data.fulfillmentCost - data.otherCost - data.price * data.feeRate;
  const margin = data.price > 0 ? contribution / data.price : 0;
  const marginPoints = margin >= .55 ? 20 : margin >= .45 ? 17 : margin >= .35 ? 14 : margin >= .25 ? 10 : margin > 0 ? 5 : 0;
  const demandPoints = { idea: 2, social: 8, search: 15, sales: 20 }[data.demand] || 2;
  const proofPoints = { none: 2, demo: 12, reviews: 16, repeat: 20 }[data.proof] || 2;
  const differencePoints = data.difference.length >= 30 ? 20 : data.difference.length >= 12 ? 14 : 5;
  const shippingPoints = { easy: 20, standard: 14, complex: 5 }[data.shipping] || 14;
  return { score: Math.max(0, Math.min(100, marginPoints + demandPoints + proofPoints + differencePoints + shippingPoints)), contribution, marginPoints, demandPoints, proofPoints, differencePoints, shippingPoints };
}
function updateDashboard() {
  const data = readForm();
  const outcome = scoreProduct(data);
  const status = outcome.score >= 75 ? "Buena prioridad de prueba" : outcome.score >= 55 ? "Validar antes de escalar" : "Hay señales por resolver";
  byId("score-number").innerHTML = outcome.score + "<small>/100</small>";
  byId("score-fill").style.width = outcome.score + "%";
  byId("score-status").textContent = status;
  byId("score-caption").textContent = status === "Buena prioridad de prueba" && outcome.demandPoints < 17 ? "Buen perfil, aún falta evidencia de demanda" : status === "Buena prioridad de prueba" ? "La idea merece una prueba controlada" : status === "Validar antes de escalar" ? "Ajusta los puntos débiles primero" : "No inviertas fuerte todavía";
  byId("signal-margin").textContent = outcome.marginPoints + "/20";
  byId("signal-demand").textContent = outcome.demandPoints + "/20";
  byId("signal-proof").textContent = outcome.proofPoints + "/20";
  byId("signal-difference").textContent = outcome.differencePoints + "/20";
  byId("signal-shipping").textContent = outcome.shippingPoints + "/20";
  const contribution = outcome.contribution;
  const targetCPA = Math.max(0, contribution - data.targetProfit);
  byId("contribution-value").textContent = money(contribution);
  byId("be-cpa").textContent = contribution > 0 ? money(contribution) : "Sin margen";
  byId("be-roas").textContent = contribution > 0 ? (data.price / contribution).toFixed(2) + "×" : "No rentable";
  byId("target-cpa").textContent = contribution > 0 ? money(targetCPA) : "No disponible";
  byId("metric-warning").textContent = contribution <= 0 ? "El precio no cubre los costes declarados. Ajusta precio o costes antes de anunciar." : targetCPA === 0 ? "Tu utilidad deseada agota el margen disponible para adquirir clientes." : "CPA de equilibrio = venta menos costes variables. Incluye los costes que falten.";
  const impressions = data.cpm > 0 ? data.dailyBudget * 1000 / data.cpm : 0;
  const clicks = impressions * data.ctr;
  const orders = clicks * data.cvr;
  const cpa = orders > 0 ? data.dailyBudget / orders : Infinity;
  byId("project-impressions").textContent = compact(impressions);
  byId("project-clicks").textContent = compact(clicks);
  byId("project-orders").textContent = orders >= .1 ? orders.toFixed(1) : "<0.1";
  byId("project-cpa").textContent = Number.isFinite(cpa) ? money(cpa) : "—";
  byId("project-roas").textContent = data.dailyBudget > 0 ? (orders * data.price / data.dailyBudget).toFixed(2) + "×" : "—";
  byId("project-profit").textContent = money(orders * contribution - data.dailyBudget);
  byId("project-total-budget").textContent = money(data.dailyBudget * data.duration);
  byId("project-total-orders").textContent = (orders * data.duration).toFixed(1);
  updateObservedMetrics(data, contribution, targetCPA);
  return { data, outcome, targetCPA, impressions, clicks, orders, cpa };
}
function updateObservedMetrics(data, contribution, targetCPA) {
  const spend = Number(byId("actual-spend").value) || 0;
  const impressions = Number(byId("actual-impressions").value) || 0;
  const clicks = Number(byId("actual-clicks").value) || 0;
  const sales = Number(byId("actual-sales").value) || 0;
  const typedRevenue = Number(byId("actual-revenue").value) || 0;
  const revenue = typedRevenue > 0 ? typedRevenue : sales * data.price;
  const ctr = impressions > 0 ? clicks / impressions * 100 : NaN;
  const cvr = clicks > 0 ? sales / clicks * 100 : NaN;
  const cpa = sales > 0 ? spend / sales : NaN;
  const roas = spend > 0 ? revenue / spend : NaN;
  const profit = revenue - sales * (data.unitCost + data.shippingCost + data.fulfillmentCost + data.otherCost + data.price * data.feeRate) - spend;
  const hasData = spend > 0 || impressions > 0 || clicks > 0 || sales > 0;
  byId("actual-ctr").textContent = hasData && Number.isFinite(ctr) ? ctr.toFixed(2) + "%" : "—";
  byId("actual-cvr").textContent = hasData && Number.isFinite(cvr) ? cvr.toFixed(2) + "%" : "—";
  byId("actual-cpa").textContent = hasData && Number.isFinite(cpa) ? money(cpa) : "—";
  byId("actual-roas").textContent = hasData && Number.isFinite(roas) ? roas.toFixed(2) + "×" : "—";
  byId("actual-profit").textContent = hasData ? money(profit) : "—";
  byId("actual-cpa").title = Number.isFinite(cpa) && cpa <= targetCPA ? "Dentro de tu CPA meta." : Number.isFinite(cpa) ? "Sobre tu CPA meta configurado." : "";
}
function safeText(value, fallback) { return typeof value === "string" && value.trim() ? value.trim() : fallback; }
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function renderStrategy(result) {
  strategy = result || {};
  byId("positioning-title").textContent = safeText(strategy.positioning, "Propuesta de valor en construcción");
  byId("value-proposition").textContent = safeText(strategy.valueProposition, "Completa la ficha y vuelve a generar.");
  const audiences = byId("audiences"); audiences.replaceChildren();
  for (const item of Array.isArray(strategy.audiences) ? strategy.audiences : []) audiences.append(element("span", "audience-chip", item));
  const funnel = byId("funnel-list"); funnel.replaceChildren();
  for (const item of Array.isArray(strategy.funnel) ? strategy.funnel : []) {
    const row = element("div", "funnel-row");
    row.append(element("span", "funnel-badge " + safeText(item.stage, "").toLowerCase(), safeText(item.stage, "Etapa")));
    const body = element("div", "funnel-copy");
    body.append(element("h4", "", safeText(item.goal, "Objetivo de campaña")), element("p", "", safeText(item.content, "Crea un contenido que responda al objetivo.")));
    const meta = element("div", "funnel-meta");
    meta.textContent = "Formato: " + safeText(item.format, "Post") + " · CTA: " + safeText(item.cta, "Conoce más");
    body.append(meta); row.append(body); funnel.append(row);
  }
  const ads = byId("ads-list"); ads.replaceChildren();
  for (const item of Array.isArray(strategy.ads) ? strategy.ads : []) {
    const row = element("div", "ad-item");
    row.append(element("div", "ad-angle", safeText(item.angle, "ENFOQUE CREATIVO")));
    const copy = element("div", "ad-copy");
    copy.append(element("h4", "", safeText(item.headline, "Titular pendiente")), element("p", "", safeText(item.copy, "Copia pendiente")), element("span", "ad-cta", "CTA: " + safeText(item.cta, "Conoce más")));
    row.append(copy); ads.append(row);
  }
  const objections = byId("objections-list"); objections.replaceChildren();
  for (const item of Array.isArray(strategy.objections) ? strategy.objections : []) {
    const row = element("div", "objection-item");
    row.append(element("b", "", safeText(item.objection, "Objeción")), element("span", "", safeText(item.response, "Respuesta pendiente")));
    objections.append(row);
  }
  const plan = byId("test-plan"); plan.replaceChildren();
  for (const item of Array.isArray(strategy.testPlan) ? strategy.testPlan : []) {
    const row = element("div", "test-row");
    row.append(element("span", "test-day", safeText(item.day, "Prueba")));
    const body = document.createElement("div");
    body.append(element("p", "", safeText(item.action, "Sigue las métricas cada día.")), element("small", "", safeText(item.metric, "Observa el resultado") + " · " + safeText(item.decisionRule, "Decide con datos.")));
    row.append(body); plan.append(row);
  }
  const risks = byId("risk-notes"); risks.replaceChildren();
  for (const note of Array.isArray(strategy.riskNotes) ? strategy.riskNotes : []) risks.append(element("li", "", note));
  byId("campaign-section").classList.remove("hidden");
  byId("empty-result").classList.add("hidden");
  document.querySelectorAll(".step").forEach(step => step.classList.add("active"));
  void drawFlyer();
}
function getImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = source;
  });
}
function wrapText(context, text, maxWidth, maxLines) {
  const lines = []; let current = "";
  for (const word of String(text || "").split(/\s+/)) {
    const next = current ? current + " " + word : word;
    if (context.measureText(next).width > maxWidth && current) { lines.push(current); current = word; } else current = next;
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}
function roundedRect(context, x, y, width, height, radius) {
  context.beginPath(); context.roundRect(x, y, width, height, radius);
}
async function drawFlyer() {
  const sizes = { "4:5": [1080, 1350], "9:16": [1080, 1920], "1:1": [1080, 1080] };
  const [width, height] = sizes[flyerFormat]; canvas.width = width; canvas.height = height;
  const data = readForm(); const current = strategy || {};
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "#173f32"); gradient.addColorStop(.55, "#275b45"); gradient.addColorStop(1, "#9aaf7e");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.beginPath(); ctx.arc(width * .78, height * .39, width * .38, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(218,234,141,.15)"; ctx.beginPath(); ctx.arc(width * .76, height * .38, width * .27, 0, Math.PI * 2); ctx.fill();
  if (generatedImage || referenceData) {
    try {
      const image = await getImage(generatedImage || referenceData);
      const box = { x: width * .11, y: height * .18, w: width * .78, h: height * .39 };
      const sourceRatio = image.width / image.height; const boxRatio = box.w / box.h;
      let sx = 0, sy = 0, sw = image.width, sh = image.height;
      if (sourceRatio > boxRatio) { sw = image.height * boxRatio; sx = (image.width - sw) / 2; }
      else { sh = image.width / boxRatio; sy = (image.height - sh) / 2; }
      ctx.save(); roundedRect(ctx, box.x, box.y, box.w, box.h, 28); ctx.clip();
      ctx.drawImage(image, sx, sy, sw, sh, box.x, box.y, box.w, box.h);
      ctx.fillStyle = "rgba(20,45,33,.12)"; ctx.fillRect(box.x, box.y, box.w, box.h); ctx.restore();
    } catch { /* conserva el flyer de marca si no se puede abrir la foto */ }
  } else {
    ctx.save(); ctx.translate(width * .5, height * .365); ctx.rotate(-.12);
    ctx.fillStyle = "rgba(250,250,236,.93)"; roundedRect(ctx, -width * .185, -width * .19, width * .37, width * .38, 45); ctx.fill();
    ctx.fillStyle = "#86a37b"; ctx.beginPath(); ctx.ellipse(0, -width * .08, width * .095, width * .045, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#cad6a1"; ctx.beginPath(); ctx.ellipse(0, width * .01, width * .095, width * .038, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#405f49"; roundedRect(ctx, -width * .04, width * .105, width * .08, 11, 6); ctx.fill(); ctx.restore();
  }
  ctx.fillStyle = "#d8eb78"; ctx.font = "500 22px Consolas, monospace"; ctx.fillText("HECHO PARA TU DÍA", width * .095, height * .09);
  const title = (data.name || "Tu producto").toUpperCase();
  const top = height * .665; ctx.fillStyle = "#fffdf5"; ctx.font = "700 " + Math.round(width * .072) + "px 'Trebuchet MS', Arial, sans-serif";
  wrapText(ctx, title, width * .8, 2).forEach((line, index) => ctx.fillText(line, width * .095, top + index * width * .084));
  ctx.fillStyle = "rgba(255,255,255,.78)"; ctx.font = "400 " + Math.round(width * .027) + "px Arial, sans-serif";
  wrapText(ctx, safeText(current.valueProposition, data.description || "Diseñado para hacer más simple tu día."), width * .78, 3).forEach((line, index) => ctx.fillText(line, width * .095, top + width * .11 + index * width * .039));
  ctx.fillStyle = "#d8eb78"; ctx.font = "700 " + Math.round(width * .059) + "px 'Trebuchet MS', Arial, sans-serif";
  ctx.fillText(data.price > 0 ? money(data.price) : "Descúbrelo", width * .095, height * .86);
  const cta = (Array.isArray(current.ads) && current.ads[0] && current.ads[0].cta) || "PÍDELO HOY";
  const label = String(cta).toUpperCase().slice(0, 28); ctx.font = "600 " + Math.round(width * .022) + "px Consolas, monospace";
  const buttonWidth = Math.min(width * .52, ctx.measureText(label).width + 56);
  ctx.fillStyle = "#e8efce"; roundedRect(ctx, width * .095, height * .89, buttonWidth, height * .046, 7); ctx.fill();
  ctx.fillStyle = "#1c4b39"; ctx.fillText(label, width * .095 + 22, height * .89 + height * .03);
  ctx.fillStyle = "rgba(255,255,255,.58)"; ctx.font = "400 " + Math.round(width * .014) + "px Consolas, monospace";
  ctx.fillText(data.market.toUpperCase() + " · DISPONIBLE AHORA", width * .095, height * .967);
}
function prepareImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image(); const url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
      const buffer = document.createElement("canvas");
      buffer.width = Math.round(image.width * scale); buffer.height = Math.round(image.height * scale);
      buffer.getContext("2d").drawImage(image, 0, 0, buffer.width, buffer.height);
      URL.revokeObjectURL(url); resolve(buffer.toDataURL("image/jpeg", .82));
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("No se pudo abrir la imagen.")); };
    image.src = url;
  });
}
async function createStrategy() {
  const data = readForm(); const outcome = scoreProduct(data);
  const button = byId("generate-button"); button.disabled = true; byId("generate-button-text").textContent = "Creando estrategia…";
  try {
    const response = await fetch("/api/strategy", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: {
        name: data.name, audience: data.audience, market: data.market, description: data.description,
        difference: data.difference, proof: data.proof, demandSignal: data.demand, shippingComplexity: data.shipping,
        price: data.price, currency: data.currency, contributionBeforeAds: Number(outcome.contribution.toFixed(2)),
        targetCPA: Math.max(0, Number((outcome.contribution - data.targetProfit).toFixed(2))),
        channel: data.channel, testDays: data.duration
      } })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "No se pudo conectar con Gemini.");
    renderStrategy(result.strategy);
    byId("campaign-section").scrollIntoView({ behavior: "smooth", block: "start" });
    showToast("Estrategia creada. Los cálculos usan los datos que ingresaste.");
  } catch (error) { showToast(error.message || "No se pudo generar el plan."); }
  finally { button.disabled = false; byId("generate-button-text").textContent = "Crear mi estrategia"; }
}
async function generateVisual() {
  const data = readForm();
  if (!data.name) { showToast("Escribe primero el nombre del producto."); return; }
  const button = byId("generate-visual"); button.disabled = true; button.querySelector("span").textContent = "Creando visual…";
  try {
    const response = await fetch("/api/flyer-image", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: {
        name: data.name, audience: data.audience, description: data.description,
        creativePrompt: strategy && strategy.creativePrompt ? strategy.creativePrompt : ""
      }, aspectRatio: flyerFormat, referenceData: referenceData ? referenceData.split(",")[1] : "", referenceMime })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "No se pudo generar el visual.");
    generatedImage = result.image; await drawFlyer(); showToast("Visual creado. Descarga el flyer como PNG.");
  } catch (error) { showToast(error.message || "No se pudo crear el visual."); }
  finally { button.disabled = false; button.querySelector("span").textContent = "Crear visual con Gemini"; }
}
function downloadFlyer() {
  const data = readForm();
  if (!data.name) { showToast("Escribe primero el nombre del producto."); return; }
  void drawFlyer().then(() => {
    const link = document.createElement("a");
    link.download = "winnerlab-flyer-" + data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".png";
    link.href = canvas.toDataURL("image/png"); link.click();
  });
}

form.addEventListener("submit", event => { event.preventDefault(); updateDashboard(); void createStrategy(); });
form.addEventListener("input", () => { updateDashboard(); if (!generatedImage) void drawFlyer(); });
form.addEventListener("change", () => { updateDashboard(); if (!generatedImage) void drawFlyer(); });
document.querySelectorAll(".observed-card input").forEach(input => input.addEventListener("input", updateDashboard));
byId("regenerate-button").addEventListener("click", () => void createStrategy());
byId("generate-visual").addEventListener("click", () => void generateVisual());
byId("download-flyer").addEventListener("click", downloadFlyer);
document.querySelectorAll(".format-button").forEach(button => button.addEventListener("click", () => {
  flyerFormat = button.dataset.format;
  document.querySelectorAll(".format-button").forEach(item => item.classList.toggle("active", item === button));
  void drawFlyer();
}));
byId("reference-image").addEventListener("change", async event => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { event.target.value = ""; showToast("Elige una imagen de menos de 10 MB."); return; }
  try {
    referenceData = await prepareImage(file); referenceMime = "image/jpeg"; generatedImage = null;
    byId("upload-label").textContent = file.name; await drawFlyer();
    showToast("Foto cargada. Solo se envía a Gemini cuando generas un visual.");
  } catch (error) { showToast(error.message); }
});
fetch("/api/status").then(response => response.json()).then(status => {
  byId("connection-label").textContent = status.configured ? "Gemini conectado" : "Gemini sin configurar";
  document.querySelector(".status-dot").classList.toggle("online", status.configured);
}).catch(() => { byId("connection-label").textContent = "Modo local"; });
updateDashboard();
drawFlyer();

