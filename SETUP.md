# SETUP — fresh-machine runbook (plan.md Phase 4)

## Prereqs

- Docker Desktop (or `docker engine` + compose plugin), **or** Node 22 + npm for local dev
- Chrome (mic permission) for the voice path; any browser for tap fallback
- No API keys. No `.env` file needed.

## Docker (judge path)

```bash
docker compose up --build
```

- Wait for `healthy` (polls `/api/health`), open http://localhost:3000
- Main screen renders with mock sign-in even with zero env
- Reset DB: `docker compose down -v && docker compose up --build`

## Local dev

```bash
npm i
npm run db:seed   # 3 users + 3 cases + 2 Rxs (idempotent — run twice safely)
npm run dev       # http://localhost:3000
```

## Mock users (no passwords) — also on `/login`

| Who | Role | Lang |
|---|---|---|
| Meena Devi `patient@demo.in` | PATIENT | hi |
| Ramesh Yadav `ramesh@demo.in` | PATIENT | hi |
| Lakshmi Devi `lakshmi@demo.in` | PATIENT | ta |
| Dr. Sharma `doctor@demo.in` | DOCTOR | hi |
| Dr. Verma `verma@demo.in` | DOCTOR | en |
| ASHA Worker `asha@demo.in` | HELPER | hi |
| Ravi Kumar `ravi@demo.in` | HELPER | bn |
| Rohan Sharma `family@demo.in` | CAREGIVER | hi |
| Divya Iyer `divya@demo.in` | CAREGIVER | ta |

## Optional keys (all blank-safe)

| Var | Enables | Without it |
|---|---|---|
| `STT_PROVIDER=wispr` + `WISPR_API_URL`/`WISPR_API_KEY` | Wispr Flow server STT | browser voice, “key not set” badge |
| `LLM_API_KEY` | LLM entity extract | local Hinglish parser |
| `TELEPHONY_API_KEY` | real call dialing | simulated in-browser calls |
| `WHATSAPP_API_KEY` | WhatsApp/SMS alerts | local message log |

## Troubleshooting

| Symptom | Fix |
|---|---|
| Mic blocked | allow mic in Chrome site settings; tap fallback still works |
| Port 3000 busy | `PORT=3001 npm run dev` (compose: edit `docker-compose.yml` port) |
| Stale DB | delete `data/bhasha.db` (local) or `docker compose down -v` |
| `vitest` fails | `npm i --legacy-peer-deps`, rerun `npx vitest run` |
