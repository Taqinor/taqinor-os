import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor, fireEvent } from '@testing-library/react'
import { api, crm, preparer, carteDe, PROPOSE, renderPage, droits, lot3, servir, bandeDe, KARIM, ouvrirRemede, sansConflit, poseSurAbsence, kasbah } from '../../test/planificationSemaineHarness'
import { toast } from '../../ui'
import { direArret } from './PlanningSemaine.helpers'
import userEvent from '@testing-library/user-event'

/* « Planning » (`/planification`) — fixer, déplacer et remettre une pose ; le choix du technicien. */

preparer()

describe('PlanificationPage — Planning de la semaine : report', () => {
  it('G4 · serveur sans `technicien_id` : « Karim Bennis » se retrouve parmi deux Karim', async () => {
    const d = lot3()
    delete d.conflits[0].remede.technicien_id
    servir(d)
    crm.getAssignableUsers.mockResolvedValue({ data: [
      { id: 30, username: 'a', first_name: 'Karim', last_name: 'Chef', nom: 'Karim Chef' },
      { id: 31, username: 'b', first_name: 'Karim', last_name: 'Bennis', nom: 'Karim Bennis' },
    ] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue('31'))
  })

  it('G4 · `technicien_id` servi : c’est ce compte, même quand le nom ne se retrouve pas', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 22, username: 'a', first_name: 'Karim', last_name: 'Bennis' }, { id: PROPOSE, username: 'b', first_name: 'K.', last_name: 'B.' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
  })

  it('G11 · la liste des techniciens dit le poste de chacun', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 31, username: 'b', first_name: 'Karim', last_name: 'Bennis', nom: 'Karim Bennis', poste: 'Poseur' }, { id: 5, username: 'd', first_name: 'Sara', last_name: '', nom: 'Sara', poste: 'Directrice' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    expect(await screen.findByRole('option', { name: 'Karim · Poseur' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Voir aussi 1 compte du bureau' }))
    expect(screen.getByRole('option', { name: 'Sara · Directrice' })).toBeInTheDocument()
  })

  it('G7 · calendrier techniciens : le client en tête de la carte, la référence sur sa ligne', async () => {
    api.getCalendrierInterventions.mockResolvedValue({ data: [{ technicien: { id: 1, nom: 'Ali' }, interventions: [
      { id: 10, installation_reference: 'CHT-202612-0105', client_nom: 'Client A', date_prevue: '2026-07-15' }] }] })
    renderPage('responsable', droits)
    await userEvent.click(screen.getByText('Calendrier techniciens'))
    const [client, reference, quand] = (await screen.findByTestId('iv-libelle-10')).children
    // Tour 2 (8) : la date sous le nom ; à sa droite, elle ne lui laissait qu'une lettre.
    expect(quand).toHaveTextContent(/2026/)
    expect(client).toHaveTextContent(/^Client A$/)
    expect(reference).toHaveTextContent(/^CHT-202612-0105$/)
  })

  it('tour 2 (8) · une pose déplacée se remet où elle était : jour et technicien d’avant, présélectionnés', async () => {
    const avant = { date_prevue: '2099-01-05', technicien: 41, technicien_nom: 'Youssef Amrani' }
    api.getIntervention.mockResolvedValue({ data: avant })
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: PROPOSE, username: 'k', first_name: 'Karim' }, { id: 41, username: 'y', first_name: 'Youssef' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    const bouton = await screen.findByRole('button', { name: 'Remettre au lun. 5' })
    expect(bouton.closest('[role="status"]')).toHaveTextContent('Riad Fassi : pose déplacée du lun. 5 au jeu. 24 décembre.')
    await userEvent.click(bouton)
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue('41'))
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2099-01-05')
    // Rien n'est écrit avant la confirmation.
    expect(api.planifierPose).toHaveBeenCalledTimes(1)
    api.getIntervention.mockResolvedValue({ data: { ...avant, technicien: PROPOSE } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.planifierPose).toHaveBeenLastCalledWith(103, { date_pose_prevue: '2099-01-05', technicien: 41 }))
  })

  it('tour 2 (8) · jour d’avant déjà passé : aucun bouton « Remettre » que le serveur refuserait', async () => {
    api.getIntervention.mockResolvedValue({ data: { date_prevue: '2020-01-06', technicien: null, technicien_nom: null } })
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByText(/L’ancien jour est passé\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remettre/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Changer la date' })).toBeInTheDocument()
  })

  it('tour 3 · techniciens : le terrain seul (poste ou membre d’équipe), le bureau à un geste, personne de retiré', async () => {
    api.getEquipesTerrain.mockResolvedValue({ data: [KARIM] })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 5, username: 'd', first_name: 'Sara', poste: 'Directrice' }, { id: 6, username: 'a', first_name: 'Admin' }, { id: PROPOSE, username: 'b', first_name: 'Karim' }, { id: 40, username: 'e', first_name: 'Anas', poste: 'Électricien' }] })
    renderPage('responsable', droits)
    await ouvrirRemede()
    const options = () => [...screen.getByLabelText('Technicien').querySelectorAll('option')].map((o) => o.textContent)
    await waitFor(() => expect(options()).toEqual(['Garder le technicien actuel', 'Karim · Équipe Karim', 'Anas · Électricien']))
    await userEvent.click(screen.getByRole('button', { name: 'Voir aussi 2 comptes du bureau' }))
    expect(options()).toEqual(['Garder le technicien actuel', 'Karim · Équipe Karim', 'Anas · Électricien', 'Sara · Directrice', 'Admin'])
  })

  it('F-10 · « Garder le technicien actuel » dit de qui il s’agit, dès que la journée le sert', async () => {
    api.getInterventions.mockResolvedValue({ data: [{ id: 501, type_intervention: 'pose', statut: 'a_preparer', date_prevue: '2099-01-05', technicien: 41, technicien_nom: 'Anas Idrissi' }] })
    renderPage('responsable', droits)
    await ouvrirRemede()
    await waitFor(() => expect(screen.getByRole('option', { name: 'Garder Anas Idrissi (technicien actuel)' })).toBeInTheDocument())
  })

  it('tour 3 (G3) · la pose est rangée sur l’équipe annoncée, et « Remettre » rend l’ancienne', async () => {
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    api.getEquipesTerrain.mockResolvedValue({ data: [KARIM] })
    api.getIntervention.mockResolvedValue({ data: { date_prevue: '2099-01-05', technicien: PROPOSE, technicien_nom: 'Karim', equipe_ref: 7 } })
    api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 302 } } } })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await ouvrirRemede()
    expect(screen.getByText('Équipe : Équipe Karim. La pose s’affichera sur sa ligne.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Remettre au lun. 5' }))
    // L'avis du coin de l'écran couvrait la charge (tour 7) : le bandeau de la grille le dit seul.
    expect(document.querySelector('.pl-placee')).toHaveTextContent('au jeu. 24 décembre.')
    expect(dit).not.toHaveBeenCalled()
    expect(api.updateIntervention).toHaveBeenCalledWith(302, { equipe_ref: 9 }, { suppressErrorToast: true })
    api.getIntervention.mockResolvedValue({ data: { date_prevue: '2026-12-24', technicien: PROPOSE, technicien_nom: 'Karim', equipe_ref: 9 } })
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.updateIntervention).toHaveBeenLastCalledWith(302, { equipe_ref: 7 }, { suppressErrorToast: true }))
  })

  it('tour 3 (G6) · une pose sans conflit se redate par un bouton ou en la glissant', async () => {
    api.getEquipesTerrain.mockResolvedValue({ data: [{ id: 8, nom: 'Équipe Youssef', chef: 41, membres: [41] }] })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 41, username: 'y', first_name: 'Youssef' }] })
    servir(sansConflit())
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-21')
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    const rang = carteDe('Riad Fassi').closest('.pl-rang')
    const porte = {}
    const dataTransfer = { setData: (k, v) => { porte[k] = v }, getData: (k) => porte[k] ?? '' }
    // Même ligne : seul le jour change.
    fireEvent.dragStart(rang, { dataTransfer })
    fireEvent.drop(bandeDe('Équipe Hamza').querySelector('.pl-case[data-jour="2026-12-24"]'), { dataTransfer })
    expect(await screen.findByText('Replanifier la pose · Riad Fassi')).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-24')
    expect(screen.queryByText(/^Équipe : /)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    // Autre ligne : l'équipe de la ligne est annoncée, son chef présélectionné, rien n'est écrit seul.
    fireEvent.dragStart(rang, { dataTransfer })
    fireEvent.drop(bandeDe('Équipe Youssef').querySelector('.pl-case[data-jour="2026-12-22"]'), { dataTransfer })
    expect(await screen.findByText(/^Équipe : Équipe Youssef\./)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue('41'))
    expect(api.planifierPose).not.toHaveBeenCalled()
  })

  it('tour 4 (M2) · redater sur un jour déjà pris prévient avant l’envoi, sans l’empêcher', async () => {
    api.getEquipesTerrain.mockResolvedValue({ data: [KARIM] })
    servir(sansConflit())
    renderPage('responsable', droits)
    // Équipe Hamza porte Villa Bennani le mercredi 23 ; Riad Fassi reste sur sa ligne.
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    const phrase = /^Équipe Hamza est déjà sur Villa Bennani le mercredi 23 décembre\. Deux chantiers le même jour font un conflit/
    expect(screen.queryByText(/est déjà sur/)).toBeNull()
    fireEvent.change(screen.getByLabelText('Date de pose'), { target: { value: '2026-12-23' } })
    expect(await screen.findByText(phrase)).toHaveClass('pl-avis')
    expect(screen.getByRole('button', { name: 'Replanifier la pose' })).toBeEnabled()
    // Confiée à Karim, libre ce jour-là : plus d'avis.
    await userEvent.selectOptions(screen.getByLabelText('Technicien'), String(PROPOSE))
    expect(screen.queryByText(phrase)).toBeNull()
  })

  // Villa Bennani posée sur deux jours, mercredi 23 (303) et jeudi 24 (304).
  const deuxJours = () => {
    const d = poseSurAbsence()
    d.indisponibilites = []
    d.charge[0].jours_indisponibles = []
    const c = { ...d.equipes[0].jours[2].cartes[0], jour_rang: 1, jour_total: 2 }
    d.equipes[0].jours[2].cartes = [c]
    d.equipes[0].jours[3].cartes = [{ ...c, intervention_id: 304, jour_rang: 2 }]
    servir(d)
    const pose = { type_intervention: 'pose', type_intervention_display: 'Pose', statut: 'a_preparer', technicien: 41, technicien_nom: 'Youssef', equipe_ref: 7 }
    api.getInterventions.mockResolvedValue({ data: [{ ...pose, id: 304, date_prevue: '2026-12-24' }, { ...pose, id: 303, date_prevue: '2026-12-23' }] })
    api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 303 } } } })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    return c.installation_id
  }

  it('tour 4 (M5) · une pose de plusieurs jours se redate en entier, par le bouton ou en la glissant', async () => {
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    const chantier = deuxJours()
    renderPage('responsable', droits)
    const bouton = await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' })
    const rang = bouton.closest('.pl-rang')
    expect(rang).toHaveAttribute('draggable', 'true')
    await userEvent.click(bouton)
    const champ = await screen.findByLabelText('Premier jour de la pose')
    expect(champ).toHaveValue('2026-12-23')
    // Samedi puis lundi : le dimanche n'est pas travaillé.
    fireEvent.change(champ, { target: { value: '2026-12-26' } })
    expect(screen.getByText('Pose de 2 jours, déplacée en entier : samedi 26 décembre, lundi 28 décembre.')).toBeInTheDocument()
    expect(api.planifierPose).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(document.querySelector('.pl-placee')).toHaveTextContent('La pose finit le lundi 28 décembre.'))
    expect(document.querySelector('.pl-placee')).toHaveTextContent('Villa Bennani : pose déplacée du mer. 23 au sam. 26 décembre.')
    expect(dit).not.toHaveBeenCalled()
    expect(api.planifierPose).toHaveBeenCalledWith(chantier, { date_pose_prevue: '2026-12-26', date_pose_fin_prevue: '2026-12-28' })
    expect(api.updateIntervention.mock.calls).toEqual([[304, { date_prevue: '2026-12-28' }, { suppressErrorToast: true }]])
  })

  it('un jour refusé au milieu de trois : les jours changés et les jours restés sont nommés, puis redits une fois la fenêtre fermée', async () => {
    deuxJours()
    const lus = (await api.getInterventions()).data
    api.getInterventions.mockResolvedValue({ data: [...lus, { ...lus[0], id: 305, date_prevue: '2026-12-25' }] })
    api.updateIntervention.mockImplementation((id) => (id === 304
      ? Promise.reject({ response: { status: 409, data: { detail: 'Karim est en congé ce jour-là' } } }) : Promise.resolve({ data: {} })))
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    fireEvent.change(await screen.findByLabelText('Premier jour de la pose'), { target: { value: '2026-12-28' } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    const suite = 'mais le jour du mardi 29 décembre n’a pas suivi : Karim est en congé ce jour-là. Jours changés : lundi 28 décembre. Jours restés comme avant : jeudi 24 décembre, vendredi 25 décembre.'
    expect(await screen.findByRole('alert')).toHaveTextContent(suite)
    await userEvent.click(screen.getAllByRole('button', { name: 'Fermer' }).find((b) => b.classList.contains('pl-bouton')))
    await waitFor(() => expect(document.querySelector('.pl-placee')).toHaveTextContent(suite))
    expect(document.querySelector('.pl-placee')).not.toHaveTextContent('La pose finit le')
  })

  it('équipe refusée dès le premier jour : les autres jours, jamais envoyés, sont dits restés', () => {
    const poses = [{ id: 1, date_prevue: '2026-12-23' }, { id: 2, date_prevue: '2026-12-24' }]
    const base = { poses, jours: ['2026-12-28', '2026-12-29'], raison: 'équipe absente.' }
    const premier = direArret({ ...base, equipe: 'Équipe Hamza' })
    expect(premier.texte).toBe('La date du lundi 28 décembre est enregistrée, mais pas l’équipe (Équipe Hamza) : équipe absente. Jours changés : lundi 28 décembre. Jours restés comme avant : jeudi 24 décembre.')
    // Second essai, à une autre date : le jour resté est lu là où le premier essai l'a laissé.
    const second = direArret({ poses, jours: ['2026-12-30', '2026-12-31'], refuse: '2026-12-31', raison: 'non.', ici: { 2: '2026-12-29' } })
    expect(second.texte).toContain('Jours restés comme avant : mardi 29 décembre.')
    // Tous les jours ont suivi, seule la réception a été refusée : aucun jour n'est dit resté.
    expect(direArret({ ...base, jalon: { type: 'controle', date: '2026-12-25' } }).texte).not.toContain('Jours restés')
  })

  it('F-10 · « Garder » nomme le technicien qui tient déjà la pose ; deux techniciens : aucun nom avancé', async () => {
    deuxJours()
    const { unmount } = renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    expect(await screen.findByRole('option', { name: 'Garder Youssef (technicien actuel)' })).toBeInTheDocument()
    unmount()
    const [jeudi, mercredi] = (await api.getInterventions()).data
    api.getInterventions.mockResolvedValue({ data: [{ ...jeudi, technicien: PROPOSE, technicien_nom: 'Karim' }, mercredi] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    await screen.findByLabelText('Premier jour de la pose')
    expect(screen.getByRole('option', { name: 'Garder le technicien actuel' })).toBeInTheDocument()
  })

  it('tour 4 (M5) · un jour refusé en route : ce qui a bougé et ce qui n’a pas suivi sont dits', async () => {
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    deuxJours()
    api.updateIntervention.mockRejectedValueOnce({ response: { status: 409, data: { date_prevue: ['Pose refusée le 28/12/2026.'] } } })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    fireEvent.change(await screen.findByLabelText('Premier jour de la pose'), { target: { value: '2026-12-26' } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La pose est déplacée en partie : elle commence le samedi 26 décembre, mais le jour du lundi 28 décembre n’a pas suivi : Pose refusée le 28/12/2026.')
    expect(dit).not.toHaveBeenCalled()
  })

  it('tour 4 (M5) · jours de la pose illisibles : rien n’est écrit, jamais une moitié', async () => {
    deuxJours()
    api.getInterventions.mockRejectedValue(new Error('coupée'))
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Replanifier la pose' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('rien n’a été déplacé')
    expect(api.planifierPose).not.toHaveBeenCalled()
  })

  it('tour 5 · « Remettre » rend à chaque journée sa date d’avant, même si elles se sont croisées', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T10:00:00') })
    try {
      crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 41, username: 'y', first_name: 'Youssef' }] })
      deuxJours()
      renderPage('responsable', droits)
      await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
      fireEvent.change(await screen.findByLabelText('Premier jour de la pose'), { target: { value: '2026-12-28' } })
      await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
      const remettre = await screen.findByRole('button', { name: 'Remettre au mer. 23' })
      // La base les rend croisées : la journée 304 est passée devant la 303.
      const pose = { type_intervention: 'pose', statut: 'a_preparer', technicien: 41, equipe_ref: 7 }
      api.getInterventions.mockResolvedValue({ data: [{ ...pose, id: 303, date_prevue: '2026-12-29' }, { ...pose, id: 304, date_prevue: '2026-12-28' }] })
      api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 304 } } } })
      api.updateIntervention.mockClear()
      await userEvent.click(remettre)
      expect(await screen.findByText('Pose de 2 jours, déplacée en entier : mercredi 23 décembre, jeudi 24 décembre.')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
      await waitFor(() => expect(api.updateIntervention.mock.calls.map(([id, x]) => [id, x.date_prevue])).toEqual([[303, '2026-12-23'], [304, '2026-12-24']]))
    } finally { vi.useRealTimers() }
  })

  it('tour 5 (F3) · redéposer une pose au même jour n’écrit rien et ne s’annonce pas', async () => {
    deuxJours()
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    await screen.findByLabelText('Premier jour de la pose')
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Date de pose : cette pose est déjà du mercredi 23 décembre au jeudi 24 décembre, rien n’a été changé.')
    expect(api.planifierPose).not.toHaveBeenCalled()
    expect(document.querySelector('.pl-placee')).toBeNull()
  })

  it('tour 5 · la même personne n’est pas renvoyée : le responsable du chantier ne change pas', async () => {
    api.getEquipesTerrain.mockResolvedValue({ data: [{ id: 7, nom: 'Équipe Hamza', chef: 41, membres: [41] }] })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 41, username: 'y', first_name: 'Youssef' }] })
    deuxJours()
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien').querySelector('option[value="41"]')).not.toBeNull())
    await userEvent.selectOptions(screen.getByLabelText('Technicien'), '41')
    fireEvent.change(await screen.findByLabelText('Premier jour de la pose'), { target: { value: '2026-12-29' } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.updateIntervention).toHaveBeenCalled())
    expect(api.planifierPose.mock.calls[0][1]).not.toHaveProperty('technicien')
    expect(api.updateIntervention.mock.calls[0][1]).not.toHaveProperty('technicien')
  })

  it('tour 7 (forme) · la carte est à sa nouvelle date dès l’écriture, avant que le serveur resserve la semaine', async () => {
    const d = sansConflit()
    servir(d)
    let resservir
    api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 302 } } } })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    fireEvent.change(await screen.findByLabelText('Date de pose'), { target: { value: '2026-12-26' } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Replanifier la pose' })).toBeEnabled())
    api.getPlanningSemaine.mockReturnValue(new Promise((r) => { resservir = r }))
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(carteDe('Riad Fassi').closest('.pl-rang')).toHaveAttribute('data-du', '2026-12-26'))
    expect(screen.getByText('Mise à jour de la semaine…')).toHaveAttribute('role', 'status')
    // Rien ne se redate deux fois sur une grille pas encore relue.
    expect(screen.queryByRole('button', { name: 'Changer la date : Riad Fassi' })).toBeNull()
    d.equipes[0].jours[4].cartes = d.equipes[0].jours[0].cartes
    d.equipes[0].jours[0].cartes = []
    resservir({ data: d })
    // La relecture fait foi, même quand elle dit autre chose.
    await waitFor(() => expect(carteDe('Riad Fassi').closest('.pl-rang')).toHaveAttribute('data-du', '2026-12-25'))
    expect(screen.queryByText('Mise à jour de la semaine…')).toBeNull()
  })

  it('tour 5 (J1) · chantier en retard, pose commencée : le jour restant se reporte, par le bouton ou en le glissant', async () => {
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    kasbah(['terminee', 'validee', 'a_preparer'])
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Hôtel Al Kasbah' }))
    const champ = await screen.findByLabelText('Reprise de la pose')
    expect(champ).toHaveValue('2026-12-26')
    fireEvent.change(champ, { target: { value: '2026-12-29' } })
    expect(screen.getByText('Déjà commencé, ne bouge pas : dimanche 20 décembre, lundi 21 décembre. Le jour restant se déplace : mardi 29 décembre.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(document.querySelector('.pl-placee')).toHaveTextContent('au mar. 29 décembre.'))
    expect(dit).not.toHaveBeenCalled()
    expect(api.planifierPose).toHaveBeenCalledWith(72, { date_pose_prevue: '2026-12-29' })
    expect(api.updateIntervention).not.toHaveBeenCalled()
    // Glissée sur un autre jour : même fenêtre, le jour déposé est proposé.
    api.planifierPose.mockClear()
    const rang = carteDe('Hôtel Al Kasbah').closest('.pl-rang')
    const boite = { data: {}, setData(k, v) { this.data[k] = v }, getData(k) { return this.data[k] } }
    fireEvent.dragStart(rang, { dataTransfer: boite })
    fireEvent.drop(rang.closest('.pl-bande').querySelector('.pl-case[data-jour="2026-12-25"]'), { dataTransfer: boite })
    expect(await screen.findByLabelText('Reprise de la pose')).toHaveValue('2026-12-25')
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.planifierPose).toHaveBeenCalledWith(72, { date_pose_prevue: '2026-12-25' }))
  })

  it('tour 5 (J1) · ce qui bloque pour de bon est dit, jamais « réessayez »', async () => {
    kasbah(['terminee', 'validee', 'sur_site'])
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Hôtel Al Kasbah' }))
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Tous les jours de cette pose sont déjà commencés ou faits (dimanche 20 décembre, lundi 21 décembre, samedi 26 décembre) : il ne reste aucun jour à déplacer.')
    expect(alerte).not.toHaveTextContent(/réessayez/)
    expect(screen.getByRole('button', { name: 'Replanifier la pose' })).toBeDisabled()
  })

  it('tour 5 (J1) · journées passées jamais marquées commencées : elles bougent aussi, et l’écran le dit', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T10:00:00') })
    try {
      kasbah(['a_preparer', 'prete', 'a_preparer'])
      renderPage('responsable', droits)
      await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Hôtel Al Kasbah' }))
      fireEvent.change(await screen.findByLabelText('Premier jour de la pose'), { target: { value: '2026-12-28' } })
      fireEvent.change(screen.getByLabelText('Premier jour de la pose'), { target: { value: '2026-12-21' } })
      expect(screen.getByText('Le lundi 21 décembre est passé : choisissez aujourd’hui ou un jour à venir.')).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('Premier jour de la pose'), { target: { value: '2026-12-28' } })
      expect(screen.getByText(/^Dimanche 20 décembre, lundi 21 décembre : jours passés, jamais marqués commencés, donc déplacés aussi\./)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
      await waitFor(() => expect(api.updateIntervention).toHaveBeenCalled())
      expect(api.planifierPose.mock.calls[0][1].date_pose_prevue).toBe('2026-12-28')
    } finally { vi.useRealTimers() }
  })
})
