import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DriftMatrix from './DriftMatrix.jsx';

const differences = [
  {
    path: 'API_VERSION',
    changeType: 'modified',
    sourceValue: 'v3',
    targetValue: 'v2',
    severity: 'Warning',
    reason: 'API_VERSION is older in the target.',
    recommendation: 'Update API_VERSION before release.'
  },
  {
    path: 'CACHE_ENABLED',
    changeType: 'unchanged',
    sourceValue: true,
    targetValue: true,
    severity: null,
    reason: null,
    recommendation: null
  },
  {
    path: 'RATE_LIMIT',
    changeType: 'removed',
    sourceValue: 100,
    targetValue: null,
    severity: 'Critical',
    reason: 'RATE_LIMIT is required but missing.',
    recommendation: 'Add RATE_LIMIT to the target.'
  },
  {
    path: 'DB_PASSWORD',
    changeType: 'modified',
    sourceValue: { masked: true, fingerprint: 'aaa' },
    targetValue: { masked: true, fingerprint: 'bbb' },
    severity: 'Informational',
    reason: 'A sensitive value differs.',
    recommendation: 'Compare the secret out of band.'
  }
];

describe('DriftMatrix', () => {
  it('renders every key as a row with its change type and severity', () => {
    render(<DriftMatrix differences={differences} sourceLabel="Staging" targetLabel="Production" />);
    expect(screen.getByRole('columnheader', { name: 'Staging' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Production' })).toBeInTheDocument();

    expect(screen.getByText('API_VERSION')).toBeInTheDocument();
    expect(screen.getByText('RATE_LIMIT')).toBeInTheDocument();
    expect(screen.getByText('Warning')).toBeInTheDocument();
    expect(screen.getByText('Critical')).toBeInTheDocument();
  });

  it('pairs every colour with a word by showing the severity label', () => {
    render(<DriftMatrix differences={differences} />);
    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByText('Warning')).toBeInTheDocument();
  });

  it('masks sensitive values instead of showing them', () => {
    render(<DriftMatrix differences={differences} />);
    expect(screen.getAllByText('••••••').length).toBeGreaterThan(0);
    expect(screen.queryByText('aaa')).toBeNull();
  });

  it('filters to differences only', () => {
    render(<DriftMatrix differences={differences} />);
    const checkbox = screen.getByLabelText('Differences only');
    fireEvent.click(checkbox);
    expect(screen.queryByText('CACHE_ENABLED')).toBeNull();
    expect(screen.getByText('3 of 4 keys shown')).toBeInTheDocument();
  });

  it('shows the rule and recommended action when a row is clicked', () => {
    render(<DriftMatrix differences={differences} />);
    fireEvent.click(screen.getByText('RATE_LIMIT'));
    expect(screen.getByText(/RATE_LIMIT is required but missing/)).toBeInTheDocument();
    expect(screen.getByText(/Add RATE_LIMIT to the target/)).toBeInTheDocument();
  });
});
