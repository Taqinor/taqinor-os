// Nouveau fichier car : prochaineActionFiche.js est un module neuf de traduction pure, sans rendu.
// L5F-258 — ce que la fiche dit de la prochaine action : traduit le lead et ses
// étapes servies, sans rien recalculer.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { etapePrincipale, retardAction, proprietesDuLead } from './prochaineActionFiche'

const etape = (plus = {}) => ({
  id: 1, statut: 'a_faire', canal: 'appel', overdue: false, jours_ouvres_retard: 0,
  due_date: '2027-01-04', due_at: '2027-01-04T09:00:00Z', ...plus,
})

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-30T10:00:00Z')) })
afterEach(() => { vi.useRealTimers() })

describe('L5F-258 étape montrée', () => {
  it('la plus ancienne en retard passe devant, sinon la plus proche ; les traitées sont ignorées', () => {
    const avenir = etape({ id: 2, due_at: '2027-01-02T09:00:00Z' })
    const loin = etape({ id: 3 })
    const retard = etape({ id: 4, overdue: true, due_at: '2026-12-28T18:30:00Z' })
    const faite = etape({ id: 5, statut: 'fait', overdue: true, due_at: '2026-12-01T09:00:00Z' })
    expect(etapePrincipale([loin, avenir, retard, faite]).id).toBe(4)
    expect(etapePrincipale([loin, avenir, faite]).id).toBe(2)
    expect(etapePrincipale([faite])).toBeNull()
  })
})

describe('L5F-258 retard', () => {
  it('le nombre est celui du serveur, la date et l’heure en clair', () => {
    const r = retardAction(etape({
      overdue: true, jours_ouvres_retard: 2, due_date: '2026-12-28', due_at: '2026-12-28T18:30:00Z',
    }))
    expect(r.tard).toBe('En retard de 2 jours ouvrés')
    expect(r.prevu).toBe('prévu lundi 28 décembre à 18:30')
  })

  it('un jour au singulier ; sans nombre servi, « En retard » seul ; à venir, la seule date', () => {
    expect(retardAction(etape({ overdue: true, jours_ouvres_retard: 1 })).tard).toBe('En retard de 1 jour ouvré')
    expect(retardAction(etape({ overdue: true })).tard).toBe('En retard')
    expect(retardAction(etape()).tard).toBeNull()
    expect(retardAction(null)).toBeNull()
  })
})

describe('L5F-258 propriétés tirées de la fiche', () => {
  it('la saisie en cours l’emporte ; « ne plus contacter » enregistré reste vrai', () => {
    const state = {
      server: { id: 7, nom: 'El Exemple', prenom: 'Yasmine', telephone: '0600000001', ville: 'Rabat', ne_plus_contacter: true },
      draft: { prenom: 'Yasmina', ne_plus_contacter: false },
    }
    expect(proprietesDuLead(state)).toEqual({
      leadId: 7, prenom: 'Yasmina', nom: 'El Exemple', ville: 'Rabat',
      telephone: '0600000001', whatsapp: '', nePlusContacter: true, exemple: false,
    })
  })
})
