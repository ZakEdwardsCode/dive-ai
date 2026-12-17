"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type {
  ChatMessage,
  Conversation,
  JourneyOverlayProps,
  LocationPreference,
  Passage,
  StreamEvent,
} from "@/lib/types";
import {
  createConversation,
  createPassage,
  createPassageFromRoute,
  extractHistory,
} from "@/lib/passage";
import { makeTitle } from "@/lib/prompt";
import AboutDialog from "./chat/AboutDialog";
import ChatView from "./chat/ChatView";
import LocationModal from "./chat/LocationModal";
import Sidebar from "./chat/Sidebar";
import "./chat/chat.css";

const JourneyOverlay = dynamic<JourneyOverlayProps>(
  () => import("@/components/JourneyOverlay"),
  { ssr: false, loading: () => null },
);

const CONVERSATIONS_KEY = "dive.conversations.v1";
const LOCATION_KEY = "dive.location.v1";
const ACTIVE_KEY = "dive.active.v1";
const MAX_PROMPT_LENGTH = 4000;

type LocationModalState = {
  open: boolean;
  mode: "first-run" | "settings";
};

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sanitizeConversation(value: unknown): Conversation | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    !Array.isArray(value.messages)
  ) {
    return null;
  }

  const messages: ChatMessage[] = [];
  for (const raw of value.messages) {
    if (!isRecord(raw)) continue;
    if (raw.role !== "user" && raw.role !== "assistant") continue;
    if (typeof raw.id !== "string" || typeof raw.content !== "string") continue;
    const createdAt =
      typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now();
    const rawStatus = raw.status;
    let status: ChatMessage["status"];
    if (
      rawStatus === "streaming" ||
      rawStatus === "done" ||
      rawStatus === "error" ||
      rawStatus === "stopped"
    ) {
      status = rawStatus;
    }
    let content = raw.content;

    // A page reload can interrupt an in-flight answer. Never restore a spinner.
    if (raw.role === "assistant" && status === "streaming") {
      status = "stopped";
      if (!content.trim()) content = "Generation stopped before the answer arrived.";
    }

    const message: ChatMessage = {
      id: raw.id,
      role: raw.role,
      content,
      createdAt,
    };
    if (typeof raw.passageId === "string") message.passageId = raw.passageId;
    if (typeof raw.model === "string") message.model = raw.model;
    if (typeof raw.demo === "boolean") message.demo = raw.demo;
    if (typeof raw.error === "string") message.error = raw.error;
    if (typeof raw.latencyMs === "number") message.latencyMs = raw.latencyMs;
    if (status) message.status = status;
    if (
      isRecord(raw.route) &&
      isRecord(raw.route.campus) &&
      isRecord(raw.route.origin)
    ) {
      message.route = raw.route as unknown as ChatMessage["route"];
    }
    messages.push(message);
  }

  const createdAt =
    typeof value.createdAt === "number" && Number.isFinite(value.createdAt)
      ? value.createdAt
      : Date.now();
  const updatedAt =
    typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt)
      ? value.updatedAt
      : createdAt;

  return {
    id: value.id,
    title: value.title,
    messages,
    createdAt,
    updatedAt,
  };
}

function sanitizeLocationPreference(value: unknown): LocationPreference | null {
  if (!isRecord(value)) return null;
  const origin = value.origin;
  if (!isRecord(origin)) return null;
  if (
    typeof origin.id !== "string" ||
    typeof origin.label !== "string" ||
    typeof origin.region !== "string" ||
    typeof origin.lat !== "number" ||
    typeof origin.lon !== "number" ||
    typeof origin.continent !== "string"
  ) {
    return null;
  }
  if (
    origin.source !== "precise" &&
    origin.source !== "manual" &&
    origin.source !== "approximate" &&
    origin.source !== "demo"
  ) {
    return null;
  }
  if (
    value.mode !== "precise" &&
    value.mode !== "manual" &&
    value.mode !== "approximate" &&
    value.mode !== "demo"
  ) {
    return null;
  }
  return {
    origin: {
      id: origin.id,
      label: origin.label,
      region: origin.region,
      lat: origin.lat,
      lon: origin.lon,
      continent: origin.continent as LocationPreference["origin"]["continent"],
      countryCode:
        typeof origin.countryCode === "string" ? origin.countryCode : undefined,
      source: origin.source,
      accuracyM:
        typeof origin.accuracyM === "number" && Number.isFinite(origin.accuracyM)
          ? origin.accuracyM
          : undefined,
    },
    mode: value.mode,
    consentAt:
      typeof value.consentAt === "number" && Number.isFinite(value.consentAt)
        ? value.consentAt
        : Date.now(),
  };
}

function readErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "The answer did not make it back. Check your connection and try again.";
}

export default function DiveApp() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [locationPref, setLocationPref] = useState<LocationPreference | null>(
    null,
  );
  const [loaded, setLoaded] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [locationModal, setLocationModal] = useState<LocationModalState>({
    open: false,
    mode: "settings",
  });
  const [aboutOpen, setAboutOpen] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [passage, setPassage] = useState<Passage | null>(null);
  const [passageMode, setPassageMode] = useState<"live" | "replay">("live");
  const [journeyKey, setJourneyKey] = useState(0);
  const [answerText, setAnswerText] = useState("");
  const [answerDone, setAnswerDone] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [revealTick, setRevealTick] = useState(0);

  const conversationsRef = useRef<Conversation[]>([]);
  const activeIdRef = useRef<string | null>(null);
  const locationPrefRef = useRef<LocationPreference | null>(null);
  const streamingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const runCounterRef = useRef(0);
  const overlayWasOpenRef = useRef(false);
  const passageModeRef = useRef<"live" | "replay">("live");
  passageModeRef.current = passageMode;

  // When a live passage closes, bring the start of its answer into view.
  useEffect(() => {
    const wasOpen = overlayWasOpenRef.current;
    overlayWasOpenRef.current = Boolean(passage);
    if (wasOpen && !passage && passageModeRef.current === "live") {
      setRevealTick((tick) => tick + 1);
    }
  }, [passage]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    locationPrefRef.current = locationPref;
  }, [locationPref]);

  // Restore local history, origin and the last open passage.
  useEffect(() => {
    let restoredConversations: Conversation[] = [];
    let restoredActive: string | null = null;
    let restoredLocation: LocationPreference | null = null;

    try {
      const rawConversations = window.localStorage.getItem(CONVERSATIONS_KEY);
      if (rawConversations) {
        const parsed: unknown = JSON.parse(rawConversations);
        if (Array.isArray(parsed)) {
          restoredConversations = parsed
            .map(sanitizeConversation)
            .filter((item): item is Conversation => item !== null);
        }
      }
    } catch {
      restoredConversations = [];
    }

    try {
      const rawLocation = window.localStorage.getItem(LOCATION_KEY);
      if (rawLocation) {
        restoredLocation = sanitizeLocationPreference(JSON.parse(rawLocation));
      }
    } catch {
      restoredLocation = null;
    }

    try {
      const rawActive = window.localStorage.getItem(ACTIVE_KEY);
      if (
        rawActive &&
        restoredConversations.some((conversation) => conversation.id === rawActive)
      ) {
        restoredActive = rawActive;
      }
    } catch {
      restoredActive = null;
    }

    conversationsRef.current = restoredConversations;
    activeIdRef.current = restoredActive;
    locationPrefRef.current = restoredLocation;

    setConversations(restoredConversations);
    setActiveId(restoredActive);
    setLocationPref(restoredLocation);
    setLoaded(true);
  }, []);

  // Persist conversations (debounced so streaming stays lightweight).
  useEffect(() => {
    if (!loaded) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          CONVERSATIONS_KEY,
          JSON.stringify(conversations),
        );
      } catch {
        // Storage may be full or blocked; the app still works in memory.
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [conversations, loaded]);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (activeId) window.localStorage.setItem(ACTIVE_KEY, activeId);
      else window.localStorage.removeItem(ACTIVE_KEY);
    } catch {
      // Ignore storage failures.
    }
  }, [activeId, loaded]);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (locationPref) {
        window.localStorage.setItem(LOCATION_KEY, JSON.stringify(locationPref));
      } else {
        window.localStorage.removeItem(LOCATION_KEY);
      }
    } catch {
      // Ignore storage failures.
    }
  }, [locationPref, loaded]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  function stopActiveRun() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    runCounterRef.current += 1;
    streamingRef.current = false;
    setStreaming(false);
    setAnswerDone(true);
    setPassage(null);
  }

  function launchPrompt(rawPrompt: string, pref: LocationPreference) {
    const prompt = rawPrompt.trim();
    if (!prompt) return;

    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    const runId = runCounterRef.current + 1;
    runCounterRef.current = runId;

    const existing = activeIdRef.current
      ? conversationsRef.current.find(
          (conversation) => conversation.id === activeIdRef.current,
        ) ?? null
      : null;
    const history = existing ? extractHistory(existing.messages) : [];
    const now = Date.now();
    const userMessage: ChatMessage = {
      id: uid("msg"),
      role: "user",
      content: prompt,
      createdAt: now,
    };
    const nextPassage = createPassage(prompt, pref.origin);
    const assistantId = uid("msg");
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      createdAt: now,
      passageId: nextPassage.id,
      route: nextPassage.route,
      status: "streaming",
    };

    let convId: string;
    let baseConversation: Conversation;
    if (existing) {
      convId = existing.id;
      baseConversation = existing;
    } else {
      convId = uid("conv");
      baseConversation = { ...createConversation(makeTitle(prompt)), id: convId };
      activeIdRef.current = convId;
      setActiveId(convId);
      try {
        window.localStorage.setItem(ACTIVE_KEY, convId);
      } catch {
        // Ignore storage failures.
      }
    }

    const nextConversation: Conversation = {
      ...baseConversation,
      messages: [...baseConversation.messages, userMessage, assistantMessage],
      updatedAt: now,
    };
    const nextConversations = existing
      ? conversationsRef.current.map((conversation) =>
          conversation.id === convId ? nextConversation : conversation,
        )
      : [nextConversation, ...conversationsRef.current];
    conversationsRef.current = nextConversations;
    setConversations(nextConversations);

    streamingRef.current = true;
    setStreaming(true);
    setAnswerText("");
    setAnswerDone(false);
    setPassage(nextPassage);
    setPassageMode("live");
    setJourneyKey((key) => key + 1);

    const controller = new AbortController();
    abortRef.current = controller;
    const isCurrentRun = () => runCounterRef.current === runId;

    const patchAssistant = (
      patch:
        | Partial<ChatMessage>
        | ((message: ChatMessage) => ChatMessage),
    ) => {
      setConversations((previous) =>
        previous.map((conversation) => {
          if (conversation.id !== convId) return conversation;
          return {
            ...conversation,
            updatedAt: Date.now(),
            messages: conversation.messages.map((message) => {
              if (message.id !== assistantId) return message;
              return typeof patch === "function"
                ? patch(message)
                : { ...message, ...patch };
            }),
          };
        }),
      );
    };

    void (async () => {
      let accumulated = "";

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [...history, { role: "user", content: prompt }],
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let detail = "";
          try {
            const text = await response.text();
            if (text) {
              try {
                const parsed: unknown = JSON.parse(text);
                if (isRecord(parsed)) {
                  if (typeof parsed.error === "string") detail = parsed.error;
                  else if (typeof parsed.message === "string") {
                    detail = parsed.message;
                  }
                }
              } catch {
                detail = text.trim().startsWith("<") ? "" : text.slice(0, 180);
              }
            }
          } catch {
            detail = "";
          }
          throw new Error(
            detail || `The AI service answered with status ${response.status}.`,
          );
        }

        if (!response.body) {
          throw new Error("The AI service returned an empty stream.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let pendingDelta = "";
        let pendingMeta: { model?: string; demo?: boolean } | null = null;
        let streamError: string | null = null;

        const flush = () => {
          if (pendingMeta) {
            const meta = pendingMeta;
            pendingMeta = null;
            patchAssistant((message) => ({
              ...message,
              ...(meta.model ? { model: meta.model } : {}),
              ...(typeof meta.demo === "boolean" ? { demo: meta.demo } : {}),
            }));
          }
          if (pendingDelta) {
            const delta = pendingDelta;
            pendingDelta = "";
            accumulated += delta;
            patchAssistant((message) => ({
              ...message,
              content: message.content + delta,
            }));
            if (isCurrentRun()) {
              setAnswerText((previous) => previous + delta);
            }
          }
        };

        const handleEvent = (event: StreamEvent) => {
          if (!event || typeof event !== "object") return;
          if (event.type === "meta") {
            pendingMeta = {
              ...(pendingMeta ?? {}),
              model: event.model,
              demo: event.demo,
            };
          } else if (event.type === "delta" && typeof event.text === "string") {
            pendingDelta += event.text;
          } else if (event.type === "error") {
            streamError =
              typeof event.message === "string" && event.message
                ? event.message
                : "The AI service reported an error.";
          }
        };

        const handleLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          try {
            handleEvent(JSON.parse(trimmed) as StreamEvent);
          } catch {
            // Ignore keep-alive comments or malformed lines.
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newlineIndex = buffer.indexOf("\n");
          while (newlineIndex !== -1) {
            handleLine(buffer.slice(0, newlineIndex));
            buffer = buffer.slice(newlineIndex + 1);
            newlineIndex = buffer.indexOf("\n");
          }
          flush();
        }

        buffer += decoder.decode();
        if (buffer.trim()) handleLine(buffer);
        flush();

        if (controller.signal.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }

        if (streamError && !accumulated) {
          patchAssistant({ status: "error", error: streamError });
          if (isCurrentRun()) {
            streamingRef.current = false;
            setStreaming(false);
            setAnswerDone(true);
            setPassage(null);
          }
        } else {
          patchAssistant((message) => ({
            ...message,
            status: "done",
            content:
              message.content ||
              "The model returned an empty answer. Try asking again.",
            ...(streamError ? { error: streamError } : {}),
          }));
          if (isCurrentRun()) {
            setAnswerDone(true);
            streamingRef.current = false;
            setStreaming(false);
          }
        }
      } catch (error) {
        const aborted =
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError");

        if (aborted) {
          patchAssistant((message) => ({
            ...message,
            status: "stopped",
            content:
              message.content || "Generation stopped before the answer arrived.",
          }));
          if (isCurrentRun()) {
            streamingRef.current = false;
            setStreaming(false);
            setAnswerDone(true);
            setPassage(null);
          }
        } else {
          const errorMessage = readErrorMessage(error);
          patchAssistant((message) =>
            message.content
              ? { ...message, status: "done", error: errorMessage }
              : { ...message, status: "error", error: errorMessage },
          );
          if (isCurrentRun()) {
            streamingRef.current = false;
            setStreaming(false);
            setAnswerDone(true);
            if (!accumulated) setPassage(null);
          }
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        if (isCurrentRun()) {
          streamingRef.current = false;
          setStreaming(false);
        }
      }
    })();
  }

  function submitPrompt(rawPrompt: string) {
    const text = rawPrompt.trim();
    if (!text || text.length > MAX_PROMPT_LENGTH) return;
    if (streamingRef.current) return;

    const pref = locationPrefRef.current;
    if (!pref) {
      setPendingPrompt(text);
      setLocationModal({ open: true, mode: "first-run" });
      return;
    }

    if (text === draft.trim()) setDraft("");
    launchPrompt(text, pref);
  }

  function handleLocationConfirm(pref: LocationPreference) {
    locationPrefRef.current = pref;
    setLocationPref(pref);
    try {
      window.localStorage.setItem(LOCATION_KEY, JSON.stringify(pref));
    } catch {
      // Ignore storage failures.
    }

    const wasFirstRun = locationModal.mode === "first-run";
    const promptToRun = pendingPrompt;
    setPendingPrompt(null);
    setLocationModal({ open: false, mode: locationModal.mode });

    if (wasFirstRun && promptToRun) {
      setDraft("");
      launchPrompt(promptToRun, pref);
    }
  }

  function closeLocationModal() {
    if (locationModal.mode === "first-run" && pendingPrompt) {
      const pending = pendingPrompt;
      setDraft((previous) => (previous.trim() ? previous : pending));
    }
    setPendingPrompt(null);
    setLocationModal((previous) => ({ ...previous, open: false }));
  }

  function openLocationSettings() {
    setPendingPrompt(null);
    setLocationModal({ open: true, mode: "settings" });
  }

  function handleStop() {
    stopActiveRun();
  }

  function handleNewPassage() {
    stopActiveRun();
    setPendingPrompt(null);
    setActiveId(null);
    activeIdRef.current = null;
    setDraft("");
    setSidebarOpen(false);
  }

  function handleSelectConversation(id: string) {
    if (id !== activeIdRef.current || streamingRef.current) {
      stopActiveRun();
    }
    setActiveId(id);
    activeIdRef.current = id;
    setDraft("");
    setSidebarOpen(false);
  }

  function handleDeleteConversation(id: string) {
    if (id === activeIdRef.current) {
      stopActiveRun();
      setActiveId(null);
      activeIdRef.current = null;
      setDraft("");
    }
    const next = conversationsRef.current.filter(
      (conversation) => conversation.id !== id,
    );
    conversationsRef.current = next;
    setConversations(next);
  }

  function handleReplay(message: ChatMessage) {
    if (!message.route || streamingRef.current) return;
    const conversation = conversations.find(
      (item) => item.id === activeIdRef.current,
    );
    let prompt = conversation?.title ?? "Replay passage";
    if (conversation) {
      const index = conversation.messages.findIndex(
        (item) => item.id === message.id,
      );
      for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
        const candidate = conversation.messages[cursor];
        if (candidate.role === "user") {
          prompt = candidate.content;
          break;
        }
      }
    }

    const replayPassage = createPassageFromRoute(
      prompt,
      message.route,
      Math.max(120, Math.round(message.content.trim().length / 4)),
    );
    setPassage(replayPassage);
    setPassageMode("replay");
    setJourneyKey((key) => key + 1);
    setAnswerText(message.content);
    setAnswerDone(true);
  }

  const activeConversation =
    conversations.find((conversation) => conversation.id === activeId) ?? null;

  return (
    <div className="app">
      <Sidebar
        open={sidebarOpen}
        conversations={conversations}
        activeId={activeId}
        locationPref={locationPref}
        onClose={() => setSidebarOpen(false)}
        onNew={handleNewPassage}
        onSelect={handleSelectConversation}
        onDelete={handleDeleteConversation}
        onOpenLocation={() => {
          setSidebarOpen(false);
          openLocationSettings();
        }}
      />

      <main className="app__main">
        <ChatView
          conversation={activeConversation}
          streaming={streaming}
          draft={draft}
          locationPref={locationPref}
          onDraftChange={setDraft}
          onSubmitPrompt={submitPrompt}
          onStop={handleStop}
          onReplay={handleReplay}
          onOpenSidebar={() => setSidebarOpen(true)}
          onOpenAbout={() => setAboutOpen(true)}
          onOpenLocation={openLocationSettings}
          revealTick={revealTick}
        />
      </main>

      <LocationModal
        open={locationModal.open}
        mode={locationModal.mode}
        initial={locationPref}
        onClose={closeLocationModal}
        onConfirm={handleLocationConfirm}
      />

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />

      {passage ? (
        <JourneyOverlay
          key={journeyKey}
          passage={passage}
          mode={passageMode}
          answerText={answerText}
          answerDone={answerDone}
          onArrive={() => undefined}
          onFinish={() => setPassage(null)}
          onSkip={() => setPassage(null)}
        />
      ) : null}
    </div>
  );
}
