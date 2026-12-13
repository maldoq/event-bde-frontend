/**
 * Miroir de backend/apps/participants/normalization.py, pour un retour immédiat pendant la saisie.
 * La validation définitive reste celle de Django.
 */
const APOSTROPHES = /[’ʼ‘]/g;
const NAME_RE = /^\p{L}+(?:[ '\-]\p{L}+)*$/u;

export function cleanName(value: string): string {
  return (value ?? '').normalize('NFC').replace(APOSTROPHES, "'").split(/\s+/).filter(Boolean).join(' ');
}

export function isValidPersonName(value: string): boolean {
  return NAME_RE.test(cleanName(value));
}

/** KOUADIO = Kouadio, Traoré = TRAORE, Jean-Paul = JEAN-PAUL. */
export function comparisonKey(value: string): string {
  return cleanName(value).normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLowerCase();
}
