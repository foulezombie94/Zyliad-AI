"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { PublicShell } from "@/components/PublicShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      <div className="hf-dot-grid flex min-h-[calc(100vh-92px)] items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md rounded-2xl border-0 bg-[#1c1e21] py-6 ring-white/10">
          <CardHeader>
            <CardTitle className="hf-display text-3xl text-white">Connexion</CardTitle>
            <CardDescription>
              Reprenez vos générations là où vous les avez laissées.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  className="h-11 rounded-xl bg-[#131416]"
                  type="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Mot de passe</Label>
                <Input
                  id="password"
                  className="h-11 rounded-xl bg-[#131416]"
                  type="password"
                  placeholder="Mot de passe"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {error && <p className="text-sm text-[#fa0019]">{error}</p>}
              <Button
                type="submit"
                variant="brand"
                disabled={loading}
                className="h-11 w-full rounded-xl"
              >
                {loading ? "Connexion..." : "Entrer"}
              </Button>
            </form>
            <p className="mt-6 text-sm text-[#828282]">
              Pas encore de compte ?{" "}
              <Link href="/signup" className="text-[#d1fe17]">
                Créer un compte
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </PublicShell>
  );
}
