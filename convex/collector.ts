import { v } from "convex/values";
import { mutation } from "./_generated/server";

const serviceCandidate = v.object({
  name: v.string(),
  source: v.optional(v.union(v.literal("docker"), v.literal("host"))),
  externalId: v.optional(v.string()),
  composeProject: v.optional(v.string()),
  composeService: v.optional(v.string()),
  image: v.optional(v.string()),
  ports: v.array(v.string()),
  labels: v.any(),
  status: v.string(),
  health: v.optional(v.string()),
  logsTail: v.optional(v.string()),
  restartCount: v.optional(v.number()),
});

export function identityKey(candidate: { composeProject?: string; composeService?: string; name: string }) {
  return candidate.composeProject && candidate.composeService ? `${candidate.composeProject}:${candidate.composeService}` : candidate.name;
}

export function severityFor(candidate: { status: string; health?: string; logsTail?: string }) {
  if (["exited", "dead"].includes(candidate.status)) return "error" as const;
  if (candidate.status === "restarting") return "warning" as const;
  if (candidate.health === "unhealthy") return "error" as const;
  if (/\b(error|exception|fatal|panic|timeout)\b/i.test(candidate.logsTail ?? "")) return "warning" as const;
  return "info" as const;
}

export const ingestSnapshot = mutation({
  args: { collectorVersion: v.string(), services: v.array(serviceCandidate) },
  handler: async (ctx, args) => {
    const now = Date.now();
      const snapshotId = await ctx.db.insert("serviceSnapshots", {
        createdAt: now,
        source: args.services[0]?.source ?? "docker",
        snapshot: args,
        containersSeen: args.services.length,
        problemCount: 0,
        collectorVersion: args.collectorVersion,
      });

    let servicesCreated = 0;
    let servicesUpdated = 0;
    let eventsCreated = 0;
    let problemCount = 0;

    for (const candidate of args.services) {
      const key = identityKey(candidate);
      const existing = await ctx.db.query("services").withIndex("by_name", (q) => q.eq("name", key)).unique();
      const monitoringState = candidate.composeProject ? "monitored" : "discovered";
      const severity = severityFor(candidate);
      const changes: string[] = [];
      let serviceId;

      if (!existing) {
        serviceId = await ctx.db.insert("services", {
          createdAt: now,
          updatedAt: now,
          name: key,
          source: candidate.source ?? "docker",
          externalId: candidate.externalId,
          composeProject: candidate.composeProject,
          composeService: candidate.composeService,
          image: candidate.image,
          ports: candidate.ports,
          labels: candidate.labels,
          monitoringState,
          lastSeenAt: now,
          lastStatus: candidate.status,
          health: candidate.health,
          criticality: "normal",
        });
        servicesCreated += 1;
        changes.push("SERVICE_DISCOVERED");
      } else {
        serviceId = existing._id;
        if (existing.image !== candidate.image) changes.push("SERVICE_IMAGE_CHANGED");
        if (existing.lastStatus !== candidate.status) changes.push("SERVICE_STATUS_CHANGED");
        if (existing.health !== candidate.health) changes.push("SERVICE_HEALTH_CHANGED");
        await ctx.db.patch(existing._id, {
          updatedAt: now,
          externalId: candidate.externalId,
          composeProject: candidate.composeProject,
          composeService: candidate.composeService,
          image: candidate.image,
          ports: candidate.ports,
          labels: candidate.labels,
          lastSeenAt: now,
          lastStatus: candidate.status,
          health: candidate.health,
        });
        servicesUpdated += 1;
      }

      await ctx.db.insert("serviceObservations", {
        createdAt: now,
        serviceId,
        snapshotId,
        status: candidate.status,
        health: candidate.health,
        image: candidate.image,
        ports: candidate.ports,
        labelsHash: JSON.stringify(candidate.labels).slice(0, 2048),
        restartCount: candidate.restartCount,
        logsTail: candidate.logsTail,
        changeSummary: changes,
        severity,
      });

      if (severity !== "info" || changes.length > 0) {
        if (severity !== "info") problemCount += 1;
        await ctx.db.insert("events", {
          createdAt: now,
          service: key,
          level: severity,
          message: changes.length > 0 ? changes.join(", ") : `Service ${candidate.status}`,
          ts: new Date(now).toISOString(),
          source: candidate.source === "host" ? "host_snapshot" : "docker_snapshot",
          metadata: { candidate, changes, snapshotId },
          createdBy: "collector",
        });
        eventsCreated += 1;
      }
    }

    await ctx.db.patch(snapshotId, { problemCount });
    await ctx.db.insert("auditRuns", {
      createdAt: now,
      action: "collector.ingestSnapshot",
      input: { services: args.services.length },
      output: { snapshotId, servicesCreated, servicesUpdated, eventsCreated, problemCount },
      status: "ok",
      durationMs: Date.now() - now,
      requestId: `collector_${now}`,
      actorType: "collector",
    });

    return { status: "ok", snapshotId, servicesSeen: args.services.length, servicesCreated, servicesUpdated, eventsCreated, problemCount };
  },
});
