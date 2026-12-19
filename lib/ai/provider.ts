// Model access through any OpenAI-compatible chat endpoint (a hosted service, or an open-source model
// served on our own hardware with vLLM/Ollama). Providers are tried in order, so the module survives
// one of them being cut off (spec §14). With no provider configured the assistant is simply off.
export type Msg = { role: "system" | "user" | "assistant" | "tool"; content: string | null; tool_calls?: ToolCall[]; tool_call_id?: string; name?: string };
export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type ToolDef = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };
type Provider = { base: string; key: string; model: string };

export function providers(): Provider[] {
  const out: Provider[] = [];
  for (const p of ["AI", "AI_FALLBACK"]) {
    const base = process.env[`${p}_BASE_URL`], model = process.env[`${p}_MODEL`];
    if (base && model) out.push({ base: base.replace(/\/$/, ""), key: process.env[`${p}_API_KEY`] || "", model });
  }
  return out;
}
export const aiEnabled = () => providers().length > 0;

export async function chat(messages: Msg[], tools?: ToolDef[], maxTokens = 1200): Promise<{ message: Msg; tokens: number; model: string }> {
  const errs: string[] = [];
  for (const p of providers()) {
    try {
      const r = await fetch(`${p.base}/chat/completions`, {
        method: "POST", signal: AbortSignal.timeout(60_000),
        headers: { "Content-Type": "application/json", ...(p.key ? { Authorization: `Bearer ${p.key}` } : {}) },
        body: JSON.stringify({ model: p.model, messages, temperature: 0.2, max_tokens: maxTokens, ...(tools?.length ? { tools, tool_choice: "auto" } : {}) }),
      });
      if (!r.ok) throw new Error(`${r.status}`);
      const j = await r.json(); const m = j.choices?.[0]?.message; if (!m) throw new Error("empty");
      return { message: { role: "assistant", content: m.content ?? null, tool_calls: m.tool_calls }, tokens: Number(j.usage?.total_tokens) || 0, model: p.model };
    } catch (e) { errs.push(`${new URL(p.base).host}: ${(e as Error).message}`); }
  }
  throw new Error(errs.length ? `مدل در دسترس نیست (${errs.join("؛ ")})` : "دستیار هوش مصنوعی راه‌اندازی نشده است");
}
