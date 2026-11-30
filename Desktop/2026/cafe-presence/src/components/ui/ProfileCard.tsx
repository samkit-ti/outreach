"use client";

import { useEffect, useRef, useState } from "react";
import { avatarUri } from "@/lib/avatar";
import { icebreaker } from "@/lib/icebreaker";
import { useStore } from "@/lib/store";
import type { Person, Status } from "@/lib/types";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta";

const STATUS: Record<Status, { label: string; chip: string; dot: string }> = {
  open: { label: "Open to chat", chip: "bg-sage/20 text-[#4d6a49]", dot: "bg-sage" },
  "heads-down": { label: "Heads down", chip: "bg-honey/25 text-[#8a611a]", dot: "bg-honey" },
  "on-a-call": { label: "On a call", chip: "bg-terracotta/15 text-[#b04a35]", dot: "bg-terracotta" },
};

export default function ProfileCard() {
  const selectedId = useStore((s) => s.selectedId);
  const person = useStore((s) =>
    s.selectedId ? (s.people.find((p) => p.id === s.selectedId) ?? null) : null,
  );
  if (!selectedId || !person) return null;
  return <Card key={person.id} person={person} />;
}

function Card({ person }: { person: Person }) {
  const me = useStore((s) => s.me);
  const sheetOpen = useStore((s) => s.sheetOpen);
  const select = useStore((s) => s.select);
  const setSheetOpen = useStore((s) => s.setSheetOpen);
  const wave = useStore((s) => s.wave);
  const goOffline = useStore((s) => s.goOffline);

  const [hiSent, setHiSent] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Escape closes the card, unless the Go online sheet is on top of it.
  useEffect(() => {
    if (sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, select]);

  const isMe = Boolean(person.isMe);
  const firstName = person.name.split(" ")[0];
  const status = STATUS[person.status];
  const ice = isMe ? null : icebreaker(me, person);
  const shared = new Set((ice?.shared ?? []).map((s) => s.toLowerCase()));

  const onWave = () => {
    if (!me) return setSheetOpen(true);
    wave(person.id);
  };

  const onSayHi = () => {
    if (!me) return setSheetOpen(true);
    setHiSent(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setHiSent(false), 4000);
  };

  return (
    <section
      role="dialog"
      aria-label={isMe ? "Your profile" : `${person.name}'s profile`}
      className="animate-sheet fixed inset-x-0 bottom-0 z-50 flex max-h-[58vh] flex-col rounded-t-[28px] bg-paper text-espresso shadow-[0_-10px_44px_rgba(59,42,30,0.22)] ring-1 ring-espresso/5 md:inset-x-auto md:right-6 md:bottom-6 md:max-h-[calc(100vh-8rem)] md:w-[380px] md:rounded-[28px] md:shadow-[0_18px_50px_rgba(59,42,30,0.26)]"
    >
      {/* Drag handle */}
      <div className="flex shrink-0 justify-center pt-2.5 md:hidden" aria-hidden="true">
        <span className="h-1.5 w-10 rounded-full bg-espresso/15" />
      </div>

      <button
        type="button"
        aria-label="Close profile"
        onClick={() => select(null)}
        className={`absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-cream text-mocha transition hover:text-espresso active:scale-90 ${focusRing}`}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M2.5 2.5l9 9M11.5 2.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-3 md:pt-5">
        {/* Header */}
        <div className="flex items-center gap-3.5 pr-10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={avatarUri(person.avatarSeed)}
            alt=""
            width={64}
            height={64}
            className="h-16 w-16 shrink-0 rounded-full ring-2 ring-cream"
          />
          <div className="min-w-0">
            <h2 className="font-display truncate text-[22px] leading-tight font-semibold">
              {person.name}
            </h2>
            <p className="truncate text-[14px] text-mocha">
              {isMe ? person.role : [person.role, person.org].filter(Boolean).join(" · ")}
            </p>
            <span
              className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium ${status.chip}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} aria-hidden="true" />
              {isMe ? "This is you" : status.label}
            </span>
          </div>
        </div>

        {/* Qualifications */}
        {person.qualifications.length > 0 && (
          <ul className="mt-4 space-y-1 text-[13.5px] text-espresso/85">
            {person.qualifications.map((q) => (
              <li key={q} className="flex gap-2">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-mocha/60" aria-hidden="true" />
                <span>{q}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Interests */}
        {person.interests.length > 0 && (
          <div className="mt-4">
            <ul className="flex flex-wrap gap-1.5" aria-label="Interests">
              {person.interests.map((tag) => {
                const isShared = shared.has(tag.toLowerCase());
                return (
                  <li
                    key={tag}
                    className={
                      isShared
                        ? "inline-flex items-center gap-1 rounded-full bg-terracotta px-2.5 py-1 text-[12.5px] font-medium text-paper"
                        : "rounded-full bg-cream px-2.5 py-1 text-[12.5px] text-espresso/85"
                    }
                  >
                    {isShared && (
                      <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true">
                        <path d="M1.5 5.2 4 7.7 8.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                    {tag}
                    {isShared && <span className="sr-only"> (you both like this)</span>}
                  </li>
                );
              })}
            </ul>
            {shared.size > 0 && (
              <p className="mt-1.5 text-[12px] text-mocha">
                {shared.size} in common with you
              </p>
            )}
          </div>
        )}

        {/* Topic */}
        {person.topic && (
          <p className="mt-4 text-[14px] leading-snug">
            <span className="block text-[11px] font-semibold tracking-[0.08em] text-mocha uppercase">
              Wants to talk about
            </span>
            <span className="font-display text-[16px] italic">{person.topic}</span>
          </p>
        )}

        {/* Icebreaker */}
        {ice && (
          <div className="mt-4 rounded-2xl bg-terracotta/10 p-3.5 ring-1 ring-terracotta/20">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] text-[#b04a35] uppercase">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M6 .8 7.3 4.7 11.2 6 7.3 7.3 6 11.2 4.7 7.3.8 6 4.7 4.7z" fill="currentColor" />
              </svg>
              Icebreaker
            </p>
            <p className="mt-1.5 text-[14.5px] leading-snug">&ldquo;{ice.line}&rdquo;</p>
            {!me && (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className={`mt-2 rounded text-[13px] font-medium text-[#b04a35] underline decoration-terracotta/50 underline-offset-2 ${focusRing}`}
              >
                Go online for a tailored opener
              </button>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div
        className="shrink-0 border-t border-espresso/5 px-5 pt-3"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 14px)" }}
      >
        {isMe ? (
          <div className="flex gap-2.5">
            <button
              type="button"
              aria-label="Edit your profile"
              onClick={() => setSheetOpen(true)}
              className={`flex-1 rounded-full bg-terracotta px-4 py-3 text-[15px] font-semibold text-paper shadow-[0_8px_20px_rgba(160,70,45,0.3)] transition active:scale-[0.97] ${focusRing}`}
            >
              Edit
            </button>
            <button
              type="button"
              aria-label="Go offline"
              onClick={() => {
                goOffline();
                select(null);
              }}
              className={`flex-1 rounded-full bg-cream px-4 py-3 text-[15px] font-medium text-espresso transition active:scale-[0.97] ${focusRing}`}
            >
              Go offline
            </button>
          </div>
        ) : (
          <>
            {hiSent && (
              <p
                role="status"
                className="animate-rise mb-2.5 flex items-center gap-2 rounded-xl bg-sage/20 px-3 py-2 text-[13.5px] text-[#4d6a49]"
              >
                <svg width="12" height="12" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0">
                  <path d="M1.5 5.2 4 7.7 8.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Sent. {firstName} will see your hi.
              </p>
            )}
            <div className="flex gap-2.5">
              <button
                type="button"
                aria-label={person.waved ? `You waved at ${firstName}` : `Wave at ${firstName}`}
                disabled={Boolean(person.waved)}
                onClick={onWave}
                className={`flex-1 rounded-full bg-cream px-4 py-3 text-[15px] font-medium text-espresso transition active:scale-[0.97] disabled:text-mocha disabled:opacity-70 disabled:active:scale-100 ${focusRing}`}
              >
                {person.waved ? (
                  "Waved"
                ) : (
                  <>
                    <span aria-hidden="true">👋</span> Wave
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label={`Say hi to ${firstName}`}
                onClick={onSayHi}
                className={`flex-[1.4] rounded-full bg-terracotta px-4 py-3 text-[15px] font-semibold text-paper shadow-[0_8px_20px_rgba(160,70,45,0.3)] transition hover:brightness-105 active:scale-[0.97] ${focusRing}`}
              >
                Say hi
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
