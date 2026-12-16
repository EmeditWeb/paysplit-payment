"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

export type CameraHandle = {
  /** The current frame as a JPEG of at most 720px, or null if the camera isn't playing. */
  capture: () => Promise<Blob | null>;
  /** Starts a paused camera. Call it from a tap: iPhones in Low Power Mode only play video a person started. */
  start: () => void;
};

const maxSide = 720;

/** Waits until the video shows a frame newer than now. */
function nextFrame(v: HTMLVideoElement) {
  return new Promise<void>((resolve) => {
    if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(() => resolve());
    else setTimeout(resolve, 250);
  });
}

/** A 16 by 16 grey thumbnail of the frame: two frames from a live camera never match exactly, a frozen one does. */
function signature(source: HTMLCanvasElement) {
  const small = document.createElement("canvas");
  small.width = 16;
  small.height = 16;
  const ctx = small.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(source, 0, 0, 16, 16);
  const { data } = ctx.getImageData(0, 0, 16, 16);
  let out = "";
  for (let i = 0; i < data.length; i += 4)
    out += String.fromCharCode(((data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0)) / 3);
  return out;
}

/**
 * The front camera, live, filling the oval. The picture is mirrored on screen (as people expect) but frames are
 * captured unmirrored. Nothing is recorded or stored here; the stream stops when the view leaves the page.
 *
 * iPhones in Low Power Mode refuse to start video by themselves and show a play button instead. A paused camera would
 * hand back the same frozen frame for every instruction. iOS can also pause it mid-check (leaving the page, or the
 * instructions being spoken), so a pause is resumed at once, a shot taken while paused restarts the camera and waits for
 * a new frame, and a frame identical to the last one (impossible from a live camera) is refused.
 */
export const LiveCamera = forwardRef<CameraHandle, { onError: (message: string) => void }>(
  function LiveCamera({ onError }, ref) {
    const video = useRef<HTMLVideoElement>(null);
    const lastFrame = useRef("");
    const live = useRef(true);
    const [playing, setPlaying] = useState(false);
    /** The phone refused to play the camera by itself, so the member needs to tap it. */
    const [blocked, setBlocked] = useState(false);
    const play = useCallback(() => {
      void video.current?.play().catch(() => setBlocked(true));
    }, []);

    useEffect(() => {
      let stream: MediaStream | null = null;
      let stopped = false;
      if (!navigator.mediaDevices?.getUserMedia) {
        onError("This browser can't use the camera. Open PaySplit in Chrome, Safari or Firefox.");
        return;
      }
      navigator.mediaDevices
        .getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        })
        .then((s) => {
          if (stopped) {
            for (const t of s.getTracks()) t.stop();
            return;
          }
          stream = s;
          if (video.current) {
            video.current.srcObject = s;
            play();
          }
        })
        .catch((err: unknown) => {
          const name = err instanceof DOMException ? err.name : "";
          onError(
            name === "NotAllowedError"
              ? "Allow camera access in your browser to verify your face."
              : name === "NotFoundError"
                ? "No camera was found on this device."
                : "We couldn't start your camera. Close other apps using it and try again.",
          );
        });
      return () => {
        stopped = true;
        live.current = false;
        for (const t of stream?.getTracks() ?? []) t.stop();
      };
    }, [onError, play]);

    useImperativeHandle(ref, () => ({
      async capture() {
        const v = video.current;
        if (!v || !v.srcObject) return null;
        if (v.paused) {
          // This runs from the member's tap, which iOS accepts as permission to play again.
          const resumed = await v.play().then(
            () => true,
            () => false,
          );
          if (!resumed) {
            setBlocked(true);
            return null;
          }
          await nextFrame(v);
        }
        if (!v.videoWidth) return null;
        const scale = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        canvas.getContext("2d")?.drawImage(v, 0, 0, canvas.width, canvas.height);
        const sig = signature(canvas);
        if (sig && sig === lastFrame.current) {
          play();
          return null;
        }
        lastFrame.current = sig;
        return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      },
      start: play,
    }));

    return (
      <>
        <video
          ref={video}
          autoPlay
          playsInline
          muted
          onPlaying={() => {
            setPlaying(true);
            setBlocked(false);
          }}
          onPause={() => {
            setPlaying(false);
            // Something paused the camera (iOS does, mid-check): start it again straight away.
            if (live.current) play();
          }}
          aria-label="Your camera"
          className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
        />
        {playing || !blocked ? null : (
          <button
            type="button"
            onClick={play}
            className="absolute inset-0 flex items-center justify-center bg-black/40 px-6 text-center text-sm font-semibold text-white"
          >
            Tap to start your camera
          </button>
        )}
      </>
    );
  },
);
