"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

export type CameraHandle = {
  /** The current frame as a JPEG of at most 720px, or null if the camera isn't running. */
  capture: () => Promise<Blob | null>;
};

const maxSide = 720;

/**
 * The front camera, live, filling the oval. The picture is mirrored on screen (as people expect) but frames are
 * captured unmirrored. Nothing is recorded or stored here; the stream stops when the view leaves the page.
 */
export const LiveCamera = forwardRef<CameraHandle, { onError: (message: string) => void }>(
  function LiveCamera({ onError }, ref) {
    const video = useRef<HTMLVideoElement>(null);
    const [ready, setReady] = useState(false);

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
          if (video.current) video.current.srcObject = s;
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
    }, [onError]);

    useImperativeHandle(ref, () => ({
      async capture() {
        const v = video.current;
        if (!v || !ready || !v.videoWidth) return null;
        const scale = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(v.videoWidth * scale);
        canvas.height = Math.round(v.videoHeight * scale);
        canvas.getContext("2d")?.drawImage(v, 0, 0, canvas.width, canvas.height);
        return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      },
    }));

    return (
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        onLoadedData={() => setReady(true)}
        aria-label="Your camera"
        className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
      />
    );
  },
);
