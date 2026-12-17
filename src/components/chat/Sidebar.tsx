"use client";

import { useMemo } from "react";
import { ExternalLink, MapPin, Plus, Trash2, X } from "lucide-react";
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

function originModeLabel(pref: LocationPreference | null): string {
  if (!pref) return "";
  if (pref.origin.source === "precise" || pref.mode === "precise") return "Exact location";
  if (pref.origin.source === "manual" || pref.mode === "manual") return "Chosen place";
  if (pref.mode === "approximate" && pref.origin.source !== "demo") return "Approximate region";
  return "Sample origin";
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

      <aside className={`sidebar${open ? " is-open" : ""}`} aria-label="Chats and settings">
        <div className="sidebar__head">
          <span className="sidebar__brand">
            <BrandMark size={21} />
            <span>dive</span>
          </span>
          <button
            type="button"
            className="icon-btn sidebar__close"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <button type="button" className="sidebar__new" onClick={onNew}>
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          <span>New chat</span>
        </button>

        <div className="sidebar__section">
          <span className="sidebar__label">Chats</span>
          {sorted.length === 0 ? (
            <p className="sidebar__empty">
              No chats yet. Your conversations will show up here.
            </p>
          ) : (
            <nav aria-label="Saved chats">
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
                      </button>
                      <button
                        type="button"
                        className="history__delete"
                        onClick={() => onDelete(conversation.id)}
                        aria-label={`Delete chat: ${conversation.title}`}
                        title="Delete chat"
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

        <div className="sidebar__foot">
          <button
            type="button"
            className="sidebar__loc"
            onClick={onOpenLocation}
            title={origin ? `${origin.label} — ${origin.region}` : "Set your starting point"}
            aria-label={
              origin
                ? `Starting point: ${origin.label}, ${originModeLabel(locationPref)}. Change starting point.`
                : "Set your starting point"
            }
          >
            <span className="sidebar__loc-icon" aria-hidden="true">
              <MapPin size={14} />
            </span>
            <span className="sidebar__loc-text">
              <span className="sidebar__loc-label">
                {origin ? origin.label : "Set starting point"}
              </span>
              <span className="sidebar__loc-meta">
                {origin ? originModeLabel(locationPref) : "Used for every route"}
              </span>
            </span>
          </button>

          <div className="sidebar__links">
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
              GitHub
              <ExternalLink size={11} aria-hidden="true" />
            </a>
            <span>Local-first</span>
          </div>
        </div>
      </aside>
    </>
  );
}
