# Frontend Zyliad

Application Next.js du studio. L’installation, les variables d’environnement et le lancement local sont décrits dans le [README racine](../README.md) et [docs/INSTALL.md](../docs/INSTALL.md). Tests et CI : [docs/TESTING.md](../docs/TESTING.md).

Copier `.env.example` vers `frontend/.env.local` avant `pnpm dev`. Variables lues :

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_API_URL` (défaut côté client : `http://localhost:8080`)

**Node.js** : la CI GitHub Actions utilise Node.js 22. Node.js 20 ou plus récent peut fonctionner en local. Le gestionnaire déclaré est `pnpm@12.26.0`.

## Scripts

```bash
pnpm install
pnpm dev      # http://localhost:3000
pnpm build
pnpm start
pnpm lint
pnpm test:e2e # playwright test
```

`test:e2e` lance Playwright (`frontend/playwright.config.ts`, specs dans `frontend/e2e/`). Les smoke tests ouvrent `/` et `/login` sans identifiants. Avant le premier run :

```bash
pnpm exec playwright install chromium
pnpm build
pnpm test:e2e
```

Playwright démarre `next start` (voir `playwright.config.ts`). Un `pnpm build` préalable est donc nécessaire hors serveur déjà lancé.
