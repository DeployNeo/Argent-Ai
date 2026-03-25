"use client";

import { format } from "date-fns";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { memo } from "react";
import { Copy, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/lib/types";
import { stripMarkdownForSpeech } from "@/lib/strip-markdown";

type Props = {
  message: ChatMessage;
};

export const MessageBubble = memo(function MessageBubble({ message }: Props) {
  const isUser = message.role === "user";
  const isStreamingAssistant = !isUser && (message.streaming ?? message.content.length === 0);

  const speak = () => {
    if (!message.content.trim() || typeof window === "undefined") return;
    window.speechSynthesis.cancel();
    const text = stripMarkdownForSpeech(message.content);
    const run = () => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.98;
      const voices = window.speechSynthesis.getVoices();
      const en =
        voices.find((v) => /^en(-|$)/i.test(v.lang)) ??
        voices.find((v) => v.lang.toLowerCase().includes("en")) ??
        voices[0];
      if (en) utterance.voice = en;
      window.speechSynthesis.speak(utterance);
    };
    if (window.speechSynthesis.getVoices().length === 0) {
      window.speechSynthesis.addEventListener("voiceschanged", run, { once: true });
      return;
    }
    run();
  };

  return (
    <div
      className={cn(
        "group flex w-full animate-in fade-in-0 slide-in-from-bottom-1 duration-300",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "max-w-[min(100%,42rem)] rounded-2xl border px-4 py-3 shadow-md backdrop-blur-md transition-all",
          isUser
            ? "bg-gradient-to-br from-primary/25 to-primary/10 border-primary/25"
            : "glass border-border/50 bg-card/70",
        )}
      >
        {isStreamingAssistant ? (
          <div className="py-1" aria-live="polite">
            {message.content.length === 0 ? (
              <div className="flex items-center gap-1.5" aria-live="polite">
                <span className="size-2 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:-0.2s]" />
                <span className="size-2 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:-0.1s]" />
                <span className="size-2 animate-bounce rounded-full bg-muted-foreground/70" />
              </div>
            ) : (
              <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground/95">
                {message.content}
              </div>
            )}
          </div>
        ) : (
          <div className="prose prose-invert max-w-none text-[15px] leading-relaxed prose-pre:rounded-xl prose-pre:border prose-pre:border-border/50 prose-p:my-2 prose-headings:my-3">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {message.content}
            </ReactMarkdown>
          </div>
        )}
        {!isStreamingAssistant ? (
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-border/30 pt-2 text-[11px] text-muted-foreground">
            <span>{format(message.createdAt, "HH:mm")}</span>
            <div className="flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
              {!isUser && message.content.trim() ? (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title="Read aloud"
                  onClick={speak}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
              {message.content.trim() ? (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title="Copy"
                  onClick={() => navigator.clipboard.writeText(message.content)}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
});
