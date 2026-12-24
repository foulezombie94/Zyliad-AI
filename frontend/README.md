# Frontend Zyliad

Application Next.js du studio. L’installation, les variables d’environnement et le lancement local sont décrits dans le [README racine](../README.md) et [docs/INSTALL.md](../docs/INSTALL.md).

Copier `.env.example` vers `frontend/.env.local` avant `pnpm dev`. Variables lues :

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_API_URL` (défaut côté client : `http://localhost:8080`)

## Scripts

```bash
pnpm install
pnpm dev      # http://localhost:3000
pnpm build
pnpm start
pnpm lint
```

`package.json` n’expose pas de script de tests. Le gestionnaire déclaré est `pnpm@12.26.0`.
