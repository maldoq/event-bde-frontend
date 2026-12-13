import { cleanName, comparisonKey, isValidPersonName } from './normalization';

// Mêmes exemples que backend/apps/participants/tests.py : les deux côtés doivent concorder.
describe('normalisation des identités', () => {
  it('compare sans casse ni accents', () => {
    for (const [a, b] of [['KOUADIO', 'Kouadio'], ['TRAORE', 'Traoré'], ['Jean-Paul', 'JEAN-PAUL'], ['N’Guessan', "n'guessan"]]) {
      expect(comparisonKey(a)).toBe(comparisonKey(b));
    }
    expect(comparisonKey('Kouadio')).not.toBe(comparisonKey('Kouassi'));
  });

  it('nettoie les espaces et unifie l’Unicode', () => {
    expect(cleanName('  Jean   Marc  ')).toBe('Jean Marc');
    expect(cleanName('Koné')).toBe(cleanName('Koné'));
  });

  it('accepte les noms ivoiriens', () => {
    for (const name of ['Kouadio', "N'Guessan", 'N’Dri', 'Jean-Paul', 'Aïcha Marie', 'Blé Goré', 'Éloïse']) {
      expect(isValidPersonName(name)).toBe(true);
    }
  });

  it('refuse chiffres et caractères spéciaux', () => {
    for (const name of ['Jean2', 'Awa!', 'a@b', '', '   ', '-Jean', 'Jean--Paul', '<script>', 'Awa_Kone']) {
      expect(isValidPersonName(name)).toBe(false);
    }
  });
});
