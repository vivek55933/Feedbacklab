# FeedbackLab REST API Reference

Base URL: `http://localhost:4000/api/v1`

---

## 1. SDK Endpoints

### Validate Key & Origin
`POST /api/v1/sdk/validate`
```json
// Request
{
  "publishableKey": "pk_dev_saas_983742918472",
  "origin": "http://localhost:3000"
}

// Response
{
  "success": true,
  "data": {
    "valid": true,
    "projectId": "proj_123",
    "projectName": "Acme SaaS",
    "environmentId": "env_dev",
    "environment": "Development",
    "allowedOrigin": true
  }
}
```

### Start Session
`POST /api/v1/sdk/session`
```json
// Request
{
  "publishableKey": "pk_dev_saas_983742918472",
  "anonymousId": "anon_f78239a01c9b",
  "origin": "http://localhost:3000"
}
```

### Identify User
`POST /api/v1/identify`
```json
// Request
{
  "publishableKey": "pk_dev_saas_983742918472",
  "anonymousId": "anon_f78239a01c9b",
  "userId": "usr_99812",
  "traits": { "plan": "Enterprise", "role": "Admin" }
}
```

### Ingest Event
`POST /api/v1/events`
```json
// Request
{
  "publishableKey": "pk_dev_saas_983742918472",
  "eventName": "feature_used",
  "properties": { "feature": "csv_export" },
  "origin": "http://localhost:3000"
}
```

---

## 2. Forms Endpoints

- `GET /api/v1/projects/:projectId/forms` — List all forms
- `POST /api/v1/forms` — Create form with nested questions
- `GET /api/v1/forms/:formId` — Get form definition for SDK
- `GET /api/v1/forms/:shareId/public` — Unauthenticated public form definition
- `PUT /api/v1/forms/:formId` — Update form metadata & questions
- `DELETE /api/v1/forms/:formId` — Delete form

---

## 3. Responses Endpoints

- `POST /api/v1/responses` — Submit feedback response (from SDK or public form)
- `GET /api/v1/projects/:projectId/responses` — List responses with filters
- `GET /api/v1/responses/:responseId` — Deep-dive response details with answers & session event timeline

---

## 4. Analytics Endpoints

- `GET /api/v1/projects/:projectId/analytics/overview?environmentId=:envId` — Calculates aggregate KPIs, NPS score, CSAT, time series
- `GET /api/v1/projects/:projectId/analytics/forms/:formId` — Granular question-level breakdown

---

## 5. Security & Domains Endpoints

- `GET /api/v1/projects/:projectId/domains` — List allowed domains
- `POST /api/v1/projects/:projectId/domains` — Add domain to whitelist
- `DELETE /api/v1/domains/:domainId` — Remove allowed domain

---

## 6. Webhooks Endpoints

- `GET /api/v1/projects/:projectId/webhooks` — List endpoints
- `POST /api/v1/projects/:projectId/webhooks` — Create webhook endpoint
- `POST /api/v1/webhooks/:webhookId/test` — Trigger test webhook ping
- `GET /api/v1/webhooks/:webhookId/deliveries` — List delivery logs
- `DELETE /api/v1/webhooks/:webhookId` — Delete webhook endpoint
