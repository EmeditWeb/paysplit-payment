"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

export type CameraHandle = {
  /** The current frame as a JPEG of at most 720px, or null if the camera isn't playing. */
  capture: () => Promise<Blob | null>;
  /** Starts a paused camera. Call it from a tap: iPhones in Low Power Mode only play video a person started. */
  start: () => void;
};

const maxSide = 720;

/**
 * The front camera, live, filling the oval. The picture is mirrored on screen (as people expect) but frames are
 * captured unmirrored. Nothing is recorded or stored here; the stream stops when the view leaves the page.
 *
 * iPhones in Low Power Mode refuse to start video by themselves and show a play button instead. A paused camera would
 * hand back the same frozen frame for every instruction, so frames are only taken while it plays, and a tap starts it.
 */
export const LiveCamera = forwardRef<CameraHandle, { onError: (message: string) => void }>(
  function LiveCamera({ onError }, ref) {
    const video = useRef<HTMLVideoElement>(null);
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
        for (const t of stream?.getTracks() ?? []) t.stop();
      };
    }, [onError, play]);

    useImperativeHandle(ref, () => ({
      async capture() {
        const v = video.current;
        if (!v || !playing || v.paused || !v.videoWidth) return null;
        const scale = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        canvas.getContext("2d")?.drawImage(v, 0, 0, canvas.width, canvas.height);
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
          onPause={() => setPlaying(false)}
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
