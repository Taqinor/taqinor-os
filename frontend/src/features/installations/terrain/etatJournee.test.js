import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { etatJournee, finDeJourneeLe, journeeTermineeIci, noterJourneeTerminee } from './etatJournee'
import { etatJournee as deMaJournee } from '../../../pages/interventions/MaJourneePage'

const RETOUR = '2026-12-18T17:30:00'
afterEach(() => localStorage.clear())
describe('etatJournee — une seule réponse pour tous les écrans du téléphone (rejeu P4-1, défaut 8)', () => {
  it.each([
    ['en cours', { statut: 'sur_site' }, null],
    ['retour, jour 2 sur 4', { statut: 'sur_site', retour_depot_le: RETOUR, jour_chantier: { n: 2, total: 4 } }, 'finie'],
    ['retour, dernier jour non terminé', { statut: 'sur_site', retour_depot_le: RETOUR, jour_chantier: { n: 4, total: 4 } }, 'retour'],
    ['retour, sans rang', { statut: 'sur_site', retour_depot_le: RETOUR, jour_chantier: null }, 'retour'],
    ['terminée', { statut: 'terminee' }, 'finie'],
    ['aucun arrêt', null, null],
  ])('%s : même réponse que Ma journée', (_cas, stop, attendu) => {
    expect(etatJournee(stop)).toBe(attendu)
    expect(deMaJournee(stop)).toBe(attendu)
  })
  it('statut absent ou inconnu : jamais « finie » (les gestes de travail restent)', () => {
    expect(etatJournee({ jour_chantier: { n: 2, total: 4 } })).toBeNull()
    expect(etatJournee({ statut: 'inconnu' })).toBeNull()
  })
  it('reparti du dépôt après le retour : la journée a repris', () => {
    expect(etatJournee({ statut: 'en_route', retour_depot_le: RETOUR, depart_depot_le: '2026-12-19T07:30:00', jour_chantier: { n: 2, total: 4 } })).toBeNull()
  })

  // Verdict du tour 2 — la note prise sur le téléphone à « Terminer la journée ».
  it('terminée ici, départ horodaté après le retour (horloges décalées) : reste finie', () => {
    const stop = { id: 4, statut: 'sur_site', retour_depot_le: RETOUR, depart_depot_le: '2026-12-18T18:00:00', jour_chantier: { n: 2, total: 4 } }
    expect(etatJournee(stop)).toBeNull()
    noterJourneeTerminee(stop, 'Finir la rangée nord')
    expect(etatJournee(stop)).toBe('finie')
    expect(journeeTermineeIci(stop).mot).toBe('Finir la rangée nord')
  })
  it('terminée ici sans réseau (retour pas encore connu du serveur) : finie ; un nouveau départ la rouvre', () => {
    const stop = { id: 4, statut: 'sur_site', retour_depot_le: null, depart_depot_le: '2026-12-18T07:30:00', jour_chantier: { n: 2, total: 4 } }
    noterJourneeTerminee(stop)
    expect(etatJournee(stop)).toBe('finie')
    expect(etatJournee({ ...stop, id: 5 })).toBeNull()
    // L'heure de fin : celle notée ici, qu'un mot renvoyé plus tard ne déplace pas ; le retour du serveur ensuite.
    const fin = finDeJourneeLe(stop)
    expect(fin).toBe(journeeTermineeIci(stop).fin)
    noterJourneeTerminee(stop, 'un mot de plus')
    expect(finDeJourneeLe(stop)).toBe(fin)
    expect(finDeJourneeLe({ ...stop, retour_depot_le: RETOUR })).toBe(RETOUR)
    expect(finDeJourneeLe({ ...stop, id: 5 })).toBeNull()
    expect(etatJournee({ ...stop, depart_depot_le: '2026-12-19T07:30:00' })).toBeNull()
  })
})

describe('tour 3 — un autre téléphone, sans la note locale', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-24T05:30:00Z')) })
  afterEach(() => vi.useRealTimers())
  const arret = { id: 4, statut: 'sur_site', jour_chantier: { n: 2, total: 4 }, retour_depot_le: '2026-12-24T05:20:00Z' }
  it('un départ encore à venir ne rouvre pas la journée', () => {
    expect(etatJournee({ ...arret, depart_depot_le: '2026-12-24T07:40:00Z' })).toBe('finie')
  })
  it('un vrai départ après le retour la rouvre', () => {
    expect(etatJournee({ ...arret, depart_depot_le: '2026-12-24T05:25:00Z' })).toBeNull()
  })
})
