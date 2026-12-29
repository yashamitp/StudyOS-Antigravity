# StudyOS Deployment & Operations Runbook

## 1. Local Development Launch (Linux / macOS / Windows)

```bash
# 1. Install dependencies (single lockfile)
npm install

# 2. Configure local environment
cp .env.example .env
# Generate a random BETTER_AUTH_SECRET in .env:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. Terminal 1 — Start local PostgreSQL 17
npm run dev:pg

# 4. Terminal 2 — Start local SMTP mail catcher (for verification & reset links without external SMTP)
npm run dev:mail

# 5. Run Prisma migrations
npm run db:generate
npm run db:migrate

# 6. Terminal 3 — Start API + Web + Durable Background Worker
npm run dev
```

- Web UI: `http://localhost:5173`
- API Health: `http://localhost:3001/api/health`
- Local Mail Catcher API: `http://127.0.0.1:1080/messages`
- First account: Visit `/register` to create your owner account (starts cleanly at zero progress; optionally import the DevOps starter curriculum during onboarding).

> **Test/Visual Fixture Seed (Development & Testing ONLY)**:
> `npm run db:seed:test` seeds the deterministic December 17, 2026 fixture account (`yash@studyos.test`). Never run this against production.

---

## 2. Optional Integrations & Provider-Disabled Behaviour

All core StudyOS features (email/password authentication, rotating-shift deterministic planner, calendar, tasks, roadmap, focus timer, knowledge base, practical labs, spaced review, question bank, mock interviews, analytics, CSV/PDF reports, and JSON workspace export) operate **without paid subscriptions or external API keys**.

| Variable(s) | Purpose | Behaviour when omitted |
|---|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth sign-in (`${APP_ORIGIN}/api/auth/callback/google`) | Google button hidden on `/login`; email/password remains active |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Transactional verification & password reset mail | Local dev mail catcher (`127.0.0.1:1025`) handles local testing |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Opt-in Web Push reminders (`npx web-push generate-vapid-keys`) | Automatic fallback to in-app notifications |
| `AI_PROVIDER` (`openai`\|`gemini`), `OPENAI_API_KEY` / `GEMINI_API_KEY` | Optional AI study assistant (off by default) | Disabled; deterministic planner and local bank used |
| `YOUTUBE_API_KEY`, `GITHUB_TOKEN` | Optional metadata lookup | Manual URL entry and link tracking remain fully functional |

---

## 3. Self-Hosted Ubuntu VPS Deployment (Docker Compose + Reverse Proxy)

1. Provision Ubuntu 24.04 LTS with Docker Engine and Docker Compose plugin.
2. Clone/deploy StudyOS and create `.env` from `.env.example`:
   - Set `NODE_ENV=production`
   - Set `APP_ORIGIN=https://studyos.example.com` and `BETTER_AUTH_URL=https://studyos.example.com`
   - Set strong random `POSTGRES_PASSWORD` and `BETTER_AUTH_SECRET`
   - Keep `STUDYOS_TEST_MODE=false` and `STUDYOS_SHOW_ALL_LOGIN_PROVIDERS=false`
3. Build and start the stack (PostgreSQL stays internal-only; web binds to `127.0.0.1:8080`):
   ```bash
   docker compose up -d --build
   docker compose ps
   ```
4. Proxy TLS traffic from your host Nginx (with Let's Encrypt / Certbot) to `http://127.0.0.1:8080`:
   ```nginx
   server {
       listen 443 ssl http2;
       server_name studyos.example.com;
       ssl_certificate /etc/letsencrypt/live/studyos.example.com/fullchain.pem;
       ssl_certificate_key /etc/letsencrypt/live/studyos.example.com/privkey.pem;
       client_max_body_size 12m;
       location / {
           proxy_pass http://127.0.0.1:8080;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```

---

## 4. Backups, Restore Rehearsal, Upgrades & Rollback

- **Automated daily backup (cron)**:
  ```cron
  30 2 * * * cd /opt/studyos && ./deploy/backup-postgres.sh >> /var/log/studyos-backup.log 2>&1
  ```
- **Verify restorable backup into an isolated DB**:
  ```bash
  ./deploy/restore-rehearsal.sh ./backups/studyos-<timestamp>.dump
  ```
- **Upgrade**:
  ```bash
  ./deploy/backup-postgres.sh
  git pull --ff-only
  docker compose up -d --build
  ```
- **Rollback**:
  ```bash
  git checkout <previous-known-good-commit>
  docker compose up -d --build
  # If a schema migration needs reverting, restore the pre-upgrade dump into PostgreSQL.
  ```
