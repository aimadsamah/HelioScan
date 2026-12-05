import { z } from "zod";
const conf = z.enum(["high", "medium", "low"]);
export const AnalysisSchema = z.object({
  image_assessment: z.string().min(1),
  observations: z.array(z.object({ title: z.string(), description: z.string(), confidence: conf })),
  potential_anomalies: z.array(z.object({
    name: z.string(), description: z.string(),
    severity: z.enum(["low", "moderate", "high", "undetermined"]), confidence: conf,
  })),
  scientific_interpretation: z.string().min(1),
  recommendations: z.array(z.string()),
  limitations: z.array(z.string()),
  summary: z.string().min(1),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

export const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // keeps requests under typical serverless body limits

export const ImageSchema = z.object({
  mimeType: z.enum(ALLOWED_MIME),
  data: z.string().min(1).max(Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 16),
});
export const AnalyzeRequestSchema = z.object({ image: ImageSchema });
export const ChatRequestSchema = z.object({
  image: ImageSchema,
  analysis: AnalysisSchema,
  messages: z.array(z.object({ role: z.enum(["user", "model"]), text: z.string().min(1).max(4000) })).min(1).max(40),
});

/** Check magic bytes so a renamed non-image file is rejected. */
export function matchesImageSignature(b64: string, mime: string): boolean {
  const b = Buffer.from(b64.slice(0, 32), "base64");
  if (mime === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (mime === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8;
  if (mime === "image/webp") return b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP";
  return false;
}
