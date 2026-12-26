"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthDecor } from "@/components/AuthDecor";
import { PublicShell } from "@/components/PublicShell";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error: signError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (signError) {
      setError(signError.message);
      return;
    }
    router.push("/studio");
    router.refresh();
  }

  return (
    <PublicShell>
      <main className="zy-auth-main">
        <AuthDecor />
        <div className="zy-auth-frame hf-enter">
          <section className="zy-auth-card" aria-labelledby="login-title">
            <div className="zy-auth-card-inner">
              <div className="zy-auth-titlebar" aria-hidden="true">
                <span>zyliad://connexion</span>
                <span className="zy-auth-titlebar-dots">
                  <i />
                  <i />
                  <i />
                </span>
              </div>

              <div className="zy-auth-body">
                <header className="zy-auth-head">
                  <h1 id="login-title">Connexion</h1>
                  <p>Reprenez vos générations là où vous les avez laissées.</p>
                </header>

                <form onSubmit={onSubmit} className="zy-auth-form">
                  <div className="zy-auth-field">
                    <label htmlFor="email">Email</label>
                    <input
                      id="email"
                      name="email"
                      className="zy-auth-input"
                      type="email"
                      placeholder="vous@studio.fr"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-invalid={error ? true : undefined}
                      required
                    />
                  </div>
                  <div className="zy-auth-field">
                    <label htmlFor="password">Mot de passe</label>
                    <input
                      id="password"
                      name="password"
                      className="zy-auth-input"
                      type="password"
                      placeholder="Votre mot de passe"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      aria-invalid={error ? true : undefined}
                      required
                    />
                  </div>
                  {error ? (
                    <p className="zy-auth-error" role="alert">
                      {error}
                    </p>
                  ) : null}
                  <button
                    type="submit"
                    className="zy-auth-submit"
                    disabled={loading}
                  >
                    <span>{loading ? "Connexion…" : "Entrer"}</span>
                    {loading ? null : (
                      <span className="zy-auth-submit-arrow" aria-hidden="true">
                        →
                      </span>
                    )}
                  </button>
                </form>

                <div className="zy-auth-links">
                  <p>
                    Pas encore de compte ?{" "}
                    <Link href="/signup">Créer un compte</Link>
                  </p>
                  <p className="zy-auth-legal">
                    <Link href="/privacy">Confidentialité</Link>
                    {" · "}
                    <Link href="/terms">Conditions</Link>
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </PublicShell>
  );
}
