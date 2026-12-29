export const CRITICAL_DEDUCTION = 25;
export const WARNING_DEDUCTION = 5;
export const WARNING_CAP = 30;
export const CHECKLIST_DEDUCTION = 20;
export const CRITICAL_SCORE_CAP = 49;

export const BANDS = [
  { min: 90, max: 100, label: 'Ready' },
  { min: 75, max: 89, label: 'Needs Review' },
  { min: 50, max: 74, label: 'At Risk' },
  { min: 0, max: 49, label: 'Not Ready' }
];

export function bandFor(score) {
  const clamped = Math.max(0, Math.min(100, score));
  for (const band of BANDS) {
    if (clamped >= band.min && clamped <= band.max) return band.label;
  }
  return 'Not Ready';
}

export function calculateReadinessScore({ critical = 0, warning = 0, checklist = [] } = {}) {
  const criticalDeduction = CRITICAL_DEDUCTION * critical;
  const warningDeduction = Math.min(WARNING_DEDUCTION * warning, WARNING_CAP);

  const totalItems = checklist.length;
  let completedItems = 0;
  for (const item of checklist) {
    if (item.completed) completedItems += 1;
  }

  let checklistDeduction;
  if (totalItems === 0) {
    checklistDeduction = CHECKLIST_DEDUCTION;
  } else {
    checklistDeduction = CHECKLIST_DEDUCTION * (1 - completedItems / totalItems);
  }

  let score = 100 - criticalDeduction - warningDeduction - checklistDeduction;
  score = Math.round(score);
  score = Math.max(0, Math.min(100, score));

  let criticalCapApplied = false;
  if (critical > 0 && score > CRITICAL_SCORE_CAP) {
    score = CRITICAL_SCORE_CAP;
    criticalCapApplied = true;
  }

  return {
    score,
    band: bandFor(score),
    breakdown: {
      start: 100,
      criticalCount: critical,
      warningCount: warning,
      criticalDeduction,
      warningDeduction,
      checklistTotal: totalItems,
      checklistCompleted: completedItems,
      checklistDeduction: Math.round(checklistDeduction * 100) / 100,
      criticalCapApplied
    }
  };
}

export function calculateRiskScore({ critical = 0, warning = 0 } = {}) {
  return CRITICAL_DEDUCTION * critical + Math.min(WARNING_DEDUCTION * warning, WARNING_CAP);
}

export const DEFAULT_CHECKLIST = [
  { id: 'config-verification', title: 'Required configuration verification', kind: 'auto' },
  { id: 'database-connectivity', title: 'Database connectivity check', kind: 'manual' },
  { id: 'api-review', title: 'API configuration review', kind: 'manual' },
  { id: 'drift-review', title: 'Drift review', kind: 'manual' },
  { id: 'security-review', title: 'Security settings review', kind: 'manual' },
  { id: 'testing-verification', title: 'Testing verification', kind: 'manual' },
  { id: 'rollback-plan', title: 'Rollback plan', kind: 'manual' },
  { id: 'deployment-approval', title: 'Deployment approval', kind: 'manual' }
];

export function buildChecklist(criticalCount) {
  return DEFAULT_CHECKLIST.map((item) => ({
    ...item,
    completed: item.kind === 'auto' ? criticalCount === 0 : false,
    completedBy: null,
    completedAt: null
  }));
}

export function completedManualCount(checklist) {
  return checklist.filter((item) => item.completed && item.id !== 'deployment-approval').length;
}
