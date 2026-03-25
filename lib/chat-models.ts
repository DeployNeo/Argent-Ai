/** Client-side presets; API still accepts any model string your provider allows. */

export type ChatModelOption = {
  id: string;
  label: string;
  /** Short hint under the name (budget tier). */
  tag?: string;
};

/**
 * Only “low usage / low cost” models:
 * - Keep `google/gemini-2.0-flash-lite-001` as the main option
 * - Add cheap Qwen models with good context/tokens on OpenRouter
 * - Remove GPT premium models (including GPT-4.1 mini) per your request
 */
export const CHAT_MODEL_BUDGET_OPTIONS: ChatModelOption[] = [
  {
    id: "google/gemini-2.0-flash-001",
    label: "Gemini 2.0 Flash",
    tag: "Fast · great quality-per-cost",
  },
  {
    id: "qwen/qwen-2.5-7b-instruct",
    label: "Qwen 2.5 7B Instruct",
    tag: "Very cheap · strong general use",
  },
  {
    id: "qwen/qwen2.5-32b-instruct",
    label: "Qwen 2.5 32B Instruct",
    tag: "Cheap-ish · more depth",
  },
  {
    id: "qwen/qwen2.5-coder-7b-instruct",
    label: "Qwen 2.5 Coder 7B",
    tag: "Great for coding · still low cost",
  },
  {
    id: "qwen/qwen-2.5-72b-instruct",
    label: "Qwen 2.5 72B Instruct",
    tag: "More tokens · still budget-friendly",
  },
  {
    id: "qwen/qwen-2.5-coder-32b-instruct",
    label: "Qwen 2.5 Coder 32B",
    tag: "Stronger code · budget tier",
  },
];

/** Single tier in the UI right now. */
export const CHAT_MODEL_OPTIONS: ChatModelOption[] = [...CHAT_MODEL_BUDGET_OPTIONS];

export function defaultChatModelFromEnv() {
  const fromEnv = process.env.NEXT_PUBLIC_DEFAULT_MODEL?.trim();
  if (fromEnv && CHAT_MODEL_OPTIONS.some((m) => m.id === fromEnv)) return fromEnv;
  return CHAT_MODEL_BUDGET_OPTIONS[0].id;
}
