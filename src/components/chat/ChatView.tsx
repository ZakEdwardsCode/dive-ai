"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  ArrowRight,
  CircleAlert,
  Info,
  MapPin,
  Menu,
  Waves,
} from "lucide-react";
import BrandMark from "./BrandMark";
import Composer from "./Composer";
import Markdown from "./Markdown";
import RouteCard from "./RouteCard";
import { CAMPUS_BY_ID, DOMAIN_TO_CAMPUS } from "@/lib/catalog";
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

function formatClock(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
}

function originModeShort(pref: LocationPreference | null): string {
  if (!pref) return "";
  if (pref.mode === "precise" || pref.origin.source === "precise") return "Precise";
  if (pref.mode === "approximate" && pref.origin.source !== "demo") return "Approx.";
  return "Demo";
}

function Contours() {
  return (
    <div className="chat__atmosphere" aria-hidden="true">
      <svg
        className="chat__contours"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <g fill="none" stroke="currentColor" strokeWidth="1">
          {Array.from({ length: 14 }).map((_, index) => (
            <ellipse
              key={`deep-${index}`}
              cx="1060"
              cy="640"
              rx={190 + index * 56}
              ry={96 + index * 44}
              transform="rotate(-17 1060 640)"
              opacity={Math.max(0.06, 0.74 - index * 0.045)}
            />
          ))}
          {Array.from({ length: 9 }).map((_, index) => (
            <ellipse
              key={`rise-${index}`}
              cx="70"
              cy="110"
              rx={86 + index * 48}
              ry={50 + index * 34}
              transform="rotate(24 70 110)"
              opacity={Math.max(0.04, 0.36 - index * 0.032)}
            />
          ))}
          <path
            d="M-40 740 C 220 640, 380 820, 640 720 S 1100 560, 1500 680"
            strokeDasharray="2 9"
            opacity="0.35"
          />
        </g>
      </svg>
    </div>
  );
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
      <div className="welcome__eyebrow">
        <span className="welcome__eyebrow-line" aria-hidden="true" />
        <span>An answer is only half the story</span>
      </div>

      <h1 className="welcome__title">
        Ask the <em>deep end</em>
        <span className="welcome__period">.</span>
      </h1>

      <p className="welcome__sub">
        Dive is a calm, sharp AI that shows its work. Send a prompt and watch it
        cross your router, the deep sea and a distant GPU rack — then land back
        on your desk.
      </p>

      <div className="welcome__promise">
        <span className="welcome__promise-dot" aria-hidden="true" />
        Every answer travels. Watch it.
      </div>

      <div className="suggestions" aria-label="Suggested prompts">
        {SUGGESTIONS.map((suggestion) => {
          const campus = CAMPUS_BY_ID[DOMAIN_TO_CAMPUS[suggestion.domain]];
          return (
            <button
              key={suggestion.id}
              type="button"
              className="suggestion"
              onClick={() => onSubmitPrompt(suggestion.text)}
              disabled={disabled}
              aria-label={`Send prompt: ${suggestion.text}`}
            >
              <span className="suggestion__top">
                <span className="suggestion__tag">{suggestion.tag}</span>
                <span className="suggestion__arrow" aria-hidden="true">
                  <ArrowRight size={15} />
                </span>
              </span>
              <span className="suggestion__text">{suggestion.text}</span>
              <span className="suggestion__foot">
                <span className="suggestion__blurb">{suggestion.blurb}</span>
                <span className="suggestion__dest">
                  → {campus?.name ?? "Compute campus"}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="welcome__aside">
        <Waves size={14} aria-hidden="true" />
        No filler. No fluff. A little theatre.
      </p>
    </div>
  );
}

function Thinking() {
  return (
    <div className="thinking" role="status" aria-live="polite">
      <span className="thinking__bars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span>Routing your prompt…</span>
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
  const hasRoute = Boolean(message.route);
  const showRoute =
    hasRoute &&
    message.status !== "error" &&
    (message.content.length > 0 || !isStreaming);

  return (
    <article className="message message--assistant">
      <header className="message__head">
        <span className="message__avatar" aria-hidden="true">
          <BrandMark size={22} />
        </span>
        <span className="message__author">Dive</span>
        {message.demo ? (
          <span
            className="badge badge--demo"
            title="Built-in sample answer. Add an AI provider key for live answers."
          >
            Demo answer
          </span>
        ) : message.model ? (
          <span className="badge" title={message.model}>
            {shortModelName(message.model)}
          </span>
        ) : null}
        <time
          className="message__time"
          dateTime={new Date(message.createdAt).toISOString()}
        >
          {formatClock(message.createdAt)}
        </time>
      </header>

      {message.status === "error" ? (
        <div className="message__error" role="alert">
          <span className="message__error-icon" aria-hidden="true">
            <CircleAlert size={17} />
          </span>
          <div className="message__error-copy">
            <strong>The passage hit a snag.</strong>
            <p>
              {message.error ??
                "The answer did not make it back. Try resending your prompt."}
            </p>
            <p className="message__error-hint">
              Check your connection and try again.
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
            <span className="message__stopped-chip">Stopped</span>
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
      <div className="chat__atmosphere-wrap" aria-hidden="true">
        <Contours />
      </div>

      <header className="topbar">
        <div className="topbar__left">
          <button
            type="button"
            className="icon-btn topbar__menu"
            onClick={onOpenSidebar}
            aria-label="Open passages menu"
          >
            <Menu size={19} aria-hidden="true" />
          </button>
          <div className="topbar__context">
            <span
              className={`topbar__status-dot${streaming ? " is-live" : ""}`}
              aria-hidden="true"
            />
            <span className="topbar__title">
              {conversation ? conversation.title : "New passage"}
            </span>
            {conversation && messages.length > 0 ? (
              <span className="topbar__count">
                {messages.length} {messages.length === 1 ? "message" : "messages"}
              </span>
            ) : null}
          </div>
        </div>

        <div className="topbar__right">
          <button
            type="button"
            className="origin-chip"
            onClick={onOpenLocation}
            title="Change departure point"
                          aria-label={
              origin
                ? `Departure point: ${origin.label}, ${modeShort.replace(/\.$/, "")}. Open journey settings.`
                : "Set your departure point"
            }
          >
            <MapPin size={13} aria-hidden="true" />
            <span className="origin-chip__label">
              {origin ? origin.label : "Set departure"}
            </span>
            {modeShort ? (
              <span className="origin-chip__mode">{modeShort}</span>
            ) : null}
          </button>

          <button
            type="button"
            className="topbar__about"
            onClick={onOpenAbout}
            aria-label="How Dive works"
          >
            <Info size={14} aria-hidden="true" />
            <span>How it works</span>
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
            aria-label={`Conversation: ${conversation?.title ?? "Passage"}`}
          >
            {messages.map((message) =>
              message.role === "user" ? (
                <article key={message.id} className="message message--user">
                  <span className="message__you">You</span>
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
