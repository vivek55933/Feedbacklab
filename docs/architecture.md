# FeedbackLab Architecture

FeedbackLab is a general-purpose, multi-tenant user feedback and telemetry intelligence platform. Any website, web app, SaaS product, startup, or developer can integrate FeedbackLab using the `@feedbacklab/web-sdk` client library.

---

## 1. High-Level System Architecture

```
                       ANY WEBSITE / CLIENT
              (React, Vue, Next.js, Vanilla HTML, Mobile Web)
                                |
                                | install & init
                                ↓
                     @feedbacklab/web-sdk
                                |
                                | HTTP REST + CORS (Origin Whitelist Check)
                                ↓
                      FeedbackLab API Server
                                |
        +-----------------------+-----------------------+
        |                       |                       |
        ↓                       ↓                       ↓
 SDK Auth & Origin      Dynamic Form Engine      Telemetry Ingestion
        |                       |                       |
        +-----------------------+-----------------------+
                                |
                                ↓
                     Prisma ORM & Relational DB
              (Multi-Project / Multi-Environment)
                                |
        +-----------------------+-----------------------+
        |                       |                       |
        ↓                       ↓                       ↓
Real-Time Ingestion     Product Intelligence    HMAC SHA-256 Webhook
      Console                 Analytics              Dispatcher
```

---

## 2. Multi-Project & Environment Model

FeedbackLab provides project and environment isolation:

```
Organization (e.g. Acme Technologies)
   ├── Project A (e.g. Acme SaaS Platform)
   │     ├── Development (pk_dev_..., sk_dev_..., Allowed Domains, Forms, Responses, Events)
   │     ├── Testing     (pk_test_..., sk_test_..., Allowed Domains, Forms, Responses, Events)
   │     └── Production  (pk_live_..., sk_live_..., Allowed Domains, Forms, Responses, Events)
   └── Project B (e.g. Acme Mobile App)
         ├── Development
         ├── Testing
         └── Production
```

### Strict Isolation Guarantees:
1. **No Data Leakage**: Forms, responses, users, events, webhooks, and analytics are query-scoped by `projectId` and `environmentId`.
2. **Dedicated Keys**: Each environment has distinct publishable and secret keys.
3. **Origin Protection**: Origin validation verifies whether the calling domain is explicitly allowed for that project and environment.

---

## 3. Core Components

1. **`packages/web-sdk` (`@feedbacklab/web-sdk`)**:
   - Zero external client dependencies.
   - Shadow DOM form widget injection (isolated styles, dynamic question rendering).
   - Session & anonymous identity management.
   - Built-in & custom telemetry tracking.

2. **`apps/api`**:
   - Express REST API with rate limiting, origin matching, and error formatters.
   - Relational persistence with Prisma.
   - Background HMAC SHA-256 webhook dispatch engine.
   - Real-time aggregate analytics calculator (CSAT, NPS, completion rates, timelines).

3. **`apps/dashboard`**:
   - Vite + React modern dark UI.
   - Live Ingestion Console (real-time telemetry polling & payload inspector).
   - Dynamic Form Builder (Rating, NPS, Multiple Choice, Yes/No, Dropdown, Text).
   - Contextual Response Inspector (answers + user traits + session events timeline).
   - SDK Playground for live browser testing.
   - Standalone Public Form share experience (`/s/:shareId`).

4. **`apps/demo-website`**:
   - Standalone reference implementation simulating an external SaaS website consuming the SDK.
