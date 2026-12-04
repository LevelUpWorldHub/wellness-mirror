import { useState, type FormEvent } from "react";
import { GROK_PROVIDERS, authClient, signIn } from "@/lib/auth/client";
import { Button, TextInput, Label } from "@/components/wellness/chrome";

export function AccountForm({ next, onSuccess }: { next: string; onSuccess: () => void }) {
  const [mode, setMode] = useState<"up" | "in">("up");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!email.includes("@") || password.length < 8) {
      setError("Use a real email and a password of at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const result =
        mode === "up"
          ? await authClient.signUp.email({
              email: email.trim(),
              password,
              name: name.trim() || email.split("@")[0] || "Friend",
              callbackURL: next,
            })
          : await authClient.signIn.email({
              email: email.trim(),
              password,
              callbackURL: next,
            });
      if (result.error) {
        setError(result.error.message || "That didn't work. Try again.");
        setBusy(false);
        return;
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again.");
      setBusy(false);
    }
  }

  return (
    <div>
      <form onSubmit={submit} className="space-y-3">
        {mode === "up" && (
          <div>
            <Label htmlFor="wm-name">Name</Label>
            <TextInput
              id="wm-name"
              autoComplete="name"
              placeholder="What should we call you?"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        )}
        <div>
          <Label htmlFor="wm-email">Email</Label>
          <TextInput
            id="wm-email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="wm-password">Password</Label>
          <TextInput
            id="wm-password"
            type="password"
            autoComplete={mode === "up" ? "new-password" : "current-password"}
            required
            placeholder={mode === "up" ? "At least 8 characters" : "Your password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {error && <p className="text-sm leading-relaxed text-amber">{error}</p>}
        <Button type="submit" disabled={busy}>
          {busy ? "One moment…" : mode === "up" ? "Create account" : "Sign in"}
        </Button>
      </form>
      <button
        type="button"
        className="mt-3 min-h-11 w-full text-sm text-teal"
        onClick={() => {
          setMode((current) => (current === "up" ? "in" : "up"));
          setError(null);
        }}
      >
        {mode === "up" ? "I already have an account" : "Need an account? Create one"}
      </button>
      <div className="my-5 flex items-center gap-3 text-xs tracking-widest text-dim uppercase">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="space-y-2">
        {GROK_PROVIDERS.map((provider) => (
          <Button
            key={provider.providerId}
            variant="ghost"
            disabled={busy}
            onClick={() => signIn(provider.providerId, { callbackURL: next })}
          >
            Continue with {provider.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
