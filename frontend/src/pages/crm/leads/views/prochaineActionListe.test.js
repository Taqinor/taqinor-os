// Nouveau fichier car : la règle de la colonne « Prochaine action » est pure et
// se prouve sans monter le tableau.
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { CONTACTED_STAGE, NEW_STAGE, SIGNED_STAGE } from '../../../../features/crm/stages'
import { comparerProchaineAction, prochaineActionListe } from './prochaineActionListe'

const lead = (champs) => ({ id: 1, stage: CONTACTED_STAGE, ...champs })

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-28T11:00:00Z')) })
afterEach(() => { vi.useRealTimers() })

describe('prochaineActionListe (L5F-170)', () => {
  it('retard : le nombre servi, jamais un nombre recompté depuis la date', () => {
    expect(prochaineActionListe(lead({ touche_en_retard: true, jours_ouvres_retard: 7, relance_date: '2026-12-01' })))
      .toEqual({ etat: 'retard', date: 'En retard', action: 'Rappeler', jours: 7 })
    expect(prochaineActionListe(lead({ touche_en_retard: true, relance_date: '2026-12-01' })).jours).toBeNull()
  })

  it("aujourd'hui, avec l'heure du Maroc ; une date passée non dite en retard s'y range sans heure", () => {
    expect(prochaineActionListe(lead({ prochaine_touche_at: '2026-12-28T14:00:00Z' })).date)
      .toBe("Aujourd'hui à 14:00")
    expect(prochaineActionListe(lead({ prochaine_touche_at: '2026-12-26T14:00:00Z' })))
      .toMatchObject({ etat: 'jour', date: "Aujourd'hui" })
  })

  it('demain, une date en clair, rien de prévu', () => {
    expect(prochaineActionListe(lead({ relance_date: '2026-12-29' })).date).toBe('Demain')
    expect(prochaineActionListe(lead({ relance_date: '2027-01-04' })).date).toBe('Lun. 4 janv.')
    expect(prochaineActionListe(lead({}))).toEqual({ etat: 'rien', date: 'Rien de prévu', action: null, jours: null })
  })

  it("l'action suit l'étape ; le résumé de l'activité l'emporte quand l'échéance est la sienne", () => {
    expect(prochaineActionListe(lead({ stage: NEW_STAGE, relance_date: '2026-12-28' })).action).toBe('Premier appel')
    expect(prochaineActionListe(lead({ stage: SIGNED_STAGE, relance_date: '2026-12-28' })).action).toBeNull()
    expect(prochaineActionListe(lead({ next_activity: { due_date: '2026-12-29', summary: 'Visite technique' } })).action)
      .toBe('Visite technique')
  })

  it('tri : retard, puis aujourd\'hui, puis plus tard, puis rien de prévu en dernier', () => {
    const tous = [
      lead({ id: 'rien' }), lead({ id: 'plus', relance_date: '2027-01-04' }),
      lead({ id: 'jour', relance_date: '2026-12-28' }), lead({ id: 'retard', touche_en_retard: true }),
    ]
    expect([...tous].sort(comparerProchaineAction).map((l) => l.id)).toEqual(['retard', 'jour', 'rien', 'plus'])
  })
})
