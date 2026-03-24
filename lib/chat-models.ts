/** Client-side presets; API still accepts any model string your provider allows. */

export type ChatModelOption = {
  id: string;
  label: string;
  /** Short hint under the name (budget tier). */
  tag?: string;
};

/** Cheapest / lowest token cost on typical OpenRouter pricing (good defaults). */
export const CHAT_MODEL_BUDGET_OPTIONS: ChatModelOption[] = [
  {
    id: "google/gemini-2.0-flash-lite-001",
    label: "Gemini 2.0 Flash Lite",
    tag: "Often the cheapest per token on OpenRouter",
  },
  {
    id: "openai/gpt-4o-mini",
    label: "GPT-4o mini",
    tag: "Strong small model · low OpenAI pricing",
  },
  {
    id: "openai/gpt-4.1-mini",
    label: "GPT-4.1 mini",
    tag: "Efficient · large context (check provider pricing)",
  },
];

export const CHAT_MODEL_PREMIUM_OPTIONS: ChatModelOption[] = [
  { id: "openai/gpt-4o", label: "GPT-4o" },
  { id: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet" },
  { id: "google/gemini-2.0-flash-001", label: "Gemini 2.0 Flash" },
  { id: "meta-llama/llama-3.3-70b-instruct", label: "Llama 3.3 70B" },
];

export const CHAT_MODEL_OPTIONS: ChatModelOption[] = [
  ...CHAT_MODEL_BUDGET_OPTIONS,
  ...CHAT_MODEL_PREMIUM_OPTIONS,
];

export function defaultChatModelFromEnv() {
  const fromEnv = process.env.NEXT_PUBLIC_DEFAULT_MODEL?.trim();
  if (fromEnv) return fromEnv;
  return CHAT_MODEL_BUDGET_OPTIONS[0].id;
}
