# Zyliad AI

Studio de production vidéo IA : un prompt devient un film de 30 secondes.

## Stack V1

- Frontend : Next.js + TypeScript + Tailwind
- Backend : Rust + Axum
- Base et auth : Supabase (`ZILAD`)
- Média : FFmpeg
- Temps réel : SSE

## Lancer en local

1. Frontend

```bash
cd frontend
pnpm install
pnpm dev
```

2. API Rust

```bash
cd backend
cargo run -p zyliad-api
```

3. Worker (optionnel tant que `SUPABASE_SECRET_KEY` n'est pas renseignée)

```bash
cd backend
cargo run -p zyliad-worker
```

Ouvrir [http://localhost:3000](http://localhost:3000).

## Secrets utiles

- `SUPABASE_SECRET_KEY` : clé secrète du projet, pour le worker et le Storage
- `DATABASE_URL` : connexion Postgres Supabase, si vous passez plus tard à SQLx
- Clés providers IA : OpenAI, Gemini, ElevenLabs, Kling, Veo

Sans clés IA, Zyliad génère un film local : scénario structuré, plans FFmpeg, voix Windows, mixage et export.
