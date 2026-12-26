import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, fireEvent, within } from '@testing-library/react'
import { api, crm, preparer, carteDe, PROPOSE, renderPage, renderOutils, droits } from '../../test/planificationSemaineHarness'
import userEvent from '@testing-library/user-event'
import PlanificationPage from './PlanificationPage'
import { moveInterventionLocal } from './PlanificationPage.helpers'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import { OutilsChantierTab } from './PlanificationPage'
import { reponseContrat } from '../../test/fixtures/contractSamples'

/* WR10 — PlanificationPage : câble les surfaces de scheduling/logistique
   (calendrier techniciens FG68, ma tournée FG73, plan de charge / conflits /
   nivellement FG299-301, camionnettes FG303, outils chantier N43/FG79/FG71).
   SOLMVP41 — le Gantt multi-chantier (FG74) est parti avec `gestion_projet`
   (Groupe SOLMVP). On vérifie : (1) les onglets restants existent (hooks e2e
   data-testid) ; (2) la synthèse coût/marge (admin-only) n'apparaît PAS pour
   un rôle non-admin. Toute la logique réseau est mockée. */

preparer()

describe('PlanificationPage (WR10)', () => {
  it('AU5-1 — la liste des équipes refusée ne déclenche pas le bandeau global : l\'écran s\'en passe', async () => {
    api.getEquipesTerrain.mockRejectedValue({ response: { status: 403, data: { detail: 'Accès réservé aux rôles du module.' } } })
    renderPage()
    await waitFor(() => expect(api.getEquipesTerrain).toHaveBeenCalled())
    for (const [, config] of api.getEquipesTerrain.mock.calls) expect(config).toMatchObject({ suppressErrorToast: true })
  })

  it('rend tous les onglets de planification', () => {
    renderPage()
    expect(screen.getByText('Calendrier techniciens')).toBeInTheDocument()
    expect(screen.getByText('Ma tournée')).toBeInTheDocument()
    expect(screen.getByText('Plan de charge')).toBeInTheDocument()
    expect(screen.getByText('Camionnettes')).toBeInTheDocument()
    expect(screen.getByText('Outils chantier')).toBeInTheDocument()
  })

  it('outils chantier : ne montre PAS la synthèse coût/marge pour un non-admin', async () => {
    renderOutils('responsable')
    await waitFor(() => expect(api.getInstallations).toHaveBeenCalled())
    // Les outils N43 (régime) + FG79 (interventions standard) restent visibles…
    expect(screen.getByText(/Suggestion de régime/)).toBeInTheDocument()
    // …mais la synthèse coût/marge (FG71, INTERNE) est masquée.
    expect(screen.queryByText(/Synthèse coût \/ marge/)).toBeNull()
  })

  // D-CHL5-65 — même règle que le serveur (`voit_le_cout`) : Directeur ET droit au prix d'achat.
  it.each([
    ['Directeur', ['passe_outre_directeur', 'prix_achat_voir'], true],
    ['Directeur', ['passe_outre_directeur'], false],
    ['Administrateur', ['journal_activite_voir', 'prix_achat_voir'], false],
  ])('outils chantier : synthèse coût/marge, %s avec %j → %s', async (role_nom, permissions, visible) => {
    renderAvecAuth(<OutilsChantierTab />, { role: 'admin', role_nom, permissions }, { routeur: false })
    await waitFor(() => expect(api.getInstallations).toHaveBeenCalled())
    expect(screen.queryAllByText(/coût|marge|MAD|réservé/i).length > 0).toBe(visible)
  })
})

/* VX251 — dispatch au glisser-déposer : réaffecter une intervention d'un
   technicien à un autre. On teste le cœur PUR de la réaffectation
   (moveInterventionLocal) : le déplacement avant, l'aller-retour « Annuler »
   (état identique), et la robustesse quand l'intervention est introuvable. */
describe('VX251 · moveInterventionLocal (réaffectation dispatch)', () => {
  const board = () => ([
    { technicien: { id: 1, nom: 'Ali' }, interventions: [{ id: 10 }, { id: 11 }] },
    { technicien: { id: 2, nom: 'Sara' }, interventions: [{ id: 20 }] },
  ])

  it("déplace l'intervention de la colonne source vers la cible", () => {
    const next = moveInterventionLocal(board(), 10, '1', '2')
    expect(next[0].interventions.map((x) => x.id)).toEqual([11])
    expect(next[1].interventions.map((x) => x.id)).toEqual([20, 10])
  })

  it("l'aller-retour (déplacer puis annuler) restaure l'état d'origine", () => {
    const start = board()
    const moved = moveInterventionLocal(start, 10, '1', '2')
    const undone = moveInterventionLocal(moved, 10, '2', '1')
    expect(undone[0].interventions.map((x) => x.id).sort()).toEqual([10, 11])
    expect(undone[1].interventions.map((x) => x.id)).toEqual([20])
  })

  it('renvoie la liste inchangée si l’intervention est introuvable', () => {
    const start = board()
    expect(moveInterventionLocal(start, 999, '1', '2')).toBe(start)
  })
})

describe('VX251 · onglet dispatch (glisser-déposer)', () => {
  const calendrier = () => api.getCalendrierInterventions.mockResolvedValue({
    data: [
      { technicien: { id: 1, nom: 'Ali' }, interventions: [
        { id: 10, installation_reference: 'CH-010', client_nom: 'Client A', date_prevue: '2026-07-15' },
      ] },
      { technicien: { id: 2, nom: 'Sara' }, interventions: [] },
    ],
  })

  it('rend des cartes intervention déplaçables + l’invite de réaffectation', async () => {
    calendrier()
    renderPage('responsable', ['installation_voir', 'technicien_assign'])
    // Bascule sur l'onglet « Calendrier techniciens ».
    await userEvent.click(screen.getByText('Calendrier techniciens'))
    await waitFor(() => expect(api.getCalendrierInterventions).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.getByText(/Glissez une intervention vers un autre technicien/)).toBeInTheDocument())
    // La carte porte une poignée de déplacement accessible.
    expect(screen.getByLabelText(/Déplacer l'intervention CH-010/)).toBeInTheDocument()
  })

  // Le serveur juge chaque intervention : l'équipe se lit plus large qu'elle ne s'écrit.
  it.each([['jour'], ['semaine']])('`ecritures.redater` faux : la carte ne se glisse pas ; vrai et absent : oui (vue %s)', async (vue) => {
    const d = new Date()
    const jour = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const iv = (id, plus) => ({ id, installation_reference: `CH-0${id}`, client_nom: `Client ${id}`, date_prevue: jour, ...plus })
    const ouvrir = async (interventions) => {
      api.getCalendrierInterventions.mockResolvedValue({ data: [{ technicien: { id: 1, nom: 'Ali' }, interventions }] })
      const rendu = renderPage('responsable', ['installation_voir', 'technicien_assign'])
      await userEvent.click(screen.getByText('Calendrier techniciens'))
      if (vue === 'semaine') await userEvent.click(within(await screen.findByRole('group', { name: 'Vue du calendrier' })).getByText('Semaine'))
      await screen.findByText('Client 10')
      return rendu
    }
    const { unmount } = await ouvrir([iv(10, { ecritures: { redater: false } }), iv(11, { ecritures: { redater: true } }), iv(12)])
    expect(screen.getAllByLabelText(/Déplacer l'intervention/).map((b) => b.getAttribute('aria-label').slice(-6))).toEqual(['CH-011', 'CH-012'])
    expect(screen.getByText(/Glissez une intervention vers un autre technicien/)).toBeInTheDocument()
    unmount()
    await ouvrir([iv(10, { ecritures: { redater: false } })])
    expect(screen.queryByLabelText(/Déplacer l'intervention/)).toBeNull()
    expect(screen.queryByText(/Glissez une intervention|Assigner techniciens/)).toBeNull()
    expect(screen.getByText(/votre compte ne peut déplacer aucune de ces interventions/)).toBeInTheDocument()
  })

  // ADRG21 — glisser une carte change son technicien : `technicien_assign`.
  it('sans technicien_assign : cartes non glissables, lecture seule', async () => {
    calendrier()
    renderPage('normal', ['installation_voir', 'installation_gerer', 'intervention_gerer'])
    await userEvent.click(screen.getByText('Calendrier techniciens'))
    await waitFor(() => expect(screen.getByText(/Assigner techniciens/)).toBeInTheDocument())
    expect(screen.queryByText(/Glissez une intervention vers un autre technicien/)).toBeNull()
    expect(screen.queryByLabelText(/Déplacer l'intervention CH-010/)).toBeNull()
  })
})

// ADRG151 — calendrier, tournée et plan de charge : lecture du module (`installation_voir`).
describe('PlanificationPage — droit de lecture du module (ADRG151)', () => {
  it('Commercial responsable : aucun GET calendrier, tournée ni plan de charge', async () => {
    renderPage('responsable', ['crm_voir', 'crm_modifier', 'ventes_voir', 'ventes_creer'])
    // P42-03 — les vues qui répondraient 403 ne sont plus proposées.
    for (const nom of ['Ma tournée', 'Plan de charge', 'Calendrier techniciens', 'Camionnettes']) expect(screen.queryByText(nom)).toBeNull()
    expect(api.getCalendrierInterventions).not.toHaveBeenCalled()
    expect(api.getMaTournee).not.toHaveBeenCalled()
    expect(api.getPlanDeCharge).not.toHaveBeenCalled()
    expect(api.getPlanningSemaine).not.toHaveBeenCalled()
  })

  it('Admin Ventes : la semaine est lue, les vues d’interventions (403) ne sont pas proposées', async () => {
    renderAvecAuth(<PlanificationPage />, { role: 'responsable', role_nom: 'Admin Ventes', permissions: ['ventes_voir', 'crm_voir', 'users_voir'] })
    await waitFor(() => expect(api.getPlanningSemaine).toHaveBeenCalled())
    expect(screen.queryByText('Ma tournée')).toBeNull()
    expect(screen.getByText('Outils chantier')).toBeInTheDocument()
    expect(api.getMaTournee).not.toHaveBeenCalled()
    // AU5-1 — la semaine porte un conflit et son remède : ses interventions (403) ne sont pas demandées.
    await screen.findAllByText(/Équipe Hamza/)
    expect(api.getInterventions).not.toHaveBeenCalled()
  })

  it('Technicien responsable : le calendrier est chargé', async () => {
    renderPage('responsable', ['installation_voir', 'installation_gerer', 'intervention_gerer'])
    // ACHT1331 — « Planning » est la vue par défaut ; le calendrier reste à un onglet.
    await userEvent.click(screen.getByText('Calendrier techniciens'))
    await waitFor(() => expect(api.getCalendrierInterventions).toHaveBeenCalled())
  })
})

// ACHT1331 — vue « Planning » de la semaine, tout vient du contrat chantiers_planning_semaine.
describe('PlanificationPage — Planning de la semaine (ACHT1331)', () => {
  it('grille de la semaine depuis le contrat ; un seul bouton or', async () => {
    const { data } = reponseContrat('installations', 'chantiers_planning_semaine')
    renderPage('responsable', droits)
    expect(await screen.findByText('Semaine du 21 décembre')).toBeInTheDocument()
    expect(api.getPlanningSemaine).toHaveBeenCalledWith(null)
    const abr = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']
    data.jours.forEach((j, i) => {
      const entete = screen.getByText(String(Number(j.date.slice(8, 10))), { selector: '.pl-grille__jour strong' })
      expect(entete.parentElement).toHaveTextContent(abr[i])
    })
    expect(screen.getByText('Usine Atlas Plast')).toBeInTheDocument()
    expect([...document.querySelectorAll('.pl-carte__detail')].map((e) => e.textContent)).toContain('Casablanca\u00a0· Pose')
    // Carte d'un jour : la puissance se lit dans l'infobulle (la maquette écrit « Fès · pose »).
    expect(carteDe('Villa Bennani').title).toContain('6,96 kWc')
    expect(screen.getByTitle('Deux chantiers le même jour')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Régler le conflit/ })).toHaveLength(1)
    expect(document.querySelectorAll('.pl-conflit__action')).toHaveLength(1)
    expect(screen.getByText(/Décaler .* au jeudi 24 décembre avec Karim/)).toBeInTheDocument()
    expect(screen.getByText('Villa Idrissi — Mohammedia')).toBeInTheDocument()
    expect(screen.getByText('Attend le matériel : pas encore commandé')).toBeInTheDocument()
    expect(screen.queryByText(/planifiee|confirmee|materiel\b/)).toBeNull()
  })

  it('ACHT1426 · `peut_modifier` servi faux : ni « Régler le conflit » ni « Planifier »', async () => {
    const { data } = reponseContrat('installations', 'chantiers_planning_semaine')
    const fige = JSON.parse(JSON.stringify(data))
    fige.equipes.forEach((e) => e.jours.forEach((j) => j.cartes.forEach((c) => { c.peut_modifier = false })))
    fige.a_placer.forEach((p) => { p.peut_modifier = false })
    api.getPlanningSemaine.mockResolvedValue({ data: fige })
    renderPage('responsable', droits)
    expect(await screen.findByText('Semaine du 21 décembre')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Régler le conflit/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Planifier/ })).toBeNull()
    expect(document.querySelector('.pl-placer__item[draggable="true"]')).toBeNull()
    // Sans le droit, la carte prête montre la poignée de la maquette mais elle n'est pas un bouton.
    expect(document.querySelector('button.pl-placer__poignee')).toBeNull()
  })

  // Lot 2 cohérence 3 : chantier daté SANS intervention (intervention_id / jour_* à null).
  const avecCartesSansIntervention = (n) => {
    const fige = JSON.parse(JSON.stringify(reponseContrat('installations', 'chantiers_planning_semaine').data))
    const cartes = fige.equipes[0].jours[0].cartes
    for (let i = 0; i < n; i += 1) {
      cartes.push({ intervention_id: null, installation_id: 900 + i, reference: `CHT-900${i}`, client: `Sans pose ${i}`, ville: 'Rabat', type: 'pose', type_libelle: 'Pose', puissance_kwc: null, statut: 'confirmee', jour_rang: null, jour_total: null, conflit: false, peut_modifier: true })
    }
    api.getPlanningSemaine.mockResolvedValue({ data: fige })
  }

  it('lot 2 · carte sans intervention : rendue, non glissable, sans « jour N sur M », ouvre Planifier', async () => {
    avecCartesSansIntervention(1)
    renderPage('responsable', droits)
    const lien = await screen.findByText('Sans pose 0')
    const bloc = lien.closest('[data-sans-intervention]')
    expect(bloc).not.toBeNull()
    expect(bloc.querySelector('[draggable="true"]')).toBeNull()
    expect(bloc).not.toHaveAttribute('draggable')
    expect(bloc.textContent).not.toMatch(/Jour \d+ sur/)
    await userEvent.click(screen.getByRole('button', { name: 'Planifier Sans pose 0' }))
    expect(await screen.findByText('Planifier la pose · Sans pose 0')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveTextContent('l’acompte encaissé est exigé')
  })

  it('rejeu lot 2 V1 · « Planifier » vit dans la tuile de la carte, dans sa case du jour, et reste cliquable', async () => {
    avecCartesSansIntervention(1)
    renderPage('responsable', droits)
    await screen.findByText('Sans pose 0')
    const bouton = screen.getByRole('button', { name: 'Planifier Sans pose 0' })
    const bloc = bouton.closest('.pl-carte-bloc')
    expect(bloc).not.toBeNull()
    expect(bloc).toHaveAttribute('data-du', '2026-12-21')
    expect(bloc.closest('.pl-bande')).not.toBeNull()
    expect(bloc.querySelector('.pl-carte')).toHaveTextContent('Sans pose 0')
    expect(bouton).toHaveClass('pl-bouton')
    await userEvent.click(bouton)
    expect(await screen.findByText('Planifier la pose · Sans pose 0')).toBeInTheDocument()
  })

  it('lot 2 · deux cartes sans intervention : aucun avertissement de clé React', async () => {
    avecCartesSansIntervention(2)
    const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage('responsable', droits)
    expect(await screen.findByText('Sans pose 1')).toBeInTheDocument()
    expect(screen.getByText('Sans pose 0')).toBeInTheDocument()
    const cle = erreurs.mock.calls.filter((a) => String(a[0]).includes('same key') || String(a[0]).includes('unique "key"'))
    erreurs.mockRestore()
    expect(cle).toHaveLength(0)
  })

  it('ACHT1404 · « À placer » : poignée de glisser au lieu du bouton « Planifier », aide au glisser', async () => {
    renderPage('responsable', droits)
    expect(await screen.findByText('Glissez une carte sur un jour libre de la grille.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Planifier' })).toBeNull()
    const carte = screen.getByText('Villa Idrissi — Mohammedia').closest('.pl-placer__item')
    expect(carte).toHaveAttribute('draggable', 'true')
    expect(screen.getByText('Boulangerie Nour — Salé').closest('.pl-placer__item')).not.toHaveAttribute('draggable')
    await userEvent.click(screen.getByRole('button', { name: 'Planifier Villa Idrissi' }))
    expect(await screen.findByText('Planifier la pose · Villa Idrissi')).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('')
  })

  it('ACHT1404 · déposer une carte « À placer » sur un jour ouvre le dialogue à cette date', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Glissez une carte sur un jour libre de la grille.')
    const cases = document.querySelectorAll('.pl-case')
    fireEvent.dragOver(cases[2], { dataTransfer: { getData: () => '' } })
    expect(cases[2]).toHaveAttribute('data-survol', 'oui')
    fireEvent.drop(cases[2], { dataTransfer: { getData: () => '102' } })
    expect(await screen.findByText('Planifier la pose · Villa Idrissi')).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-23')
    expect(api.planifierPose).not.toHaveBeenCalled()
  })

  it('ACHT1404 · une carte non prête dit quand elle se place, depuis `manques`', async () => {
    renderPage('responsable', droits)
    expect(await screen.findByText('Se place dès que le matériel est en règle.')).toBeInTheDocument()
  })

  it('régler le conflit passe par planifier-pose et dit le refus en clair', async () => {
    api.planifierPose.mockRejectedValue({ response: { status: 409, data: { detail: "L'acompte n'est pas encaissé.", field: 'date_prevue', code: 'acompte_non_encaisse' } } })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-24')
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.planifierPose).toHaveBeenCalledWith(103, { date_pose_prevue: '2026-12-24', technicien: PROPOSE }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Date de pose : L'acompte n'est pas encaissé.")
    expect(screen.queryByText('karim.b')).toBeNull()
    // Le serveur n'exige l'acompte qu'à la PREMIÈRE date : replanifier ne le promet pas.
    expect(screen.getByRole('dialog')).not.toHaveTextContent('acompte encaissé est exigé')
  })

  it('lot 2 · régler un conflit REplanifie ; deux comptes au même prénom se distinguent', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [
      { id: 8, username: 'youssef.a', first_name: 'Youssef', poste: 'Chef d’équipe' },
      { id: 9, username: 'youssef.t', first_name: 'Youssef', poste: 'Technicien' },
      { id: PROPOSE, username: 'karim.b', first_name: 'Karim', poste: 'Technicien' },
    ] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    expect(await screen.findByRole('heading', { name: /^Replanifier la pose · / })).toBeInTheDocument()
    await screen.findByRole('option', { name: 'Karim · Technicien' })
    const options = [...screen.getByLabelText('Technicien').querySelectorAll('option')].map((o) => o.textContent)
    expect(options).toEqual(['Garder le technicien actuel', 'Youssef · Chef d’équipe', 'Youssef · Technicien', 'Karim · Technicien'])
  })

  it('rejeu 3 G · deux Youssef : prénom + nom, puis courriel ; jamais l’identifiant de connexion', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [
      { id: 8, username: 'demo_tech', first_name: 'Youssef', last_name: 'Alaoui', poste: 'Technicien' },
      { id: 9, username: 'demo_tech2', first_name: 'Youssef', last_name: 'Technicien', poste: 'Technicien' },
      { id: 10, username: 'demo_k', first_name: 'Karim', email: 'k@exemple.ma' },
      { id: 11, username: 'demo_k2', first_name: 'Karim', email: 'k2@exemple.ma' },
    ] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await screen.findByRole('option', { name: 'Youssef Alaoui · Technicien' })
    const options = [...screen.getByLabelText('Technicien').querySelectorAll('option')].map((o) => o.textContent)
    // Deux Karim, un seul nom court servi : l'écran demande le choix au lieu de garder l'ancien.
    expect(options).toEqual(['Choisir le technicien', 'Garder le technicien actuel', 'Youssef Alaoui · Technicien', 'Youssef Technicien · Technicien', 'Karim · k@exemple.ma', 'Karim · k2@exemple.ma'])
    expect(options.join(' ')).not.toMatch(/demo_/)
  })

  it('le technicien proposé est dit « à confirmer » et le client n’est pas prévenu seul', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 7, username: 'hamza.i', first_name: 'Hamza' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    expect(await screen.findByText('Technicien proposé : Karim Bennis — technicien à confirmer : choisissez-le dans la liste.')).toBeInTheDocument()
    expect(screen.getByLabelText('Technicien')).toHaveValue('')
    expect(screen.getByText(/Le client n’est pas prévenu automatiquement/)).toBeInTheDocument()
  })

  it('après la planification, le message WhatsApp est prêt ; rien ne part seul', async () => {
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: { wa_url: 'https://wa.me/212661223344?text=Bonjour' } })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    expect(screen.getByText('Technicien proposé : Karim Bennis, présélectionné — technicien à confirmer.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByText(/la pose de votre installation solaire est planifiée le jeudi 24 décembre/)).toBeInTheDocument()
    expect(api.getLienWhatsappChantier).toHaveBeenCalledWith(103, expect.stringContaining('planifiée'))
    expect(ouvrir).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(ouvrir).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/212661223344\?text=/), '_blank', 'noopener')
    ouvrir.mockRestore()
  })
})
