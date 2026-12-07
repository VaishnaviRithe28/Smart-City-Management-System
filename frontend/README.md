# UrbanOS Frontend

React 19 + Vite single-page application for the AI Powered Urban Operating System.

## Scripts

```powershell
npm run dev      # start the dev server on http://127.0.0.1:5173
npm run build    # production build into dist/
npm run lint     # ESLint
npm test         # Vitest + Testing Library
npm run preview  # preview the production build
```

## Configuration

Create `frontend\.env`:

```dotenv
VITE_API_BASE_URL=http://localhost:8000
```

## Structure

- `src/pages` — public, auth, citizen, officer, admin, safety, and GIS pages.
- `src/layouts` — public/citizen/officer/admin shells and role navigation.
- `src/routes` — route table plus role guards (`RoleRoute.jsx`).
- `src/components` — UI kit, maps, complaint widgets, authenticated image loaders.
- `src/services` — Axios API clients (auth, complaints, assets, safety, optimization,
  analytics, audit, users, departments, AI, GIS, notifications).
- `src/hooks` — auth and toast providers.

Backend endpoints are documented in the root `README.md` and at `/docs` when the API is
running.
