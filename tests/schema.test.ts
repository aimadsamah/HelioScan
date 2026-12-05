import { describe, it, expect } from "vitest";
import { AnalysisSchema, matchesImageSignature, ChatRequestSchema } from "@/lib/schema";

const ok = { image_assessment: "a", observations: [{ title: "t", description: "d", confidence: "high" }], potential_anomalies: [],
  scientific_interpretation: "s", recommendations: [], limitations: [], summary: "x" };

describe("AnalysisSchema", () => {
  it("accepts a valid analysis", () => expect(AnalysisSchema.safeParse(ok).success).toBe(true));
  it("rejects missing fields", () => expect(AnalysisSchema.safeParse({ ...ok, summary: undefined }).success).toBe(false));
  it("rejects bad enum values", () => expect(AnalysisSchema.safeParse({ ...ok, observations: [{ title: "t", description: "d", confidence: "certain" }] }).success).toBe(false));
});
describe("matchesImageSignature", () => {
  it("accepts PNG bytes", () => expect(matchesImageSignature(Buffer.from([0x89,0x50,0x4e,0x47,0,0,0,0]).toString("base64"), "image/png")).toBe(true));
  it("rejects text declared as PNG", () => expect(matchesImageSignature(Buffer.from("hello world").toString("base64"), "image/png")).toBe(false));
});
describe("ChatRequestSchema", () => {
  it("rejects empty messages", () => expect(ChatRequestSchema.safeParse({ image: { mimeType: "image/png", data: "AA" }, analysis: ok, messages: [] }).success).toBe(false));
});
