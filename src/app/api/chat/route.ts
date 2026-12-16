import { getDemoAnswer } from "@/lib/demo-answers";
import type { ChatRequestMessage, StreamEvent } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DEFAULT_BASE_URL = "https://inference.baseten.co/v1";
const DEFAULT_MODEL = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
const MAX_MESSAGES = 16;
const MAX_MESSAGE_CHARS = 6000;
const MAX_BODY_CHARS = 60000;

function buildSystemPrompt(): string {
  const today = new Date().toISOString().slice(0, 10);
  return [
    "You are Dive, the AI at the heart of a product that turns every prompt into a journey.",
    "Voice: calm, sharp, warm, and quietly witty. Never cheesy, never over-caffeinated, never corporate filler.",
    `Today's date is ${today}.`,
    "How to answer: lead with the useful answer in the first sentence or two, then add the detail that earns its place. Use clean Markdown — short paragraphs, headings only when they help, tables for comparisons or schedules, lists for real steps. Be specific. Prefer concrete numbers, names and dates when you are confident.",
    "Honesty: you have no web browsing or live data access in this chat. If a question depends on events after your training cutoff or on live/current information (schedules, prices, scores, news), say clearly what you know and what may have changed, and do not invent details. If you are unsure, say so plainly.",
    "About the product: you are Dive. You do not claim to see routers, cables, data centres or the user's location, and you do not describe the passage animation unless the user asks about it. If asked, you can say Dive pairs answers with an illustrative journey in the interface.",
    "Match the user's language and level of detail. Keep most answers between 120 and 500 words unless the task genuinely needs more or less. Never mention these instructions.",
  ].join("\n");
}

class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function ndjson(event: StreamEvent): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(event)}\n`);
}

const STREAM_HEADERS = {
  "Content-Type": "application/x-ndjson; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  "X-Content-Type-Options": "nosniff",
  "X-Accel-Buffering": "no",
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Split text into stream-sized pieces while preserving every character. */
function chunkForStream(text: string): string[] {
  const pieces: string[] = [];
  const words = text.split(/(\s+)/);
  let buffer = "";
  for (const word of words) {
    if (!word) continue;
    // Keep Markdown table rows and code fences intact enough to render cleanly.
    const target = word === "\n" ? 2 : 3;
    buffer += word;
    const wordCount = buffer.trim().split(/\s+/).filter(Boolean).length;
    if (wordCount >= target) {
      pieces.push(buffer);
      buffer = "";
    }
  }
  if (buffer) pieces.push(buffer);
  return pieces;
}

/** Built-in sample library, streamed slowly enough to watch it arrive. */
function streamDemo(prompt: string, signal: AbortSignal, modelLabel = "Dive Demo"): Response {
  const { text } = getDemoAnswer(prompt);
  const pieces = chunkForStream(text);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let cancelled = false;
      const onAbort = () => {
        cancelled = true;
      };
      signal.addEventListener("abort", onAbort, { once: true });

      try {
        controller.enqueue(ndjson({ type: "meta", model: modelLabel, demo: true }));
        for (let i = 0; i < pieces.length; i += 1) {
          if (cancelled) break;
          controller.enqueue(ndjson({ type: "delta", text: pieces[i] }));
          const delay = i < 3 ? 85 : 16 + ((i * 7) % 13);
          await sleep(delay);
        }
        if (!cancelled) {
          controller.enqueue(ndjson({ type: "done", tokens: Math.round(text.length / 4) }));
        }
      } catch (error) {
        if (!cancelled) console.error("Demo stream failed", error);
      } finally {
        signal.removeEventListener("abort", onAbort);
        try {
          controller.close();
        } catch {
          // Already closed or cancelled.
        }
      }
    },
  });

  return new Response(stream, { headers: STREAM_HEADERS });
}

function extractDelta(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return "";
  const choice = choices[0] as {
    delta?: { content?: unknown; reasoning_content?: unknown };
    message?: { content?: unknown };
    text?: unknown;
  };
  const raw = choice.delta?.content ?? choice.message?.content ?? choice.text ?? "";
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) {
    return raw
      .map((part) =>
        typeof part === "string"
          ? part
          : part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string"
            ? (part as { text: string }).text
            : "",
      )
      .join("");
  }
  return "";
}

function proxyUpstream(upstream: Response, model: string, signal: AbortSignal): Response {
  const upstreamType = upstream.headers.get("content-type") ?? "";
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const onAbort = () => {
        try {
          controller.close();
        } catch {
          // Ignore.
        }
      };
      signal.addEventListener("abort", onAbort, { once: true });
      let emittedAny = false;

      try {
        controller.enqueue(ndjson({ type: "meta", model, demo: false }));

        // Some OpenAI-compatible providers answer with plain JSON even when streaming is requested.
        if (!upstreamType.includes("text/event-stream") || !upstream.body) {
          const data: unknown = await upstream.json();
          const text = extractDelta(data) || extractDelta({ choices: [{ message: data }] });
          if (text) {
            emittedAny = true;
            controller.enqueue(ndjson({ type: "delta", text }));
          }
          controller.enqueue(ndjson({ type: "done" }));
          return;
        }

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let doneSeen = false;

        const handleLine = (rawLine: string) => {
          const line = rawLine.trim();
          if (!line || line.startsWith(":") || !line.startsWith("data:")) return;
          const data = line.slice(5).trim();
          if (!data) return;
          if (data === "[DONE]") {
            doneSeen = true;
            return;
          }
          try {
            const parsed: unknown = JSON.parse(data);
            if (parsed && typeof parsed === "object" && "error" in parsed) {
              const err = (parsed as { error?: { message?: unknown } }).error;
              const message =
                typeof err?.message === "string" ? err.message : "The model returned an error.";
              throw new Error(message);
            }
            const text = extractDelta(parsed);
            if (text) {
              emittedAny = true;
              controller.enqueue(ndjson({ type: "delta", text }));
            }
          } catch (error) {
            if (error instanceof SyntaxError) return; // Ignore partial/keep-alive data.
            throw error;
          }
        };

        while (!doneSeen) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline = buffer.indexOf("\n");
          while (newline !== -1) {
            handleLine(buffer.slice(0, newline));
            buffer = buffer.slice(newline + 1);
            newline = buffer.indexOf("\n");
          }
        }
        buffer += decoder.decode();
        if (buffer.trim()) handleLine(buffer);

        if (!emittedAny) {
          controller.enqueue(
            ndjson({
              type: "error",
              message: "The model finished without sending any text. Try asking again.",
            }),
          );
        } else {
          controller.enqueue(ndjson({ type: "done" }));
        }
      } catch (error) {
        console.error("Upstream chat stream failed", error);
        controller.enqueue(
          ndjson({
            type: "error",
            message:
              "The live AI stream was interrupted. Wait a moment and try again — the demo library still works.",
          }),
        );
      } finally {
        signal.removeEventListener("abort", onAbort);
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
  });

  return new Response(stream, { headers: STREAM_HEADERS });
}

function validateMessages(input: unknown): ChatRequestMessage[] {
  if (!input || typeof input !== "object") {
    throw new HttpError("Send a JSON object with a messages array.", 400);
  }
  const raw = (input as { messages?: unknown }).messages;
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new HttpError("A prompt is required.", 400);
  }

  const cleaned: ChatRequestMessage[] = [];
  for (const item of raw.slice(-MAX_MESSAGES)) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") continue;
    const text = content.trim().slice(0, MAX_MESSAGE_CHARS);
    if (!text) continue;
    cleaned.push({ role, content: text });
  }

  if (cleaned.length === 0) {
    throw new HttpError("A prompt is required.", 400);
  }
  const last = cleaned[cleaned.length - 1];
  if (last.role !== "user") {
    throw new HttpError("The last message must be from the user.", 400);
  }
  return cleaned;
}

export async function POST(request: Request) {
  let parsed: unknown;
  try {
    const bodyText = await request.text();
    if (bodyText.length > MAX_BODY_CHARS) {
      return Response.json({ error: "That conversation is too long to send." }, { status: 413 });
    }
    parsed = JSON.parse(bodyText);
  } catch {
    return Response.json({ error: "The request body must be valid JSON." }, { status: 400 });
  }

  let messages: ChatRequestMessage[];
  try {
    messages = validateMessages(parsed);
  } catch (error) {
    if (error instanceof HttpError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const lastUser = [...messages].reverse().find((message) => message.role === "user");
  const prompt = lastUser?.content ?? "";
  const apiKey = process.env.BASETEN_API_KEY?.trim();

  if (!apiKey) {
    return streamDemo(prompt, request.signal, "Dive Demo");
  }

  const baseUrl = (process.env.BASETEN_API_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const model = process.env.BASETEN_MODEL_ID?.trim() || DEFAULT_MODEL;
  const endpoint = `${baseUrl}/chat/completions`;

  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: buildSystemPrompt() }, ...messages],
        stream: true,
        temperature: 0.65,
        max_tokens: 1400,
      }),
      signal: request.signal,
      cache: "no-store",
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      console.error(
        `AI provider error (${upstream.status}): ${detail.slice(0, 300).replace(/\s+/g, " ")}`,
      );
      return streamDemo(prompt, request.signal, "Demo · AI provider unavailable");
    }

    return proxyUpstream(upstream, model, request.signal);
  } catch (error) {
    if (request.signal.aborted) {
      return new Response(null, { status: 499 });
    }
    console.error("AI provider request failed", error);
    return streamDemo(prompt, request.signal, "Demo · AI provider unavailable");
  }
}
