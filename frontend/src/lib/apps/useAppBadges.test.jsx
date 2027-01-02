// L5 H1/H2 — ce que l'accueil lit de `reporting/a-traiter/` : la forme du
// contrat, le mot de chaque chiffre de tuile, et le poste partagé.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, cleanup } from '@testing-library/react'

const { aTraiterMock } = vi.hoisted(() => ({ aTraiterMock: vi.fn() }))
vi.mock('../../api/reportingApi', () => ({ default: { aTraiter: aTraiterMock } }))

import {
  badgesDepuisLignes, indexerATraiter, useATraiter, _resetATraiterCache,
} from './useAppBadges'
import { AUTH_LOGOUT_EVENT } from '../../providers/session-bridge'

const ligne = (cle, n) => ({ cle, n, en_retard: 0, precision: null, lien: `/${cle}` })
const reponse = (lignes) => Promise.resolve({ data: { lignes, non_charge: [] } })

describe('L5 H2 — badgesDepuisLignes', () => {
  it('chaque chiffre a son mot, accordé ; les relances du jour n’en posent aucun', () => {
    expect(badgesDepuisLignes([
      ligne('relances_retard', 7), ligne('relances_jour', 4), ligne('visites', 1),
      ligne('taches', 2), ligne('approbations', 6),
    ])).toEqual({
      crm: '7 en retard', visites: '1 visite', taches: '2 tâches', approbations: '6 à approuver',
    })
    expect(badgesDepuisLignes([ligne('visites', 3), ligne('taches', 1)]))
      .toEqual({ visites: '3 visites', taches: '1 tâche' })
    expect(badgesDepuisLignes([{ ...ligne('relances_retard', 7), equipe: true }]))
      .toEqual({ crm: '7 en retard (équipe)' })
    expect(badgesDepuisLignes([])).toEqual({})
  })
})

describe('L5 H1 — indexerATraiter', () => {
  it('forme inattendue → null ; famille inconnue, 0 ou non entier écartés', () => {
    expect(indexerATraiter(undefined)).toBeNull()
    expect(indexerATraiter({ lignes: [] })).toBeNull()
    expect(indexerATraiter({
      lignes: [ligne('taches', 0), ligne('taches', 1.5), ligne('autre', 2), ligne('visites', 2), null],
      non_charge: ['taches', 'autre'],
    })).toEqual({ lignes: [ligne('visites', 2)], nonCharge: ['taches'] })
  })
})

// Poste partagé : les chiffres d'un compte ne passent jamais au suivant.
describe('L5 H1 — changement de compte', () => {
  beforeEach(() => { cleanup(); _resetATraiterCache(); aTraiterMock.mockReset() })

  it('la déconnexion oublie la réponse : rien du compte parti au montage suivant', async () => {
    aTraiterMock.mockImplementation(() => reponse([ligne('taches', 9)]))
    const premier = renderHook(() => useATraiter())
    await waitFor(() => expect(premier.result.current.lignes).toHaveLength(1))
    premier.unmount()
    window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT))
    aTraiterMock.mockReturnValue(new Promise(() => {}))
    expect(renderHook(() => useATraiter()).result.current.lignes).toEqual([])
  })

  it('une réponse en vol au moment de la déconnexion n’est pas gardée', async () => {
    let repondre
    aTraiterMock.mockImplementationOnce(() => new Promise((ok) => { repondre = ok }))
    const premier = renderHook(() => useATraiter())
    await waitFor(() => expect(repondre).toBeDefined())
    window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT))
    repondre({ data: { lignes: [ligne('taches', 9)], non_charge: [] } })
    premier.unmount()
    aTraiterMock.mockReturnValue(new Promise(() => {}))
    expect(renderHook(() => useATraiter()).result.current.lignes).toEqual([])
  })
})
