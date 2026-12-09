import { parseFenceInfo } from '../src/util/fence-info.js';
import { truncateLabel } from '../src/util/truncate.js';

describe('parseFenceInfo', () => {
  test('parses diagram and its aliases with direction', () => {
    expect(parseFenceInfo('diagram lr')).toEqual({
      rawKind: 'diagram',
      canonicalKind: 'diagram',
      arg: 'lr',
      direction: 'LR',
      subkind: '',
    });
    expect(parseFenceInfo('dag TB')).toMatchObject({ canonicalKind: 'diagram', direction: 'TB' });
    expect(parseFenceInfo('graph')).toMatchObject({ canonicalKind: 'diagram', direction: '' });
  });

  test('parses mirror with valid subkind and rejects invalid subkind', () => {
    expect(parseFenceInfo('mirror Probe')).toMatchObject({ canonicalKind: 'mirror', subkind: 'probe' });
    expect(parseFenceInfo('mirror bad!kind')).toMatchObject({ canonicalKind: 'mirror', subkind: '' });
  });

  test('returns null canonicalKind for ordinary code fences', () => {
    expect(parseFenceInfo('typescript')).toMatchObject({ rawKind: 'typescript', canonicalKind: null });
    expect(parseFenceInfo('')).toMatchObject({ rawKind: '', canonicalKind: null });
  });
});

describe('truncateLabel', () => {
  test('leaves short labels untouched and truncates over max with ellipsis', () => {
    expect(truncateLabel('Short Heading')).toBe('Short Heading');
    expect(truncateLabel('A'.repeat(40))).toBe('A'.repeat(40));
    expect(truncateLabel('A'.repeat(41))).toBe('A'.repeat(37) + '…');
  });
});
