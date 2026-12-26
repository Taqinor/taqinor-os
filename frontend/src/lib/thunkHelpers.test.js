import { describe, it, expect, vi } from 'vitest'
import { dedupeInFlight } from './thunkHelpers'

/* ERR-VX163-STRICTMODE — sous React StrictMode (serveur de dev), l'effet de
   montage est joué deux fois : dispatch → abort() au démontage simulé →
   dispatch. `dedupeInFlight` rendait au 2e montage la promesse du 1er, DÉJÀ
   annulée : aucune requête ne partait et la liste restait vide. Une promesse
   dont le propriétaire est annulé ne se partage jamais. */

const annulation = () => Object.assign(new Error('canceled'), { name: 'CanceledError', code: 'ERR_CANCELED' })

// Transport simulé à la manière d'axios : rejette en `CanceledError` si le
// signal est déjà coupé à l'appel, ou dès qu'il l'est pendant le vol.
function transport(signal, valeur, { attente } = {}) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(annulation()); return }
    signal.addEventListener('abort', () => reject(annulation()))
    if (attente) attente.then(() => resolve(valeur))
    else resolve(valeur)
  })
}

describe('dedupeInFlight — promesse annulée', () => {
  it('StrictMode : 1er appel annulé AVANT son départ, le 2e relance sa propre requête', async () => {
    const c1 = new AbortController()
    const c2 = new AbortController()
    const run1 = vi.fn(() => transport(c1.signal, 'un'))
    const run2 = vi.fn(() => transport(c2.signal, 'deux'))

    const p1 = dedupeInFlight('k-strict', run1, c1.signal)
    c1.abort() // démontage simulé, synchrone
    const p2 = dedupeInFlight('k-strict', run2, c2.signal)

    await expect(p1).rejects.toMatchObject({ name: 'CanceledError' })
    await expect(p2).resolves.toBe('deux')
    expect(run2).toHaveBeenCalledTimes(1)
  })

  it('le propriétaire est annulé EN VOL : l’appelant vivant qui partageait relance', async () => {
    const c1 = new AbortController()
    const c2 = new AbortController()
    let lacher
    const attente = new Promise((r) => { lacher = r })
    const run1 = vi.fn(() => transport(c1.signal, 'un', { attente }))
    const run2 = vi.fn(() => transport(c2.signal, 'deux'))

    const p1 = dedupeInFlight('k-vol', run1, c1.signal)
    await Promise.resolve() // run1 est parti
    const p2 = dedupeInFlight('k-vol', run2, c2.signal)
    expect(run2).not.toHaveBeenCalled() // partage tant que le propriétaire vit
    c1.abort()
    lacher()

    await expect(p1).rejects.toMatchObject({ name: 'CanceledError' })
    await expect(p2).resolves.toBe('deux')
    expect(run2).toHaveBeenCalledTimes(1)
  })

  it('un appelant lui-même annulé ne relance rien', async () => {
    const c1 = new AbortController()
    const c2 = new AbortController()
    const run2 = vi.fn(() => transport(c2.signal, 'deux'))
    const p1 = dedupeInFlight('k-mort', () => transport(c1.signal, 'un'), c1.signal)
    c1.abort()
    c2.abort()
    const p2 = dedupeInFlight('k-mort', run2, c2.signal)
    await expect(p1).rejects.toMatchObject({ name: 'CanceledError' })
    await expect(p2).rejects.toMatchObject({ name: 'CanceledError' })
    expect(run2).toHaveBeenCalledTimes(1) // sa propre tentative, pas de boucle
  })

  it('deux appelants vivants partagent toujours UNE requête (contrat VX163 inchangé)', async () => {
    const c1 = new AbortController()
    const c2 = new AbortController()
    const run1 = vi.fn(() => transport(c1.signal, 'un'))
    const run2 = vi.fn(() => transport(c2.signal, 'deux'))
    const p1 = dedupeInFlight('k-partage', run1, c1.signal)
    const p2 = dedupeInFlight('k-partage', run2, c2.signal)
    await expect(p1).resolves.toBe('un')
    await expect(p2).resolves.toBe('un')
    expect(run2).not.toHaveBeenCalled()
    // entrée nettoyée : l'appel suivant relance un fetch frais
    await expect(dedupeInFlight('k-partage', run2, c2.signal)).resolves.toBe('deux')
  })
})
