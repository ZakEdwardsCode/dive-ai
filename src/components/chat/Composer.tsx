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
    const next = Math.min(el.scrollHeight, 196);
    el.style.height = `${Math.max(28, next)}px`;
  }, [value]);

  const canSend = value.trim().length > 0 && value.length <= MAX_LENGTH && !streaming;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) onSend();
    }
  };

  const showCount = value.length > 3400;

  return (
    <div className="composer-wrap">
      <div className={`composer${streaming ? " is-streaming" : ""}`}>
        <label htmlFor="dive-composer" className="sr-only">
          Ask Dive anything
        </label>
        <textarea
          id="dive-composer"
          ref={textareaRef}
          className="composer__input"
          value={value}
          onChange={(event) => onChange(event.target.value.slice(0, MAX_LENGTH))}
          onKeyDown={handleKeyDown}
          placeholder="Ask the deep end…"
          rows={1}
          maxLength={MAX_LENGTH}
          aria-label="Ask Dive anything"
        />

        <div className="composer__bar">
          <div className="composer__hint">
            <span className="composer__hint-desktop">
              <kbd>Enter</kbd> to send <span className="composer__dot">·</span>{" "}
              <kbd>Shift</kbd>+<kbd>Enter</kbd> for a new line
            </span>
            <span className="composer__hint-mobile">Every prompt takes the scenic route.</span>
            {showCount ? (
              <span className="composer__count">
                {value.length.toLocaleString("en-US")} / {MAX_LENGTH.toLocaleString("en-US")}
              </span>
            ) : null}
          </div>

          {streaming ? (
            <button
              type="button"
              className="composer__send composer__send--stop"
              onClick={onStop}
              aria-label="Stop generating and close the passage"
              title="Stop"
            >
              <Square size={12} strokeWidth={0} fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="composer__send"
              onClick={onSend}
              disabled={!canSend}
              aria-label="Send prompt"
              title="Send prompt"
            >
              <ArrowUp size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <p className="composer__note">
        Dive can make mistakes. Routes and water figures are an illustrative model.
      </p>
    </div>
  );
}
