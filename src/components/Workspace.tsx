"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sun, Upload, X, RefreshCw, Send, Loader2, AlertTriangle, Moon, Sparkles, Trash2, Maximize2 } from "lucide-react";
import type { Analysis } from "@/lib/schema";

type Img = { mimeType: string; data: string; url: string; name: string; w: number; h: number };
type Msg = { role: "user" | "model"; text: string; at: number };
type Health = { geminiConfigured: boolean; model: string; accessRequired: boolean };
const OK = ["image/png", "image/jpeg", "image/webp"], MAX = 4 * 1024 * 1024;
const SUGGEST = ["What could explain the hottest area?", "How might this affect performance?", "Which extra measurements should I take?", "Hotspot vs. normal thermal variation?"];

const toneConf: Record<string, string> = { high: "text-emerald-400", medium: "text-amber-400", low: "text-slate-400" };
const toneSev: Record<string, string> = { low: "bg-emerald-500/15 text-emerald-400", moderate: "bg-amber-500/15 text-amber-400", high: "bg-red-500/15 text-red-400", undetermined: "bg-slate-500/20 text-slate-300" };

async function readImage(file: File): Promise<Img> {
  if (!OK.includes(file.type)) throw new Error("Use a PNG, JPG or WEBP image.");
  if (file.size > MAX) throw new Error("The image is larger than 4 MB. Export a smaller copy.");
  const url = URL.createObjectURL(file);
  const dims = await new Promise<{ w: number; h: number }>((res, rej) => {
    const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight });
    i.onerror = () => rej(new Error("This file is corrupted or not a readable image.")); i.src = url;
  }).catch((e) => { URL.revokeObjectURL(url); throw e; });
  const data = await new Promise<string>((res, rej) => {
    const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = () => rej(new Error("Could not read the file.")); r.readAsDataURL(file);
  });
  return { mimeType: file.type, data, url, name: file.name, ...dims };
}

export default function Workspace() {
  const [dark, setDark] = useState(true);
  const [health, setHealth] = useState<Health | null>(null);
  const [code, setCode] = useState("");
  const [img, setImg] = useState<Img | null>(null);
  const [result, setResult] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatErr, setChatErr] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const [drag, setDrag] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { fetch("/api/health").then((r) => r.json()).then(setHealth).catch(() => {}); }, []);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, chatBusy]);

  const reset = useCallback(() => { if (img) URL.revokeObjectURL(img.url); setImg(null); setResult(null); setMsgs([]); setError(null); setChatErr(null); setInput(""); }, [img]);

  const pick = async (f?: File | null) => {
    if (!f) return;
    try { const next = await readImage(f); reset(); setImg(next); }
    catch (e) { setError((e as Error).message); }
  };
  const headers = () => ({ "Content-Type": "application/json", ...(code ? { "x-access-code": code } : {}) });
  const post = async (url: string, body: unknown) => {
    let r: Response;
    try { r = await fetch(url, { method: "POST", headers: headers(), body: JSON.stringify(body) }); }
    catch { throw new Error("Network error. Check your connection and retry."); }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(j?.error?.message ?? "Request failed.");
    return j;
  };

  const analyze = async () => {
    if (!img || busy) return;
    setBusy(true); setError(null); setResult(null); setMsgs([]);
    try { setResult((await post("/api/analyze", { image: { mimeType: img.mimeType, data: img.data } })).analysis); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || !img || !result || chatBusy) return;
    const next = [...msgs, { role: "user" as const, text: t, at: Date.now() }];
    setMsgs(next); setInput(""); setChatBusy(true); setChatErr(null);
    try {
      const j = await post("/api/chat", { image: { mimeType: img.mimeType, data: img.data }, analysis: result, messages: next.map(({ role, text }) => ({ role, text })) });
      setMsgs([...next, { role: "model", text: j.reply, at: Date.now() }]);
    } catch (e) { setChatErr((e as Error).message); } finally { setChatBusy(false); }
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="border-b lg:border-b-0 lg:border-r p-5 space-y-6 lg:min-h-screen" style={{ borderColor: "var(--line)" }}>
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-sci"><Sun className="h-5 w-5 text-white" /></div>
          <div><div className="font-semibold leading-tight">HelioScan</div><div className="text-xs muted">PV thermal analysis</div></div>
        </div>
        <nav><button onClick={reset} className="flex w-full items-center gap-2 rounded-lg bg-sci/15 px-3 py-2 text-sm font-medium text-cyan"><Sparkles className="h-4 w-4" />New analysis</button></nav>
        <p className="text-sm muted leading-relaxed">Upload one thermal image of a photovoltaic panel. Gemini interprets it, flags possible anomalies and answers follow-up questions. Nothing is stored; refreshing clears the session.</p>
        {health?.accessRequired && (<label className="block text-sm"><span className="muted">Access code</span>
          <input type="password" value={code} onChange={(e) => setCode(e.target.value)} className="mt-1 w-full rounded-md border bg-transparent px-2 py-1.5" style={{ borderColor: "var(--line)" }} /></label>)}
        <div className="surface p-3 text-xs space-y-1">
          <div className="muted">Model</div><div className="font-medium">{health?.model ?? "…"}</div>
          <div className={health?.geminiConfigured === false ? "text-red-400" : "text-emerald-400"}>{health ? (health.geminiConfigured ? "API key configured" : "API key missing on server") : ""}</div>
        </div>
        <button onClick={() => setDark(!dark)} className="flex items-center gap-2 text-sm muted hover:opacity-80">{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}{dark ? "Light theme" : "Dark theme"}</button>
      </aside>

      <main className="mx-auto w-full max-w-5xl p-5 lg:p-8 space-y-6">
        <header><h1 className="text-2xl font-semibold">Thermal image workspace</h1>
          <p className="muted text-sm mt-1">PNG, JPG or WEBP, up to 4 MB. One image per analysis.</p></header>

        {health?.geminiConfigured === false && <Alert>The server has no Gemini API key. Set GEMINI_API_KEY in the environment and restart.</Alert>}
        {error && <Alert action={img && !busy ? <button onClick={analyze} className="underline">Retry</button> : undefined}>{error}</Alert>}

        {!img ? (
          <div role="button" tabIndex={0} aria-label="Upload a thermal image"
            onClick={() => file.current?.click()} onKeyDown={(e) => e.key === "Enter" && file.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length > 1) setError("Only one image can be analyzed at a time."); else pick(e.dataTransfer.files[0]); }}
            className={`surface grid cursor-pointer place-items-center gap-2 border-dashed px-6 py-16 text-center transition-colors ${drag ? "!border-cyan" : ""}`}>
            <Upload className="h-8 w-8 text-cyan" />
            <div className="font-medium">Drop a thermal image here, or browse</div>
            <div className="text-sm muted">Radiometric exports with a visible temperature scale give the best results.</div>
          </div>
        ) : (
          <div className="surface p-4 grid gap-4 sm:grid-cols-[minmax(0,320px)_1fr]">
            <button onClick={() => setZoom(true)} className="group relative overflow-hidden rounded-lg" aria-label="View larger">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt="Uploaded thermal image" className="w-full object-contain max-h-72 bg-black" />
              <Maximize2 className="absolute right-2 top-2 h-4 w-4 text-white opacity-0 group-hover:opacity-100" />
            </button>
            <div className="flex flex-col justify-between gap-4">
              <div><div className="font-medium break-all">{img.name}</div><div className="text-sm muted">{img.w} × {img.h} px</div></div>
              <div className="flex flex-wrap gap-2">
                <button onClick={analyze} disabled={busy || health?.geminiConfigured === false} className="inline-flex items-center gap-2 rounded-lg bg-sci px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{busy ? "Analyzing…" : "Analyze image"}</button>
                <button onClick={() => file.current?.click()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--line)" }}><RefreshCw className="h-4 w-4" />Replace</button>
                <button onClick={reset} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--line)" }}><X className="h-4 w-4" />Remove</button>
              </div>
            </div>
          </div>
        )}
        <input ref={file} type="file" accept={OK.join(",")} hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />

        {busy && <div className="surface p-6 flex items-center gap-3" role="status"><Loader2 className="h-5 w-5 animate-spin text-cyan" /><span className="text-sm">Gemini is reading the thermal patterns. This usually takes 10–30 seconds.</span></div>}

        {result && (<>
          <section className="surface border-l-4 !border-l-cyan p-5">
            <h2 className="font-semibold mb-2">Diagnostic summary</h2>
            <p className="leading-relaxed">{result.summary}</p>
          </section>
          <Section title="Image assessment"><p className="leading-relaxed">{result.image_assessment}</p></Section>
          <Section title="Observations">
            {result.observations.length === 0 ? <p className="muted text-sm">No observations reported.</p> :
              <div className="grid gap-3 sm:grid-cols-2">{result.observations.map((o, i) => (
                <div key={i} className="rounded-lg border p-3" style={{ borderColor: "var(--line)" }}>
                  <div className="flex justify-between gap-2"><div className="font-medium">{o.title}</div><span className={`text-xs ${toneConf[o.confidence]}`}>{o.confidence} confidence</span></div>
                  <p className="text-sm muted mt-1">{o.description}</p></div>))}</div>}
          </Section>
          <Section title="Potential anomalies">
            <p className="text-xs muted mb-3">Confidence reflects how clearly the model reads the image, not the probability that a physical defect exists.</p>
            {result.potential_anomalies.length === 0 ? <p className="muted text-sm">No anomalies supported by the image.</p> :
              <div className="space-y-3">{result.potential_anomalies.map((a, i) => (
                <div key={i} className="rounded-lg border p-3" style={{ borderColor: "var(--line)" }}>
                  <div className="flex flex-wrap items-center gap-2"><div className="font-medium">{a.name}</div>
                    <span className={`rounded px-2 py-0.5 text-xs ${toneSev[a.severity]}`}>severity: {a.severity}</span>
                    <span className={`text-xs ${toneConf[a.confidence]}`}>{a.confidence} confidence</span></div>
                  <p className="text-sm muted mt-1">{a.description}</p></div>))}</div>}
          </Section>
          <Section title="Scientific interpretation"><p className="leading-relaxed whitespace-pre-line">{result.scientific_interpretation}</p></Section>
          <Section title="Recommendations"><ul className="list-disc pl-5 space-y-1">{result.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ul></Section>
          <Section title="Limitations"><ul className="list-disc pl-5 space-y-1 muted text-sm">{result.limitations.map((r, i) => <li key={i}>{r}</li>)}</ul></Section>

          <section className="surface p-5" aria-label="Chat">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Ask about this image</h2>
              <button onClick={() => { setMsgs([]); setChatErr(null); }} className="inline-flex items-center gap-1 text-xs muted"><Trash2 className="h-3.5 w-3.5" />Clear chat</button></div>
            <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
              {msgs.length === 0 && <div className="flex flex-wrap gap-2">{SUGGEST.map((s) => <button key={s} onClick={() => send(s)} className="rounded-full border px-3 py-1 text-xs hover:border-cyan" style={{ borderColor: "var(--line)" }}>{s}</button>)}</div>}
              {msgs.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : ""}`}>
                  <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m.role === "user" ? "bg-sci text-white" : "border"}`} style={m.role === "model" ? { borderColor: "var(--line)" } : undefined}>
                    <div className="whitespace-pre-wrap">{m.text}</div>
                    <div className="mt-1 text-[10px] opacity-60">{new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div></div></div>))}
              {chatBusy && <div className="flex items-center gap-2 text-sm muted" role="status"><Loader2 className="h-4 w-4 animate-spin" />Thinking…</div>}
              {chatErr && <Alert action={<button onClick={() => { const last = [...msgs].reverse().find((m) => m.role === "user"); if (last) { setMsgs(msgs.slice(0, msgs.lastIndexOf(last))); send(last.text); } }} className="underline">Retry</button>}>{chatErr}</Alert>}
              <div ref={end} />
            </div>
            <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="mt-3 flex gap-2">
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a follow-up question" maxLength={4000} className="flex-1 rounded-lg border bg-transparent px-3 py-2 text-sm" style={{ borderColor: "var(--line)" }} />
              <button disabled={chatBusy || !input.trim()} aria-label="Send" className="rounded-lg bg-sci px-3 text-white disabled:opacity-50"><Send className="h-4 w-4" /></button>
            </form>
          </section>
        </>)}
      </main>

      {zoom && img && (<div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setZoom(false)} role="dialog" aria-label="Image preview">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img.url} alt="Thermal image enlarged" className="max-h-full max-w-full object-contain" /></div>)}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="surface p-5"><h2 className="font-semibold mb-3">{title}</h2>{children}</section>;
}
function Alert({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-400"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><div className="flex-1">{children}</div>{action}</div>;
}
