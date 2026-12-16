"use client";

import { useMemo } from "react";
import {
  ChevronRight,
  ExternalLink,
  MapPin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import BrandMark from "./BrandMark";
import type { Conversation, LocationPreference } from "@/lib/types";

interface SidebarProps {
  open: boolean;
  conversations: Conversation[];
  activeId: string | null;
  locationPref: LocationPreference | null;
  onClose: () => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenLocation: () => void;
}

const REPO_URL = "https://github.com/ZakEdwardsCode/dive-ai";

function relativeTime(timestamp: number): string {
  const diff = Math.max(0, Date.now() - timestamp);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "Just now";
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(
    new Date(timestamp),
  );
}

function originModeLabel(pref: LocationPreference | null): string {
  if (!pref) return "";
  if (pref.mode === "precise" || pref.origin.source === "precise") return "Precise location";
  if (pref.mode === "approximate" && pref.origin.source !== "demo") return "Approximate region";
  return "Demo origin";
}

function originMeta(pref: LocationPreference): string {
  const region = pref.origin.region.replace(/\s*·\s*approximate$/i, "");
  return `${region} · ${originModeLabel(pref)}`;
}

export default function Sidebar({
  open,
  conversations,
  activeId,
  locationPref,
  onClose,
  onNew,
  onSelect,
  onDelete,
  onOpenLocation,
}: SidebarProps) {
  const sorted = useMemo(
    () => [...conversations].sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations],
  );

  const origin = locationPref?.origin ?? null;

  return (
    <>
      <button
        type="button"
        className={`sidebar-backdrop${open ? " is-visible" : ""}`}
        aria-label="Close menu"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
      />

      <aside
        className={`sidebar${open ? " is-open" : ""}`}
        aria-label="Passages and settings"
      >
        <div className="sidebar__top">
          <div className="sidebar__brand-row">
            <div className="brand">
              <BrandMark size={34} className="brand__mark" />
              <span className="brand__word">dive</span>
              <span className="brand__tag">beta</span>
            </div>
            <button
              type="button"
              className="sidebar__close"
              onClick={onClose}
              aria-label="Close menu"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <p className="sidebar__tagline">Every answer travels.</p>

          <button type="button" className="new-passage-btn" onClick={onNew}>
            <Plus size={17} strokeWidth={2.2} aria-hidden="true" />
            <span>New passage</span>
          </button>
        </div>

        <div className="sidebar__section">
          <div className="sidebar__label-row">
            <span className="sidebar__label">Passages</span>
            {sorted.length > 0 ? (
              <span className="sidebar__count">{sorted.length}</span>
            ) : null}
          </div>

          {sorted.length === 0 ? (
            <div className="sidebar__empty">
              <span className="sidebar__empty-mark" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <p className="sidebar__empty-title">Your passages will collect here.</p>
              <p className="sidebar__empty-sub">Ask something. Watch it travel.</p>
            </div>
          ) : (
            <nav className="history" aria-label="Saved passages">
              <ul className="history__list">
                {sorted.map((conversation) => {
                  const active = conversation.id === activeId;
                  return (
                    <li
                      key={conversation.id}
                      className={`history__item${active ? " is-active" : ""}`}
                    >
                      <button
                        type="button"
                        className="history__open"
                        onClick={() => onSelect(conversation.id)}
                        aria-current={active ? "page" : undefined}
                        title={conversation.title}
                      >
                        <span className="history__title">{conversation.title}</span>
                        <span className="history__meta">
                          {relativeTime(conversation.updatedAt)}
                          {conversation.messages.length > 0
                            ? ` · ${conversation.messages.length} ${conversation.messages.length === 1 ? "message" : "messages"}`
                            : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="history__delete"
                        onClick={() => onDelete(conversation.id)}
                        aria-label={`Delete passage: ${conversation.title}`}
                        title="Delete passage"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}
        </div>

        <div className="sidebar__bottom">
          <div className="origin-card">
            <div className="origin-card__head">
              <span className="origin-card__icon" aria-hidden="true">
                <MapPin size={14} />
              </span>
              <span className="origin-card__kicker">Departure point</span>
              {origin ? <span className="origin-card__live" aria-hidden="true" /> : null}
            </div>
            <p className="origin-card__place">
              {origin ? origin.label : "Not set yet"}
            </p>
            <p className="origin-card__meta">
              {locationPref && origin
                ? originMeta(locationPref)
                : "Choose where your passages begin."}
            </p>
            <button
              type="button"
              className="origin-card__settings"
              onClick={onOpenLocation}
            >
              Journey settings
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="sidebar__foot">
            <a
              className="sidebar__foot-link"
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <span className="sidebar__foot-dot" aria-hidden="true">
              ·
            </span>
            <span>Local-first</span>
            <span className="sidebar__foot-dot" aria-hidden="true">
              ·
            </span>
            <span>v1.0</span>
          </div>
        </div>
      </aside>
    </>
  );
}
