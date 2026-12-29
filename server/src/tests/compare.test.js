import { describe, it, expect } from 'vitest';
import { compareConfigurations, summarizeDifferences } from '../services/compare.js';
import { flattenConfiguration } from '../services/flatten.js';

describe('flattenConfiguration', () => {
  it('flattens nested objects into dot paths', () => {
    const result = flattenConfiguration({ a: { b: { c: 1 } } });
    expect(result).toEqual([{ path: 'a.b.c', value: 1 }]);
  });

  it('treats an empty object as a value of its own', () => {
    const result = flattenConfiguration({ empty: {} });
    expect(result).toEqual([{ path: 'empty', value: {} }]);
  });

  it('keeps arrays as whole values', () => {
    const result = flattenConfiguration({ list: [1, 2, 3] });
    expect(result).toEqual([{ path: 'list', value: [1, 2, 3] }]);
  });

  it('sorts paths deterministically', () => {
    const result = flattenConfiguration({ zebra: 1, apple: 2, mango: 3 });
    expect(result.map((entry) => entry.path)).toEqual(['apple', 'mango', 'zebra']);
  });

  it('ignores object key order', () => {
    const a = flattenConfiguration({ one: 1, two: { x: 1, y: 2 } });
    const b = flattenConfiguration({ two: { y: 2, x: 1 }, one: 1 });
    expect(a).toEqual(b);
  });
});

describe('compareConfigurations', () => {
  it('detects added, removed, modified and unchanged keys', () => {
    const differences = compareConfigurations(
      { kept: 1, changed: 'a', gone: true },
      { kept: 1, changed: 'b', added: 9 }
    );
    const counts = summarizeDifferences(differences);
    expect(counts).toEqual({ added: 1, removed: 1, modified: 1, unchanged: 1 });
  });

  it('treats 100 and "100" as different', () => {
    const differences = compareConfigurations({ a: 100 }, { a: '100' });
    expect(differences[0].changeType).toBe('modified');
  });

  it('treats null and a missing key as different', () => {
    const differences = compareConfigurations({ a: null }, {});
    expect(differences[0].changeType).toBe('removed');
    const second = compareConfigurations({}, { a: null });
    expect(second[0].changeType).toBe('added');
  });

  it('treats null and a missing key as different values', () => {
    const differences = compareConfigurations({ a: null }, { a: null });
    expect(differences[0].changeType).toBe('unchanged');
  });

  it('compares arrays as whole values where order matters', () => {
    const same = compareConfigurations({ a: [1, 2, 3] }, { a: [1, 2, 3] });
    expect(same[0].changeType).toBe('unchanged');
    const reordered = compareConfigurations({ a: [1, 2, 3] }, { a: [3, 2, 1] });
    expect(reordered[0].changeType).toBe('modified');
  });

  it('ignores object key order when comparing', () => {
    const differences = compareConfigurations(
      { a: 1, b: 2 },
      { b: 2, a: 1 }
    );
    expect(differences.every((difference) => difference.changeType === 'unchanged')).toBe(true);
  });

  it('sorts results by path', () => {
    const differences = compareConfigurations({ z: 1 }, { a: 2, z: 1 });
    expect(differences.map((difference) => difference.path)).toEqual(['a', 'z']);
  });

  it('compares nested values', () => {
    const differences = compareConfigurations(
      { db: { host: 'localhost', port: 27017 } },
      { db: { host: 'localhost', port: 27018 } }
    );
    expect(differences).toHaveLength(2);
    expect(differences.find((d) => d.path === 'db.port').changeType).toBe('modified');
  });

  it('handles sensitive fingerprints as leaf values', () => {
    const maskedA = { __masked: true, algorithm: 'HMAC-SHA256', fingerprint: 'aaa' };
    const maskedB = { __masked: true, algorithm: 'HMAC-SHA256', fingerprint: 'bbb' };
    const same = compareConfigurations({ API_KEY: maskedA }, { API_KEY: maskedA });
    const different = compareConfigurations({ API_KEY: maskedA }, { API_KEY: maskedB });
    expect(same[0].changeType).toBe('unchanged');
    expect(different[0].changeType).toBe('modified');
  });
});
