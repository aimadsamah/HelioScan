import { NextResponse } from "next/server";
import { getModel, isConfigured } from "@/lib/gemini";
import { accessRequired } from "@/lib/guard";
export const dynamic = "force-dynamic";
export function GET() {
  return NextResponse.json({ ok: true, geminiConfigured: isConfigured(), model: getModel(), accessRequired: accessRequired() });
}
