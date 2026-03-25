import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { readOtpSession } from "@/lib/session";
import { CHAT_MODEL_OPTIONS } from "@/lib/chat-models";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string(),
      }),
    )
    .transform((rows) =>
      rows
        .map((m) => ({ role: m.role, content: m.content.trim() }))
        .filter((m) => m.content.length > 0),
    )
    .refine((rows) => rows.length > 0, "At least one non-empty message is required."),
  model: z.string().min(1).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await readOtpSession();
    if (!session?.otpVerified) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const limiter = rateLimit(`chat:${ip}`, 30, 60_000);
    if (!limiter.allowed) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Retry in ${limiter.retryAfter}s.` },
        { status: 429 },
      );
    }

    const { messages, model } = bodySchema.parse(await req.json());
    const provider = process.env.AI_PROVIDER ?? "openrouter";
    const cheapestFallback =
      CHAT_MODEL_OPTIONS[0]?.id ?? "google/gemini-2.0-flash-001";

    const rawSelectedModel =
      model ??
      process.env.DEFAULT_MODEL ??
      (provider === "groq" ? "llama-3.1-8b-instant" : cheapestFallback);

    const selectedModel =
      CHAT_MODEL_OPTIONS.some((m) => m.id === rawSelectedModel)
        ? rawSelectedModel
        : cheapestFallback;

    const apiUrl =
      provider === "groq"
        ? "https://api.groq.com/openai/v1/chat/completions"
        : "https://openrouter.ai/api/v1/chat/completions";
    const apiKey =
      provider === "groq"
        ? process.env.GROQ_API_KEY
        : process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing AI provider API key." },
        { status: 500 },
      );
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };
    if (provider !== "groq") {
      if (process.env.OPENROUTER_HTTP_REFERER) {
        headers["HTTP-Referer"] = process.env.OPENROUTER_HTTP_REFERER;
      }
      if (process.env.OPENROUTER_APP_NAME) {
        headers["X-Title"] = process.env.OPENROUTER_APP_NAME;
      }
    }

    const upstream = await fetch(apiUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: selectedModel,
        messages,
        stream: true,
      }),
    });

    if (!upstream.ok || !upstream.body) {
      const text = await upstream.text();
      let message = text || "AI provider request failed.";
      try {
        const parsed = JSON.parse(text) as { error?: { message?: string } | string };
        if (typeof parsed.error === "string") message = parsed.error;
        else if (parsed.error && typeof parsed.error === "object" && parsed.error.message) {
          message = parsed.error.message;
        }
      } catch {
        /* raw text */
      }
      return NextResponse.json({ error: message }, { status: 502 });
    }

    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    const reader = upstream.body.getReader();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let buffer = "";
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (payload === "[DONE]") continue;
              try {
                const json = JSON.parse(payload);
                const token = json.choices?.[0]?.delta?.content;
                if (token) controller.enqueue(encoder.encode(token));
              } catch {
                // ignore non-JSON chunks
              }
            }
          }
          controller.close();
        } catch (error) {
          controller.error(error);
        } finally {
          reader.releaseLock();
        }
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues.map((i) => i.message).join(" ") || "Invalid chat request." },
        { status: 400 },
      );
    }
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
}
