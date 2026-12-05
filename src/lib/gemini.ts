import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { AnalysisSchema, type Analysis } from "./schema";

export class AppError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export const getModel = () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
export const isConfigured = () => Boolean(process.env.GEMINI_API_KEY);
const ANALYSIS_FALLBACK_MODEL = "gemini-3.6-flash";

const client = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new AppError(500, "missing_key", "The Gemini API key is not configured on the server. Set GEMINI_API_KEY and restart.");
  return new GoogleGenAI({ apiKey });
};

const RULES = `You are an expert scientific assistant specialized in photovoltaic thermal imaging, solar panel diagnostics, infrared thermography, and photovoltaic engineering.

Examine the image carefully. Describe the overall thermal appearance, visible temperature distribution patterns, potential hotspots, suspicious anomalies, and possible PV defects ONLY where visible evidence supports them. Explain plausible causes, possible performance implications, and suggest further measurements or inspections.

Accuracy rules:
- Separate directly visible observations, possible defects, hypotheses, and conclusions that cannot be established from the image alone.
- Never present a potential defect as a confirmed diagnosis. Never force a classification when evidence is insufficient.
- Never invent temperature values. If no readable temperature scale or radiometric metadata is visible, state that precise temperatures cannot be established.
- Account for emissivity, reflections, ambient temperature, irradiance, camera calibration, and color palette/processing.
- If the image is not a photovoltaic thermal image, say so clearly in image_assessment and leave anomalies empty. If quality is insufficient, say so and request a better image.
- Confidence describes your certainty in the visual reading, not the probability that a physical defect exists.`;

const JSON_CONTRACT = `Respond with ONLY a JSON object (no markdown) with exactly these keys:
image_assessment (string), observations (array of {title, description, confidence: "high"|"medium"|"low"}),
potential_anomalies (array of {name, description, severity: "low"|"moderate"|"high"|"undetermined", confidence: "high"|"medium"|"low"}),
scientific_interpretation (string), recommendations (string[]), limitations (string[]), summary (short scientific paragraph).
Use empty arrays when nothing is supported by the image.`;

type Img = { mimeType: string; data: string };
const imgPart = (i: Img) => ({ inlineData: { mimeType: i.mimeType, data: i.data } });

function mapError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  const msg = String((e as any)?.message ?? e);
  const status = Number((e as any)?.status ?? (e as any)?.code ?? 0);
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate/i.test(msg)) return new AppError(429, "rate_limited", "Gemini rate limit reached. Wait a moment and retry.");
  if (status === 400 && /API key|API_KEY/i.test(msg) || status === 401 || status === 403 || /API key not valid|API_KEY_INVALID/i.test(msg)) return new AppError(502, "invalid_key", "Gemini rejected the API key. Check GEMINI_API_KEY.");
  if (status === 503 || /UNAVAILABLE|high demand/i.test(msg)) return new AppError(503, "unavailable", "Gemini is experiencing high demand. Wait briefly and try again.");
  if (/abort|timeout|timed out/i.test(msg)) return new AppError(504, "timeout", "Gemini took too long to respond. Retry.");
  if (status === 404) return new AppError(502, "bad_model", "The configured GEMINI_MODEL was not found.");
  return new AppError(502, "upstream", "Gemini is unavailable or returned an error. Retry shortly.");
}

function getErrorDetails(e: unknown) {
  if (!(e instanceof Error)) return { name: typeof e, message: String(e).slice(0, 300) };
  const apiError = e as Error & { status?: unknown; code?: unknown };
  return {
    name: e.name,
    status: typeof apiError.status === "number" ? apiError.status : undefined,
    code: typeof apiError.code === "string" || typeof apiError.code === "number" ? apiError.code : undefined,
    message: e.message.slice(0, 300),
  };
}

async function generate(args: Parameters<GoogleGenAI["models"]["generateContent"]>[0], timeoutMs = 55_000) {
  const startedAt = Date.now();
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    return await client().models.generateContent({
      ...args,
      config: {
        ...args.config,
        httpOptions: {
          ...args.config?.httpOptions,
          retryOptions: { ...args.config?.httpOptions?.retryOptions, attempts: 6 },
        },
        abortSignal: ac.signal,
      },
    });
  } catch (e) {
    console.error("[gemini] generateContent failed", {
      model: args.model,
      elapsedMs: Date.now() - startedAt,
      ...getErrorDetails(e),
    });
    throw mapError(e);
  } finally { clearTimeout(t); }
}

function analysisRequest(image: Img, model: string): Parameters<GoogleGenAI["models"]["generateContent"]>[0] {
  return {
    model,
    contents: [{ role: "user", parts: [imgPart(image), { text: "Analyze this thermal image of a photovoltaic panel.\n" + JSON_CONTRACT }] }],
    config: {
      systemInstruction: RULES,
      responseMimeType: "application/json",
      temperature: 0.2,
      maxOutputTokens: 2048,
      ...(model.startsWith("gemini-3.") ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      ...(model.startsWith("gemini-2.5-") ? { thinkingConfig: { thinkingBudget: 1024 } } : {}),
    },
  };
}

export async function analyzeImage(image: Img): Promise<Analysis> {
  const model = getModel();
  const startedAt = Date.now();
  let res;
  try {
    res = await generate(analysisRequest(image, model));
  } catch (e) {
    const remaining = 55_000 - (Date.now() - startedAt);
    if (!(e instanceof AppError) || e.status !== 503 || model === ANALYSIS_FALLBACK_MODEL || remaining <= 0) throw e;
    console.warn("[gemini] configured model overloaded; retrying analysis with fallback", {
      model,
      fallbackModel: ANALYSIS_FALLBACK_MODEL,
    });
    res = await generate(analysisRequest(image, ANALYSIS_FALLBACK_MODEL), remaining);
  }
  const text = (res.text ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new AppError(502, "bad_json", "Gemini returned a malformed response. Retry the analysis."); }
  const parsed = AnalysisSchema.safeParse(raw);
  if (!parsed.success) throw new AppError(502, "bad_schema", "Gemini returned an incomplete analysis. Retry the analysis.");
  return parsed.data;
}

export async function chat(image: Img, analysis: Analysis, messages: { role: "user" | "model"; text: string }[]): Promise<string> {
  if (messages[messages.length - 1].role !== "user") throw new AppError(400, "bad_request", "The last message must come from the user.");
  const ctx = `Context: the user analyzed the attached thermal PV image. The earlier analysis (JSON) was:\n${JSON.stringify(analysis)}\n\nAnswer follow-up questions about this image and analysis.`;
  const res = await generate({
    model: getModel(),
    contents: [
      { role: "user", parts: [imgPart(image), { text: ctx }] },
      { role: "model", parts: [{ text: "Understood. I will answer based on this image and analysis." }] },
      ...messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
    ],
    config: {
      systemInstruction: RULES + "\n\nYou are now a conversational assistant. Be clear and professional, explain concepts when useful, distinguish observations from hypotheses, acknowledge uncertainty, never invent measurements or defects, and explain any departure from the earlier analysis. Plain text, concise.",
      temperature: 0.4,
    },
  });
  const out = res.text?.trim();
  if (!out) throw new AppError(502, "empty", "Gemini returned an empty reply. Retry.");
  return out;
}
