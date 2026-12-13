import { TestBed } from '@angular/core/testing';

import { LocalTicket } from './local-ticket';

describe('LocalTicket', () => {
  let store: LocalTicket;

  beforeEach(() => {
    localStorage.clear();
    store = TestBed.inject(LocalTicket);
  });

  it('garde le ticket et verrouille le formulaire', () => {
    expect(store.get()).toBeNull();
    expect(store.isRegistered()).toBe(false);
    store.save('PU2.abc');
    expect(store.get()).toBe('PU2.abc');
    expect(store.isRegistered()).toBe(true);
  });

  it('reste verrouillé même sans ticket', () => {
    store.markRegistered();
    expect(store.get()).toBeNull();
    expect(store.isRegistered()).toBe(true);
  });

  it('garde le même identifiant de navigateur, accepté par le serveur', () => {
    const id = store.deviceId();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(store.deviceId()).toBe(id);
  });

  it('survit à un stockage indisponible avec un identifiant en mémoire', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqué');
    });
    expect(store.get()).toBeNull();
    const id = store.deviceId();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(store.deviceId()).toBe(id);
    spy.mockRestore();
  });
});
