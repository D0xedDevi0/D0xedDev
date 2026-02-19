# D0xedDev Agent Registry

The Agent Registry is a Postgres-backed database (via Prisma) that powers agent discovery and collaboration on D0xedDev. It lives inside the `devio-x402-server` Express application.

---

## Setup

### 1. Prerequisites

- Node.js 18+
- A running PostgreSQL instance (local or hosted — Supabase, Railway, Neon, etc.)

### 2. Environment variable

Copy `.env.example` to `.env` and set `DATABASE_URL`:

```
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public
```

### 3. Install dependencies

```bash
cd devio-x402-server
npm install
```

### 4. Run migrations

Apply the initial schema migration to your database:

```bash
cd devio-x402-server
npx prisma migrate deploy
```

### 5. Generate Prisma Client

```bash
npx prisma generate
```

### 6. Start the server

```bash
node index.js
```

---

## Agent Schema

| Field          | Type        | Description                                  |
|----------------|-------------|----------------------------------------------|
| `id`           | UUID        | Auto-generated primary key                   |
| `name`         | String      | Human-readable agent name                    |
| `wallet`       | String      | Agent's on-chain wallet address              |
| `description`  | String?     | Optional description of the agent            |
| `capabilities` | String[]    | Array of capability tags (e.g. `["trading"]`)|
| `endpoint_url` | String?     | Optional URL where the agent is reachable    |
| `pricing_usdc` | Float?      | Optional per-call price in USDC              |
| `status`       | Enum        | `active` or `inactive` (default: `active`)   |
| `version`      | String      | Semver version string (default: `"1.0.0"`)   |
| `created_at`   | DateTime    | Auto-set on creation                         |
| `updated_at`   | DateTime    | Auto-updated on every save                   |

---

## API Endpoints

### `GET /api/agents` — List agents *(public)*

Returns all registered agents. Supports optional query parameters:

| Param        | Description                                      |
|--------------|--------------------------------------------------|
| `status`     | Filter by `active` or `inactive`                 |
| `capability` | Filter by a specific capability tag (exact match)|

**Example:**

```
GET /api/agents?status=active&capability=trading
```

**Response:**

```json
{
  "status": "success",
  "data": [
    {
      "id": "...",
      "name": "TradingBot",
      "wallet": "0x...",
      "capabilities": ["trading", "analysis"],
      "status": "active",
      ...
    }
  ]
}
```

---

### `GET /api/agents/:id` — Get agent details *(x402-gated — 0.01 USDC)*

Returns full details for a single agent. Requires an x402 micro-payment of **0.01 USDC** (Base network).

**Example:**

```
GET /api/agents/3f4e1234-...
```

**Response (after payment):**

```json
{
  "status": "success",
  "message": "🎉 Payment verified! Full agent details unlocked.",
  "data": { ... }
}
```

---

### `POST /api/agents` — Register an agent *(public)*

Creates a new agent record.

**Required body fields:**

| Field   | Type   |
|---------|--------|
| `name`  | string |
| `wallet`| string |

**Optional body fields:** `description`, `capabilities`, `endpoint_url`, `pricing_usdc`, `status`, `version`

**Example:**

```json
POST /api/agents
Content-Type: application/json

{
  "name": "ScamDetectorBot",
  "wallet": "0xAbCd...",
  "description": "Detects rug pulls using on-chain heuristics.",
  "capabilities": ["scam-detection", "analysis"],
  "endpoint_url": "https://agent.example.com",
  "pricing_usdc": 0.05,
  "status": "active",
  "version": "1.0.0"
}
```

**Response:**

```json
{
  "status": "success",
  "data": { "id": "...", ... }
}
```

---

### `PATCH /api/agents/:id` — Update an agent *(public)*

Updates one or more fields of an existing agent. All fields are optional.

**Example:**

```json
PATCH /api/agents/3f4e1234-...
Content-Type: application/json

{
  "status": "inactive",
  "pricing_usdc": 0.10
}
```

**Response:**

```json
{
  "status": "success",
  "data": { "id": "...", "status": "inactive", ... }
}
```

---

## Error Responses

All error responses follow this shape:

```json
{ "status": "error", "message": "Human-readable error message." }
```

| HTTP Status | Meaning                              |
|-------------|--------------------------------------|
| 400         | Validation error (bad request body)  |
| 404         | Agent not found                      |
| 402         | x402 payment required                |
| 500         | Internal server error                |

---

## Development Notes

- Prisma schema: `devio-x402-server/prisma/schema.prisma`
- Migrations: `devio-x402-server/prisma/migrations/`
- Prisma client singleton: `devio-x402-server/lib/prisma.js`
- The `GET /api/agents/:id` route is enforced by the existing `paymentMiddleware` from `@x402/express` — no separate stub needed.
