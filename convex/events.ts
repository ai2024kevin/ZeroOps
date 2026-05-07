import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";

const level = v.union(v.literal("info"), v.literal("warning"), v.literal("error"));

async function audit(ctx: any, action: string, input: unknown, status: "ok" | "error" | "needs_review", err?: string) {
  try {
    await ctx.runMutation(internal.audit.writeInternal, {
      action, input, output: status, status, error: err, durationMs: 0,
      requestId: `ui_${Date.now()}`, actorType: "user",
    });
  } catch {}
}

export const createManual = mutation({
  args: { service: v.string(), level, message: v.string(), ts: v.optional(v.string()) },
  handler: async (ctx, args) => {
    if (args.service.trim().length === 0) throw new Error("SERVICE_REQUIRED");
    if (args.message.trim().length === 0) throw new Error("MESSAGE_REQUIRED");
    const eventId = await ctx.db.insert("events", {
      createdAt: Date.now(),
      service: args.service.trim(),
      level: args.level,
      message: args.message.trim(),
      ts: args.ts,
      source: "manual",
      metadata: {},
    });
    await audit(ctx, "events.create", { service: args.service, level: args.level, message: args.message }, "ok");
    return { status: "ok", eventId };
  },
});

export const list = query({
  args: { service: v.optional(v.string()), level: v.optional(level), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = Math.min(args.limit ?? 100, 200);
    if (args.service && args.level) {
      return await ctx.db.query("events").withIndex("by_service").filter((q) => q.eq(q.field("service"), args.service!)).filter((q) => q.eq(q.field("level"), args.level!)).order("desc").take(limit);
    }
    if (args.service) {
      return await ctx.db.query("events").withIndex("by_service").filter((q) => q.eq(q.field("service"), args.service!)).order("desc").take(limit);
    }
    if (args.level) {
      return await ctx.db.query("events").withIndex("by_level", (q) => q.eq("level", args.level!)).order("desc").take(limit);
    }
    return await ctx.db.query("events").withIndex("by_createdAt").order("desc").take(limit);
  },
});

export const listServices = query({
  handler: async (ctx) => {
    const events = await ctx.db.query("events").order("desc").take(500);
    return [...new Set(events.map((e) => e.service))].sort();
  },
});
