import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { auth } from "./auth";

const http = httpRouter();
auth.addHttpRoutes(http);

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

function error(code: string, message: string, status: number) {
  return json({ error: { code, message, details: {}, request_id: `req_${Date.now()}` } }, status);
}

function verifyCollectorKey(request: Request) {
  const expected = process.env.COLLECTOR_API_KEY;
  if (!expected) return { ok: false, response: error("collector_key_not_configured", "Collector API key is not configured", 503) };
  const actual = request.headers.get("X-Collector-Key");
  if (actual !== expected) return { ok: false, response: error("unauthorized", "Invalid collector API key", 401) };
  return { ok: true };
}

async function audit(ctx: any, action: string, input: unknown, output: unknown, status: "ok" | "error" | "needs_review", err?: string) {
  const started = Date.now();
  try {
    await ctx.runMutation(internal.audit.writeInternal, {
      action,
      input,
      output,
      status,
      error: err,
      durationMs: Date.now() - started,
      requestId: `req_${Date.now()}`,
      actorType: "user",
    });
  } catch { /* audit must never break the main flow */ }
}

http.route({
  path: "/api/v1/health",
  method: "GET",
  handler: httpAction(async (ctx) => {
    let llm = "missing";
    try {
      const result = await ctx.runAction(api.health.checkLLM, {});
      llm = result.configured ? "configured" : "missing";
    } catch { llm = "error"; }
    return json({ status: "healthy", convex: "ok", auth: "ok", collector: "unknown", docker: "unknown", llm, version: "0.1.0" });
  }),
});

http.route({
  path: "/api/v1/collector/ingest",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const auth = verifyCollectorKey(request);
    if (!auth.ok) return auth.response;
    const input = await request.json();
    try {
      const result = await ctx.runMutation(api.collector.ingestSnapshot, input);
      await audit(ctx, "collector.ingestSnapshot", input, result, "ok");
      return json(result);
    } catch (e) {
      await audit(ctx, "collector.ingestSnapshot", input, null, "error", String(e));
      return error("ingest_failed", String(e), 500);
    }
  }),
});

http.route({
  path: "/api/v1/events",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.json();
    if (!body.service || !body.message) return error("validation_failed", "service and message are required", 422);
    const level = body.level === "warning" || body.level === "error" ? body.level : "info";
    try {
      const result = await ctx.runMutation(api.events.createManual, {
        service: String(body.service), level, message: String(body.message), ts: body.ts ? String(body.ts) : undefined,
      });
      await audit(ctx, "events.create", body, result, "ok");
      return json(result, 201);
    } catch (e) {
      await audit(ctx, "events.create", body, null, "error", String(e));
      return error("create_failed", String(e), 500);
    }
  }),
});

http.route({
  path: "/api/v1/events",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const service = url.searchParams.get("service") || undefined;
    const level = url.searchParams.get("level") || undefined;
    const items = await ctx.runQuery(api.events.list, { service, level: level as any, limit: 100 });
    return json({ items, next_cursor: null });
  }),
});

http.route({
  path: "/api/v1/services",
  method: "GET",
  handler: httpAction(async (ctx) => {
    return json({ items: await ctx.runQuery(api.services.list, { limit: 100 }), next_cursor: null });
  }),
});

http.route({
  path: "/api/v1/services/discover",
  method: "POST",
  handler: httpAction(async () => error("collector_endpoint_required", "Run collector sidecar or call /api/v1/collector/ingest with a snapshot", 503)),
});

http.route({
  path: "/api/v1/audit-runs",
  method: "GET",
  handler: httpAction(async (ctx) => {
    return json({ items: await ctx.runQuery(api.audit.list, { limit: 100 }), next_cursor: null });
  }),
});

http.route({
  path: "/api/v1/incidents",
  method: "GET",
  handler: httpAction(async (ctx) => {
    return json({ items: await ctx.runQuery(api.incidents.list, { limit: 100 }), next_cursor: null });
  }),
});

http.route({
  path: "/api/v1/incidents",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.json();
    if (!body.title || !Array.isArray(body.eventIds)) return error("validation_failed", "title and eventIds are required", 422);
    if (body.eventIds.length < 2) return error("validation_failed", "at least 2 eventIds required", 422);
    try {
      const result = await ctx.runMutation(api.incidents.create, { title: String(body.title), eventIds: body.eventIds });
      await audit(ctx, "incidents.create", body, result, "ok");
      return json(result, 201);
    } catch (e) {
      await audit(ctx, "incidents.create", body, null, "error", String(e));
      return error("create_failed", String(e), 500);
    }
  }),
});

http.route({
  path: "/api/v1/diagnoses/run",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.json();
    if (!body.incidentId) return error("validation_failed", "incidentId is required", 422);
    try {
      const result = await ctx.runAction(api.diagnoses.runForIncident, { incidentId: body.incidentId });
      await audit(ctx, "diagnoses.run", body, result, result.needsReview ? "needs_review" : "ok");
      return json(result);
    } catch (e) {
      await audit(ctx, "diagnoses.run", body, null, "error", String(e));
      return error("diagnosis_failed", String(e), 500);
    }
  }),
});

http.route({
  path: "/api/v1/ai/diagnose",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.json();
    if (!body.title || !Array.isArray(body.messages) || body.messages.length < 2) {
      return error("validation_failed", "title and messages[] (min 2) are required", 422);
    }
    try {
      const result = await ctx.runAction(api.diagnoses.directDiagnose, { title: String(body.title), messages: body.messages.map(String) });
      await audit(ctx, "ai.diagnose", body, result, result.needs_review ? "needs_review" : "ok");
      return json(result);
    } catch (e) {
      await audit(ctx, "ai.diagnose", body, null, "error", String(e));
      return error("diagnosis_failed", String(e), 500);
    }
  }),
});

export default http;
