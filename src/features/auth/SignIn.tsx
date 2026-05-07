import { useAuthActions } from "@convex-dev/auth/react";
import { useState } from "react";

type SignInProps = { onSignedIn: () => void };

export function SignIn({ onSignedIn }: SignInProps) {
  const { signIn } = useAuthActions();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [mode, setMode] = useState<"in" | "up">("in");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const fd = new FormData(e.currentTarget);
    fd.set("flow", mode === "in" ? "signIn" : "signUp");
    try {
      await signIn("password", fd);
      onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <p className="eyebrow">ZeroOps</p>
      <h1>Операционный<br />помощник</h1>
      <input name="email" type="email" placeholder="Почта" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input name="password" type="password" placeholder="Пароль" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error ? <p className="error-text">{error}</p> : null}
      <button type="submit" disabled={!email || !password || submitting}>
        {submitting ? "..." : mode === "in" ? "Войти" : "Создать аккаунт"}
      </button>
      <button type="button" className="auth-toggle" onClick={() => setMode(mode === "in" ? "up" : "in")}>
        {mode === "in" ? "Первый вход? Создать" : "Уже есть аккаунт? Войти"}
      </button>
    </form>
  );
}
