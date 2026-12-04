import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { Button } from "@/components/wellness/chrome";

type Phase = "ask" | "live" | "shot" | "denied";

export function MirrorCapture({
  image,
  onChange,
}: {
  image: string | null;
  onChange: (image: string | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>(image ? "shot" : "ask");
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  function stop() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => () => stop(), []);

  useEffect(() => {
    if (image) setPhase("shot");
  }, [image]);

  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (phase !== "live" || !video || !stream) return;
    video.srcObject = stream;
    void video.play().catch(() => setError("The preview didn't start. You can continue without it."));
  }, [phase]);

  useEffect(() => {
    if (count == null) return;
    if (count > 0) {
      const timer = window.setTimeout(() => setCount((current) => (current == null ? null : current - 1)), 1000);
      return () => window.clearTimeout(timer);
    }
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setError("The camera hasn't given us a frame yet.");
      setCount(null);
      return;
    }
    const width = 480;
    const height = Math.max(270, Math.round((video.videoHeight / video.videoWidth) * width));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setCount(null);
      return;
    }
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, width, height);
    let quality = 0.72;
    let url = canvas.toDataURL("image/jpeg", quality);
    while (url.length > 400_000 && quality > 0.42) {
      quality -= 0.08;
      url = canvas.toDataURL("image/jpeg", quality);
    }
    stop();
    setCount(null);
    setPhase("shot");
    onChangeRef.current(url.length > 450_000 ? null : url);
    if (url.length > 450_000) setError("That frame was too heavy. Continue without a photo, or try again.");
  }, [count]);

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase("denied");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setPhase("live");
    } catch {
      setPhase("denied");
    }
  }

  function retake() {
    onChange(null);
    setCount(null);
    setError(null);
    setPhase("ask");
  }

  if (phase === "shot" && image) {
    return (
      <div>
        <img
          src={image}
          alt="Snapshot from this check-in. It is used once and not saved."
          className="aspect-4/3 w-full rounded-2xl object-cover"
        />
        <Button variant="ghost" className="mt-3" onClick={retake}>
          Retake
        </Button>
      </div>
    );
  }

  if (phase === "denied") {
    return (
      <div className="rounded-2xl border border-border bg-bg px-4 py-5">
        <p className="text-sm leading-relaxed text-muted">
          The camera isn't available. Your plan will come from how you said you feel, which is the part that matters.
        </p>
      </div>
    );
  }

  if (phase === "live") {
    return (
      <div>
        <div className="relative aspect-4/3 overflow-hidden rounded-2xl bg-bg">
          <video ref={videoRef} className="size-full scale-x-[-1] object-cover" autoPlay muted playsInline />
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className={`h-[70%] w-[48%] rounded-[50%] border-2 border-teal ${count != null ? "wm-scan" : ""}`} />
          </div>
          <div className="absolute top-3 left-3 rounded-md border border-teal/40 bg-bg/80 px-2 py-1 text-xs font-semibold tracking-widest text-teal uppercase">
            {count != null ? "Look here" : "Preview"}
          </div>
          {count != null && (
            <div className="absolute right-3 bottom-3 rounded-lg border border-teal bg-bg/85 px-3 py-1 font-display text-2xl text-teal tabular-nums">
              {count}
            </div>
          )}
        </div>
        {error && <p className="mt-3 text-sm text-amber">{error}</p>}
        <p className="mt-3 text-center text-sm text-muted">
          {count != null ? "Stay with the mirror." : "Center your face, then take a 3-second look."}
        </p>
        {count == null && (
          <Button className="mt-3" onClick={() => setCount(3)}>
            Start 3-second look
          </Button>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex gap-3 rounded-2xl border border-border bg-bg px-4 py-4">
        <Camera className="mt-0.5 size-5 shrink-0 text-teal" aria-hidden />
        <p className="text-sm leading-relaxed text-muted">
          One still frame can add a note about how rested you look. It is sent once with this check-in and never stored.
        </p>
      </div>
      {error && <p className="mb-3 text-sm text-amber">{error}</p>}
      <Button onClick={() => void start()}>Open camera</Button>
    </div>
  );
}
