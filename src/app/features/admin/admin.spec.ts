import { niceScale } from '../../shared/charts/charts';
import { generatePassword } from './admin-controllers';
import { previewNumber } from './admin-raffle';
import { SCHOOL_COLORS, frenchTime, mealPoints, registrationPoints, schoolSlices } from './admin-stats';

describe('échelle des graphiques', () => {
  it('graduations entières et rondes', () => {
    expect(niceScale(0)).toEqual({ top: 1, ticks: [0, 1] });
    expect(niceScale(3)).toEqual({ top: 3, ticks: [0, 1, 2, 3] });
    expect(niceScale(37).ticks).toEqual([0, 10, 20, 30, 40]);
    expect(niceScale(1240).top).toBe(1500);
  });
});

describe('libellés des statistiques', () => {
  it('heure à la française', () => {
    expect(frenchTime(new Date('2026-11-14T09:00:00Z'))).toBe('9 h');
    expect(frenchTime(new Date('2026-11-14T14:15:00Z'))).toBe('14 h 15');
  });

  it('inscriptions par heure, en cumul ou par tranche', () => {
    const buckets = [
      { start: '2026-11-10T09:00:00+00:00', count: 2, cumulative: 2 },
      { start: '2026-11-10T10:00:00+00:00', count: 1, cumulative: 3 },
    ];
    const total = registrationPoints('hour', buckets, true);
    expect(total.map((p) => p.value)).toEqual([2, 3]);
    expect(total[1].tooltip).toContain('3 inscrits au total');
    const perHour = registrationPoints('hour', buckets, false);
    expect(perHour.map((p) => [p.label, p.value])).toEqual([['9 h', 2], ['10 h', 1]]);
    expect(perHour[1].tooltip).toContain('1 inscription');
  });

  it('plats par quart d\'heure', () => {
    const [point] = mealPoints('slot', 15, [{ start: '2026-11-14T15:45:00+00:00', count: 12, cumulative: 12 }]);
    expect(point.tooltip).toBe('15 h 45 – 16 h : 12 plats');
  });

  it('écoles : couleurs dans l\'ordre fixe, « Autres » en gris', () => {
    const slices = schoolSlices([
      { label: 'ESTP', count: 5, served: 2, other: false },
      { label: 'ESI', count: 3, served: 0, other: false },
      { label: 'Autres', count: 2, served: 1, other: true },
    ]);
    expect(slices.map((s) => s.color)).toEqual([SCHOOL_COLORS[0], SCHOOL_COLORS[1], '#9a9a94']);
    expect(slices[0].detail).toBe('2 plats remis');
  });
});

describe('numéro de tombola', () => {
  it('aperçu identique au format du serveur', () => {
    expect(previewNumber('pulse-', 4, 42)).toBe('PULSE-0042');
    expect(previewNumber('', 3, 7)).toBe('007');
    expect(previewNumber('VIP ', 2, 120)).toBe('VIP120');
  });
});

describe('mot de passe proposé aux contrôleurs', () => {
  it('12 caractères lisibles, différents à chaque fois', () => {
    const a = generatePassword();
    expect(a).toMatch(/^[a-km-zA-HJ-NP-Z2-9]{4}-[a-km-zA-HJ-NP-Z2-9]{4}-[a-km-zA-HJ-NP-Z2-9]{4}$/);
    expect(a.length).toBeGreaterThanOrEqual(10);
    expect(generatePassword()).not.toBe(a);
  });
});
