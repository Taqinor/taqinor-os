import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import QuestionSerie from '../ui/QuestionSerie'
import { reinitialiserGestes, useEtatGestes, annulerToast } from './gestes'
import { demanderSerie, oublierQuestionSerie, serieADemander } from './serie'

const api = vi.hoisted(() => ({ modifierRecurrence: vi.fn(), annulerGeste: vi.fn() }))
vi.mock('../../../api/tachesApi', async (importOriginal) => ({ ...(await importOriginal()), ...api }))

/* PT-18 — « celle-ci seulement » / « toutes les suivantes ». 04/01/2027 = lundi. */
const regle = (champs) => ({
  id: 9, frequence: 'hebdo', intervalle: 1, jours_semaine: '1000000', jour_du_mois: null, rang_dans_mois: null, mode: 'calendrier',
  date_debut: '2027-01-04', actif: true, libelle: 'chaque lundi', ...champs,
})
const tache = (jour, champs = {}) => ({ id: 20, titre: 'Rapport', occurrence_du: '2027-01-11', jour_prevu: jour, recurrence: regle(champs) })
const LUNDI = '2027-01-11'

describe('PT-18 — quand la question se pose', () => {
  it.each([
    ['hebdo, un autre jour', tache('2027-01-12'), true],
    ['hebdo, le même jour une semaine plus tard', tache('2027-01-18'), false],
    ['hebdo sans jour écrit : celui du départ', tache('2027-01-18', { jours_semaine: '0000000' }), false],
    ['une semaine sur deux, décalée d\'une semaine', tache('2027-01-18', { intervalle: 2 }), true],
    ['lundi et mardi', tache('2027-01-12', { jours_semaine: '1100000' }), false],
    ['hebdo après fait, un autre jour', tache('2027-01-12', { mode: 'apres_fait' }), true],
    ['chaque jour', tache('2027-01-12', { frequence: 'quotidien' }), false],
    ['tous les 3 jours', tache('2027-01-12', { frequence: 'quotidien', intervalle: 3 }), true],
    ['tous les 3 jours après fait', tache('2027-01-12', { frequence: 'quotidien', intervalle: 3, mode: 'apres_fait' }), false],
    ['jours travaillés', tache('2027-01-12', { frequence: 'jours_ouvres' }), false],
    ['le 11 du mois, un autre quantième', tache('2027-01-13', { frequence: 'mensuel', jour_du_mois: 11 }), true],
    ['le 11 du mois, un mois plus tard', tache('2027-02-11', { frequence: 'mensuel', jour_du_mois: 11 }), false],
    ['le deuxième lundi, un mois plus tard', tache('2027-02-08', { frequence: 'mensuel', rang_dans_mois: 2 }), false],
    ['le deuxième lundi, le mardi', tache('2027-01-12', { frequence: 'mensuel', rang_dans_mois: 2 }), true],
    ['chaque année', tache('2027-01-12', { frequence: 'annuel' }), true],
    ['série arrêtée', tache('2027-01-12', { actif: false }), false],
    ['remise à son jour de série', tache(LUNDI), false],
    ['sans répétition', { ...tache('2027-01-12'), recurrence: null }, false],
    ['sans jour', tache(null), false],
  ])('%s', (_cas, t, attendu) => { expect(serieADemander(t, { jour_prevu: '2027-01-10' })).toEqual(attendu ? { jour: true, heure: false } : null) })

  it.each([
    ['heure changée', '11:00', '09:00', null, true],
    ['heure posée sur une série sans heure', '11:00', null, null, true],
    ['heure retirée', null, '09:00', null, true],
    ['heure gardée', '09:00', '09:00', null, false],
    ['remise à l\'heure de la série', '09:00', '11:00', '09:00', false],
    ['encore une autre heure', '12:00', '11:00', '09:00', true],
  ])('%s', (_cas, apres, avant, heureSerie, attendu) => {
    const t = { ...tache(LUNDI, { heure_serie: heureSerie }), heure_debut: apres }
    expect(serieADemander(t, { jour_prevu: LUNDI, heure_debut: avant })).toEqual(attendu ? { jour: false, heure: true } : null)
  })
})

describe('PT-18 — la réponse', () => {
  const Toast = () => <p data-testid="toast">{useEtatGestes().toast?.message ?? ''}</p>
  const defaire = vi.fn()
  const apres = vi.fn()
  const poser = () => {
    render(<div className="tch"><QuestionSerie /><Toast /></div>)
    act(() => { expect(demanderSerie({ tache: tache('2027-01-12'), avant: { jour_prevu: LUNDI }, toast: { message: 'Prévue mar. 12', onAnnuler: defaire }, apres })).toBe(true) })
  }
  beforeEach(() => {
    api.modifierRecurrence.mockResolvedValue({ data: { geste_id: 77, tache: { ...tache('2027-01-12'), recurrence: regle({ libelle: 'chaque mardi' }) } } })
    api.annulerGeste.mockResolvedValue({ data: {} })
  })
  afterEach(() => { vi.clearAllMocks(); act(() => { oublierQuestionSerie(); reinitialiserGestes() }) })

  it('« Celle-ci seulement » : rien ne part, le toast du déplacement revient', async () => {
    poser()
    expect(screen.getByText(/« Rapport » se répète chaque lundi/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Celle-ci seulement' }))
    expect(api.modifierRecurrence).not.toHaveBeenCalled()
    expect(screen.getByTestId('toast')).toHaveTextContent('Prévue mar. 12')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('fermer la feuille (Échap) vaut « celle-ci seulement »', async () => {
    poser()
    await userEvent.keyboard('{Escape}')
    expect(api.modifierRecurrence).not.toHaveBeenCalled()
    expect(await screen.findByText('Prévue mar. 12')).toBeInTheDocument()
  })

  it('« Toutes les suivantes » : la règle suit ; « Annuler » défait la règle puis le jour', async () => {
    poser()
    await userEvent.click(screen.getByRole('button', { name: 'Toutes les suivantes' }))
    expect(api.modifierRecurrence).toHaveBeenCalledWith(9, { suivre_l_ouverte: true })
    expect(await screen.findByText('Toutes les suivantes aussi : chaque mardi')).toBeInTheDocument()
    expect(apres).toHaveBeenCalledTimes(1)
    await act(async () => { await annulerToast() })
    expect(api.annulerGeste).toHaveBeenCalledWith(77)
    expect(defaire).toHaveBeenCalledTimes(1)
  })

  const poserHeure = (champs = {}) => {
    render(<div className="tch"><QuestionSerie /><Toast /></div>)
    const t = { ...tache(LUNDI, champs), heure_debut: '11:00' }
    act(() => { demanderSerie({ tache: t, avant: { jour_prevu: LUNDI, heure_debut: '09:00' }, toast: { message: 'Placée à 11:00', onAnnuler: defaire }, apres }) })
  }

  it('heure : « Celle-ci seulement » écrit l\'heure que gardent les suivantes, « Annuler » la défait avant l\'heure', async () => {
    poserHeure()
    expect(screen.getByText('« Rapport » se répète chaque lundi. Celle-ci passe à 11 h.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Celle-ci seulement' }))
    expect(api.modifierRecurrence).toHaveBeenCalledWith(9, { heure_serie: '09:00' })
    expect(await screen.findByText('Placée à 11:00')).toBeInTheDocument()
    await act(async () => { await annulerToast() })
    expect(api.annulerGeste).toHaveBeenCalledWith(77)
    expect(defaire).toHaveBeenCalledTimes(1)
  })

  it('heure : une réponse qui ne part pas se dit, et « Réessayer » repose la question', async () => {
    api.modifierRecurrence.mockRejectedValueOnce(new Error('Network Error'))
    poserHeure()
    await userEvent.click(screen.getByRole('button', { name: 'Celle-ci seulement' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => { await annulerToast() })
    await userEvent.click(screen.getByRole('button', { name: 'Celle-ci seulement' }))
    expect(api.modifierRecurrence.mock.calls).toEqual([[9, { heure_serie: '09:00' }], [9, { heure_serie: '09:00' }]])
    expect(await screen.findByText('Placée à 11:00')).toBeInTheDocument()
  })

  it('déconnexion : « Réessayer » et la question partent ensemble, rien ne reste au compte suivant', async () => {
    api.modifierRecurrence.mockRejectedValueOnce(new Error('Network Error'))
    poserHeure()
    await userEvent.click(screen.getByRole('button', { name: 'Celle-ci seulement' }))
    expect(screen.getByTestId('toast')).not.toBeEmptyDOMElement()
    act(() => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
    expect(screen.getByTestId('toast')).toBeEmptyDOMElement()
  })

  it('heure : « Toutes les suivantes » ne part que si la série gardait une autre heure', async () => {
    poserHeure()
    await userEvent.click(screen.getByRole('button', { name: 'Toutes les suivantes' }))
    expect(api.modifierRecurrence).not.toHaveBeenCalled()
    expect(await screen.findByText('Toutes les suivantes aussi : chaque lundi à 11 h')).toBeInTheDocument()
    act(() => { demanderSerie({ tache: { ...tache(LUNDI, { heure_serie: '08:00' }), heure_debut: '11:00' }, avant: { jour_prevu: LUNDI, heure_debut: '09:00' }, toast: { message: '' } }) })
    await userEvent.click(screen.getByRole('button', { name: 'Toutes les suivantes' }))
    expect(api.modifierRecurrence).toHaveBeenCalledWith(9, { heure_serie: null })
  })
})
