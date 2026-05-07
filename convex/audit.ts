import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";

export const writeInternal = internalMutation({
  args: {
    action: v.string(),
    input: v.any(),
    output: v.any(),
    status: v.union(v.literal("ok"), v.literal("error"), v.literal("needs_review")),
    error: v.optional(v.string()),
    durationMs: v.number(),
    requestId: v.string(),
    actorType: v.union(v.literal("user"), v.literal("collector"), v.literal("system")),
    actorId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("auditRuns", { createdAt: Date.now(), ...args });
  },
});

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db.query("auditRuns").withIndex("by_createdAt").order("desc").take(Math.min(args.limit ?? 50, 200));
  },
});
