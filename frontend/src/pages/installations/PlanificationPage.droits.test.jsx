import { describe, it, expect } from 'vitest'
import { screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import { api, preparer, carteDe, renderPage, droits, lot3, servir, sansConflit, sansPhrase } from '../../test/planificationSemaineHarness'
import userEvent from '@testing-library/user-event'
import PlanificationPage from './PlanificationPage'
import { OutilsChantierTab } from './PlanificationPage'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import { reponseContrat } from '../../test/fixtures/contractSamples'

/* « Planning » (`/planification`) — ce que chaque profil lit et peut faire. */

preparer()

describe('PlanificationPage — Planning de la semaine : droits', () => {
  it('G1 · ligne lue en partie (technicien) : jamais « Libre » ni « 0 jour »', async () => {
    const d = lot3()
    const vide = d.equipes.find((e) => e.jours.every((j) => j.cartes.length === 0))
    vide.lecture_partielle = true
    servir(d)
    renderPage('technicien', ['installation_voir'])
    await screen.findByText('Semaine du 21 décembre')
    const bande = screen.getByText(vide.nom, { selector: '.pl-equipe__nom' }).closest('.pl-bande')
    expect(bande).not.toHaveTextContent('Libre')
    expect(bande).toHaveTextContent('Non visible')
    const charge = screen.getByRole('img', { name: new RegExp(`^${vide.nom} : non visible`) })
    expect(charge).not.toHaveTextContent('0')
    // Sa propre équipe se lit en entier : « Libre » y reste vrai.
    expect(screen.getAllByText('Libre').length).toBeGreaterThan(0)
  })

  it('tour 3 (G6) · sans le droit de planifier : ni bouton ni glisser', async () => {
    servir(sansConflit())
    renderPage('technicien', ['installation_voir'])
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryByRole('button', { name: /^Changer la date/ })).toBeNull()
    expect(carteDe('Riad Fassi').closest('.pl-rang')).not.toHaveAttribute('draggable', 'true')
  })

  // Le serveur juge chaque chantier : l'équipe se LIT plus large qu'elle ne s'écrit.
  it.each([['servi faux', false], ['servi vrai', true], ['absent', undefined]])('la pose d’un chantier : `peut_modifier` %s décide de « Changer la date » et du glisser', async (_nom, peut) => {
    const d = sansConflit()
    const siennes = d.equipes.flatMap((e) => e.jours.flatMap((j) => j.cartes)).filter((c) => c.client === 'Riad Fassi')
    expect(siennes.length).toBeGreaterThan(0)
    for (const c of siennes) { if (peut === undefined) delete c.peut_modifier; else c.peut_modifier = peut }
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const offerts = peut === false ? 0 : 1
    expect(screen.queryAllByRole('button', { name: 'Changer la date : Riad Fassi' })).toHaveLength(offerts)
    expect(carteDe('Riad Fassi').closest('.pl-rang[draggable="true"]') ? 1 : 0).toBe(offerts)
    // Les autres poses de la semaine gardent leur geste.
    expect(screen.getAllByRole('button', { name: /^Changer la date/ }).length).toBeGreaterThan(offerts)
  })

  it('tour 3 (G11) · un compte qui ne voit pas tout ne lit pas « Aucun chantier sans date »', async () => {
    const d = lot3()
    d.a_placer = []
    d.equipes[1].lecture_partielle = true
    servir(d)
    renderPage('technicien', ['installation_voir'])
    expect(await screen.findByText('Aucun chantier sans date parmi ceux que vous suivez.')).toBeInTheDocument()
  })

  // ── P43-03 · rejeu des droits ──
  // Droits réels du rôle système (ADMIN_VENTES_PERMISSIONS) : aucun code des chantiers, `crm_creer`
  // suffit pourtant au serveur pour servir `peut_saisir_indisponibilite: true`.
  const VENTES = ['crm_voir', 'crm_creer', 'crm_modifier', 'ventes_voir', 'ventes_creer', 'stock_voir', 'stock_modifier', 'users_voir', 'reporting_export']
  const ECRITURES = /^(Équipe indisponible|Indisponibilité|Changer la date|Planifier|Replanifier|Régler le conflit|Valider|Retirer|Générer)/

  it('tour 7 (P45-02) · Admin Ventes : les interventions, que le serveur lui refuse, ne sont pas demandées', async () => {
    // Témoin : un compte qui planifie, lui, les demande.
    const temoin = renderPage('responsable', droits)
    await waitFor(() => expect(api.getInterventions).toHaveBeenCalled())
    temoin.unmount()
    api.getInterventions.mockClear()
    renderAvecAuth(<PlanificationPage />, { role: 'responsable', role_nom: 'Admin Ventes', permissions: VENTES })
    await screen.findByText('Semaine du 21 décembre')
    expect(await screen.findByText(/^Lecture seule avec votre compte : un responsable des chantiers règle/)).toBeInTheDocument()
    expect(api.getInterventions).not.toHaveBeenCalled()
    expect(document.body).not.toHaveTextContent('Accès réservé')
  })

  it('P43-03 · Admin Ventes : la semaine se lit, aucun geste d’écriture n’est offert', async () => {
    const { data } = reponseContrat('installations', 'chantiers_planning_semaine')
    expect(data.peut_saisir_indisponibilite).toBe(true)
    // Témoin : le Responsable, lui, a ces gestes sur la même semaine.
    const temoin = renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.getAllByRole('button', { name: ECRITURES }).length).toBeGreaterThan(2)
    expect(document.querySelector('[draggable="true"]')).not.toBeNull()
    temoin.unmount()
    renderAvecAuth(<PlanificationPage />, { role: 'responsable', role_nom: 'Admin Ventes', permissions: VENTES })
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryAllByRole('button', { name: ECRITURES })).toEqual([])
    expect(document.querySelector('[draggable="true"]')).toBeNull()
    // PLA8-F3 — pas de poignée à glisser sans le droit de placer.
    expect(document.querySelector('.pl-placer__item[data-prete="oui"]')).not.toBeNull()
    expect(document.querySelector('.pl-placer__poignee')).toBeNull()
    await userEvent.click(screen.getByText('Outils chantier'))
    await screen.findByTestId('outils-chantier')
    expect(screen.queryAllByRole('button', { name: ECRITURES })).toEqual([])
  })

  it('P43-03 · Commercial et Technicien : aucun geste d’écriture, outils compris', async () => {
    const commercial = renderAvecAuth(<PlanificationPage />, { role: 'normal', role_nom: 'Commercial', permissions: ['crm_voir', 'crm_creer', 'ventes_voir', 'ventes_creer'] })
    await userEvent.click(screen.getByText('Outils chantier'))
    await screen.findByTestId('outils-chantier')
    expect(screen.queryAllByRole('button', { name: ECRITURES })).toEqual([])
    commercial.unmount()
    renderAvecAuth(<OutilsChantierTab />, { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir', 'installation_gerer', 'intervention_gerer'] }, { routeur: false })
    await screen.findByTestId('outils-chantier')
    expect(screen.queryAllByRole('button', { name: ECRITURES })).toEqual([])
  })

  it('P43-03 · sans le droit d’affecter, la fenêtre change la date sans proposer de technicien', async () => {
    renderPage('responsable', droits.filter((x) => x !== 'technicien_assign'))
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    const choix = within(await screen.findByLabelText('Technicien')).getAllByRole('option').map((o) => o.textContent)
    expect(choix).toEqual(['Garder le technicien actuel'])
  })

  // Le corps exact d'un 403 : la phrase, le code machine, et l'enveloppe commune `error`.
  const REFUS_403 = { response: { status: 403, data: { detail: 'Seul le bureau modifie la fiche du chantier.', code: 'droit_manquant', error: { code: 'permission_denied', message: 'Seul le bureau modifie la fiche du chantier.', fields: null, request_id: 'r1' } } } }

  it.each([['detail', REFUS_403, 'Seul le bureau modifie la fiche du chantier.'], ['enveloppe seule', sansPhrase, 'Vous n’avez pas ce droit.']])('P43-03 · un 403 (%s) se dit par la phrase du serveur, jamais « [object Object] »', async (_nom, refus, phrase) => {
    api.saisirIndisponibiliteEquipe.mockRejectedValueOnce(refus)
    const absence = renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: /^Équipe indisponible/ }))
    await userEvent.selectOptions(screen.getByLabelText('Équipe'), '7')
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-23' } })
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    expect((await screen.findByRole('alert')).textContent).toBe(phrase)
    absence.unmount()
    api.planifierPose.mockRejectedValueOnce(refus)
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    fireEvent.change(await screen.findByLabelText('Date de pose'), { target: { value: '2026-12-22' } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(phrase)
    expect(document.body.textContent).not.toMatch(/\[object|droit_manquant|permission_denied/)
  })

  it('tour 6 (F3) · un technicien sans équipe lit une phrase, pas une case « Non visible » par jour', async () => {
    const d = lot3()
    d.equipes = d.equipes.map((e) => ({ ...e, lecture_partielle: true, jours: e.jours.map((j) => ({ ...j, cartes: [] })) }))
    d.conflits = []
    servir(d)
    renderPage('technicien', ['installation_voir'])
    expect(await screen.findByText(/^Votre compte n’est rattaché à aucune équipe/)).toBeInTheDocument()
    expect(screen.queryByText(/Non visible/)).toBeNull()
    expect(document.querySelectorAll('.pl-bande')).toHaveLength(0)
  })

  it('tour 6 (P45-07) · un compte en lecture seule lit qui fixe les dates et qui règle le conflit', async () => {
    servir(lot3())
    renderPage('responsable', ['installation_voir'])
    // Dit une seule fois : la seconde phrase prenait la place d'une carte (T12, F1).
    expect(await screen.findByText('Lecture seule avec votre compte : un responsable des chantiers règle ce conflit et fixe les dates.')).toBeInTheDocument()
    expect(screen.getAllByText(/^Lecture seule/)).toHaveLength(1)
    expect(screen.queryByText('Glissez une carte sur un jour libre de la grille.')).toBeNull()
    cleanup()
    servir({ ...lot3(), conflits: [] })
    renderPage('responsable', ['installation_voir'])
    expect(await screen.findByText('Lecture seule avec votre compte : un responsable des chantiers fixe les dates.')).toBeInTheDocument()
  })
})
