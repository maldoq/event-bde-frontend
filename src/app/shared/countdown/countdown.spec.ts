import { remaining } from './countdown';

describe('compte à rebours', () => {
  it('découpe le temps restant', () => {
    const now = Date.UTC(2026, 10, 7, 12, 0, 0);
    const target = Date.UTC(2026, 10, 13, 14, 0, 0);
    expect(remaining(target, now)).toEqual({ done: false, days: 6, hours: 2, minutes: 0, seconds: 0 });
  });

  it('s’arrête à zéro', () => {
    expect(remaining(1000, 5000)).toEqual({ done: true, days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});
