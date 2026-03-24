"use client";

import type React from "react";
import { Mic, MicOff, Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  disabled?: boolean;
  pending?: boolean;
  voiceSupported: boolean;
  voiceListening: boolean;
  onVoiceToggle: () => void;
  onStop?: () => void;
  canStop?: boolean;
  className?: string;
};

export function ChatComposer({
  value,
  onChange,
  onSend,
  disabled,
  pending,
  voiceSupported,
  voiceListening,
  onVoiceToggle,
  onStop,
  canStop,
  className,
}: Props) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!disabled && !pending && value.trim()) onSend();
    }
  };

  return (
    <div
      className={cn(
        "glass relative flex flex-col gap-2 rounded-2xl border border-border/50 p-2 shadow-lg md:p-3",
        className,
      )}
    >
      <Textarea
        rows={2}
        placeholder="Message Argent…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled || pending}
        className="min-h-[52px] max-h-40 resize-none rounded-xl border-0 bg-transparent px-3 py-2.5 text-[15px] leading-relaxed shadow-none focus-visible:ring-0 md:min-h-[56px]"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-0.5">
        <p className="text-[11px] text-muted-foreground">
          <kbd className="rounded border border-border/60 bg-muted/40 px-1 py-0.5 font-mono text-[10px]">
            Enter
          </kbd>{" "}
          send ·{" "}
          <kbd className="rounded border border-border/60 bg-muted/40 px-1 py-0.5 font-mono text-[10px]">
            Shift+Enter
          </kbd>{" "}
          new line
        </p>
        <div className="flex items-center gap-1.5">
          {canStop && onStop ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 rounded-xl"
              onClick={onStop}
            >
              <Square className="h-3.5 w-3.5" />
              Stop
            </Button>
          ) : null}
          {voiceSupported ? (
            <Button
              type="button"
              variant={voiceListening ? "default" : "outline"}
              size="icon"
              className="h-9 w-9 shrink-0 rounded-xl"
              title={voiceListening ? "Stop dictation" : "Dictate with your voice"}
              onClick={onVoiceToggle}
              disabled={disabled || pending}
            >
              {voiceListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
          ) : null}
          <Button
            type="button"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-xl"
            onClick={onSend}
            disabled={disabled || pending || !value.trim()}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
