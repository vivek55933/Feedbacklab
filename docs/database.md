# FeedbackLab Database Schema & Entity Relationships

FeedbackLab uses **Prisma ORM** with SQLite for local development and zero-config execution (trivially swappable to PostgreSQL or MySQL).

---

## 1. Relational Entity Overview

```
Organization
   └── Project (1:N)
         ├── Environment (1:N: Development, Testing, Production)
         │     ├── SDKKey (1:N: publishable, secret)
         │     ├── AllowedDomain (1:N)
         │     ├── User (1:N)
         │     │     ├── UserTrait (1:N: Key-Value traits)
         │     │     └── Session (1:N)
         │     │           └── Event (1:N: Telemetry log)
         │     ├── Form (1:N)
         │     │     ├── FormQuestion (1:N: Rating, NPS, Choice, Text, Dropdown)
         │     │     └── Response (1:N)
         │     │           └── ResponseAnswer (1:N)
         │     └── Webhook (1:N)
         │           └── WebhookDelivery (1:N: Delivery attempts & status logs)
```

---

## 2. Models Specification

- **Organization**: Top-level customer account entity.
- **Project**: Discrete customer application (e.g., Acme SaaS, Acme Mobile).
- **Environment**: Development, Testing, Production stages for each project.
- **SDKKey**: Authenticates SDK client and backend API requests.
- **AllowedDomain**: Origin whitelist security table.
- **User & UserTrait**: Anonymous or identified visitors and their metadata traits.
- **Session**: Active user browser session with user agent, origin, and timestamp.
- **Event**: Real-time event telemetry log.
- **Form & FormQuestion**: Dynamic form configurations and question definitions.
- **Response & ResponseAnswer**: Feedback submissions, calculated sentiment/score, answers, and context payload.
- **Webhook & WebhookDelivery**: Webhook subscription endpoints, HMAC secrets, and delivery attempt logs.
