import { v } from "convex/values";
import { query } from "./_generated/server";

export const listForService = query({
  args: { serviceId: v.id("services"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("serviceObservations")
      .withIndex("by_serviceId", (q) => q.eq("serviceId", args.serviceId))
      .order("desc")
      .take(Math.min(args.limit ?? 20, 100));
  },
});
