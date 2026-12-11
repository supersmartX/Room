"use client";

import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstallButton() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt, { passive: false });
    const onInstalled = () => setEvt(null);
    window.addEventListener("appinstalled", onInstalled);
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) setIos(true); // eslint-disable-line react-hooks/set-state-in-effect -- UA is client-only
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!evt && !ios) return null;

  return (
    <>
      <button
        onClick={async () => {
          if (evt) {
            await evt.prompt();
            setEvt(null);
          } else setHelp((h) => !h);
        }}
        className="rounded-full border border-cream/15 px-4 py-2 text-sm font-bold text-cream/90 hover:bg-cream/10"
      >
        Install app
      </button>
      {help && (
        <p className="absolute inset-x-5 top-16 z-10 rounded-2xl bg-plum-700 p-4 text-sm leading-relaxed shadow-xl">
          On iPhone: tap the <b>Share</b> button in Safari, then <b>Add to Home Screen</b>.
        </p>
      )}
    </>
  );
}
