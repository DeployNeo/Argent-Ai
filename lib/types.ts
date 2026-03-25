export type Role = "user" | "assistant";

export type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  /**
   * UI hint: while `streaming` is true we avoid expensive markdown parsing
   * during frequent incremental updates.
   */
  streaming?: boolean;
};

export type ChatThread = {
  id: string;
  title: string;
  updatedAt: number;
};
