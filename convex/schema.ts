import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  ...authTables,
  services: defineTable({
    createdAt: v.number(),
    updatedAt: v.number(),
    name: v.string(),
    source: v.union(v.literal("docker"), v.literal("host"), v.literal("manual")),
    externalId: v.optional(v.string()),
    composeProject: v.optional(v.string()),
    composeService: v.optional(v.string()),
    image: v.optional(v.string()),
    ports: v.array(v.string()),
    labels: v.any(),
    monitoringState: v.union(v.literal("discovered"), v.literal("monitored"), v.literal("muted"), v.literal("ignored")),
    lastSeenAt: v.optional(v.number()),
    lastStatus: v.optional(v.string()),
    health: v.optional(v.string()),
    criticality: v.union(v.literal("normal"), v.literal("critical")),
    notes: v.optional(v.string()),
  })
    .index("by_name", ["name"])
    .index("by_source", ["source"])
    .index("by_monitoringState", ["monitoringState"])
    .index("by_lastSeenAt", ["lastSeenAt"])
    .index("by_composeProject", ["composeProject"]),
  serviceObservations: defineTable({
    createdAt: v.number(),
    serviceId: v.id("services"),
    snapshotId: v.id("serviceSnapshots"),
    status: v.string(),
    health: v.optional(v.string()),
    image: v.optional(v.string()),
    ports: v.array(v.string()),
    labelsHash: v.string(),
    restartCount: v.optional(v.number()),
    logsTail: v.optional(v.string()),
    changeSummary: v.array(v.string()),
    severity: v.union(v.literal("info"), v.literal("warning"), v.literal("error")),
  })
    .index("by_serviceId", ["serviceId"])
    .index("by_snapshotId", ["snapshotId"])
    .index("by_createdAt", ["createdAt"])
    .index("by_severity", ["severity"]),
  events: defineTable({
    createdAt: v.number(),
    service: v.string(),
    level: v.union(v.literal("info"), v.literal("warning"), v.literal("error")),
    message: v.string(),
    ts: v.optional(v.string()),
    source: v.union(v.literal("manual"), v.literal("docker_snapshot"), v.literal("host_snapshot"), v.literal("system")),
    metadata: v.any(),
    createdBy: v.optional(v.string()),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_service", ["service"])
    .index("by_level", ["level"])
    .index("by_source", ["source"]),
  serviceSnapshots: defineTable({
    createdAt: v.number(),
    source: v.string(),
    snapshot: v.any(),
    containersSeen: v.number(),
    problemCount: v.number(),
    collectorVersion: v.string(),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_source", ["source"]),
  incidents: defineTable({
    createdAt: v.number(),
    title: v.string(),
    status: v.union(v.literal("open"), v.literal("closed")),
    summary: v.optional(v.string()),
    needsReview: v.boolean(),
    createdBy: v.optional(v.string()),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_status", ["status"])
    .index("by_needsReview", ["needsReview"]),
  incidentEvents: defineTable({
    createdAt: v.number(),
    incidentId: v.id("incidents"),
    eventId: v.id("events"),
  })
    .index("by_incidentId", ["incidentId"])
    .index("by_eventId", ["eventId"]),
  diagnoses: defineTable({
    createdAt: v.number(),
    incidentId: v.id("incidents"),
    diagnosis: v.any(),
    needsReview: v.boolean(),
    error: v.optional(v.string()),
    durationMs: v.number(),
  })
    .index("by_incidentId", ["incidentId"])
    .index("by_createdAt", ["createdAt"])
    .index("by_needsReview", ["needsReview"]),
  auditRuns: defineTable({
    createdAt: v.number(),
    action: v.string(),
    input: v.any(),
    output: v.any(),
    status: v.union(v.literal("ok"), v.literal("error"), v.literal("needs_review")),
    error: v.optional(v.string()),
    durationMs: v.number(),
    requestId: v.string(),
    actorType: v.union(v.literal("user"), v.literal("collector"), v.literal("system")),
    actorId: v.optional(v.string()),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_action", ["action"])
    .index("by_status", ["status"])
    .index("by_requestId", ["requestId"]),
});
