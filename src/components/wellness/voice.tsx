import { useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { speakNote } from "@/lib/wellness/server";

export function SpeakButton({ checkinId }: { checkinId: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function play() {
    setMessage(null);
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      try {
        await audioRef.current.play();
      } catch {
        setState("error");
        setMessage("Press play again to hear it.");
      }
      return;
    }
    setState("loading");
    try {
      const result = await speakNote({ data: { id: checkinId } });
      if (!result.ok) {
        setState("error");
        setMessage(result.error);
        return;
      }
      const audio = new Audio(`data:${result.mime};base64,${result.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setState("idle");
      await audio.play();
      setState("idle");
    } catch {
      setState("error");
      setMessage("Voice isn't available right now.");
    }
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => void play()}
        disabled={state === "loading"}
        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-teal disabled:opacity-50"
      >
        <Volume2 className="size-4" aria-hidden />
        {state === "loading" ? "Preparing voice…" : "Hear today's note"}
      </button>
      {message && <p className="mt-1 text-sm text-muted">{message}</p>}
    </div>
  );
}
