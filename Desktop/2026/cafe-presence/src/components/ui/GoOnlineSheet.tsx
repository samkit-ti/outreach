"use client";

import { useEffect, useState } from "react";
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { useStore } from "@/lib/store";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta";

const MAX_INTERESTS = 5;
const DEFAULT_INTERESTS = ["ai agents", "startups", "basketball"];
const SUGGESTIONS = [
  "rag",
  "specialty coffee",
  "product design",
  "fintech",
  "open source",
  "running",
  "edtech",
  "climate",
];

const inputClass =
  "w-full rounded-2xl border border-espresso/10 bg-white/70 px-4 py-3 text-[16px] text-espresso placeholder:text-mocha/60 focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/30";
const labelClass = "mb-1.5 block text-[13px] font-medium text-mocha";

export default function GoOnlineSheet() {
  const sheetOpen = useStore((s) => s.sheetOpen);
  if (!sheetOpen) return null;
  return <Sheet />;
}

function Sheet() {
  const me = useStore((s) => s.me);
  const setSheetOpen = useStore((s) => s.setSheetOpen);
  const goOnline = useStore((s) => s.goOnline);

  const [name, setName] = useState(me?.name ?? "Samkit");
  const [role, setRole] = useState(me?.role ?? "AI engineer");
  const [interests, setInterests] = useState<string[]>(me?.interests ?? DEFAULT_INTERESTS);
  const [draft, setDraft] = useState("");
  const [topic, setTopic] = useState(me?.topic ?? "building AI agents that actually ship");

  const close = () => setSheetOpen(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSheetOpen]);

  const full = interests.length >= MAX_INTERESTS;

  const merge = (list: string[], raw: string): string[] => {
    const next = [...list];
    for (const part of raw.split(",")) {
      const tag = part.trim().toLowerCase().slice(0, 28);
      if (tag && !next.includes(tag) && next.length < MAX_INTERESTS) next.push(tag);
    }
    return next;
  };

  const commitDraft = (raw: string) => {
    setInterests((list) => merge(list, raw));
    setDraft("");
  };

  const onDraftKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commitDraft(draft);
    } else if (e.key === "Backspace" && draft === "" && interests.length > 0) {
      setInterests((list) => list.slice(0, -1));
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    goOnline({
      name: name.trim(),
      role: role.trim(),
      interests: merge(interests, draft),
      topic: topic.trim(),
    });
  };

  const suggestions = SUGGESTIONS.filter((s) => !interests.includes(s));

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={close}
        className="absolute inset-0 cursor-default bg-espresso/45 backdrop-blur-[2px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="go-online-title"
        className="animate-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-[28px] bg-paper text-espresso shadow-[0_-12px_50px_rgba(59,42,30,0.3)] md:max-w-[440px] md:rounded-[28px] md:shadow-[0_24px_60px_rgba(59,42,30,0.35)]"
      >
        <div className="flex shrink-0 justify-center pt-2.5 md:hidden" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-full bg-espresso/15" />
        </div>

        <button
          type="button"
          aria-label="Close"
          onClick={close}
          className={`absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-cream text-mocha transition hover:text-espresso active:scale-90 ${focusRing}`}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M2.5 2.5l9 9M11.5 2.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>

        <form
          onSubmit={onSubmit}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 md:pt-6"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)" }}
        >
          <h2 id="go-online-title" className="font-display pr-10 text-[24px] leading-tight font-semibold">
            Go online at Third Wave
          </h2>
          <p className="mt-1 text-[14px] text-mocha">
            People in the cafe right now will see this when they tap you.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <label className="block">
              <span className={labelClass}>Name</span>
              <input
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={32}
                autoComplete="given-name"
                required
              />
            </label>
            <label className="block">
              <span className={labelClass}>Role</span>
              <input
                className={inputClass}
                value={role}
                onChange={(e) => setRole(e.target.value)}
                maxLength={40}
                autoComplete="organization-title"
              />
            </label>
          </div>

          <div className="mt-4">
            <label htmlFor="go-online-interests" className={labelClass}>
              Interests{" "}
              <span className="font-normal text-mocha/70">
                ({interests.length}/{MAX_INTERESTS})
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-espresso/10 bg-white/70 p-2 focus-within:border-terracotta focus-within:ring-2 focus-within:ring-terracotta/30">
              {interests.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-label={`Remove ${tag}`}
                  onClick={() => setInterests((list) => list.filter((t) => t !== tag))}
                  className={`inline-flex items-center gap-1.5 rounded-full bg-terracotta/15 py-1.5 pr-2 pl-3 text-[14px] text-[#a8432f] transition active:scale-95 ${focusRing}`}
                >
                  {tag}
                  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                    <path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
              ))}
              {!full && (
                <input
                  id="go-online-interests"
                  className="min-w-[110px] flex-1 bg-transparent px-2 py-1.5 text-[16px] text-espresso placeholder:text-mocha/60 focus:outline-none"
                  value={draft}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.includes(",")) commitDraft(v);
                    else setDraft(v);
                  }}
                  onKeyDown={onDraftKey}
                  onBlur={() => draft.trim() && commitDraft(draft)}
                  placeholder={interests.length ? "Add another" : "Add an interest"}
                  enterKeyHint="done"
                  autoCapitalize="none"
                  maxLength={28}
                />
              )}
            </div>
            {suggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Suggestions">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-label={`Add ${s}`}
                    disabled={full}
                    onClick={() => setInterests((list) => merge(list, s))}
                    className={`inline-flex items-center gap-1 rounded-full border border-espresso/10 px-2.5 py-1 text-[13px] text-mocha transition hover:border-terracotta/50 hover:text-espresso active:scale-95 disabled:opacity-40 ${focusRing}`}
                  >
                    <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true">
                      <path d="M5 1.5v7M1.5 5h7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="mt-4 block">
            <span className={labelClass}>What do you want to talk about?</span>
            <input
              className={inputClass}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={80}
            />
          </label>

          <button
            type="submit"
            className={`mt-5 w-full rounded-full bg-terracotta px-6 py-4 text-[16px] font-semibold text-paper shadow-[0_12px_28px_rgba(160,70,45,0.35)] transition hover:brightness-105 active:scale-[0.98] ${focusRing}`}
          >
            {me ? "Update" : "Go online"}
          </button>
          <p className="mt-2.5 text-center text-[12.5px] text-mocha">
            Demo: nothing leaves your phone.
          </p>
        </form>
      </div>
    </div>
  );
}
