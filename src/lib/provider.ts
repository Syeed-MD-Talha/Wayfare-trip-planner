/**
 * Which model backend the chat route uses.
 *
 * - "custom": any OpenAI-compatible Chat Completions API (OpenAI, Nebius Token Factory, Groq,
 *   OpenRouter, Together, a local Ollama/LM Studio, ...). Set LLM_API_KEY, LLM_BASE_URL and
 *   LLM_MODEL in .env. Chats are kept in the browser.
 * - "openui": OpenUI Gateway (THESYS_API_KEY). Adds streaming error correction, the model
 *   switcher, web/image search and cloud chat history.
 *
 * Custom wins when LLM_API_KEY is set.
 */
export type ProviderMode = "custom" | "openui";

export type CustomProvider = {
  mode: "custom";
  apiKey: string;
  baseURL: string;
  model: string;
  /** Sent as reasoning effort only when set, since many providers reject the field. */
  reasoning?: "low" | "medium" | "high";
};

export type OpenUIProvider = { mode: "openui"; apiKey: string; baseURL: string };

export function getProvider(): CustomProvider | OpenUIProvider {
  const customKey = process.env.LLM_API_KEY?.trim();
  if (customKey) {
    const model = process.env.LLM_MODEL?.trim();
    if (!model) throw new Error("LLM_MODEL is required when LLM_API_KEY is set (e.g. gpt-5-mini).");
    const reasoning = process.env.LLM_REASONING?.trim();
    return {
      mode: "custom",
      apiKey: customKey,
      baseURL: process.env.LLM_BASE_URL?.trim() || "https://api.openai.com/v1",
      model,
      reasoning:
        reasoning === "low" || reasoning === "medium" || reasoning === "high" ? reasoning : undefined,
    };
  }

  const thesysKey = process.env.THESYS_API_KEY?.trim();
  if (thesysKey) {
    return { mode: "openui", apiKey: thesysKey, baseURL: "https://api.thesys.dev/v1" };
  }

  throw new Error(
    "No model provider configured. Set LLM_API_KEY, LLM_BASE_URL and LLM_MODEL in .env " +
      "(any OpenAI-compatible API), or THESYS_API_KEY for OpenUI Gateway.",
  );
}

/** Safe to send to the browser: no keys. */
export function getProviderMode(): ProviderMode | "none" {
  if (process.env.LLM_API_KEY?.trim()) return "custom";
  if (process.env.THESYS_API_KEY?.trim()) return "openui";
  return "none";
}

export function getCustomModelName(): string | null {
  return process.env.LLM_API_KEY?.trim() ? process.env.LLM_MODEL?.trim() || null : null;
}
