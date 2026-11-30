"use client";

import { avatarUri } from "@/lib/avatar";
import { useStore } from "@/lib/store";

export default function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismissToast = useStore((s) => s.dismissToast);
  const visible = toasts.slice(-3);

  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-[45] flex flex-col items-center gap-2 px-4"
      style={{ top: "calc(env(safe-area-inset-top, 0px) + 112px)" }}
      role="status"
      aria-live="polite"
    >
      {visible.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-label={`${t.text}. Dismiss`}
          onClick={() => dismissToast(t.id)}
          className="animate-rise pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-paper py-1.5 pr-4 pl-1.5 text-left text-[13px] font-medium text-espresso shadow-[0_10px_28px_rgba(59,42,30,0.2)] ring-1 ring-espresso/5 transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
        >
          {t.avatarSeed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUri(t.avatarSeed)}
              alt=""
              width={24}
              height={24}
              className="h-6 w-6 shrink-0 rounded-full"
            />
          ) : (
            <span className="ml-2 h-2 w-2 shrink-0 rounded-full bg-terracotta" aria-hidden="true" />
          )}
          <span className="truncate">{t.text}</span>
        </button>
      ))}
    </div>
  );
}
