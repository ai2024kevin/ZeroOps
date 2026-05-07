import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

const monitoringState = v.union(v.literal("discovered"), v.literal("monitored"), v.literal("muted"), v.literal("ignored"));

export const list = query({
  args: { monitoringState: v.optional(monitoringState), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = Math.min(args.limit ?? 50, 200);
    if (args.monitoringState) {
      return await ctx.db
        .query("services")
        .withIndex("by_monitoringState", (q) => q.eq("monitoringState", args.monitoringState!))
        .order("desc")
        .take(limit);
    }
    return await ctx.db.query("services").withIndex("by_lastSeenAt").order("desc").take(limit);
  },
});

export const setMonitoring = mutation({
  args: { serviceId: v.id("services"), monitoringState, reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.serviceId);
    if (!existing) throw new Error("SERVICE_NOT_FOUND");
    await ctx.db.patch(args.serviceId, {
      monitoringState: args.monitoringState,
      updatedAt: Date.now(),
      notes: args.reason ?? existing.notes,
    });
    return { status: "ok", serviceId: args.serviceId };
  },
});
