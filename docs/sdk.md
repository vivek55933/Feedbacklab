# @feedbacklab/web-sdk Documentation

The `@feedbacklab/web-sdk` package is the official client library for integrating FeedbackLab into any web application.

---

## 1. Installation

```bash
npm install @feedbacklab/web-sdk
```

Or via CDN:

```html
<script type="module">
  import FeedbackLab from "https://unpkg.com/@feedbacklab/web-sdk@1.0.0/dist/feedbacklab.global.js";
</script>
```

---

## 2. API Reference

### `FeedbackLab.init(publishableKey, options)`
Initializes the SDK, validates the key and browser origin with the API backend.

```javascript
await FeedbackLab.init("pk_dev_saas_983742918472", {
  apiHost: "https://api.feedbacklab.com", // Optional, defaults to http://localhost:4000
  debug: true,                            // Enables console debug logs
  autoStartSession: true                  // Automatically starts session on init
});
```

### `FeedbackLab.startSession()`
Initializes an anonymous session ID and records the `session_started` event with browser metadata.

```javascript
const sessionId = await FeedbackLab.startSession();
```

### `FeedbackLab.identify(userId, traits)`
Associates the current session with an identified user and arbitrary custom traits.

```javascript
await FeedbackLab.identify("user_98234", {
  plan: "Enterprise",
  company: "Acme Corp",
  role: "Lead Architect"
});
```

### `FeedbackLab.track(eventName, properties)`
Ingests an arbitrary custom telemetry event.

```javascript
await FeedbackLab.track("feature_used", {
  feature: "export_pdf",
  records: 120
});
```

### `FeedbackLab.showForm(formIdOrSlug, context)`
Fetches the form configuration dynamically from the API and renders a responsive, isolated Shadow DOM modal widget.

```javascript
await FeedbackLab.showForm("website-feedback", {
  page: window.location.pathname,
  plan: "Pro",
  billing_period: "annual"
});
```

### `FeedbackLab.closeForm()`
Programmatically closes the active feedback form widget.

```javascript
FeedbackLab.closeForm();
```

### `FeedbackLab.getSession()`
Returns the active session ID, anonymous ID, and identified user ID.

```javascript
const { sessionId, anonymousId, userId } = FeedbackLab.getSession();
```

### `FeedbackLab.getStatus()`
Returns internal SDK diagnostic information.

```javascript
const status = FeedbackLab.getStatus();
console.log(status.connected, status.lastEvent, status.version);
```
