import { v } from "convex/values";
import { action, internalMutation } from "./_generated/server";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

export function fallbackDiagnosis(reason: string) {
  return {
    root_cause_hypothesis: "Недостаточно данных для надежной гипотезы.",
    confidence: "low",
    affected_services: [],
    evidence: [],
    next_steps: ["Собрать больше логов по сервису", "Проверить статус контейнера", "Проверить последние изменения деплоя"],
    missing_data: ["Логи", "Метрики", "История деплоя"],
    needs_review: true,
    review_reason: reason,
  };
}

export function validateDiagnosis(value: unknown) {
  if (!value || typeof value !== "object") return fallbackDiagnosis("INVALID_JSON");
  const data = value as Record<string, unknown>;
  const confidence = data.confidence;
  const normalizedConfidence = confidence === "high" || confidence === "medium" || confidence === "low" ? confidence : "low";
  const evidence = Array.isArray(data.evidence) ? data.evidence : [];
  const needsReview = normalizedConfidence === "low" || evidence.length === 0 || data.needs_review === true;
  return {
    root_cause_hypothesis: String(data.root_cause_hypothesis ?? "Недостаточно данных для надежной гипотезы."),
    confidence: normalizedConfidence,
    affected_services: Array.isArray(data.affected_services) ? data.affected_services.map(String) : [],
    evidence,
    next_steps: Array.isArray(data.next_steps) ? data.next_steps.map(String) : ["Собрать больше фактов"],
    missing_data: Array.isArray(data.missing_data) ? data.missing_data.map(String) : [],
    needs_review: needsReview,
    review_reason: needsReview ? String(data.review_reason || "LOW_CONFIDENCE_OR_INSUFFICIENT_EVIDENCE") : null,
  };
}

export const saveDiagnosis = internalMutation({
  args: { incidentId: v.id("incidents"), diagnosis: v.any(), needsReview: v.boolean(), error: v.optional(v.string()), durationMs: v.number() },
  handler: async (ctx, args) => {
    const diagnosisId = await ctx.db.insert("diagnoses", { createdAt: Date.now(), ...args });
    await ctx.db.patch(args.incidentId, { needsReview: args.needsReview, summary: args.diagnosis.root_cause_hypothesis });
    return diagnosisId;
  },
});

export const runForIncident = action({
  args: { incidentId: v.id("incidents") },
  handler: async (ctx, args): Promise<{ status: "ok"; diagnosisId: Id<"diagnoses">; needsReview: boolean }> => {
    const started = Date.now();
    const incidentData = await ctx.runQuery(api.incidents.get, { incidentId: args.incidentId });
    if (!incidentData || incidentData.events.length < 2) {
      const diagnosis = fallbackDiagnosis("INSUFFICIENT_EVIDENCE");
      const diagnosisId: Id<"diagnoses"> = await ctx.runMutation(internal.diagnoses.saveDiagnosis, {
        incidentId: args.incidentId,
        diagnosis,
        needsReview: true,
        error: "INSUFFICIENT_EVIDENCE",
        durationMs: Date.now() - started,
      });
      return { status: "ok", diagnosisId, needsReview: true };
    }

    const apiKey = process.env.OPENAI_API_KEY;
    const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const model = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";
    if (!apiKey) {
      const diagnosis = fallbackDiagnosis("LLM_UNCONFIGURED");
      const diagnosisId: Id<"diagnoses"> = await ctx.runMutation(internal.diagnoses.saveDiagnosis, {
        incidentId: args.incidentId,
        diagnosis,
        needsReview: true,
        error: "LLM_UNCONFIGURED",
        durationMs: Date.now() - started,
      });
      return { status: "ok", diagnosisId, needsReview: true };
    }

    const prompt = `Ты — AI-оператор ZeroOps. Диагностируй инцидент по доказательствам. Верни ТОЛЬКО валидный JSON (без markdown, без пояснений) с полями: root_cause_hypothesis (строка, гипотеза на русском), confidence ("high"/"medium"/"low"), affected_services (string[]), evidence (string[], факты из доказательств на русском), next_steps (string[], действия на русском), missing_data (string[], чего не хватает), needs_review (boolean), review_reason (string|null, причина проверки на русском). Доказательства: ${JSON.stringify(incidentData)}`;
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, temperature: 0.1, messages: [{ role: "user", content: prompt }] }),
    });
    const raw = await response.json();
    let content: string = raw.choices?.[0]?.message?.content?.trim() ?? "{}";
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) content = jsonMatch[0];
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = fallbackDiagnosis("INVALID_JSON");
    }
    const diagnosis = validateDiagnosis(parsed);
    const diagnosisId: Id<"diagnoses"> = await ctx.runMutation(internal.diagnoses.saveDiagnosis, {
      incidentId: args.incidentId,
      diagnosis,
      needsReview: diagnosis.needs_review,
      error: diagnosis.needs_review ? (diagnosis.review_reason ?? "NEEDS_REVIEW") : undefined,
      durationMs: Date.now() - started,
    });
    await ctx.runMutation(internal.audit.writeInternal, {
      action: "diagnoses.run", input: { incidentId: args.incidentId }, output: { needsReview: diagnosis.needs_review }, status: diagnosis.needs_review ? "needs_review" : "ok",       error: diagnosis.needs_review ? (diagnosis.review_reason ?? undefined) : undefined, durationMs: Date.now() - started, requestId: `action_${Date.now()}`, actorType: "user",
    }).catch(() => {});
    return { status: "ok", diagnosisId, needsReview: diagnosis.needs_review };
  },
});

export const directDiagnose = action({
  args: { title: v.string(), messages: v.array(v.string()) },
  handler: async (ctx, args) => {
    const started = Date.now();
    if (args.messages.length < 2) {
      return { status: "ok", root_cause_hypothesis: "Недостаточно данных для надежной гипотезы.", confidence: "low", needs_review: true, next_steps: ["Собрать больше фактов"], missing_data: ["Логи", "Метрики"] };
    }

    const apiKey = process.env.OPENAI_API_KEY;
    const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const model = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";
    if (!apiKey) {
      return { status: "ok", root_cause_hypothesis: "Недостаточно данных для надежной гипотезы.", confidence: "low", needs_review: true, next_steps: ["Настройте OpenAI API ключ"], missing_data: [] };
    }

    const prompt = `Ты — AI-оператор ZeroOps. Диагностируй инцидент "${args.title}" по сообщениям. Верни ТОЛЬКО валидный JSON (без markdown) с полями: root_cause_hypothesis (строка, на русском), confidence ("high"/"medium"/"low"), next_steps (string[], на русском), missing_data (string[], чего не хватает), needs_review (boolean), review_reason (string|null). Сообщения: ${JSON.stringify(args.messages)}`;
    try {
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, temperature: 0.1, messages: [{ role: "user", content: prompt }] }),
      });
      const raw = await resp.json();
      let content: string = raw.choices?.[0]?.message?.content?.trim() ?? "{}";
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) content = jsonMatch[0];
      const parsed = JSON.parse(content) as Record<string, unknown>;
      const confidence = parsed.confidence === "high" || parsed.confidence === "medium" ? parsed.confidence : "low";
      const needsReview = confidence === "low" || parsed.needs_review === true;
      return {
        status: "ok",
        root_cause_hypothesis: String(parsed.root_cause_hypothesis ?? "Недостаточно данных."),
        confidence,
        next_steps: Array.isArray(parsed.next_steps) ? parsed.next_steps.map(String) : ["Собрать больше фактов"],
        missing_data: Array.isArray(parsed.missing_data) ? parsed.missing_data.map(String) : [],
        needs_review: needsReview,
        review_reason: needsReview ? String(parsed.review_reason || "LOW_CONFIDENCE") : null,
      };
    } catch {
      return { status: "ok", root_cause_hypothesis: "Недостаточно данных для надежной гипотезы.", confidence: "low", needs_review: true, next_steps: ["Собрать больше логов", "Проверить метрики"], missing_data: ["Логи", "Метрики"] };
    }
  },
});
