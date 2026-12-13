import { describe as describeResult, normalizeNumber } from './controleur';

const participant = { first_name: 'Awa', last_name: 'Kone', school: 'ESI', promotion: 'STIC 1', number: 'BD9K3F', raffle_number: 'PULSE-0001' };

describe('résultat du scan', () => {
  it('plat remis : vert, avec le titulaire, sans alerte', () => {
    const o = describeResult({ ok: true, result: 'served', participant });
    expect(o.tone).toBe('success');
    expect(o.popup).toBe(false);
    expect(o.participant?.last_name).toBe('Kone');
  });

  it('déjà utilisé : fenêtre d\'alerte avec qui et quand', () => {
    const o = describeResult({
      ok: false,
      result: 'already_consumed',
      participant,
      consumed_at: '2026-11-13T16:05:00Z',
      consumed_by: 'Awa Kone',
      same_controller: false,
    });
    expect(o.popup).toBe(true);
    expect(o.title).toBe('QR code déjà utilisé');
    expect(o.lines[0]).toBe('Plat servi à 16h05 par Awa Kone.');
  });

  it('déjà validé par soi-même plus tôt : alerte aussi', () => {
    const o = describeResult({ ok: false, result: 'already_consumed', consumed_at: '2026-11-13T16:05:00Z', same_controller: true });
    expect(o.popup).toBe(true);
    expect(o.lines[0]).toBe('Tu as déjà validé ce ticket à 16h05.');
  });

  it('réessai après coupure, déjà enregistré par soi : succès, pas alerte', () => {
    const o = describeResult({ ok: false, result: 'already_consumed', consumed_at: '2026-11-13T16:05:00Z', same_controller: true }, true);
    expect(o.tone).toBe('success');
    expect(o.popup).toBe(false);
  });

  it('ticket rejeté : fenêtre d\'alerte', () => {
    expect(describeResult({ ok: false, result: 'already_rejected', rejected_at: '2026-11-13T16:05:00Z' }).popup).toBe(true);
  });

  it('inconnu : message du serveur, sans fenêtre', () => {
    const o = describeResult({ ok: false, result: 'invalid', message: 'Aucun ticket ne porte ce numéro.' });
    expect(o.tone).toBe('danger');
    expect(o.popup).toBe(false);
    expect(o.lines).toEqual(['Aucun ticket ne porte ce numéro.']);
  });
});

describe('saisie du numéro', () => {
  it('tolère minuscules, espaces, tirets et le préfixe N°', () => {
    expect(normalizeNumber(' n° bd9-k3f ')).toBe('BD9K3F');
    expect(normalizeNumber('#bd9 k3f')).toBe('BD9K3F');
  });

  it('garde un N initial qui fait partie du numéro', () => {
    expect(normalizeNumber('nd9k3f')).toBe('ND9K3F');
  });
});
