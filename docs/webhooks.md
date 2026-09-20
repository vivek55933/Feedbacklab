# FeedbackLab Webhooks Guide

FeedbackLab delivers real-time notifications to your servers or third-party webhooks (Slack, Zapier, Discord, Datadog) when events occur in your applications.

---

## 1. Supported Events

| Event Name | Trigger |
| :--- | :--- |
| `feedback.submitted` | A user completes and submits a feedback form (SDK or Public Form) |
| `session.started` | A new browser session connects with SDK |
| `event.received` | A custom telemetry event is tracked |
| `form.updated` | A form is created or updated in the dashboard |

---

## 2. HMAC-SHA256 Signature Verification

Every webhook request contains an HMAC-SHA256 signature in the `X-FeedbackLab-Signature` header:

```http
POST /your-webhook-endpoint
Host: api.yourcompany.com
Content-Type: application/json
User-Agent: FeedbackLab-Webhook-Agent/1.0
X-FeedbackLab-Event: feedback.submitted
X-FeedbackLab-Signature: sha256=4f29a0b1c9...
X-FeedbackLab-Delivery: d8234-2918-4a11...

{
  "id": "d8234-2918-4a11...",
  "event": "feedback.submitted",
  "projectId": "proj_123",
  "environmentId": "env_dev",
  "timestamp": "2026-09-19T20:15:00.000Z",
  "data": { ... }
}
```

### Node.js Verification Example:

```javascript
const crypto = require('crypto');

function verifyWebhook(req, secret) {
  const signature = req.headers['x-feedbacklab-signature'];
  const payload = JSON.stringify(req.body);
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return signature === expected;
}
```
