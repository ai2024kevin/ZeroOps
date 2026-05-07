import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";

async function audit(ctx: any, action: string, input: unknown, status: "ok" | "error" | "needs_review", err?: string) {
  try {
    await ctx.runMutation(internal.audit.writeInternal, {
      action, input, output: status, status, error: err, durationMs: 0,
      requestId: `ui_${Date.now()}`, actorType: "user",
    });
  } catch {}
}

export function normalizeIncidentSummary(summary?: string) {
  const trimmed = summary?.trim();
  return trimmed ? trimmed : undefined;
}

export const create = mutation({
  args: { title: v.string(), eventIds: v.array(v.id("events")) },
  handler: async (ctx, args) => {
    if (args.title.trim().length === 0) throw new Error("TITLE_REQUIRED");
    if (args.eventIds.length < 2) throw new Error("INSUFFICIENT_EVIDENCE");
    if (new Set(args.eventIds).size !== args.eventIds.length) throw new Error("DUPLICATE_EVIDENCE");

    const existingEvents = await Promise.all(args.eventIds.map((eventId) => ctx.db.get(eventId)));
    if (existingEvents.some((event) => event == null)) throw new Error("EVENT_NOT_FOUND");
    const incidentId = await ctx.db.insert("incidents", {
      createdAt: Date.now(),
      title: args.title.trim(),
      status: "open",
      needsReview: false,
    });
    for (const eventId of args.eventIds) {
      await ctx.db.insert("incidentEvents", { createdAt: Date.now(), incidentId, eventId });
    }
    await audit(ctx, "incidents.create", { title: args.title, eventCount: args.eventIds.length }, "ok");
    return { status: "ok", incidentId };
  },
});

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const incidents = await ctx.db.query("incidents").withIndex("by_createdAt").order("desc").take(Math.min(args.limit ?? 50, 200));

    return await Promise.all(
      incidents.map(async (incident) => {
        const links = await ctx.db.query("incidentEvents").withIndex("by_incidentId", (q) => q.eq("incidentId", incident._id)).collect();
        const linkedEvents = await Promise.all(links.map((link) => ctx.db.get(link.eventId)));
        const affectedServices = Array.from(new Set(linkedEvents.flatMap((event) => (event?.service ? [event.service] : []))));

        return {
          ...incident,
          eventCount: links.length,
          affectedServices: Array.from(affectedServices),
        };
      }),
    );
  },
});

export const get = query({
  args: { incidentId: v.id("incidents") },
  handler: async (ctx, args) => {
    const incident = await ctx.db.get(args.incidentId);
    if (!incident) return null;
    const links = await ctx.db.query("incidentEvents").withIndex("by_incidentId", (q) => q.eq("incidentId", args.incidentId)).collect();
    const events = (await Promise.all(links.map((link) => ctx.db.get(link.eventId)))).filter((event) => event != null);
    const diagnoses = await ctx.db.query("diagnoses").withIndex("by_incidentId", (q) => q.eq("incidentId", args.incidentId)).order("desc").take(5);
    return { incident, events, diagnoses };
  },
});

export const remove = mutation({
  args: { incidentId: v.id("incidents") },
  handler: async (ctx, args) => {
    const links = await ctx.db.query("incidentEvents").withIndex("by_incidentId", (q) => q.eq("incidentId", args.incidentId)).collect();
    await Promise.all(links.map((link) => ctx.db.delete(link._id)));
    const diagnoses = await ctx.db.query("diagnoses").withIndex("by_incidentId", (q) => q.eq("incidentId", args.incidentId)).collect();
    await Promise.all(diagnoses.map((d) => ctx.db.delete(d._id)));
    await ctx.db.delete(args.incidentId);
    await audit(ctx, "incidents.remove", { incidentId: args.incidentId }, "ok");
  },
});
