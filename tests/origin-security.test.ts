import { describe, it, expect } from 'vitest';
import { isDomainAllowed } from '../apps/api/src/middleware/auth';

describe('Domain Origin Whitelist Security', () => {
  it('should allow exact match domain and port', () => {
    expect(isDomainAllowed('http://localhost:3000', 'http://localhost:3000')).toBe(true);
    expect(isDomainAllowed('https://app.feedbacklab.com', 'https://app.feedbacklab.com')).toBe(true);
  });

  it('should deny mismatched ports or protocols', () => {
    expect(isDomainAllowed('http://localhost:3000', 'http://localhost:5000')).toBe(false);
    expect(isDomainAllowed('https://app.feedbacklab.com', 'http://app.feedbacklab.com')).toBe(false);
  });

  it('should support wildcard subdomains (*.example.com)', () => {
    expect(isDomainAllowed('https://*.example.com', 'https://app.example.com')).toBe(true);
    expect(isDomainAllowed('https://*.example.com', 'https://staging.example.com')).toBe(true);
    expect(isDomainAllowed('https://*.example.com', 'https://otherdomain.com')).toBe(false);
  });

  it('should handle trailing slashes gracefully', () => {
    expect(isDomainAllowed('http://localhost:3000/', 'http://localhost:3000')).toBe(true);
    expect(isDomainAllowed('http://localhost:3000', 'http://localhost:3000/')).toBe(true);
  });
});
