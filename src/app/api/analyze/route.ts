import { NextResponse } from "next/server";
import { AnalyzeRequestSchema, matchesImageSignature } from "@/lib/schema";
import { analyzeImage, AppError } from "@/lib/gemini";
import { guard, fail } from "@/lib/guard";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    guard(req);
    const body = AnalyzeRequestSchema.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new AppError(400, "bad_request", "Send one PNG, JPEG or WEBP image under 4 MB.");
    const { image } = body.data;
    if (!matchesImageSignature(image.data, image.mimeType)) throw new AppError(400, "corrupt_image", "The file is not a valid image of the declared type.");
    return NextResponse.json({ analysis: await analyzeImage(image) });
  } catch (e) { return fail(e); }
}
