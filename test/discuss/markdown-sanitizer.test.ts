import { describe, expect, it } from 'vitest';

import {
  sanitizeMarkdown,
  withSafeMarkdown,
} from '../../src/discuss/infrastructure/security/markdown-sanitizer';

describe('Discuss Markdown sanitizer', () => {
  it('preserves valid Markdown formatting', () => {
    const result = sanitizeMarkdown('**Hello Discuss**');

    expect(result).toContain('<strong>Hello Discuss</strong>');
  });

  it('prevents script execution', () => {
    const result = sanitizeMarkdown('<script>alert("XSS")</script>');

    expect(result).not.toContain('<script>');
    expect(result).not.toContain('</script>');
  });

  it('prevents HTML event handlers', () => {
    const result = sanitizeMarkdown('<img src="x" onerror="alert(1)">');

    expect(result).not.toContain('<img');
  });

  it('blocks javascript links', () => {
    const result = sanitizeMarkdown('[Click here](javascript:alert%281%29)');

    expect(result).not.toContain('href="javascript:');
  });

  it('preserves safe HTTPS links', () => {
    const result = sanitizeMarkdown('[Documentation](https://example.com)');

    expect(result).toContain('href="https://example.com"');
  });

  it('preserves code blocks', () => {
    const result = sanitizeMarkdown('```typescript\nconst x = 1;\n```');

    expect(result).toContain('<pre><code>');
    expect(result).toContain('const x = 1;');
  });

  it('does not render Markdown images', () => {
    const result = sanitizeMarkdown('![Image](https://example.com/image.png)');

    expect(result).not.toContain('<img');
  });

  it('preserves original content and adds sanitized HTML', () => {
    const original = {
      id: 'post-1',
      body: '**Hello**',
    };

    const result = withSafeMarkdown(original);

    expect(result.body).toBe(original.body);
    expect(result.id).toBe(original.id);
    expect(result.bodyHtml).toContain('<strong>Hello</strong>');
    expect(original).not.toHaveProperty('bodyHtml');
  });
});
