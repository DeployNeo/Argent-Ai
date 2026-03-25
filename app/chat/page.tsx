"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import {
  Bot,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { useAuth } from "@/hooks/use-auth";
import { useVoiceDictation } from "@/hooks/use-voice-dictation";
import {
  createChat,
  deleteChat,
  deleteMessagesAfterLastUser,
  ensureChat,
  renameChat,
  saveMessage,
  subscribeChats,
  subscribeMessages,
} from "@/lib/firestore";
import type { ChatMessage, ChatThread } from "@/lib/types";
import { MessageBubble } from "@/components/chat/message-bubble";
import { ChatComposer } from "@/components/chat/chat-composer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  CHAT_MODEL_BUDGET_OPTIONS,
  CHAT_MODEL_OPTIONS,
  defaultChatModelFromEnv,
} from "@/lib/chat-models";
import { cn } from "@/lib/utils";

function toErrorMessage(error: unknown, fallback: string) {
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : fallback;
  return message.includes("Missing or insufficient permissions")
    ? "Firestore blocked this request. In Firebase Console → Firestore → Rules, publish the rules from firestore.rules in this repo (or run: firebase deploy --only firestore:rules)."
    : message;
}

function isAbortError(error: unknown) {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  return error instanceof Error && error.name === "AbortError";
}

function formatThreadTime(ms: number) {
  try {
    const d = new Date(ms);
    const now = new Date();
    const sameDay =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    if (sameDay) {
      return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    }
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

const SUGGESTIONS = [
  "Outline a concise product launch checklist.",
  "Explain closures in JavaScript with a short example.",
  "Draft a friendly meeting reschedule email.",
  "Suggest 5 title ideas for a productivity newsletter.",
  "Turn these bullet notes into a polished paragraph.",
];

export default function ChatPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarQuery, setSidebarQuery] = useState("");
  const [selectedModel, setSelectedModel] = useState(defaultChatModelFromEnv);
  const feedRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const voiceBaseRef = useRef("");
  const voiceAutoSendRef = useRef(false);
  const voiceHasSentRef = useRef(false);
  const creatingInitialChatRef = useRef(false);
  const voice = useVoiceDictation();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) ?? null,
    [threads, activeId],
  );

  const filteredThreads = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) => t.title.toLowerCase().includes(q));
  }, [threads, sidebarQuery]);

  const modelLabel = useMemo(() => {
    return CHAT_MODEL_OPTIONS.find((m) => m.id === selectedModel)?.label ?? selectedModel;
  }, [selectedModel]);

  useEffect(() => {
    if (loading) return;

    if (!user) {
      setSessionReady(false);
      setWorkspaceReady(false);
      setThreads([]);
      setActiveId(null);
      setMessages([]);
      return;
    }

    const run = async () => {
      const sessionRes = await fetch("/api/auth/session");
      const session = await sessionRes.json();
      if (!session.otpVerified) {
        router.replace("/");
        return;
      }
      setSessionReady(true);
    };

    void run().catch((error) => {
      toast.error(toErrorMessage(error, "Failed to verify session."));
    });
  }, [loading, router, user]);

  useEffect(() => {
    if (!user || !sessionReady) return;
    const unsub = subscribeChats(
      user.uid,
      (chats) => {
        setThreads(chats);
        if (chats.length > 0) {
          setWorkspaceReady(true);
        } else if (!creatingInitialChatRef.current) {
          creatingInitialChatRef.current = true;
          void createChat(user.uid, "New chat")
            .catch((error) => toast.error(toErrorMessage(error, "Could not create your first chat.")))
            .finally(() => {
              creatingInitialChatRef.current = false;
            });
        }
      },
      (error) => toast.error(toErrorMessage(error, "Could not sync chat list.")),
    );
    return unsub;
  }, [user, sessionReady]);

  useEffect(() => {
    if (threads.length === 0) {
      setActiveId(null);
      return;
    }
    setActiveId((prev) => {
      if (prev && threads.some((t) => t.id === prev)) return prev;
      return threads[0].id;
    });
  }, [threads]);

  useEffect(() => {
    if (!user || !activeId || pending) return;
    const unsub = subscribeMessages(
      user.uid,
      activeId,
      setMessages,
      (error) => toast.error(toErrorMessage(error, "Could not sync messages.")),
    );
    return unsub;
  }, [user, activeId, pending]);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;

    // Only autoscroll if the user is near the bottom.
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const shouldStick = pending || distanceFromBottom < 220;
    if (!shouldStick) return;

    if (scrollRafRef.current) {
      cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = requestAnimationFrame(() => {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: pending ? "auto" : "smooth",
      });
    });

    return () => {
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
    };
  }, [messages, pending]);

  const handleNewChat = async () => {
    if (!user || pending) return;
    try {
      const id = await createChat(user.uid, "New chat");
      setActiveId(id);
      setMessages([]);
      setMobileOpen(false);
    } catch (error) {
      toast.error(toErrorMessage(error, "Failed to create a new chat."));
    }
  };

  const selectChat = (chatId: string) => {
    if (pending) return;
    setActiveId(chatId);
    setMobileOpen(false);
  };

  const requestAi = async (
    currentMessages: ChatMessage[],
    model: string,
    signal?: AbortSignal,
  ) => {
    const messagesForApi = currentMessages
      .map((m) => ({ role: m.role, content: m.content.trim() }))
      .filter((m) => m.content.length > 0);
    const payload = {
      model,
      messages: messagesForApi,
    };

    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
    if (!res.ok || !res.body) {
      let message = "AI request failed";
      try {
        const data = (await res.json()) as { error?: string };
        message = data.error ?? message;
      } catch {
        try {
          message = (await res.text()) || message;
        } catch {
          /* ignore */
        }
      }
      throw new Error(message);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let rafId: number | null = null;

    const setAssistantStreamingContent = (content: string) => {
      setMessages((prev) => {
        if (prev.length === 0) return prev;
        const next = prev.slice();
        const lastIndex = next.length - 1;
        next[lastIndex] = { ...next[lastIndex], content };
        return next;
      });
    };

    const setAssistantStreamingDone = (content: string) => {
      setMessages((prev) => {
        if (prev.length === 0) return prev;
        const next = prev.slice();
        const lastIndex = next.length - 1;
        next[lastIndex] = { ...next[lastIndex], content, streaming: false };
        return next;
      });
    };

    const scheduleStreamingUpdate = () => {
      if (rafId != null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        setAssistantStreamingContent(text);
      });
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      scheduleStreamingUpdate();
    }

    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    setAssistantStreamingDone(text);
    return text;
  };

  const handleStopGeneration = () => {
    abortRef.current?.abort();
  };

  const sendPrompt = async (promptText: string) => {
    if (!user || pending || !promptText.trim()) return;
    if (!activeId) {
      toast.error("No chat selected. Create a new chat first.");
      return;
    }
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    const signal = abortRef.current.signal;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: promptText.trim(),
      createdAt: Date.now(),
    };
    const assistantPlaceholder: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      streaming: true,
    };
    const optimistic = [...messages, userMessage, assistantPlaceholder];
    setMessages(optimistic);
    setInput((prev) => (prev === promptText ? "" : prev));
    setPending(true);

    try {
      await ensureChat(user.uid, activeId, userMessage.content.slice(0, 45));
      await saveMessage(user.uid, activeId, userMessage);
      const final = await requestAi(optimistic, selectedModel, signal);
      await saveMessage(user.uid, activeId, {
        role: "assistant",
        content: final,
        createdAt: Date.now(),
      });
    } catch (error) {
      if (isAbortError(error)) {
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === "assistant") {
            if (!last.content) next.pop();
            else next[next.length - 1] = { ...last, streaming: false };
          }
          return next;
        });
        toast.message("Stopped.", { description: "Generation cancelled." });
        return;
      }
      toast.error(toErrorMessage(error, "Failed to send message."));
    } finally {
      setPending(false);
      abortRef.current = null;
    }
  };

  const handleSend = () => void sendPrompt(input);

  const handleRegenerate = async () => {
    if (!user || !activeId || pending) return;
    const lastUserIdx = [...messages].map((m) => m.role).lastIndexOf("user");
    if (lastUserIdx === -1) return;

    abortRef.current?.abort();
    abortRef.current = new AbortController();
    const signal = abortRef.current.signal;

    const trimmed = messages.slice(0, lastUserIdx + 1);
    const assistantPlaceholder: ChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      streaming: true,
    };
    const optimistic = [...trimmed, assistantPlaceholder];
    setMessages(optimistic);
    setPending(true);

    try {
      await deleteMessagesAfterLastUser(user.uid, activeId);
      const final = await requestAi(optimistic, selectedModel, signal);
      await saveMessage(user.uid, activeId, {
        role: "assistant",
        content: final,
        createdAt: Date.now(),
      });
    } catch (error) {
      if (isAbortError(error)) {
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === "assistant") {
            if (!last.content) next.pop();
            else next[next.length - 1] = { ...last, streaming: false };
          }
          return next;
        });
        toast.message("Stopped.", { description: "Regeneration cancelled." });
        return;
      }
      toast.error(toErrorMessage(error, "Failed to regenerate."));
    } finally {
      setPending(false);
      abortRef.current = null;
    }
  };

  const toggleVoice = () => {
    if (voice.listening) {
      voice.stop();
      return;
    }
    const base = input.trim();
    voiceBaseRef.current = base;
    voiceAutoSendRef.current = base.length === 0;
    voiceHasSentRef.current = false;
    voice.start(
      (text, isFinal) => {
        const chunk = text.trim();
        if (!chunk) {
          setInput(voiceBaseRef.current);
          return;
        }

        const baseNow = voiceBaseRef.current;
        const full = [baseNow, chunk].filter(Boolean).join(" ").trim();
        if (isFinal) {
          voiceBaseRef.current = full;
        }
        setInput(full);

        if (
          isFinal &&
          voiceAutoSendRef.current &&
          !voiceHasSentRef.current &&
          !pending &&
          user &&
          activeId
        ) {
          voiceHasSentRef.current = true;
          voice.stop();
          void sendPrompt(full);
        }
      },
      (msg) => toast.error(msg),
    );
  };

  const sidebar = (
    <aside className="flex h-full w-full max-w-[300px] flex-col border-r border-white/[0.06] bg-gradient-to-b from-zinc-900/95 via-zinc-950/90 to-black/80 p-3 shadow-[inset_-1px_0_0_rgba(255,255,255,0.04)] backdrop-blur-2xl">
      <div className="mb-4 flex items-center gap-3 px-1">
        <div className="flex size-10 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/25 to-primary/5 text-primary shadow-inner ring-1 ring-white/10">
          <Sparkles className="size-[18px]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold tracking-tight">Argent AI</p>
          <p className="text-[11px] text-muted-foreground">Synced workspace</p>
        </div>
      </div>
      <Button
        className="mb-3 h-10 justify-start rounded-xl font-medium shadow-sm"
        onClick={handleNewChat}
        disabled={pending}
      >
        <Plus className="mr-2 size-4" /> New chat
      </Button>
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search chats…"
          value={sidebarQuery}
          onChange={(e) => setSidebarQuery(e.target.value)}
          className="h-9 rounded-xl border-border/50 bg-background/40 pl-8 text-sm"
        />
      </div>
      <Separator className="mb-2 bg-border/40" />
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
        {filteredThreads.map((thread) => (
          <div
            key={thread.id}
            className={cn(
              "group rounded-xl border border-transparent px-2.5 py-2.5 text-sm transition-all hover:border-white/10 hover:bg-white/[0.04]",
              pending && "pointer-events-none opacity-55",
              !pending && "cursor-pointer",
              thread.id === activeId &&
                "border-primary/25 bg-gradient-to-r from-primary/12 to-transparent shadow-[0_0_0_1px_rgba(255,255,255,0.06)]",
            )}
            onClick={() => selectChat(thread.id)}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium leading-snug">{thread.title}</p>
                <p className="mt-0.5 truncate text-[10px] text-muted-foreground tabular-nums">
                  {formatThreadTime(thread.updatedAt)}
                </p>
              </div>
              <div className="flex shrink-0 opacity-0 transition-opacity group-hover:opacity-100">
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = prompt("Rename chat", thread.title);
                    if (!next || !user) return;
                    void renameChat(user.uid, thread.id, next).catch((error) =>
                        toast.error(toErrorMessage(error, "Failed to rename chat.")),
                      );
                  }}
                >
                  <Pencil className="size-3" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!user) return;
                    void deleteChat(user.uid, thread.id).catch((error) =>
                        toast.error(toErrorMessage(error, "Failed to delete chat.")),
                      );
                  }}
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );

  if (loading || (user && (!sessionReady || !workspaceReady))) {
    return (
      <main className="grid min-h-screen place-items-center bg-background">
        <div className="w-full max-w-2xl space-y-4 p-6">
          <Skeleton className="h-12 w-1/3 rounded-xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-5/6 rounded-2xl" />
        </div>
      </main>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <main className="relative flex h-[100dvh] overflow-hidden bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(120,119,198,0.12),transparent),radial-gradient(ellipse_60%_40%_at_100%_50%,rgba(16,185,129,0.06),transparent)]"
        aria-hidden
      />
      <div className="hidden md:relative md:block">{sidebar}</div>
      <div className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-zinc-950/40 px-3 py-3 backdrop-blur-2xl md:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="size-4" />
              </Button>
              <SheetContent side="left" className="w-[min(100%,280px)] border-r border-border/40 p-0">
                {sidebar}
              </SheetContent>
            </Sheet>
            <div className="hidden size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 ring-1 ring-white/10 md:flex">
              <Bot className="size-4 text-primary" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold tracking-tight md:text-base">
                {activeThread?.title ?? "Argent AI"}
              </h1>
              <p className="truncate text-[11px] text-muted-foreground md:text-xs">
                {modelLabel} · Live sync · Voice · Stream
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 rounded-lg border-border/60 text-xs md:h-9 md:text-sm"
                  />
                }
              >
                <span className="max-w-[120px] truncate md:max-w-[180px]">{modelLabel}</span>
                <ChevronDown className="size-3.5 shrink-0 opacity-60" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[min(100vw-2rem,20rem)]">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Low cost · lots of tokens</DropdownMenuLabel>
                  {CHAT_MODEL_BUDGET_OPTIONS.map((m) => (
                    <DropdownMenuItem
                      key={m.id}
                      onClick={() => {
                        setSelectedModel(m.id);
                        toast.success("Model updated", { description: m.label });
                      }}
                    >
                      <span className="flex w-full flex-col gap-0.5">
                        <span className="flex w-full items-center justify-between gap-2">
                          <span className="truncate">{m.label}</span>
                          {selectedModel === m.id ? (
                            <Check className="size-4 shrink-0 text-primary" />
                          ) : (
                            <span className="size-4 shrink-0" />
                          )}
                        </span>
                        {m.tag ? (
                          <span className="text-[10px] font-normal text-muted-foreground">
                            {m.tag}
                          </span>
                        ) : null}
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="secondary"
              size="sm"
              className="hidden h-8 rounded-lg md:inline-flex md:h-9"
              onClick={handleRegenerate}
              disabled={pending}
              title="Regenerate last reply"
            >
              <RefreshCw className="mr-1.5 size-3.5" />
              Regenerate
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-9 shrink-0 rounded-full p-0 ring-2 ring-border/40 hover:ring-border/60"
                  />
                }
              >
                <Avatar className="size-8">
                  <AvatarFallback className="text-xs">
                    {user.email?.slice(0, 2).toUpperCase() ?? "AI"}
                  </AvatarFallback>
                </Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={async () => {
                    await fetch("/api/auth/logout", { method: "POST" });
                    await signOut(getFirebaseAuth());
                    router.replace("/");
                  }}
                >
                  <LogOut className="mr-2 size-4" /> Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <section
          ref={feedRef}
          className="relative flex-1 overflow-y-auto px-3 py-5 md:px-8 md:py-6"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-primary/[0.07] to-transparent" />
          <div className="relative mx-auto flex max-w-3xl flex-col gap-3 md:gap-4">
            {messages.length === 0 && !pending ? (
              <div className="rounded-3xl border border-white/[0.08] bg-gradient-to-b from-zinc-900/80 to-zinc-950/40 p-6 text-center shadow-2xl shadow-black/30 ring-1 ring-white/[0.04] backdrop-blur-xl md:p-12">
                <p className="mb-2 bg-gradient-to-r from-zinc-100 via-zinc-200 to-zinc-500 bg-clip-text text-xl font-semibold tracking-tight text-transparent md:text-2xl">
                  How can I help today?
                </p>
                <p className="mb-8 text-sm leading-relaxed text-muted-foreground">
                  Pick a prompt or type your own.{" "}
                  <span className="text-foreground/90">Enter</span> to send ·{" "}
                  <span className="text-foreground/90">Shift+Enter</span> for a new line · Voice uses your browser mic
                  (allow access when asked).
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <Button
                      key={s}
                      variant="secondary"
                      className="h-11 justify-start rounded-2xl border border-white/[0.07] bg-zinc-900/50 px-4 py-2 text-left text-sm font-normal leading-snug shadow-md transition hover:border-primary/35 hover:bg-zinc-800/60"
                      onClick={() => void sendPrompt(s)}
                    >
                      {s}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
          </div>
        </section>

        <footer className="border-t border-white/[0.06] bg-zinc-950/50 px-3 py-3 backdrop-blur-2xl md:px-8 md:py-5">
          <div className="mx-auto max-w-3xl space-y-2">
            <div className="flex justify-end md:hidden">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-lg text-xs"
                onClick={handleRegenerate}
                disabled={pending}
              >
                <RefreshCw className="mr-1 size-3" />
                Regenerate
              </Button>
            </div>
            <ChatComposer
              value={input}
              onChange={setInput}
              onSend={handleSend}
              disabled={!activeId}
              pending={pending}
              voiceSupported={voice.supported}
              voiceListening={voice.listening}
              onVoiceToggle={toggleVoice}
              onStop={handleStopGeneration}
              canStop={pending}
            />
          </div>
        </footer>
      </div>
    </main>
  );
}
