import { MESSAGES_IT } from './messages.it';
import { formatList, MessageKey, translate } from './translate';
import { TranslatePipe } from './translate.pipe';

describe('translate', () => {
  it('returns the catalog text of a key', () => {
    expect(translate('auction.noBids')).toBe(MESSAGES_IT.auction.noBids);
  });

  it('fills every placeholder from the params', () => {
    expect(translate('handoff.title', { name: 'Uno' })).toBe(
      MESSAGES_IT.handoff.title.replace('{name}', 'Uno'),
    );
  });

  it('keeps a placeholder visible when its param is missing', () => {
    expect(translate('handoff.title')).toContain('{name}');
  });

  it('picks the plural form the locale gives the count', () => {
    expect(translate('auction.points', { count: 1 })).toBe(
      MESSAGES_IT.auction.points.one.replace('{count}', '1'),
    );
    expect(translate('auction.points', { count: 5 })).toBe(
      MESSAGES_IT.auction.points.other.replace('{count}', '5'),
    );
  });

  it('formats numbers with the catalog locale', () => {
    expect(translate('auction.points', { count: 12345 })).toContain('12.345');
  });

  it('fails on a key the catalog does not hold', () => {
    expect(() => translate('auction.missing' as MessageKey)).toThrow(/auction\.missing/);
  });

  it('joins a list with the locale conjunction', () => {
    expect(formatList(['Asia', 'Africa'])).toBe('Asia e Africa');
  });
});

describe('TranslatePipe', () => {
  it('renders the same text as translate', () => {
    const pipe = new TranslatePipe();

    expect(pipe.transform('handoff.confirm', { name: 'Due' })).toBe(
      translate('handoff.confirm', { name: 'Due' }),
    );
  });
});
