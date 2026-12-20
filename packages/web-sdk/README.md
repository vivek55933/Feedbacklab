# @feedbacklab/web-sdk

> **Universal, zero-dependency feedback, NPS/CSAT survey, and user telemetry client SDK for any website or web application.**

FeedbackLab SDK allows you to embed interactive feedback surveys, collect Net Promoter Scores (NPS), capture CSAT ratings, log bug reports, track user telemetry events, and identify users in any modern frontend framework or vanilla HTML website.

---

## 📦 Installation

### Option 1: Install via npm (Recommended)

```bash
npm install @feedbacklab/web-sdk
# or
yarn add @feedbacklab/web-sdk
# or
pnpm add @feedbacklab/web-sdk
```

---

### Option 2: Install from Local Monorepo / Tarball (.tgz)

If you have built the SDK locally and wish to test or distribute it to another repository without publishing to public npm:

1. **Pack the SDK:**
   ```bash
   cd packages/web-sdk
   npm pack
   ```
   This generates `feedbacklab-web-sdk-1.0.0.tgz`.

2. **Install into any project:**
   ```bash
   npm install /path/to/feedbacklab-web-sdk-1.0.0.tgz
   ```

---

### Option 3: Local Development Linking (`npm link`)

For active local cross-project testing:

```bash
# In the FeedbackLab SDK directory:
cd packages/web-sdk
npm link

# In your external website / application directory:
npm link @feedbacklab/web-sdk
```

---

### Option 4: Direct `<script>` Tag (CDN or Static Hosting)

You can include the standalone bundle directly in vanilla HTML without a build tool:

```html
<script src="https://unpkg.com/@feedbacklab/web-sdk/dist/index.global.js"></script>
<script>
  window.FeedbackLab.init('pk_dev_saas_983742918472', {
    apiHost: 'http://localhost:4000',
  });
</script>
```

---

## 🚀 Quick Start Guide

### 1. React / Next.js (App Router or Pages Router)

```tsx
'use client'; // Required in Next.js App Router

import { useEffect } from 'react';
import FeedbackLab from '@feedbacklab/web-sdk';

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // 1. Initialize the SDK with your project's publishable key
    FeedbackLab.init('pk_dev_saas_983742918472', {
      apiHost: process.env.NEXT_PUBLIC_FEEDBACKLAB_API_URL || 'http://localhost:4000',
      debug: process.env.NODE_ENV !== 'production',
    });

    // 2. Start a session
    FeedbackLab.startSession();

    // 3. Track page load
    FeedbackLab.track('page_viewed', { page: window.location.pathname });
  }, []);

  return <>{children}</>;
}
```

#### Triggering Feedback from a Button in React:

```tsx
import FeedbackLab from '@feedbacklab/web-sdk';

export function FeedbackButton() {
  const openFeedback = () => {
    FeedbackLab.showForm('website-feedback', {
      page: '/pricing',
      userPlan: 'Pro',
      trigger: 'pricing_footer_button'
    });
  };

  return (
    <button onClick={openFeedback} className="btn-feedback">
      Give Feedback
    </button>
  );
}
```

---

### 2. Vue 3

```vue
<script setup>
import { onMounted } from 'vue';
import FeedbackLab from '@feedbacklab/web-sdk';

onMounted(async () => {
  await FeedbackLab.init('pk_dev_saas_983742918472', {
    apiHost: 'http://localhost:4000'
  });
});

const openSurvey = () => {
  FeedbackLab.showForm('onboarding-feedback');
};
</script>

<template>
  <button @click="openSurvey">Share Feedback</button>
</template>
```

---

### 3. Vanilla JavaScript / HTML

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>My Website</title>
</head>
<body>
  <button id="feedback-btn">Leave Feedback</button>

  <script type="module">
    import FeedbackLab from './node_modules/@feedbacklab/web-sdk/dist/index.mjs';

    // Initialize
    await FeedbackLab.init('pk_dev_saas_983742918472', {
      apiHost: 'http://localhost:4000'
    });

    // Identify current user (optional)
    await FeedbackLab.identify('usr_12345', {
      name: 'Alex Developer',
      email: 'alex@example.com',
      plan: 'Enterprise'
    });

    // Trigger feedback form
    document.getElementById('feedback-btn').addEventListener('click', () => {
      FeedbackLab.showForm('website-feedback', {
        section: 'homepage_hero'
      });
    });
  </script>
</body>
</html>
```

---

## 📖 API Reference

### `FeedbackLab.init(publishableKey, options)`
Initializes the SDK, checks whitelist origin validation with the backend, and loads project configuration.

```typescript
await FeedbackLab.init('pk_dev_saas_983742918472', {
  apiHost: 'http://localhost:4000', // FeedbackLab API endpoint
  debug: false,                     // Enable verbose console logging
  autoStartSession: true,           // Automatically create a session on init
});
```

---

### `FeedbackLab.identify(userId, traits)`
Binds subsequent events, sessions, and survey submissions to a persistent user profile and set of traits.

```typescript
await FeedbackLab.identify('user_9921', {
  plan: 'Growth',
  role: 'Admin',
  organization: 'Acme Corp',
  signupDate: '2026-01-15'
});
```

---

### `FeedbackLab.track(eventName, properties)`
Logs an arbitrary user telemetry or interaction event. These events are visible in the Live Ingestion Console and attached as session context to survey submissions.

```typescript
await FeedbackLab.track('checkout_completed', {
  orderValue: 129.00,
  currency: 'USD',
  itemCount: 3
});
```

---

### `FeedbackLab.showForm(formIdOrSlug, context)`
Fetches and displays an interactive feedback modal directly on the page. The modal is encapsulated in a **Shadow DOM** to guarantee 0 CSS conflicts with your website's styles.

```typescript
await FeedbackLab.showForm('website-feedback', {
  referrer: document.referrer,
  currentFeature: 'export_csv',
  experimentBucket: 'variation_B'
});
```

---

### `FeedbackLab.closeForm()`
Programmatically dismisses any open feedback modal.

```typescript
FeedbackLab.closeForm();
```

---

### `FeedbackLab.getStatus()`
Returns the live connection state, current session ID, anonymous ID, identified user, and last recorded event.

```typescript
const status = FeedbackLab.getStatus();
console.log(status.connected, status.sessionId, status.userId);
```

---

## 🔒 Security & Domain Whitelisting

FeedbackLab protects your account by enforcing domain origin validation:
- Each environment (e.g. `Development`, `Production`) in FeedbackLab has an **Allowed Origins** list (e.g. `http://localhost:3000`, `https://mywebsite.com`).
- Publishable keys (`pk_*`) only have permission to submit events and fetch active forms from approved domains.
- Private project credentials and secret keys are never included in this client SDK.

---

## 📄 License

MIT © FeedbackLab
