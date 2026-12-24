# CVPilot (CvAi)

**AI-powered CV optimization** — upload your CV and a job description, and a
multi-agent AI workflow rewrites your CV for that exact role: ATS-friendly,
keyword-aware, and critic-checked before you download it.

```
┌─────────────┐      JWT        ┌─────────────┐     HTTP      ┌──────────────────────┐
│  Angular    │ ──────────────▶ │  .NET API   │ ────────────▶ │  Python AI service   │
│  (frontend) │ ◀────────────── │  (auth, DB) │ ◀──────────── │  FastAPI + LangGraph │
└─────────────┘                 └──────┬──────┘               └──────────┬───────────┘
                                       │ SQL Server · S3 (avatars)       │ LLM provider
                                       ▼                                  ▼
                                   persistence                    Analyser → Optimizer
                                                                ↔ Critic → Parser
```

## How it works

1. **Register / log in** (email OTP verification, JWT access tokens with
   rotating refresh tokens, password reset via emailed code).
2. **Optimize** (`/optimize`): upload a CV (`.docx`, `.tex`, or `.tax`) plus the
   target job description.
3. The .NET API forwards the request to the Python AI service, where a
   LangGraph workflow runs: **Analyser** (CV vs. job-description fit) →
   **Optimizer** (rewrite) → **Critic** (scores 0.0–1.0 and loops back to the
   Optimizer until the threshold or iteration cap is reached) → **Parser**
   (structured LaTeX output; bypassed for LaTeX inputs so the original
   template is preserved).
4. You get a match score, an optimization summary, critic feedback, and the
   optimized CV to download.

## Tech stack

| Tier | Location | Stack |
|---|---|---|
| Frontend | [`Angular/`](Angular/) | Angular 22 (standalone components, signals, OnPush), Tailwind CSS 4 |
| Backend API | [`API/`](API/) | ASP.NET Core (.NET 10), EF Core + SQL Server, ASP.NET Identity, JWT, S3 for avatars |
| AI service | [`AI/`](AI/) | Python, FastAPI, LangGraph, `instructor` structured LLM outputs, MarkItDown |

## Repository layout

```
.
├── Angular/                      # Frontend (Angular 22)
│   └── src/app/
│       ├── components/           # home, about, login, register, verify-email,
│       │                         # settings, optimize, navbar, footer
│       ├── services/             # auth, user-profile, cv-optimization
│       ├── guards/               # authGuard (protects /settings, /optimize)
│       └── interceptors/         # bearer token + one-shot refresh retry
├── API/                          # Backend (.NET 10, clean architecture)
│   ├── CvAi.sln
│   ├── src/
│   │   ├── CvAi.API/             # Controllers, Program.cs, Env/Config.json.example
│   │   ├── CvAi.Application/     # Abstractions, DTOs, settings, ApiResponse models
│   │   ├── CvAi.Domain/          # Entities (RefreshToken, PendingRegistration, PasswordReset)
│   │   └── CvAi.Infrastructure/  # EF Core, Identity services, email, S3, JWT, AI client
│   └── test/
└── AI/                           # AI service (Python)
    ├── Dockerfile / docker-compose.yml
    ├── requirements.txt
    ├── src/
    │   ├── main.py               # FastAPI app
    │   ├── api/agent.py          # POST /agent_call
    │   ├── agents/               # LangGraph nodes + prompt YAMLs
    │   ├── helpers/              # document conversion, config
    │   └── models/               # Pydantic state/output models
    └── tests/
```

## Prerequisites

- **.NET SDK 10**
- **Node.js / npm** (for Angular)
- **SQL Server** (local or remote) for the API database
- **Docker** (recommended) or Python 3.12+ for the AI service
- An **LLM provider** key (OpenAI-compatible `BASE_URL` + `MODEL_NAME` + `API_KEY`)
- SMTP credentials for OTP/password-reset emails, and S3 credentials for avatars

## Running locally

Start all three tiers (each in its own terminal). Default local ports:
Angular `4200`, .NET API `5028`, AI service `8000`.

### 1. AI service (Docker, recommended)

```bash
cd AI
cp .env.example .env        # fill BASE_URL, MODEL_NAME, API_KEY
docker compose up --build -d
curl http://localhost:8000/docs
```

Without Docker:

```bash
cd AI
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # fill BASE_URL, MODEL_NAME, API_KEY
uvicorn src.main:app --port 8000
```

> Run the AI service from the `AI/` directory: prompt YAMLs (`src/agents/prompts/…`)
> and the upload `files/` folder are loaded via paths relative to the working directory.
> The Streamlit UI in `AI/src/chatUI/` is optional and not needed by the web app.

### 2. .NET API

```bash
cp API/src/CvAi.API/Env/Config.json.example API/src/CvAi.API/Env/Config.json
# fill in: ConnectionStrings:CvAiConnection, Jwt (SecretKey >= 32 bytes),
# S3Storage, Email, AdminSeed, and AiService:BaseUrl (default http://localhost:8000)

# EF tools use a design-time factory that reads the connection string from
# the ConnectionStrings__CvAiConnection environment variable
# (or appsettings*.json) — not from Env/Config.json:
export ConnectionStrings__CvAiConnection="Server=...;Database=CvAi;Trusted_Connection=True;TrustServerCertificate=True"
dotnet ef database update \
  --project API/src/CvAi.Infrastructure \
  --startup-project API/src/CvAi.API

dotnet run --project API/src/CvAi.API   # http profile -> http://localhost:5028 (Swagger UI)
```

Configuration is read from `Env/Config.json` and can be overridden with
environment variables using the `CvAi_` prefix, e.g.
`CvAi_AiService__BaseUrl=http://localhost:8000`. The `Config.json` file itself
is git-ignored — never commit secrets.

### 3. Angular frontend

```bash
cd Angular
npm install
npm start                     # http://localhost:4200
```

`src/environments/environment.development.ts` points at
`http://localhost:5028/api` (the API's `http` launch profile). If you run the
API `https` profile instead, switch it to `https://localhost:7027/api` and
trust the dev certificate (`dotnet dev-certs https --trust`).

Then open http://localhost:4200, create an account, and go to **Optimize CV**.

## API overview

All responses use a consistent envelope (`{ success, message, errors, data }`).
Protected endpoints require `Authorization: Bearer <access-token>`.

| Area | Endpoints |
|---|---|
| Auth (`/api/auth`) | `register`, `login`, `refresh-token` (rotation + reuse/theft detection), `logout`, `logout-all`, `send-otp`, `resend-otp`, `verify-email`, `forgot-password`, `reset-password`, `account` (DELETE) |
| Profile (`/api/users/me`) | `GET/PATCH` profile, `POST/DELETE profile-image` (S3), `POST change-password`, `GET sessions`, `DELETE sessions/{deviceId}` |
| Optimization (`/api/cv-optimizations`) | `POST` multipart (`cv` file + `jobDescription`) → `{ score, optimizationSummary, critiqueHistory, optimizedCv, sourceFormat, outputFormat }` |

The .NET API proxies optimization requests to the AI service's
`POST /agent_call` (`jd` + `cv` form fields). The multi-agent workflow is
synchronous upstream and typically takes 10–60 seconds; the API client timeout
defaults to 600s (`AiService:TimeoutSeconds`). Unreachable/timing-out AI
service → `502`; validation problems → `400`.

Accepted CV formats: `.docx` (converted to Markdown via MarkItDown),
`.tex`/`.tax` (raw LaTeX, template preserved). Output is LaTeX (`.tex`).

## Tests & builds

```bash
dotnet build API/CvAi.sln                     # backend

cd Angular && npm run build && npm test       # frontend (Vitest)

cd AI && python -m unittest discover -s tests # AI service
# or inside the container:
docker compose -f AI/docker-compose.yml exec ai python -m unittest discover -s tests
```

## Deployment notes

- **Angular** is configured for Firebase Hosting (`Angular/firebase.json`,
  SPA rewrites to `index.html`). The production environment
  (`src/environments/environment.ts`) points at the hosted API
  (`https://cv-ai.runasp.net/api`) — update it when the API origin changes.
- **.NET API** reads all secrets from `Env/Config.json` or `CvAi_*`
  environment variables; set them in your hosting environment.
- **AI service** ships as a container (`AI/Dockerfile`); inject
  `BASE_URL/MODEL_NAME/API_KEY` via `AI/.env` / compose `env_file` at runtime
  (the `.env` file is excluded from the image via `.dockerignore`).

## Troubleshooting

- **`502 …service is unavailable`** — the AI service isn't reachable at
  `AiService:BaseUrl` (default `http://localhost:8000`). Check
  `docker compose -f AI/docker-compose.yml ps` / `logs`, or start it with
  `docker compose -f AI/docker-compose.yml up -d --build`.
- **CORS errors in the browser** — ensure your Angular origin
  (`http://localhost:4200` locally) is listed in `Cors:AllowedOrigins`.
- **Long optimize requests** — expected: the agents loop until the critic
  score threshold (default 0.85, max 3 iterations). Keep the tab open.

## License

See the `LICENSE` files in [`AI/`](AI/LICENSE) and [`Angular/`](Angular/LICENSE).
