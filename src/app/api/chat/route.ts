import { NextResponse } from "next/server";
import { ChatRequestSchema, matchesImageSignature } from "@/lib/schema";
import { chat, AppError } from "@/lib/gemini";
import { guard, fail } from "@/lib/guard";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    guard(req);
    const body = ChatRequestSchema.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new AppError(400, "bad_request", "Invalid chat context.");
    const { image, analysis, messages } = body.data;
    if (!matchesImageSignature(image.data, image.mimeType)) throw new AppError(400, "corrupt_image", "Invalid image.");
    return NextResponse.json({ reply: await chat(image, analysis, messages) });
  } catch (e) { return fail(e); }
}
