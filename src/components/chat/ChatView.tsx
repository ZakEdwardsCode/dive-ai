"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  ArrowUpRight,
  CircleAlert,
  Info,
  MapPin,
  Menu,
} from "lucide-react";
import BrandMark from "./BrandMark";
import Composer from "./Composer";
import Markdown from "./Markdown";
import RouteCard from "./RouteCard";
import { SUGGESTIONS } from "@/lib/suggestions";
import type {
  ChatMessage,
  Conversation,
  LocationPreference,
} from "@/lib/types";

interface ChatViewProps {
  conversation: Conversation | null;
  streaming: boolean;
  draft: string;
  locationPref: LocationPreference | null;
  onDraftChange: (value: string) => void;
  onSubmitPrompt: (prompt: string) => void;
  onStop: () => void;
  onReplay: (message: ChatMessage) => void;
  onOpenSidebar: () => void;
  onOpenAbout: () => void;
  onOpenLocation: () => void;
  /** Increments when a live passage overlay closes so the new answer scrolls into view. */
  revealTick?: number;
}

function shortModelName(model: string): string {
  const tail = model.split("/").pop() ?? model;
  return tail.length > 28 ? `${tail.slice(0, 26)}…` : tail;
}

function originModeShort(pref: LocationPreference | null): string {
  if (!pref) return "";
  if (pref.origin.source === "precise" || pref.mode === "precise") return "Exact";
  if (pref.origin.source === "manual" || pref.mode === "manual") return "Chosen";
  if (pref.mode === "approximate" && pref.origin.source !== "demo") return "Approx.";
  return "Demo";
}

function Welcome({
  onSubmitPrompt,
  disabled,
}: {
  onSubmitPrompt: (prompt: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="welcome">
      <BrandMark size={30} className="welcome__mark" />
      <h1 className="welcome__title">What can I help with?</h1>
      <p className="welcome__sub">
        Ask anything. When you send it, you&apos;ll watch your prompt travel to
        the answer.
      </p>

      <div className="suggestions" aria-label="Suggested prompts">
        {SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion.id}
            type="button"
            className="suggestion"
            onClick={() => onSubmitPrompt(suggestion.text)}
            disabled={disabled}
            aria-label={`Send prompt: ${suggestion.text}`}
          >
            <span className="suggestion__body">
              <span className="suggestion__tag">{suggestion.tag}</span>
              <span className="suggestion__text">{suggestion.text}</span>
            </span>
            <ArrowUpRight
              size={15}
              className="suggestion__arrow"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function Thinking() {
  return (
    <div className="thinking" role="status" aria-live="polite">
      <span className="thinking__dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span>Thinking…</span>
    </div>
  );
}

function AssistantMessage({
  message,
  anyStreaming,
  onReplay,
}: {
  message: ChatMessage;
  anyStreaming: boolean;
  onReplay: (message: ChatMessage) => void;
}) {
  const isStreaming = message.status === "streaming";
  const showRoute =
    Boolean(message.route) &&
    message.status !== "error" &&
    (message.content.length > 0 || !isStreaming);

  return (
    <article className="message message--assistant">
      <span className="message__mark" aria-hidden="true">
        <BrandMark size={20} />
      </span>
      <div className="message__main">
        {message.status === "error" ? (
          <div className="message__error" role="alert">
            <CircleAlert size={17} aria-hidden="true" />
            <div>
              <strong>Something went wrong.</strong>
              <p>
                {message.error ??
                  "The answer did not make it back. Try sending your prompt again."}
              </p>
            </div>
          </div>
        ) : (
          <div className="message__body">
            {message.content ? (
              <Markdown streaming={isStreaming}>{message.content}</Markdown>
            ) : isStreaming ? (
              <Thinking />
            ) : message.status === "stopped" ? (
              <p className="message__stopped">Generation stopped.</p>
            ) : null}

            {message.status === "stopped" && message.content ? (
              <span className="message__stopped-note">Stopped</span>
            ) : null}

            {message.error && message.content ? (
              <p className="message__inline-note" role="status">
                <CircleAlert size={13} aria-hidden="true" />
                {message.error}
              </p>
            ) : null}
          </div>
        )}

        {showRoute && message.route ? (
          <RouteCard
            message={message}
            route={message.route}
            onReplay={onReplay}
            replayDisabled={isStreaming || anyStreaming}
          />
        ) : null}

        {message.status !== "error" &&
        (message.demo || message.model) ? (
          <div className="message__meta">
            {message.demo ? (
              <span
                className="meta-badge"
                title="Built-in sample answer. Add an AI provider key for live answers."
              >
                Demo answer
              </span>
            ) : message.model ? (
              <span className="meta-text" title={message.model}>
                {shortModelName(message.model)}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

export default function ChatView({
  conversation,
  streaming,
  draft,
  locationPref,
  onDraftChange,
  onSubmitPrompt,
  onStop,
  onReplay,
  onOpenSidebar,
  onOpenAbout,
  onOpenLocation,
  revealTick = 0,
}: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const lastConversationIdRef = useRef<string | null>(null);

  const messages = useMemo(() => conversation?.messages ?? [], [conversation]);
  const showWelcome = messages.length === 0;
  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const lastContentLength = lastMessage?.content.length ?? 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const conversationId = conversation?.id ?? null;
    const changedConversation = lastConversationIdRef.current !== conversationId;
    lastConversationIdRef.current = conversationId;

    if (showWelcome) {
      nearBottomRef.current = true;
      return;
    }

    if (changedConversation) {
      nearBottomRef.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }

    if (nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [
    conversation?.id,
    showWelcome,
    messages.length,
    lastContentLength,
    lastMessage?.status,
  ]);

  // The passage overlay covers the thread while the answer streams. When it closes,
  // bring the user's prompt and the start of the new answer back into view.
  useEffect(() => {
    if (!revealTick) return;
    const root = scrollRef.current;
    if (!root) return;
    const articles = Array.from(root.querySelectorAll<HTMLElement>(".message"));
    let target: HTMLElement | null = null;
    for (let i = articles.length - 1; i >= 0; i -= 1) {
      if (articles[i].classList.contains("message--user")) {
        target = articles[i];
        break;
      }
    }
    if (!target) return;
    const rootRect = root.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const top = Math.max(0, root.scrollTop + targetRect.top - rootRect.top - 14);
    nearBottomRef.current = false;
    root.scrollTo({ top, behavior: "smooth" });
  }, [revealTick]);

  const origin = locationPref?.origin ?? null;
  const modeShort = originModeShort(locationPref);

  return (
    <section className="chat" aria-label="Dive chat">
      <header className="topbar">
        <div className="topbar__left">
          <button
            type="button"
            className="icon-btn topbar__menu"
            onClick={onOpenSidebar}
            aria-label="Open menu"
          >
            <Menu size={19} aria-hidden="true" />
          </button>
          {conversation ? (
            <span className="topbar__title">{conversation.title}</span>
          ) : (
            <span className="topbar__brand">
              <BrandMark size={19} />
              <span>dive</span>
            </span>
          )}
        </div>

        <div className="topbar__right">
          <button
            type="button"
            className="loc-pill"
            onClick={onOpenLocation}
            title={origin ? `${origin.label} — change starting point` : "Set your starting point"}
            aria-label={
              origin
                ? `Starting point: ${origin.label}. Change starting point.`
                : "Set your starting point"
            }
          >
            <MapPin size={14} aria-hidden="true" />
            <span className="loc-pill__label">
              {origin ? origin.label : "Set location"}
            </span>
            {modeShort ? <span className="loc-pill__mode">{modeShort}</span> : null}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenAbout}
            aria-label="About Dive and what's modeled"
            title="About Dive"
          >
            <Info size={17} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        className={`chat__scroll${showWelcome ? " chat__scroll--welcome" : ""}`}
        ref={scrollRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          nearBottomRef.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        }}
      >
        {showWelcome ? (
          <Welcome onSubmitPrompt={onSubmitPrompt} disabled={streaming} />
        ) : (
          <div
            className="thread"
            role="log"
            aria-label={`Conversation: ${conversation?.title ?? "Chat"}`}
          >
            {messages.map((message) =>
              message.role === "user" ? (
                <article key={message.id} className="message message--user">
                  <div className="message__bubble">{message.content}</div>
                </article>
              ) : (
                <AssistantMessage
                  key={message.id}
                  message={message}
                  anyStreaming={streaming}
                  onReplay={onReplay}
                />
              ),
            )}
          </div>
        )}
      </div>

      <Composer
        value={draft}
        onChange={onDraftChange}
        onSend={() => onSubmitPrompt(draft)}
        onStop={onStop}
        streaming={streaming}
      />
    </section>
  );
}
