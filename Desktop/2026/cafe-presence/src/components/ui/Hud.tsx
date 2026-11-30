"use client";

import { useEffect, useRef, useState } from "react";
import { avatarUri } from "@/lib/avatar";
import { useStore } from "@/lib/store";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta";

export default function Hud() {
  const people = useStore((s) => s.people);
  const me = useStore((s) => s.me);
  const selectedId = useStore((s) => s.selectedId);
  const sheetOpen = useStore((s) => s.sheetOpen);
  const setSheetOpen = useStore((s) => s.setSheetOpen);
  const goOffline = useStore((s) => s.goOffline);
  const select = useStore((s) => s.select);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const n = people.length;
  const hasSelection = selectedId !== null && people.some((p) => p.id === selectedId);
  const showBottom = !hasSelection && !sheetOpen;
  const showMenu = menuOpen && me !== null;

  useEffect(() => {
    if (!showMenu) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [showMenu]);

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex flex-col justify-between">
      {/* Top bar */}
      <header
        className="flex items-start justify-between gap-3 px-4 md:px-6"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 14px)" }}
      >
        <div className="pointer-events-auto max-w-[70%] rounded-3xl bg-paper/85 px-4 py-3 shadow-[0_8px_28px_rgba(59,42,30,0.14)] ring-1 ring-espresso/5 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span className="animate-pulse-ring absolute inset-0 rounded-full bg-terracotta" />
              <span className="relative h-2.5 w-2.5 rounded-full bg-terracotta" />
            </span>
            <h1 className="font-display truncate text-[19px] leading-tight font-semibold text-espresso">
              Third Wave Coffee
            </h1>
          </div>
          <p className="mt-0.5 truncate text-[12.5px] text-mocha">Sindhu Bhavan Road, Ahmedabad</p>
          <p className="mt-1 text-[12.5px] font-medium text-espresso" aria-live="polite">
            <span key={n} className="animate-rise inline-block tabular-nums">
              {n}
            </span>{" "}
            {n === 1 ? "person" : "people"} here now
          </p>
        </div>

        {me && (
          <div ref={menuRef} className="pointer-events-auto relative shrink-0">
            <button
              type="button"
              aria-label="You're online. Open your menu"
              aria-haspopup="menu"
              aria-expanded={showMenu}
              onClick={() => setMenuOpen((o) => !o)}
              className={`flex items-center gap-2 rounded-full bg-paper/90 py-1.5 pr-3 pl-1.5 shadow-[0_8px_28px_rgba(59,42,30,0.14)] ring-1 ring-espresso/5 backdrop-blur-md transition active:scale-95 ${focusRing}`}
            >
              <span className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={avatarUri(me.avatarSeed)}
                  alt=""
                  width={30}
                  height={30}
                  className="h-[30px] w-[30px] rounded-full"
                />
                <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-sage ring-2 ring-paper" />
              </span>
              <span className="hidden text-[13px] font-medium text-espresso sm:inline">You&apos;re online</span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="text-mocha">
                <path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {showMenu && (
              <div
                role="menu"
                className="animate-rise absolute top-full right-0 mt-2 w-44 overflow-hidden rounded-2xl bg-paper p-1 shadow-[0_14px_36px_rgba(59,42,30,0.22)] ring-1 ring-espresso/5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    select(me.id);
                  }}
                  className={`block w-full rounded-xl px-3 py-2.5 text-left text-[14px] text-espresso hover:bg-cream ${focusRing}`}
                >
                  View my card
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setSheetOpen(true);
                  }}
                  className={`block w-full rounded-xl px-3 py-2.5 text-left text-[14px] text-espresso hover:bg-cream ${focusRing}`}
                >
                  Edit profile
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    goOffline();
                  }}
                  className={`block w-full rounded-xl px-3 py-2.5 text-left text-[14px] font-medium text-terracotta hover:bg-cream ${focusRing}`}
                >
                  Go offline
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Bottom call to action */}
      {showBottom && (
        <div
          className="flex flex-col items-center gap-2.5 px-4"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 22px)" }}
        >
          {me ? (
            <p className="animate-rise pointer-events-auto rounded-full bg-paper/80 px-4 py-2 text-[13px] text-mocha shadow-[0_6px_20px_rgba(59,42,30,0.12)] backdrop-blur-md">
              Drag to look · tap the floor to walk · tap someone to say hi
            </p>
          ) : (
            <>
              <button
                type="button"
                aria-label="Go online here"
                onClick={() => setSheetOpen(true)}
                className={`animate-rise pointer-events-auto flex items-center gap-2.5 rounded-full bg-terracotta px-7 py-4 text-[16px] font-semibold text-paper shadow-[0_12px_30px_rgba(160,70,45,0.38)] transition hover:brightness-105 active:scale-[0.97] ${focusRing}`}
              >
                <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                  <span className="animate-pulse-ring absolute inset-0 rounded-full bg-paper" />
                  <span className="relative h-2.5 w-2.5 rounded-full bg-paper" />
                </span>
                Go online here
              </button>
              <p className="pointer-events-auto rounded-full bg-paper/75 px-3.5 py-1.5 text-[12.5px] text-mocha backdrop-blur-md">
                Drag to look · tap the floor to walk · tap a person
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
