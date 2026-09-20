# FeedbackLab — Universal SDK & Feedback Intelligence Platform

> **General-Purpose User Feedback, NPS, CSAT, and Telemetry Intelligence for Any Website or Web Application.**

FeedbackLab is a multi-tenant, multi-project, multi-environment feedback platform that allows any developer to collect in-app feedback, track user telemetry, manage dynamic forms, inspect session context, trigger signed webhooks, and calculate real product intelligence analytics.

---

## ⚡️ Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Generate Prisma Client & Push Database Schema
```bash
npx prisma generate
npx prisma db push
npm run db:seed
```

### 3. Build SDK, API, & Dashboard
```bash
npm run build
```

### 4. Run Automated Test Suite
```bash
npm test
```

### 5. Start the Full Platform Locally
- **API Server** (Port 4000): `npm run dev:api`
- **Dashboard** (Port 5173): `npm run dev:dashboard`
- **Demo Website** (Port 3000): `npm run dev:demo`

---

## 📦 Monorepo Structure

```
Feedbacklab/
├── apps/
│   ├── api/                 # Express backend + Prisma ORM + HMAC Webhooks + Analytics
│   ├── dashboard/           # Vite + React UI + Live Ingestion Console + SDK Playground
│   └── demo-website/        # Standalone customer demo website consuming the SDK
├── packages/
│   ├── web-sdk/             # Standalone @feedbacklab/web-sdk client library (Shadow DOM)
│   └── shared/              # Shared types, error codes, DTOs, question schemas
├── prisma/
│   ├── schema.prisma        # Multi-tenant Prisma schema
│   └── seed.ts              # Seeder with Acme SaaS and sample data
├── tests/
│   ├── origin-security.test.ts # Domain whitelist check tests
│   ├── webhooks.test.ts     # HMAC SHA-256 signature verification tests
│   └── e2e-flow.test.ts     # Complete End-to-End integration test
└── docs/                    # Architecture, SDK, API, Database, and Webhooks documentation
```

---

## 🛠 Features

1. **Multi-Project & Multi-Environment**: Complete isolation across Development, Testing, and Production with scoped keys and whitelists.
2. **Real Local `@feedbacklab/web-sdk`**: Universal client library for React, Vue, Next.js, and Vanilla JS.
3. **Dynamic Form Engine**: Supports Rating (1-5), NPS (0-10), Single Choice, Multiple Choice, Yes/No, Short Text, Long Text, and Dropdown questions.
4. **Dual Form Experience**: Both in-app Shadow DOM modal widget (`FeedbackLab.showForm()`) and standalone public share link (`/s/:shareId`).
5. **Contextual Intelligence**: Every response is linked to user traits, in-app metadata, and preceding session telemetry events.
6. **Live Ingestion Console**: Real-time polling stream of raw and built-in events with JSON payload inspector.
7. **HMAC-SHA256 Signed Webhooks**: Dispatches `X-FeedbackLab-Signature` headers with retry and delivery logs.
8. **100% Real Calculated Analytics**: Zero fake or mocked numbers; metrics are derived directly from the database.
9. **AI Form Generator**: Professional server-side form generator powered by Google Gemini API with Structured Outputs.

---

## 🤖 Google Gemini AI Form Generator Configuration

FeedbackLab includes an AI-powered form generator that creates structured, ready-to-edit feedback forms based on research goals, target audience, and question count.

### 1. Configure Environment Variables
In your root `.env`:
```env
# Google Gemini API Configuration (Server-Side Only)
GEMINI_API_KEY="your_actual_gemini_api_key"
GEMINI_MODEL="gemini-3.6-flash"
```

> **Security Note:** The `GEMINI_API_KEY` is strictly server-side and never exposed to the frontend, browser bundle, or SDK clients.

### 2. AI Form Generation Endpoint
```http
POST /api/v1/ai/generate-form
Content-Type: application/json

{
  "topic": "Understand checkout drop-off and payment friction",
  "audience": "Customers who abandoned cart",
  "goal": "Identify payment bugs and missing payment options",
  "questionCount": 7,
  "style": "balanced",
  "projectId": "your-project-id",
  "environmentId": "your-environment-id"
}
```

### 3. Response Schema
```json
{
  "success": true,
  "form": {
    "title": "Checkout Experience Feedback",
    "description": "Please share your thoughts on our checkout flow.",
    "questions": [
      {
        "type": "single_choice",
        "title": "What was the main reason you did not complete checkout?",
        "description": "Select the most relevant option",
        "isRequired": true,
        "options": ["Unexpected fees", "Missing payment method", "Technical error", "Other"]
      }
    ]
  },
  "provider": "gemini",
  "model": "gemini-3.6-flash"
}
```

### 4. Human-in-the-Loop Workflow
1. User clicks **✨ Generate with AI** in the Form Builder.
2. Selects an example use-case or describes their specific research goal.
3. Clicks **Generate Questions** — Gemini generates structured JSON draft.
4. Draft questions populate the Form Builder with an `AI Generated` badge.
5. User retains complete control to edit, delete, reorder, or add questions.
6. User clicks **Save Form** to persist via the standard Forms API.
