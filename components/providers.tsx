"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

type Props = {
  children: React.ReactNode;
};

export function AppProviders({ children }: Props) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      forcedTheme="dark"
      enableSystem={false}
      enableColorScheme={false}
    >
      <TooltipProvider>{children}</TooltipProvider>
      <Toaster
        richColors
        closeButton
        expand
        visibleToasts={4}
        theme="dark"
        position="bottom-center"
        offset={20}
        toastOptions={{
          duration: 4200,
          classNames: {
            toast:
              "group rounded-2xl border border-white/10 bg-zinc-950/95 shadow-2xl shadow-black/50 backdrop-blur-xl",
            title: "text-sm font-semibold tracking-tight text-zinc-50",
            description: "text-xs text-zinc-400",
            actionButton: "rounded-lg bg-primary text-primary-foreground",
            cancelButton: "rounded-lg border border-white/10 bg-transparent",
            closeButton: "text-zinc-500 hover:text-zinc-200",
            error: "border-red-500/30",
            success: "border-emerald-500/25",
            warning: "border-amber-500/25",
            info: "border-sky-500/25",
          },
        }}
      />
    </ThemeProvider>
  );
}
