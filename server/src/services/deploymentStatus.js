export const TRANSITIONS = {
  Pending: ['Ready for Review'],
  'Ready for Review': ['Approved', 'Pending'],
  Approved: ['Deployed', 'Failed', 'Pending'],
  Deployed: ['Rolled Back', 'Failed'],
  Failed: ['Rolled Back', 'Pending'],
  'Rolled Back': []
};

export const DEPLOYMENT_STATUS_LIST = Object.keys(TRANSITIONS);

export function canTransition(from, to) {
  if (!Object.prototype.hasOwnProperty.call(TRANSITIONS, from)) return false;
  return TRANSITIONS[from].includes(to);
}

export const ACTIVE_STATUSES = ['Pending', 'Ready for Review', 'Approved'];

export function isActiveStatus(status) {
  return ACTIVE_STATUSES.includes(status);
}
