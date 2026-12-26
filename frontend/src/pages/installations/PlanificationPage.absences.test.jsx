import { describe, it, expect, vi } from 'vitest'
import { screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import { api, crm, preparer, appliquerFeuille, style, surLaCase, carteDe, PROPOSE, renderPage, droits, lot3, avantLot3, cartesDe, servir, lignePersonne, bandeDe, KARIM, ouvrirRemede, deuxSemaines, poseSurAbsence } from '../../test/planificationSemaineHarness'
import { toast } from '../../ui'
import userEvent from '@testing-library/user-event'

/* « Planning » (`/planification`) — les absences saisies, retirées et montrées. */

preparer()

describe('PlanificationPage — Planning de la semaine : absences', () => {
  // Un bloc par indisponibilité d'une équipe de la grille et par SUITE de jours (bloc étiré).
  const nbBlocs = (d, garde = () => true) => d.indisponibilites
    .filter((x) => garde(x) && d.equipes.some((e) => e.equipe_id != null && e.equipe_id === x.equipe_id))
    .reduce((n, x) => n + x.jours.filter((j) => !x.jours.includes(new Date(Date.parse(j) - 864e5).toISOString().slice(0, 10))).length, 0)

  it('ACHT1900 · la grille montre l’indisponibilité servie : hachures « Congé / Toute l’équipe », absence d’une personne nommée', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: lot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const blocs = [...document.querySelectorAll('.pl-indispo')]
    expect(blocs).toHaveLength(nbBlocs(lot3()))
    const conge = blocs.find((b) => b.getAttribute('data-toute') === 'oui' && b.textContent.includes('Congé'))
    expect(conge).toHaveTextContent('CongéToute l’équipe')
    // La case d'une équipe indisponible ne se dit pas « Libre ».
    expect(conge.closest('.pl-bande').querySelector(`.pl-case[data-jour="${conge.dataset.du}"] .pl-case__vide`)).toBeNull()
    const garage = blocs.filter((b) => b.getAttribute('data-toute') === 'non')
    expect(garage).toHaveLength(nbBlocs(lot3(), (x) => !x.toute_l_equipe))
    expect(garage.some((b) => b.textContent.startsWith('Véhicule au garageOmar Idrissi'))).toBe(true)
    // Mercredi 23 : la carte de Villa Bennani reste à côté de l'absence d'un poseur.
    const rangBennani = carteDe('Villa Bennani').closest('.pl-rang')
    const caseBennani = rangBennani.closest('.pl-bande').querySelector(`.pl-case[data-jour="${rangBennani.dataset.du}"]`)
    expect(surLaCase(caseBennani, '.pl-indispo')[0]).toHaveTextContent('Omar Idrissi')
  })

  it('ACHT1900 · le responsable saisit une indisponibilité (équipe, du, au, motif) ; le refus est dit avec son champ', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: lot3() })
    api.saisirIndisponibiliteEquipe.mockRejectedValueOnce({ response: { status: 400, data: { au: ['La date de fin doit être postérieure ou égale à la date de début.'] } } })
    api.saisirIndisponibiliteEquipe.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: /^Équipe indisponible/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Équipe : choisissez l’équipe indisponible.')
    expect(api.saisirIndisponibiliteEquipe).not.toHaveBeenCalled()
    await userEvent.selectOptions(screen.getByLabelText('Équipe'), '8')
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-25' } })
    expect(screen.getByLabelText('Au')).toHaveValue('2026-12-25')
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'arret')
    await userEvent.type(screen.getByLabelText('Motif'), 'véhicule au garage')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Au : La date de fin doit être postérieure ou égale à la date de début.')
    expect(api.saisirIndisponibiliteEquipe).toHaveBeenCalledWith(8, { du: '2026-12-25', au: '2026-12-25', type: 'arret', motif: 'véhicule au garage' })
    const lectures = api.getPlanningSemaine.mock.calls.length
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    await waitFor(() => expect(api.getPlanningSemaine.mock.calls.length).toBeGreaterThan(lectures))
    await waitFor(() => expect(screen.queryByText('Équipe indisponible', { selector: 'h2' })).toBeNull())
  })

  it('ACHT1900 · retirer une indisponibilité passe par une confirmation puis la route de retrait', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: lot3() })
    api.retirerIndisponibilitesEquipe.mockResolvedValue({ status: 204 })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Retirer l’indisponibilité : Congé, Équipe Youssef' }))
    expect(api.retirerIndisponibilitesEquipe).not.toHaveBeenCalled()
    expect(await screen.findByText(/Congé · Équipe Youssef, le vendredi 25 décembre\./)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(api.retirerIndisponibilitesEquipe).toHaveBeenCalledWith(8, [41, 42]))
  })

  it('ACHT1900 · sans `peut_saisir_indisponibilite` (ou clé absente) : ni saisie ni retrait, les hachures restent', async () => {
    const d = lot3()
    d.peut_saisir_indisponibilite = false
    api.getPlanningSemaine.mockResolvedValue({ data: d })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryByRole('button', { name: /^Équipe indisponible/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Retirer l’indisponibilité/ })).toBeNull()
    expect(document.querySelectorAll('.pl-indispo')).toHaveLength(nbBlocs(d))
    cleanup()
    // Serveur d'avant le lot 3 : `indisponibilites: null`, aucune hachure, aucun geste.
    api.getPlanningSemaine.mockResolvedValue({ data: avantLot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-indispo')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Équipe indisponible/ })).toBeNull()
  })

  it('clés servies · « 2 manquent », retard, raison d’une absence et « Proposé ici » sur la ligne du remède', async () => {
    const d = lot3()
    cartesDe(d, 101)[0].retard_jours = 2
    d.equipes.push({ ...d.equipes[1], equipe_id: d.conflits[0].remede.equipe_id, nom: 'Équipe Karim' })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(carteDe('Riad Fassi')).toHaveTextContent('2 manquent')
    expect(carteDe('Villa Bennani')).toHaveTextContent('En retard de 2 jours')
    expect(carteDe('Villa Bennani')).not.toHaveTextContent('manque')
    expect(screen.getByText('congé jusqu’au ven. 25')).toBeInTheDocument()
    const propose = screen.getByText('Proposé ici : Riad Fassi').closest('.pl-rang')
    expect(propose).toHaveAttribute('data-du', d.conflits[0].remede.date)
    expect(propose.closest('.pl-bande')).toHaveTextContent('Équipe Karim')
    expect(propose).toHaveTextContent('2 manquent')
    expect(propose.title).toContain('2 articles à commander avant.')
  })

  it.each([
    ['tout est arrivé', 0, null, 'Matériel arrivé'],
    ['rien ne manque mais tout n’est pas arrivé', 0, { livraison_prevue: null }, 'Matériel en route'],
    ['état inconnu', null, null, null],
  ])('la proposition dit l’état du matériel de son chantier : %s', async (_, manques, enRoute, attendu) => {
    const d = lot3()
    for (const c of cartesDe(d, d.conflits[0].remede.installation_id)) Object.assign(c, { materiel_manques: manques, materiel_en_route: enRoute })
    d.equipes.push({ ...d.equipes[1], equipe_id: d.conflits[0].remede.equipe_id, nom: 'Équipe Karim' })
    servir(d)
    renderPage('responsable', droits)
    const propose = (await screen.findByText('Proposé ici : Riad Fassi')).closest('.pl-rang')
    if (attendu) expect(propose).toHaveTextContent(attendu)
    else expect(propose).not.toHaveTextContent(/matériel|commander/i)
    expect(propose.title.endsWith(attendu ? `${attendu}.` : 'moins chargés.')).toBe(true)
  })

  it('une absence que la colonne de l’équipe dit déjà ne se redit pas sous la barre de charge', async () => {
    const d = lot3()
    Object.assign(d.indisponibilites[0], { libelle: 'véhicule au garage', du: '2026-12-21', au: '2026-12-21', jours: ['2026-12-21'], toute_l_equipe: true, equipe_id: 8 })
    Object.assign(d.charge[1], { jours_indisponibles: ['2026-12-21'], raisons_indisponibles: [{ date: '2026-12-21', libelle: 'véhicule au garage', jusquau: '2026-12-21' }] })
    d.indisponibilites = [d.indisponibilites[0]]
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(bandeDe('Équipe Youssef')).toHaveTextContent('véhicule au garage jusqu’au lun. 21')
    const charge = screen.getByRole('img', { name: /^Équipe Youssef : / })
    expect(charge.querySelector('.pl-charge__absence')).toBeNull()
    expect(charge).toHaveAccessibleName(/véhicule au garage lun\. 21/)
  })

  it('G9 · retirer le congé d’UNE personne ne dit pas que l’équipe redevient disponible', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const x = lot3().indisponibilites.find((k) => !k.toute_l_equipe)
    const bloc = [...document.querySelectorAll('.pl-indispo[data-toute="non"]')][0]
    await userEvent.click(within(bloc).getByRole('button', { name: /^Retirer/ }))
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent(`${x.personnes.join(' et ')} redevient disponible ces jours-là.`)
    expect(dialogue).not.toHaveTextContent('L’équipe redevient')
  })

  it('tour 2 (5) · l’absence d’une personne est hachurée comme celle d’une équipe, et nommée', async () => {
    servir(lot3())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const [une, equipe] = ['non', 'oui'].map((t) => document.querySelector(`.pl-indispo[data-toute="${t}"]`))
    expect(style(une).background).toMatch(/repeating-linear-gradient/)
    expect(style(une).background).toBe(style(equipe).background)
    expect(style(une).borderStyle).toBe(style(equipe).borderStyle)
  })

  it('tour 2 (7) · une personne absente l’est sur SA ligne comme sur celle de son équipe', async () => {
    const x = lot3().indisponibilites.find((k) => k.toute_l_equipe)
    const [nom] = x.personnes
    servir(lignePersonne(lot3(), nom))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    for (const n of [nom, x.equipe_nom]) {
      const c = bandeDe(n).querySelector(`.pl-case[data-jour="${x.jours[0]}"]`)
      expect(c.querySelector('.pl-case__vide'), n).toBeNull()
      expect(surLaCase(c, '.pl-indispo'), n).toHaveLength(1)
    }
    expect(bandeDe(nom)).not.toHaveTextContent('Toute l’équipe')
    expect(bandeDe(nom)).toHaveTextContent('congé jusqu’au ven. 25')
    // Retirer se fait sur la ligne de l'équipe, une seule fois ; la charge dit la même absence.
    expect(within(bandeDe(nom)).queryByRole('button', { name: /^Retirer/ })).toBeNull()
    const charge = screen.getByRole('img', { name: new RegExp(`^${nom} : `) })
    expect(charge).toHaveTextContent('congé ven. 25')
    expect(charge.querySelectorAll('[data-etat="indisponible"]')).toHaveLength(x.jours.length)
  })

  it('tour 7 (PLA7-F3) · un technicien lit « Absent » sans motif pour son équipe, rien des autres', async () => {
    const d = lot3()
    const [autre, sienne] = d.indisponibilites
    d.equipes.find((e) => e.equipe_id === autre.equipe_id).lecture_partielle = true
    servir(d)
    renderPage('technicien', ['installation_voir'])
    await screen.findByText('Semaine du 21 décembre')
    const lit = () => {
      const page = document.querySelector('.pl-planning')
      expect(page).toHaveTextContent('Absent')
      for (const x of [autre.libelle, sienne.libelle, ...autre.personnes]) expect(page).not.toHaveTextContent(new RegExp(x, 'i'))
      expect(page).toHaveTextContent(sienne.personnes[0])
    }
    lit()
    expect(bandeDe(autre.equipe_nom).querySelector('.pl-indispo')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Mois' }))
    await screen.findByTestId('planning-mois')
    lit()
  })

  it('tour 3 (G1, G2) · équipe absente : le refus du serveur est dit, jamais « Pose planifiée »', async () => {
    const raison = 'Pose refusée le 24/12/2026 : Équipe Karim indisponible : formation. Choisissez une autre date ou une autre équipe.'
    const refus = { response: { status: 409, data: { date_prevue: [raison] } } }
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    api.planifierPose.mockRejectedValueOnce(refus)
    renderPage('responsable', droits)
    await ouvrirRemede()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(`Date de pose : ${raison}`)
    expect(api.updateIntervention).not.toHaveBeenCalled()
    // Date acceptée, équipe refusée : les deux sont dits, et fermer relit la grille.
    api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 302 } } } })
    api.updateIntervention.mockRejectedValue(refus)
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(`La date du jeudi 24 décembre est enregistrée, mais pas l’équipe (Équipe Karim) : ${raison}`))
    expect(dit).not.toHaveBeenCalled()
    const lectures = api.getPlanningSemaine.mock.calls.length
    await userEvent.click(screen.getByText('Fermer', { selector: '.pl-bouton' }))
    await waitFor(() => expect(api.getPlanningSemaine.mock.calls.length).toBeGreaterThan(lectures))
  })

  it('tour 3 (G5) · saisir une absence sur un jour pris prévient avant, et le redit après', async () => {
    api.saisirIndisponibiliteEquipe.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: /^Équipe indisponible/ }))
    await userEvent.selectOptions(screen.getByLabelText('Équipe'), '7')
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-23' } })
    const phrase = 'Déjà placé ces jours-là : Villa Bennani (mer. 23). Ce chantier ne bouge pas tout seul : changez sa date.'
    expect(await screen.findByText(phrase)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-24' } })
    fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-12-24' } })
    await waitFor(() => expect(screen.queryByText(/^Déjà placé/)).toBeNull())
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-23' } })
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    expect(await screen.findByText(`Équipe Hamza indisponible. ${phrase}`)).toBeInTheDocument()
  })

  it('tour 3 (G10) · la liste dit qui est absent le jour choisi, et l’écran le dit de l’équipe visée', async () => {
    const d = lot3()
    d.indisponibilites = [{ ...d.indisponibilites[0], equipe_id: 9, equipe_nom: 'Équipe Karim', toute_l_equipe: true, libelle: 'formation', du: '2026-12-24', au: '2026-12-24', jours: ['2026-12-24'] }]
    servir(d)
    api.getEquipesTerrain.mockResolvedValue({ data: [KARIM] })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: PROPOSE, username: 'b', first_name: 'Karim' }, { id: 40, username: 'e', first_name: 'Anas', poste: 'Électricien' }] })
    renderPage('responsable', droits)
    await ouvrirRemede()
    expect(await screen.findByRole('option', { name: 'Karim · Équipe Karim · absent ce jour-là' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Anas · Électricien' })).toBeInTheDocument()
    expect(screen.getByText('Équipe Karim : formation le jeudi 24 décembre. Choisissez un autre jour ou une autre personne.')).toBeInTheDocument()
    // Le refus du serveur pour cette même absence remplace l'avis ; un autre refus le laisse.
    const avis = () => screen.queryByText(/^Équipe Karim : formation le jeudi 24 décembre/)
    api.planifierPose.mockRejectedValueOnce({ response: { status: 409, data: { date_prevue: ["L'acompte n'est pas encaissé."] } } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/acompte/)
    expect(avis()).not.toBeNull()
    api.planifierPose.mockRejectedValueOnce({ response: { status: 409, data: { date_prevue: ['Pose refusée le 24/12/2026 : Équipe Karim indisponible : formation. Choisissez une autre date ou une autre équipe.'] } } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Pose refusée le 24\/12\/2026/))
    expect(avis()).toBeNull()
    fireEvent.change(screen.getByLabelText('Date de pose'), { target: { value: '2026-12-23' } })
    expect(screen.queryByText(/^Équipe Karim : formation/)).toBeNull()
  })

  it('tour 3 (G8) · la ligne d’une personne dont l’équipe pose ce jour-là n’est pas « Libre »', async () => {
    const d = lot3()
    d.equipes.push({ equipe_id: null, technicien_id: 77, nom: 'Hamza Chef', initiale: 'H', nb_membres: null, lecture_partielle: false, jours: d.jours.map((j) => ({ ...j, cartes: [] })) })
    d.charge.push({ equipe_id: null, technicien_id: 77, nom: 'Hamza Chef', jours_occupes: 0, jours_en_double: [] })
    servir(d)
    api.getEquipesTerrain.mockResolvedValue({ data: [{ id: 7, nom: 'Équipe Hamza', chef: 77, membres: [77] }] })
    renderPage('responsable', droits)
    const jour = (x) => bandeDe('Hamza Chef').querySelector(`.pl-case[data-jour="${x}"]`)
    await screen.findByText('Semaine du 21 décembre')
    await waitFor(() => expect(jour('2026-12-23')).toHaveTextContent('Avec Équipe Hamza'))
    expect(jour('2026-12-25')).toHaveTextContent('Libre')
    expect(screen.getByRole('img', { name: /^Hamza Chef : / }).querySelector('.pl-charge__absence')).toHaveTextContent('Avec Équipe Hamza : lun. 21, mer. 23')
  })

  it('tour 3 (E7) · un poseur absent sur deux : dit dans la charge, sans hachurer l’équipe', async () => {
    const d = lot3()
    d.indisponibilites = [{ ...d.indisponibilites[0], toute_l_equipe: false, personnes: ['Hamza Ouazzani'], libelle: 'congé', jours: ['2026-12-25'] }]
    d.charge[1].jours_indisponibles = []
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const charge = screen.getByRole('img', { name: /^Équipe Youssef : / })
    expect(charge.querySelector('.pl-charge__absence')).toHaveTextContent('Hamza Ouazzani : congé ven. 25')
    expect(charge.querySelector('[data-etat="indisponible"]')).toBeNull()
  })

  it('tour 4 (M4) · une pose qui tombe sur une absence est un conflit : grille, panneau, charge et mois', async () => {
    servir(poseSurAbsence())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const jour = (x) => bandeDe('Équipe Hamza').querySelector(`.pl-case[data-jour="${x}"]`)
    expect(jour('2026-12-23')).toHaveAttribute('data-conflit', 'oui')
    expect(jour('2026-12-24')).not.toHaveAttribute('data-conflit')
    expect(surLaCase(jour('2026-12-23'), '.pl-case__alerte')[0]).toHaveTextContent('Équipe indisponible ce jour')
    expect(carteDe('Villa Bennani')).toHaveAttribute('data-conflit', 'oui')
    const panneau = document.querySelector('.pl-conflit')
    expect(panneau).toHaveTextContent('Un conflit mercredi 23')
    expect(panneau).toHaveTextContent('L’Équipe Hamza n’est pas disponible mercredi 23')
    expect(panneau).toHaveTextContent('Relecture T4 formation : la pose de Villa Bennani tombe ce jour-là. Changez sa date ou son équipe.')
    const charge = screen.getByRole('img', { name: /^Équipe Hamza : / })
    expect(charge.querySelectorAll('[data-etat="absence"]')).toHaveLength(1)
    expect(charge).toHaveTextContent('Mercredi : posé pendant l’absence')
    await userEvent.click(within(panneau).getByRole('button', { name: 'Régler le conflit de mercredi' }))
    expect(await screen.findByText('Replanifier la pose · Villa Bennani')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    expect(mois.querySelector('[data-jour="2026-12-23"][data-conflit="oui"]')).toHaveTextContent('Équipe Hamza indisponible')
  })

  it('tour 3 (E6) · une absence de trois jours se dit une fois dans la charge, du premier au dernier jour', async () => {
    const d = lot3()
    const jours = ['2026-12-22', '2026-12-23', '2026-12-24']
    d.indisponibilites = [{ ...d.indisponibilites[0], libelle: 'véhicule au garage', du: jours[0], au: jours[2], jours }]
    d.charge[1].jours_indisponibles = jours
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const charge = screen.getByRole('img', { name: /^Équipe Youssef : / })
    expect(charge.querySelector('.pl-charge__ligne')).toHaveTextContent(/^Équipe Youssef0jour$/)
    expect(charge.querySelector('.pl-charge__absence')).toHaveTextContent(/^Véhicule au garage mar\. 22 au jeu\. 24$/)
  })

  it('tour 3 (E8) · la vue Mois montre les absences hachurées, nommées, et la proposition', async () => {
    const d = lot3()
    const suivante = deuxSemaines(d)
    const vide = { ...suivante, indisponibilites: [], conflits: [] }
    api.getPlanningSemaine.mockImplementation((l) => Promise.resolve({ data: l === null || l === '2026-12-21' ? d : { ...vide, debut: l, equipes: [] } }))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    const jour = (x) => mois.querySelector(`[data-jour="${x}"]`)
    expect(mois.querySelectorAll('.pl-mois__absence')).toHaveLength(d.indisponibilites.flatMap((x) => x.jours).length)
    expect(jour('2026-12-25').querySelector('.pl-mois__absence')).toHaveTextContent(/^Congé · Équipe Youssef$/)
    expect(jour('2026-12-22').querySelector('.pl-mois__absence')).toHaveTextContent(/^Véhicule au garage · Omar Idrissi$/)
    expect(jour('2026-12-29')).toHaveTextContent('Proposé ici : Riad Fassi')
    appliquerFeuille()
    expect(style(jour('2026-12-25').querySelector('.pl-mois__absence')).background).toMatch(/repeating-linear-gradient/)
  })
})
