# Integration Guide: Connecting Any Website to FeedbackLab

This guide illustrates step-by-step how any web application, SaaS product, or website can connect to FeedbackLab.

---

## 1. Setup in FeedbackLab Dashboard

1. **Select or Create Project**: Choose your project (e.g. `Acme SaaS`) in the top navigation bar.
2. **Select Environment**: Switch to `Development` or `Production`.
3. **Copy Publishable Key**: Go to **Developer -> SDK Setup & Keys** and copy the `pk_...` key.
4. **Configure Allowed Domain**: Go to **Developer -> Allowed Domains** and add your website's origin (e.g. `http://localhost:3000` or `https://app.yourdomain.com`).
5. **Create a Feedback Form**: Go to **Feedback Forms**, click **Create Form**, add questions (Rating, NPS, Multiple Choice, etc.), and note the form slug (e.g., `product-feedback`).

---

## 2. Install & Initialize the SDK

In your frontend application:

```bash
npm install @feedbacklab/web-sdk
```

In your app entry point:

```typescript
import FeedbackLab from '@feedbacklab/web-sdk';

// Initialize SDK
await FeedbackLab.init('pk_dev_saas_983742918472', {
  debug: true,
});

// Start session
await FeedbackLab.startSession();

// When user logs in
FeedbackLab.identify('usr_123', {
  plan: 'Pro',
  role: 'Founder',
});

// Track events
FeedbackLab.track('page_viewed', { path: '/dashboard' });
```

---

## 3. Trigger Feedback Forms with Custom Context

Any action or button on your website can trigger the feedback widget:

```typescript
// Trigger feedback form
FeedbackLab.showForm('product-feedback', {
  page: 'pricing',
  feature: 'export_csv',
  trigger: 'banner_click',
});
```

The feedback will instantly appear in your **FeedbackLab Dashboard**, **Live Ingestion Console**, and **Webhook Endpoints**!
