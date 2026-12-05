import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { generateContentMock } = vi.hoisted(() => ({ generateContentMock: vi.fn() }));

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn(() => ({ models: { generateContent: generateContentMock } })),
  ThinkingLevel: { LOW: "LOW" },
}));

import { analyzeImage } from "@/lib/gemini";

describe("analyzeImage", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");
    generateContentMock.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("falls back to another Gemini model when the configured model is overloaded", async () => {
    const analysis = {
      image_assessment: "Thermal PV image",
      observations: [],
      potential_anomalies: [],
      scientific_interpretation: "No anomaly is supported.",
      recommendations: [],
      limitations: [],
      summary: "No clear anomaly is visible.",
    };
    generateContentMock
      .mockRejectedValueOnce(Object.assign(new Error("high demand"), { status: 503 }))
      .mockResolvedValueOnce({ text: JSON.stringify(analysis) });

    await expect(analyzeImage({ mimeType: "image/jpeg", data: "aW1hZ2U=" })).resolves.toEqual(analysis);
    expect(generateContentMock).toHaveBeenCalledTimes(2);
    expect(generateContentMock.mock.calls[1][0].model).toBe("gemini-3.6-flash");
  });
});
