"use client";

import { useEffect, useRef } from "react";
import { ArrowUp, Square } from "lucide-react";

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  streaming: boolean;
}

const MAX_LENGTH = 4000;

export default function Composer({
  value,
  onChange,
  onSend,
  onStop,
  streaming,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, 200);
    el.style.height = `${Math.max(24, next)}px`;
  }, [value]);

  const canSend = value.trim().length > 0 && value.length <= MAX_LENGTH && !streaming;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) onSend();
    }
  };

  return (
    <div className="composer-wrap">
      <div className={`composer${streaming ? " is-streaming" : ""}`}>
        <label htmlFor="dive-composer" className="sr-only">
          Message Dive
        </label>
        <textarea
          id="dive-composer"
          ref={textareaRef}
          className="composer__input"
          value={value}
          onChange={(event) => onChange(event.target.value.slice(0, MAX_LENGTH))}
          onKeyDown={handleKeyDown}
          placeholder="Message Dive"
          rows={1}
          maxLength={MAX_LENGTH}
          aria-label="Message Dive"
        />
        <div className="composer__actions">
          {streaming ? (
            <button
              type="button"
              className="composer__send composer__send--stop"
              onClick={onStop}
              aria-label="Stop generating"
              title="Stop"
            >
              <Square size={11} strokeWidth={0} fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="composer__send"
              onClick={onSend}
              disabled={!canSend}
              aria-label="Send message"
              title="Send"
            >
              <ArrowUp size={18} strokeWidth={2.3} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <p className="composer__note">
        Dive can make mistakes. Routes and water figures are modeled, not live data.
      </p>
    </div>
  );
}
