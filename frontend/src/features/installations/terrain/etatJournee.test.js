import { describe, it, expect } from 'vitest'
import { etatJournee } from './etatJournee'
import { etatJournee as deMaJournee } from '../../../pages/interventions/MaJourneePage'

const RETOUR = '2026-12-18T17:30:00'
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
})
