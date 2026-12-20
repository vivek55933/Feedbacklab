# AI Conversational Follow-Up — Setup & Developer Guide

The **AI Conversational Follow-Up** feature transforms static feedback questions into dynamic, single-turn AI-powered conversations inside the existing FeedbackLab / Encatch platform.

> **Architecture Note:** This repository uses **Prisma + SQLite**, **Node.js/Express**, **React/Vite**, and **`@feedbacklab/web-sdk`**. In keeping with repository conventions, this feature extends the existing stack rather than replacing it with MongoDB/Mongoose.

---

## 1. Environment Configuration (Server-Side Only)

API keys are strictly server-side and never exposed to frontend or SDK code. Configure **one** AI provider in `Feedbacklab/.env`:

### Option A: Google Gemini
```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.6-flash
```

### Option B: OpenAI or Any OpenAI-Compatible API (OpenRouter, Groq, Ollama, Azure)
```env
AI_PROVIDER=openai
AI_API_KEY=your_api_key_here
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

### Tuning Options
```env
AI_PROVIDER=auto            # auto | gemini | openai
AI_TIMEOUT_MS=15000         # HTTP abort timeout (2000–60000 ms)
AI_MAX_FOLLOW_UPS=1         # Maximum follow-up questions per submission (0–5)
AI_MIN_CONFIDENCE=0.5       # Minimum AI confidence required before asking a follow-up
```

If **no API key is configured**, the server will **not** fabricate or hardcode AI follow-up questions. Original feedback is still preserved safely in the database with `status: "failed"`, `aiStatus: "not_configured"`, and an explicit configuration notice.

---

## 2. Database Models (`prisma/schema.prisma`)

- **`FeedbackConversation`** — stores project/environment scope, campaign ID/title, user/session linkage, original question & response, context JSON, cryptographic `conversationToken`, optional `idempotencyKey`, AI analysis (`aiReason`, `aiCategory`, `aiSentiment`, `aiActionability`, `aiConfidence`, `aiSummary`, `aiProvider`, `aiModel`, `aiError`), and conversation status (`analyzing` | `awaiting_follow_up` | `completed` | `skipped` | `failed`).
- **`FeedbackFollowUp`** — stores each generated follow-up question, optional reason, user answer, skipped flag, and timestamps (`generatedAt`, `answeredAt`).

Apply schema changes and regenerate the Prisma client:
```bash
npx prisma db push
npx prisma generate
```

---

## 3. REST API Reference

Routes are mounted at both `/api/conversational-feedback` and `/api/v1/conversational-feedback`.

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/status` | Public | Non-sensitive AI configuration status (`configured`, `provider`, `model`). |
| `POST` | `/submit` | Publishable Key (`pk_...`) + Origin | Stores original feedback, calls AI, returns either one follow-up or completion. |
| `POST` | `/:feedbackId/answer` | Publishable Key + `conversationToken` | Saves follow-up answer, combines context, generates final AI summary. |
| `POST` | `/:feedbackId/skip` | Publishable Key + `conversationToken` | Marks follow-up skipped while preserving original feedback. |
| `GET` | `/:feedbackId` | Secret Key (`sk_...`) **or** Publishable Key + `conversationToken` | Returns full conversation details & AI analysis (strictly project-scoped). |
| `GET` | `/conversations` | Secret Key (`sk_...`) | Paginated, searchable, filterable, sortable conversation list. |
| `GET` | `/analytics` | Secret Key (`sk_...`) | Live DB-derived metrics, distributions, top issues, and purchase drop-off insights. |

---

## 4. Encatch / FeedbackLab SDK Usage

```ts
import { Encatch } from '@feedbacklab/web-sdk';

const encatch = new Encatch({
  apiKey: 'pk_dev_saas_983742918472', // Publishable key ONLY
  apiHost: 'http://localhost:4000',
  brandName: 'Encatch',
});

await encatch.init();

encatch.feedback({
  campaignId: 'purchase-feedback',
  title: 'Quick Checkout Feedback',
  question: "Why didn't you complete your purchase?",
  conversationalFollowUp: true,
  maxFollowUps: 1,
  context: { page: '/checkout', cartValue: 149 },
  theme: { primaryColor: '#6366f1', mode: 'dark' },
});
```

Existing singleton usage (`FeedbackLab.init('pk_...')` + `FeedbackLab.feedback({...})`) also works unchanged.

---

## 5. Security & Reliability Guardrails

- **Backend-Only AI Keys:** Provider credentials never leave `apps/api`.
- **Strict Output Validation:** All LLM JSON outputs are parsed and validated with Zod before use (`apps/api/src/utils/aiResponseValidator.ts`).
- **Prompt Injection Defense:** User feedback and context are fenced in XML tags and treated strictly as untrusted data.
- **PII / Secret Redaction:** Card-like digit sequences, bearer tokens, and key patterns are redacted before reaching external LLMs.
- **Duplicate Question & Submission Prevention:** Jaccard overlap detection blocks duplicate follow-up questions; `idempotencyKey` prevents double submits.
- **Project Isolation:** Every read/write enforces project/environment ownership checks. Cross-project access returns `403 FORBIDDEN`.
- **Graceful Fallback:** Timeouts or unconfigured providers never block the user from saving their original feedback.

---

## 6. Running & Testing Locally

1. Start API Server (Port 4000): `npm run dev:api`
2. Start Dashboard (Port 5173): `npm run dev:dashboard` → Open **AI Conversational Follow-Up** in the sidebar.
3. Start Demo Website (Port 3000): `npm run dev:demo` → Visit `http://localhost:3000/conversational-demo.html`.
4. Run full automated test suite: `npm test`

### Covered Scenarios in `tests/conversational-feedback.test.ts`
1. **Vague feedback** (`"Payment was not working."`) → AI generates one relevant follow-up, then user answer produces final summary.
2. **Specific feedback** (`"The payment page kept loading for two minutes after I clicked Pay."`) → AI skips follow-up and completes immediately.
3. **General positive feedback** (`"I love the application."`) → AI skips unnecessary follow-up.
4. **User skips follow-up** → Original feedback preserved, conversation marked `skipped`.
5. **AI API failure / unconfigured key** → Original feedback preserved, graceful `aiStatus: "unavailable"` / `"not_configured"` returned without fabricating questions.
6. **Multiple independent submissions** → Separate conversations, isolated users/campaigns, idempotency deduplication, duplicate question blocking.
7. **Unauthorized & cross-project requests** → Rejected with `401` / `403`.
