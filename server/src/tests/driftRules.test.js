import { describe, it, expect } from 'vitest';
import { applyDriftRules, summarizeSeverities, compareVersions } from '../services/driftRules.js';

const policy = {
  requiredKeys: ['NODE_ENV', 'API_VERSION', 'RATE_LIMIT', 'TIMEOUT_MS'],
  rules: [
    { key: 'AUTH_REQUIRED', environmentTypes: ['production'], mustEqual: true },
    { key: 'NODE_ENV', environmentTypes: ['production'], mustEqual: 'production' },
    { key: 'API_VERSION', environmentTypes: ['production'], minVersion: 'v2' }
  ]
};

function oneDifference(overrides) {
  return [
    {
      path: 'X',
      changeType: 'modified',
      sourceValue: 1,
      targetValue: 2,
      sourcePresent: true,
      targetPresent: true,
      ...overrides
    }
  ];
}

describe('applyDriftRules - validation pass', () => {
  it('marks a missing required key as Critical', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'RATE_LIMIT', changeType: 'removed', targetValue: null, targetPresent: false }),
      policy,
      'production'
    );
    expect(findings[0].severity).toBe('Critical');
    expect(findings[0].rule).toBe('required-key-missing');
  });

  it('marks a must-equal violation as Critical', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'AUTH_REQUIRED', targetValue: false }),
      policy,
      'production'
    );
    expect(findings[0].severity).toBe('Critical');
    expect(findings[0].rule).toBe('must-equal');
  });

  it('marks a version below the minimum as Critical', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'API_VERSION', sourceValue: 'v3', targetValue: 'v1' }),
      policy,
      'production'
    );
    expect(findings[0].severity).toBe('Critical');
    expect(findings[0].rule).toBe('minimum-version');
  });

  it('does not apply production rules to staging', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'AUTH_REQUIRED', targetValue: false }),
      policy,
      'staging'
    );
    expect(findings[0].severity).not.toBe('Critical');
  });

  it('validates unchanged values so a wrong value in both environments is caught', () => {
    const findings = applyDriftRules(
      oneDifference({
        path: 'AUTH_REQUIRED',
        changeType: 'unchanged',
        sourceValue: false,
        targetValue: false
      }),
      policy,
      'production'
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe('Critical');
  });
});

describe('applyDriftRules - classification pass', () => {
  it('classifies NODE_ENV as Expected', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'NODE_ENV', sourceValue: 'staging', targetValue: 'production' }),
      policy,
      'production'
    );
    expect(findings[0].severity).toBe('Expected');
  });

  it('classifies an older API version in the target as Warning', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'API_VERSION', sourceValue: 'v3', targetValue: 'v2' }),
      { requiredKeys: [], rules: [] },
      'staging'
    );
    expect(findings[0].severity).toBe('Warning');
  });

  it('classifies a LOG_LEVEL change as Informational', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'LOG_LEVEL', sourceValue: 'info', targetValue: 'error' }),
      { requiredKeys: [], rules: [] },
      'production'
    );
    expect(findings[0].severity).toBe('Informational');
  });

  it('classifies a FEATURE flag change as Warning', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'FEATURE_PAYMENT', sourceValue: true, targetValue: false }),
      { requiredKeys: [], rules: [] },
      'production'
    );
    expect(findings[0].severity).toBe('Warning');
  });

  it('classifies a sensitive value change as Informational', () => {
    const findings = applyDriftRules(
      oneDifference({
        path: 'DB_PASSWORD',
        sourceValue: { __masked: true, algorithm: 'HMAC-SHA256', fingerprint: 'a' },
        targetValue: { __masked: true, algorithm: 'HMAC-SHA256', fingerprint: 'b' }
      }),
      { requiredKeys: [], rules: [] },
      'production'
    );
    expect(findings[0].severity).toBe('Informational');
  });

  it('classifies any other added key as Warning', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'LEGACY_CHECKOUT', changeType: 'added', sourceValue: null }),
      { requiredKeys: [], rules: [] },
      'production'
    );
    expect(findings[0].severity).toBe('Warning');
  });

  it('classifies any other changed value as Informational', () => {
    const findings = applyDriftRules(
      oneDifference({ path: 'MAX_CONNECTIONS', sourceValue: 100, targetValue: 50 }),
      { requiredKeys: [], rules: [] },
      'production'
    );
    expect(findings[0].severity).toBe('Informational');
  });
});

describe('summarizeSeverities', () => {
  it('counts each severity', () => {
    const findings = [
      { severity: 'Critical' },
      { severity: 'Warning' },
      { severity: 'Warning' },
      { severity: 'Informational' }
    ];
    expect(summarizeSeverities(findings)).toEqual({
      Critical: 1,
      Warning: 2,
      Informational: 1,
      Expected: 0
    });
  });
});

describe('compareVersions', () => {
  it('compares numerically so v2 is below v10', () => {
    expect(compareVersions('v2', 'v10')).toBe(-1);
    expect(compareVersions('v10', 'v2')).toBe(1);
    expect(compareVersions('v3', 'v3')).toBe(0);
  });
});

describe('the seed scenario', () => {
  const staging = {
    NODE_ENV: 'staging',
    API_VERSION: 'v3',
    CACHE_ENABLED: true,
    LOG_LEVEL: 'info',
    MAX_CONNECTIONS: 100,
    FEATURE_PAYMENT: true,
    FEATURE_REFUNDS: true,
    RATE_LIMIT: 100,
    TIMEOUT_MS: 5000
  };
  const production = {
    NODE_ENV: 'production',
    API_VERSION: 'v2',
    CACHE_ENABLED: true,
    LOG_LEVEL: 'error',
    MAX_CONNECTIONS: 100,
    FEATURE_PAYMENT: false,
    TIMEOUT_MS: 5000,
    LEGACY_CHECKOUT: true
  };

  it('gives 1 added, 2 removed, 4 modified, 3 unchanged', async () => {
    const { compareConfigurations, summarizeDifferences } = await import('../services/compare.js');
    const counts = summarizeDifferences(compareConfigurations(staging, production));
    expect(counts).toEqual({ added: 1, removed: 2, modified: 4, unchanged: 3 });
  });

  it('gives 1 Critical, 4 Warning, 1 Informational, 1 Expected', async () => {
    const { compareConfigurations } = await import('../services/compare.js');
    const differences = compareConfigurations(staging, production);
    const summary = summarizeSeverities(applyDriftRules(differences, policy, 'production'));
    expect(summary).toEqual({ Critical: 1, Warning: 4, Informational: 1, Expected: 1 });
  });
});
