# PitchLab

eFootball custom formation maker, 20-zone positional play HUD, and match-block AI tactical analyzer.

## Project Structure

- `frontend/` — Self-contained React + TypeScript + Vite + Tailwind CSS static web app.
- `backend/` — Self-contained Node.js + TypeScript + Fastify + SQLite (`node:sqlite`) API service with Dockerfile.

## Local Development

```powershell
# Install dependencies (root orchestrator + frontend + backend)
npm run install:all

# Start both backend (port 4000) and frontend (port 5173)
npm run dev
```

Or run each independently:

```powershell
cd backend; npm run dev
cd frontend; npm run dev
```

## Independent Deployment

### Frontend (`frontend/`)
Deploy directly to Vercel, Netlify, or Cloudflare Pages with Root Directory set to `frontend`:
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variable:** `VITE_API_BASE_URL=https://your-backend-domain.com/api`

### Backend (`backend/`)
Deploy directly to Railway, Render, Fly.io, or Google Cloud Run with Root Directory set to `backend` (or using `backend/Dockerfile`):
- **Build command:** `npm run build`
- **Start command:** `npm run start`
- **Environment variables:** see `backend/.env.example` (`PORT`, `HOST`, `CORS_ORIGIN`, `DB_PATH`, `UPLOAD_DIR`, `GEMINI_API_KEY`).
