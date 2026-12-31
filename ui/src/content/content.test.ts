import { describe, expect, it } from 'vitest';
import { GLOSSARY } from './glossary';
import { ACCEPTANCE, IMPLEMENTED, NOT_EXERCISED } from './about';
import { QUESTIONS } from './quizzes';
import { TOOLS } from './tools';
import { LAYOUT, REQUEST_FLOW } from './codeExplainer';

describe('Term glossary content', () => {
  it('has at least 12 terms, each with a term, definition and location', () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(12);
    for (const g of GLOSSARY) {
      expect(g.term.trim()).not.toBe('');
      expect(g.definition.trim()).not.toBe('');
      expect(g.location.trim()).not.toBe('');
    }
  });

  it('has no duplicate terms', () => {
    const names = GLOSSARY.map((g) => g.term);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('Check My Understanding content', () => {
  it('has at least 7 questions, each with four options', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(7);
    for (const q of QUESTIONS) expect(q.options).toHaveLength(4);
  });

  it('has exactly one correct answer index inside the options', () => {
    for (const q of QUESTIONS) {
      const correct = q.options.filter((_, i) => i === q.answer);
      expect(correct).toHaveLength(1);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThanOrEqual(3);
    }
  });

  it('gives an explanation for every question', () => {
    for (const q of QUESTIONS) expect(q.explanation.length).toBeGreaterThan(20);
  });
});

describe('About and tools content', () => {
  it('quotes the README Not exercised list (six items) and lists implemented items', () => {
    expect(NOT_EXERCISED).toHaveLength(6);
    expect(IMPLEMENTED.length).toBeGreaterThan(0);
  });

  it('gives every acceptance criterion a status', () => {
    expect(ACCEPTANCE).toHaveLength(4);
    for (const c of ACCEPTANCE) expect(c.status).toMatch(/^(Met|Partly met)/);
  });

  it('lists no Azure, Redis or OpenTelemetry entries', () => {
    const text = JSON.stringify(TOOLS).toLowerCase();
    expect(text).not.toMatch(/azure|redis|opentelemetry/);
  });
});

describe('Code explainer content', () => {
  it('explains every Python module in app/ and the policy file', () => {
    const paths = LAYOUT.map((f) => f.path);
    for (const mod of ['app/config.py', 'app/store.py', 'app/pdp.py', 'app/tools.py', 'app/seed.py', 'app/agent.py', 'app/aws.py', 'app/mcp_server.py', 'app/main.py', 'policies/platform/authz.rego']) {
      expect(paths).toContain(mod);
    }
  });

  it('has an eight-step request flow', () => {
    expect(REQUEST_FLOW).toHaveLength(8);
  });
});
