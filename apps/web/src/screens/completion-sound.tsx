"use client";

import { useEffect, useRef } from "react";

let audio: AudioContext | undefined;

export function CompletionSoundReady() {
  useEffect(() => {
    const events = ["click", "keydown"] as const;
    function unlock() {
      if (typeof AudioContext === "undefined") return;
      try {
        audio ??= new AudioContext();
        if (audio.state === "suspended") void audio.resume().catch(() => undefined);
      } catch {
        // The visual confirmation is sufficient when audio is unavailable.
      }
    }
    for (const event of events) window.addEventListener(event, unlock, { capture: true });
    return () => {
      for (const event of events) window.removeEventListener(event, unlock, { capture: true });
    };
  }, []);
  return null;
}

export function useCompletionSound(complete: boolean) {
  const played = useRef(false);
  useEffect(() => {
    if (!complete) {
      played.current = false;
      return;
    }

    const context = audio;
    if (played.current || context?.state !== "running") return;
    played.current = true;

    const now = context.currentTime;
    for (const [index, frequency] of [523.25, 659.25, 880].entries()) {
      const start = now + index * 0.075;
      const length = index === 2 ? 0.26 : 0.16;
      const note = context.createOscillator();
      const volume = context.createGain();
      note.type = "sine";
      note.frequency.value = frequency;
      volume.gain.setValueAtTime(0.001, start);
      volume.gain.exponentialRampToValueAtTime(0.075, start + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.001, start + length);
      note.connect(volume);
      volume.connect(context.destination);
      note.addEventListener(
        "ended",
        () => {
          note.disconnect();
          volume.disconnect();
        },
        { once: true },
      );
      note.start(start);
      note.stop(start + length);
    }
  }, [complete]);
}
