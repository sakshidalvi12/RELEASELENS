import { describe, it, expect } from 'vitest';
import {
  calculateReadinessScore,
  calculateRiskScore,
  bandFor,
  buildChecklist,
  DEFAULT_CHECKLIST
} from '../services/readinessScore.js';

const checklist = (completed, total = 8) =>
  Array.from({ length: total }, (_, index) => ({ completed: index < completed }));

describe('calculateReadinessScore', () => {
  it('starts at 100 with no findings and a complete checklist', () => {
    const result = calculateReadinessScore({ critical: 0, warning: 0, checklist: checklist(8) });
    expect(result.score).toBe(100);
    expect(result.band).toBe('Ready');
  });

  it('subtracts 25 per Critical finding, then applies the 49 cap', () => {
    const result = calculateReadinessScore({ critical: 2, warning: 0, checklist: checklist(8) });
    expect(result.breakdown.criticalDeduction).toBe(50);
    expect(result.score).toBe(49);
    expect(result.breakdown.criticalCapApplied).toBe(true);
  });

  it('subtracts 5 per Warning with a cap of 30', () => {
    const few = calculateReadinessScore({ critical: 0, warning: 4, checklist: checklist(8) });
    expect(few.breakdown.warningDeduction).toBe(20);
    const many = calculateReadinessScore({ critical: 0, warning: 10, checklist: checklist(8) });
    expect(many.breakdown.warningDeduction).toBe(30);
  });

  it('subtracts checklist incompletion proportionally', () => {
    const result = calculateReadinessScore({ critical: 0, warning: 0, checklist: checklist(6) });
    expect(result.breakdown.checklistDeduction).toBe(5);
    expect(result.score).toBe(95);
  });

  it('subtracts 20 for an empty checklist', () => {
    const result = calculateReadinessScore({ critical: 0, warning: 0, checklist: [] });
    expect(result.breakdown.checklistDeduction).toBe(20);
    expect(result.score).toBe(80);
  });

  it('caps the score at 49 while a Critical finding exists', () => {
    const result = calculateReadinessScore({ critical: 1, warning: 0, checklist: checklist(8) });
    expect(result.score).toBe(49);
    expect(result.breakdown.criticalCapApplied).toBe(true);
  });

  it('clamps to 0', () => {
    const result = calculateReadinessScore({ critical: 10, warning: 10, checklist: [] });
    expect(result.score).toBe(0);
    expect(result.band).toBe('Not Ready');
  });

  it('gives the first seed scenario score 49', () => {
    const result = calculateReadinessScore({ critical: 1, warning: 4, checklist: checklist(6) });
    expect(result.score).toBe(49);
    expect(result.band).toBe('Not Ready');
  });

  it('gives the second seed scenario score 75', () => {
    const result = calculateReadinessScore({ critical: 0, warning: 4, checklist: checklist(6) });
    expect(result.score).toBe(75);
    expect(result.band).toBe('Needs Review');
  });
});

describe('bands', () => {
  it('maps score ranges to labels', () => {
    expect(bandFor(95)).toBe('Ready');
    expect(bandFor(90)).toBe('Ready');
    expect(bandFor(85)).toBe('Needs Review');
    expect(bandFor(75)).toBe('Needs Review');
    expect(bandFor(60)).toBe('At Risk');
    expect(bandFor(50)).toBe('At Risk');
    expect(bandFor(49)).toBe('Not Ready');
  });
});

describe('calculateRiskScore', () => {
  it('is drift penalty only, with no checklist term', () => {
    expect(calculateRiskScore({ critical: 1, warning: 4 })).toBe(45);
    expect(calculateRiskScore({ critical: 0, warning: 0 })).toBe(0);
  });
});

describe('buildChecklist', () => {
  it('has the eight default items', () => {
    expect(buildChecklist(0)).toHaveLength(8);
    expect(DEFAULT_CHECKLIST.map((item) => item.id)).toContain('deployment-approval');
  });

  it('ticks the auto item only when there are no Critical findings', () => {
    const clean = buildChecklist(0);
    const dirty = buildChecklist(1);
    expect(clean.find((item) => item.kind === 'auto').completed).toBe(true);
    expect(dirty.find((item) => item.kind === 'auto').completed).toBe(false);
  });
});
