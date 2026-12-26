"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthDecor } from "@/components/AuthDecor";
import { PublicShell } from "@/components/PublicShell";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: signError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
        },
      });
      if (signError) {
        setError("Impossible de créer le compte. Vérifiez vos informations.");
        return;
      }
      router.push("/studio");
      router.refresh();
    } catch {
      setError("Impossible de créer le compte. Vérifiez vos informations.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicShell>
      <main className="zy-auth-main">
        <AuthDecor />
        <div className="zy-auth-frame hf-enter">
          <section className="zy-auth-card" aria-labelledby="signup-title">
            <div className="zy-auth-card-inner">
              <div className="zy-auth-titlebar" aria-hidden="true">
                <span>zyliad://inscription</span>
                <span className="zy-auth-titlebar-dots">
                  <i />
                  <i />
                  <i />
                </span>
              </div>

              <div className="zy-auth-body">
                <header className="zy-auth-head">
                  <h1 id="signup-title">Créer un compte</h1>
                  <p>120 crédits offerts pour vos premières vidéos.</p>
                </header>

                <form onSubmit={onSubmit} className="zy-auth-form">
                  <div className="zy-auth-field">
                    <label htmlFor="studio">Nom du studio</label>
                    <input
                      id="studio"
                      name="studio"
                      className="zy-auth-input"
                      placeholder="Nom du studio"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      aria-invalid={error ? true : undefined}
                      required
                    />
                  </div>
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
                      placeholder="6 caractères minimum"
                      autoComplete="new-password"
                      minLength={6}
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
                    <span>{loading ? "Création…" : "Commencer"}</span>
                    {loading ? null : (
                      <span className="zy-auth-submit-arrow" aria-hidden="true">
                        →
                      </span>
                    )}
                  </button>
                </form>

                <div className="zy-auth-links">
                  <p>
                    Déjà inscrit ? <Link href="/login">Se connecter</Link>
                  </p>
                  <p className="zy-auth-legal">
                    En créant un compte, vous acceptez les{" "}
                    <Link href="/terms">conditions</Link> et la{" "}
                    <Link href="/privacy">politique de confidentialité</Link>.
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
