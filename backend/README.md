# AI Cost Intelligence & Prompt Optimization Platform: Backend

FastAPI + PostgreSQL service that orchestrates the NLP engine (Person 1) and the cost/ML engine (Person 2),
stores usage, and serves the dashboard API for the React frontend (Person 4).

## Architecture

```mermaid
flowchart LR
    FE[React frontend] -->|JWT or X-API-Key| API[FastAPI routers<br/>app/api]
    API --> SVC[Services<br/>app/services]
    SVC --> REPO[Repositories<br/>app/repositories]
    REPO --> DB[(PostgreSQL)]
    SVC -->|nlp_service adapter| NLP[nlp_engine<br/>Person 1]
    SVC -->|cost_service adapter| COST[cost_engine<br/>Person 2]
```

Request flow for `POST /api/analyze-prompt`:
validate input and model, read the central Cost Engine pricing registry, then call `nlp_engine.analyze_prompt`,
`cost_engine.predict_output_tokens` and `estimate_cost`, then save prompt, analysis, usage and cost in one transaction.

Layers: **api** (HTTP only) → **services** (business rules, orchestration) → **repositories** (queries) → **models** (ORM).
Engines are reached only through `services/nlp_service.py` and `services/cost_service.py`.

## Database ER diagram

```mermaid
erDiagram
    users ||--o{ projects : owns
    users ||--o{ api_keys : has
    users ||--o{ team_members : "is member"
    teams ||--o{ team_members : has
    teams ||--o{ projects : "shared with"
    projects ||--o{ prompts : contains
    prompts ||--|| prompt_analysis : analysed_by
    projects ||--o{ usage_records : tracks
    users ||--o{ usage_records : makes
    models ||--o{ usage_records : used_in
    models ||--o{ model_pricing : priced_by
    usage_records ||--|| cost_records : costs
    prompts ||--o{ usage_records : produces
```

`revoked_tokens` (JWT blocklist for logout) is also created. Cost columns are `NUMERIC(14,8)`; prices are per 1,000 tokens.

## Windows setup

Use Python 3.12 and PostgreSQL 17. From Windows CMD:

```cmd
cd /d "D:\Projects\Uploaded\TT Working\TokenTrimx2\backend"
py -3.12 -m venv .venv
.venv\Scripts\activate.bat
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
if not exist .env copy .env.example .env
```

Set `SECRET_KEY` and `DATABASE_URL` in the local `.env` file without sharing it. Create the database named in
`DATABASE_URL` using pgAdmin or PostgreSQL's `createdb` command, then apply the existing migrations and run:

```cmd
python -m alembic upgrade head
python -m uvicorn app.main:app --reload
```

Open http://localhost:8000/docs (Swagger UI) or `/redoc`. Click **Authorize** and paste the token from `/auth/login`.

Open http://localhost:8000/docs for Swagger UI. Do not generate a new initial migration for an existing database.

### Environment variables

| Variable | Default | Notes |
|---|---|---|
| `DATABASE_URL` | local Postgres | `postgresql+psycopg2://user:pass@host:5432/db` |
| `SECRET_KEY` | **required** | JWT signing key; use a long random value |
| `OPENAI_API_KEY` | empty | Optional hosted rewrite; without the optional `openai` package or key, local NLP optimization remains available |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | 60 | |
| `CORS_ORIGINS` | localhost:5173, :3000 | JSON list; add the real frontend URL |
| `RATE_LIMIT_PER_MINUTE` | 30 | per user on `/api/analyze-prompt` (login: 10/min per email) |
| `MAX_PROMPT_CHARS` | 50000 | |
| `USE_STUB_ENGINES` | false | `true` = placeholder engines, so the backend runs before Persons 1 and 2 deliver |
| `SEED_ON_STARTUP` | true | adds configured model identities if the `models` table is empty; prices stay in the Cost Engine registry |
| `BYOK_ENCRYPTION_KEY` | unset | Required for provider-key connections. Generate a Fernet key and keep it outside the database and source control. Keep it stable; losing/changing it prevents decryption of saved keys. |
| `BYOK_PROVIDER_TIMEOUT_SECONDS` | 30 | Provider HTTP timeout, clamped to 1–120 seconds. No automatic execution retries are performed. |

### Bring Your Own Provider Key (BYOK)

BYOK supports OpenAI, Google Gemini, and Anthropic through their official HTTPS APIs. `cryptography` Fernet
authenticated encryption protects provider keys at rest; plaintext keys are used only in memory during provider
requests. Connect, replace, test, model-list, disconnect, and execute routes require a bearer JWT session. Credential
responses include only a four-character suffix mask. Raw prompts and generated responses are not written to the
execution-history table; only provider/model, usage, cost status, duration, execution status, and error category are
retained. Provider execution is limited to 10 requests per user per minute and is not automatically retried.

After setting `BYOK_ENCRYPTION_KEY` and applying migrations, use these endpoints:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/providers` | Supported provider catalog |
| `GET` | `/provider-credentials` | Current user's connected providers (masked keys only) |
| `POST` | `/provider-credentials/{provider}` | Validate and connect a key (`openai`, `gemini`, `anthropic`) |
| `PUT` | `/provider-credentials/{provider}` | Validate and replace a key |
| `POST` | `/provider-credentials/{provider}/test` | Retest the stored provider key |
| `GET` | `/provider-credentials/{provider}/models` | List models for that user's connection |
| `DELETE` | `/provider-credentials/{provider}` | Disconnect and delete the stored key |
| `POST` | `/executions` | Execute an optimized prompt through the selected provider |

`POST /executions` accepts `provider`, `model`, `optimized_prompt`, optional `max_output_tokens` (default 1024), and
optional `temperature`. Provider-reported usage is returned as null when absent. Actual cost is computed through
`cost_engine.calculate_cost`; if model pricing or actual usage is unavailable, the response reports an unavailable
cost instead of a fabricated zero. Use the returned usage and response directly; neither is persisted by default.

Example request body (send with `Authorization: Bearer <JWT>`):

```json
{"provider":"openai","model":"gpt-4o-mini","optimized_prompt":"Summarize this text.","max_output_tokens":512}
```

First-time setup: install the `requirements.txt` dependencies, generate one Fernet key with the command above, save it
as `BYOK_ENCRYPTION_KEY` in the local `.env`/secret manager, then run `python -m alembic upgrade head`. Never rotate
or discard this key without a deliberate credential re-encryption plan.

### Migrations

```bash
python -m alembic current                              # inspect the applied revision
python -m alembic upgrade head                         # apply committed migrations
```

Generate a migration only after a reviewed SQLAlchemy model change. Do not downgrade a shared database without a
separate recovery plan.

### Tests

```bash
pytest -q
```
Tests use in-memory SQLite and stub engines, so they need no Postgres. They cover registration, login, logout,
project CRUD, prompt analysis, usage recording, dashboard aggregation, API keys, team permissions, invalid and
unauthorized requests, rate limiting and engine failures.

## Integration contracts (assumed, confirm with Persons 1 and 2)

```python
# Person 1
nlp_engine.analyze_prompt(prompt: str, model: str) -> {
    "original_tokens": int, "optimized_tokens": int, "optimized_prompt": str,
    "issues": list, "suggestions": list }

# Person 2: prices come from the DB and are passed in, so there is no hardcoded pricing table
cost_engine.predict_output_tokens(prompt: str, model: str, input_tokens: int) -> int
cost_engine.estimate_cost(input_tokens, output_tokens, input_price_per_1k, output_price_per_1k, model) -> float
cost_engine.forecast_cost(daily_costs: list[float], horizon_days: int) -> list[float]
```
If their real signatures differ, change only `services/nlp_service.py` / `services/cost_service.py`.
Both packages must be importable (`pip install -e` them, or add them to `PYTHONPATH`).

Semantics: `estimated_cost` = cost of the **original** prompt; `potential_saving` = original minus optimized cost;
usage `input_tokens` = original tokens, `output_tokens` = predicted output tokens.

## Endpoints

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` |
| Projects | `POST/GET /projects`, `GET/PUT/DELETE /projects/{id}` |
| Analysis | `POST /api/analyze-prompt` |
| Usage | `GET /usage`, `GET /usage/{project_id}` (`limit`, `offset`, `model`) |
| Dashboard | `GET /dashboard/overview`, `daily-usage`, `monthly-usage`, `cost-by-model`, `cost-by-project`, `recent-activity`, `project-history`, `forecast` |
| API keys | `POST/GET /api-keys`, `DELETE /api-keys/{id}` |
| Teams | `POST/GET /teams`, `GET/DELETE /teams/{id}`, `GET/POST /teams/{id}/members`, `PATCH/DELETE /teams/{id}/members/{user_id}` |
| Models | `GET /models`, `GET /models/pricing`, `GET /models/{id}` |
| Health | `GET /health` |

Every endpoint is documented in `/docs` with schemas and examples.

### Errors

All errors share one shape; stack traces are logged server-side only:
```json
{"error": {"code": "NOT_FOUND", "message": "Project not found."}}
```
Codes: `VALIDATION_ERROR` 422, `BAD_REQUEST` 400, `UNAUTHORIZED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404,
`CONFLICT` 409, `RATE_LIMITED` 429, `NLP_SERVICE_ERROR` / `ML_SERVICE_ERROR` 502, `DATABASE_ERROR` / `INTERNAL_ERROR` 500.

### Examples

```bash
curl -X POST localhost:8000/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"dev@example.com","password":"S3cure-pass!","full_name":"Dev"}'

TOKEN=$(curl -s -X POST localhost:8000/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"dev@example.com","password":"S3cure-pass!"}' | python -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

curl -X POST localhost:8000/projects -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Support Bot"}'

curl -X POST localhost:8000/api/analyze-prompt -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"prompt":"Please could you kindly summarise this text ...","model":"gpt-4o-mini","project_id":1}'

curl localhost:8000/dashboard/overview -H "Authorization: Bearer $TOKEN"

# API key (secret shown once), then use it instead of a JWT
curl -X POST localhost:8000/api-keys -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"name":"ci"}'
curl localhost:8000/usage -H "X-API-Key: acp_..."
```

## Security notes

- Passwords hashed with bcrypt (max 72 chars enforced). Secrets only from environment variables.
- JWT logout = token `jti` blocklist (`revoked_tokens`). Purge rows past `expires_at` periodically.
- API keys: random, shown once, only the SHA-256 hash is stored; list endpoints expose the prefix only.
- Teams: roles `owner > admin > member`, enforced in `services/team_service.py`. Resources you cannot access return 404, not 403.
- Rate limiting is in-memory (single process). Use Redis if you run multiple workers.
- Provider API keys never go to the frontend; the backend is the only caller of the engines.
- Model pricing is read from `cost_engine`; the backend does not maintain a second pricing table or mark illustrative
  registry entries as officially verified.
- API-key creation, listing and revocation require a bearer session. API keys remain usable for ordinary API requests.
