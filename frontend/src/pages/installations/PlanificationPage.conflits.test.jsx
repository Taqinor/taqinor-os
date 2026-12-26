import { describe, it, expect } from 'vitest'
import { screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import { api, crm, preparer, appliquerFeuille, style, surLaCase, carteDe, renderPage, droits, lot3, avantLot3, cartesDe, poseLongue, servir, surDeuxLignes, bandeDe, ouvrirRemede, deuxSemaines, sansConflit, sansPhrase } from '../../test/planificationSemaineHarness'
import userEvent from '@testing-library/user-event'
import { proposesDe } from './PlanningSemaine.helpers'

/* « Planning » (`/planification`) — les conflits, leur remède et « Proposé ici ». */

preparer()

describe('PlanificationPage — Planning de la semaine : conflits', () => {
  it('ACHT1527 · charge lue sur `premier_jour` / `dernier_jour`, conflit nommé par une personne, légende servie', async () => {
    const d = lot3()
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const lignes = [...document.querySelectorAll('.pl-charge__ligne')].map((l) => l.textContent.replaceAll('\u00a0', ' '))
    expect(lignes).toHaveLength(d.charge.length)
    // Lundi et mercredi, mardi libre : les deux jours, pas la plage (G10 de la relecture du 24/12).
    expect(lignes).toContain('Équipe Hamza2jours · lun. 21, mer. 23')
    expect(lignes).toContain('Équipe Youssef0jour · congé ven. 25')
    const barre = document.querySelectorAll('.pl-charge__barre')[lignes.indexOf('Équipe Youssef0jour · congé ven. 25')]
    expect([...barre.children].map((b) => b.getAttribute('data-etat'))).toEqual(['libre', 'libre', 'libre', 'libre', 'indisponible', 'libre'])
    expect(screen.getByText(/avec Karim Bennis \(Équipe Karim\) : libre ce jour-là, parmi les moins chargés\./)).toBeInTheDocument()
    expect(d.legende.length).toBeGreaterThan(0)
    expect([...document.querySelectorAll('.pl-legende > span')].map((e) => e.textContent)).toEqual(d.legende.map((l) => l.libelle))
    expect([...document.querySelectorAll('.pl-legende__forme')].map((e) => e.getAttribute('data-forme'))).toEqual(d.legende.map((l) => l.cle))
    // Chaque forme servie est réellement dessinée : une règle propre à SA forme s'applique
    // à l'élément rendu (jsdom ne calcule pas un contour écrit avec un jeton).
    const regles = [...appliquerFeuille().cssRules].filter((r) => r.selectorText?.includes('data-forme'))
    for (const e of document.querySelectorAll('.pl-legende__forme')) {
      expect(regles.some((r) => e.matches(r.selectorText)), e.dataset.forme).toBe(true)
    }
  })
  const avecReponse = (installation, confirmation) => {
    const d = lot3()
    for (const c of cartesDe(d, installation)) c.confirmation_client = confirmation
    return d
  }

  it('ACHT1902 · la carte de pose suit `confirmation_client` : à confirmer, autre date proposée, confirmée', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(carteDe('Villa Bennani')).toHaveAttribute('data-attente', 'oui')
    expect(carteDe('Villa Bennani')).toHaveTextContent('Client à confirmer')
    expect(carteDe('Usine Atlas Plast')).not.toHaveAttribute('data-attente')
    cleanup()
    api.getPlanningSemaine.mockResolvedValue({ data: avecReponse(101, { etat: 'autre_date_proposee', date: '2026-12-23', date_proposee: '2026-12-28' }) })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(carteDe('Villa Bennani')).toHaveTextContent('Le client propose le lun. 28 décembre')
    for (const reponse of [{ etat: 'confirmee', date: '2026-12-23', date_proposee: null }, null]) {
      cleanup()
      api.getPlanningSemaine.mockResolvedValue({ data: avecReponse(101, reponse) })
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(carteDe('Villa Bennani')).not.toHaveAttribute('data-attente')
    }
  })

  it('rejeu lot 2 R3 · la case du conflit porte ses deux cartes et l’alerte, jamais « Libre »', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const cases = [...document.querySelectorAll('.pl-case')]
    const conflit = cases.filter((c) => c.getAttribute('data-conflit') === 'oui')
    expect(conflit).toHaveLength(1)
    expect(surLaCase(conflit[0], '.pl-carte')).toHaveLength(2)
    expect(surLaCase(conflit[0], '.pl-case__alerte').map((e) => e.textContent)).toEqual(['Deux chantiers le même jour'])
    // Une case qui porte une carte (ou une indisponibilité) ne dit jamais l'état vide ; une case vide le dit une fois.
    for (const c of cases) {
      const vide = c.querySelectorAll('.pl-case__vide').length
      expect(vide).toBe(surLaCase(c, '.pl-carte, .pl-indispo').length ? 0 : 1)
    }
  })

  it('ACHT1404 écart 6 · charge chiffrée comme la maquette (« jours · lun. 21 au … »), plus « N interventions » ; conflit dit en phrase', async () => {
    // Sans `premier_jour` / `dernier_jour` servis, la plage se lit sur les cartes de la grille.
    const data = avantLot3()
    api.getPlanningSemaine.mockResolvedValue({ data })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const ligne = document.querySelector('.pl-charge__ligne')
    // Le contrat : Équipe Hamza occupée lundi 21 et mercredi 23 (deux jours qui ne se suivent pas).
    expect(ligne).toHaveTextContent('Équipe Hamza2jours · lun. 21, mer. 23')
    expect(document.querySelector('.pl-charge')).not.toHaveTextContent(/intervention/)
    expect(document.querySelector('.pl-charge__double')).toHaveTextContent(/^Lundi en double$/)
    expect(screen.getByRole('img', { name: 'Équipe Hamza : 2 jours, lundi 21, mercredi 23, lundi en double' })).toBeInTheDocument()
    expect(screen.getByText('L’Équipe Hamza a deux chantiers le même jour')).toBeInTheDocument()
    cleanup()
    // Des jours qui se suivent s'écrivent en plage, comme « lun. 21 au jeu. 24 » de la maquette.
    const suite = JSON.parse(JSON.stringify(data))
    suite.equipes[0].jours[1].cartes = [{ ...suite.equipes[0].jours[2].cartes[0], intervention_id: 399 }]
    suite.charge[0].jours_occupes = 3
    api.getPlanningSemaine.mockResolvedValue({ data: suite })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-charge__ligne')).toHaveTextContent('Équipe Hamza3jours · lun. 21 au mer. 23')
  })

  it('G2 · une personne sur deux chantiers le même jour, à cheval sur deux lignes, est signalée partout', async () => {
    servir(surDeuxLignes())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const jeudi = [...document.querySelectorAll('.pl-case[data-jour="2026-12-24"][data-conflit="oui"]')]
    expect(jeudi).toHaveLength(2)
    // Dans la ligne de son équipe, l'alerte la NOMME ; dans la sienne, son nom est déjà en tête.
    expect(jeudi.flatMap((c) => surLaCase(c, '.pl-case__alerte').map((e) => e.textContent))).toEqual(['Hamza Chef : deux chantiers', 'Deux chantiers le même jour'])
    // Chaque cadre nomme les deux chantiers, même quand l'autre est sur l'autre ligne.
    const noms = [...document.querySelectorAll('.pl-pile[data-conflit="oui"]')].map((p) => [...p.querySelectorAll('.pl-cadre__nom, .pl-carte__client')].map((e) => e.textContent).sort())
    expect(noms.filter((n) => n.includes('Omar Test'))).toEqual([['Omar Test', 'Usine Test'], ['Omar Test', 'Usine Test']])
    expect(screen.getByText('Aussi : Hamza Chef a deux chantiers jeudi 24.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^Hamza Chef : 1 jour.*jeudi en double$/ })).toBeInTheDocument()
    // Le conflit de l'équipe garde sa carte et son remède.
    expect(screen.getByRole('button', { name: 'Régler le conflit de lundi' })).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    expect(mois.querySelector('[data-jour="2026-12-24"]')).toHaveTextContent('Hamza Chef : deux chantiers')
  })

  // Delta 9 (D4) — « Ouvrir le planning » d'un conflit ouvrait la semaine courante et le remède d'un autre.
  it('D4 · venu d’un conflit : sa semaine est demandée, son jour amené sous les yeux, son conflit en tête', async () => {
    const vues = []
    Element.prototype.scrollIntoView = function vue(o) { vues.push([this, o]) }
    try {
      servir(surDeuxLignes())
      renderPage('responsable', droits, '/planification?jour=2026-12-24&chantier=105')
      await screen.findByText('Semaine du 21 décembre')
      expect(api.getPlanningSemaine.mock.calls.map(([l]) => l)).toEqual(['2026-12-21'])
      expect(vues.map(([el, o]) => [el.dataset.jour, el.dataset.conflit, o])).toEqual([['2026-12-24', 'oui', { block: 'center', inline: 'center' }]])
      const panneau = screen.getByRole('region', { name: 'Conflit à régler' })
      expect(panneau).toHaveTextContent('2 conflits, dont celui de jeudi 24')
      expect(within(panneau).getByText('Hamza Chef a deux chantiers le même jour')).toBeInTheDocument()
      expect(within(panneau).getByText(/^Aussi : .*lundi 21\.$/)).toBeInTheDocument()
      // Quitter la semaine n'y ramène pas.
      await userEvent.click(screen.getByRole('button', { name: 'Semaine suivante' }))
      await waitFor(() => expect(api.getPlanningSemaine).toHaveBeenLastCalledWith('2026-12-28'))
      expect(vues).toHaveLength(1)
    } finally { delete Element.prototype.scrollIntoView }
  })

  it.each([['/planification'], ['/planification?jour=2026-02-31'], ['/planification?jour=demain']])('D4 · %s : la semaine courante, comme avant', async (adresse) => {
    renderPage('responsable', droits, adresse)
    await screen.findByText('Semaine du 21 décembre')
    expect(api.getPlanningSemaine.mock.calls[0][0]).toBeNull()
    expect(screen.getByRole('button', { name: 'Régler le conflit de lundi' })).toBeInTheDocument()
  })

  it('G2 · seul un conflit de personne : la carte de conflit la nomme, à une ou à plusieurs', async () => {
    const d = surDeuxLignes()
    d.conflits = [{ ...d.conflits.at(-1), personnes: ['Hamza Chef', 'Omar Idrissi'], equipe_nom: 'Hamza Chef, Omar Idrissi' }]
    servir(d)
    renderPage('responsable', droits)
    expect(await screen.findByText('Hamza Chef et Omar Idrissi ont deux chantiers le même jour')).toBeInTheDocument()
    expect(screen.queryByText(/^Aussi/)).toBeNull()
  })

  it('G4 · proposé introuvable : le choix est demandé, « garder l’actuel » n’est jamais envoyé en silence', async () => {
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 7, username: 'h', first_name: 'Hamza' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await screen.findByRole('option', { name: 'Choisir le technicien' })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Technicien : Karim Bennis n’a pas pu être présélectionné')
    expect(api.planifierPose).not.toHaveBeenCalled()
    await userEvent.selectOptions(screen.getByLabelText('Technicien'), 'garder')
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.planifierPose).toHaveBeenCalledWith(103, { date_pose_prevue: '2026-12-24' }))
  })

  it('tour 2 (4) · le cadre du conflit tient ses cartes et l’alerte, sans attendre la hauteur des autres jours', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const pile = document.querySelector('.pl-pile[data-conflit="oui"]')
    expect(pile.querySelectorAll('.pl-carte')).toHaveLength(2)
    expect(pile.lastElementChild).toHaveTextContent(/^Deux chantiers le même jour$/)
    expect(document.querySelector('.pl-cadre-haut')).toBeNull()
    appliquerFeuille()
    expect(style(pile).alignSelf).toBe('start')
    expect(style(pile).borderTopWidth).toBe('2px')
    // La case, haute comme la bande, ne porte plus le cadre.
    expect(style(document.querySelector('.pl-case[data-conflit="oui"]')).outlineStyle).not.toBe('solid')
  })

  // D2 — le serveur dit au technicien le conflit de sa fiche ; l'autre chantier, qu'il ne lit pas, n'est pas servi.
  it.each([
    ['équipe', {}, 'L’Équipe Hamza est aussi sur un autre chantier le même jour', 'Aussi sur un autre chantier'],
    ['personne', { genre: 'personne', equipe_id: null, equipe_nom: 'Omar Idrissi', personnes: ['Omar Idrissi'] },
      'Omar Idrissi est aussi sur un autre chantier le même jour', 'Omar Idrissi est aussi sur un autre chantier'],
  ])('D2 · conflit dont une seule carte est servie (%s) : dit sans « un chantiers », sans remède inventé', async (_genre, qui, titre, alerte) => {
    const d = lot3()
    const eq = d.equipes[0]
    const carte = eq.jours[2].cartes[0]
    for (const j of eq.jours) j.cartes = j.cartes.map((c) => ({ ...c, conflit: c === carte }))
    d.conflits = [{ ...d.conflits[0], ...qui, date: d.jours[2].date, cartes: [carte.intervention_id], remede: null }]
    servir(d)
    renderPage('technicien', ['installation_voir'])
    expect(await screen.findByText(titre)).toBeInTheDocument()
    expect(screen.getByText('L’autre chantier n’est pas parmi ceux que vous suivez.')).toBeInTheDocument()
    expect(screen.getByText('Un conflit mercredi 23')).toBeInTheDocument()
    expect([...document.querySelectorAll('.pl-case__alerte')].map((e) => e.textContent)).toContain(alerte)
    expect(document.body).not.toHaveTextContent(/un chantiers|1 chantiers|Aucun créneau libre/i)
  })

  it('conflit un jour d’une pose de plusieurs jours : une seule carte étirée, et dessous le cadre rouge nomme les deux chantiers', async () => {
    const d = poseLongue()
    const eq = d.equipes.find((e) => e.jours.some((j) => j.cartes.some((c) => c.installation_id === 101)))
    const longue = eq.jours[3].cartes.find((c) => c.installation_id === 101)
    const autre = { ...longue, intervention_id: 950, installation_id: 950, client: 'Usine Test', jour_rang: 1, jour_total: 1 }
    eq.jours[3].cartes.push(autre)
    d.conflits.push({ ...d.conflits[0], date: '2026-12-24', equipe_id: eq.equipe_id, equipe_nom: eq.nom, cartes: [longue.intervention_id, 950], remede: null })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const pile = carteDe('Usine Test').closest('.pl-pile')
    expect(pile).toHaveAttribute('data-conflit', 'oui')
    // Le cadre nomme les deux chantiers en entier, puis dit le conflit.
    expect([...pile.querySelectorAll('.pl-cadre__nom, .pl-carte__client')].map((x) => x.textContent)).toEqual(['Villa Bennani', 'Usine Test'])
    expect(pile.lastElementChild).toHaveTextContent('Deux chantiers le même jour')
    // La pose de trois jours reste UNE carte, sur son propre rang de la bande : elle ne couvre pas le cadre.
    const bandes = [...document.querySelectorAll('.pl-rang[data-du]')].filter((x) => x.querySelector('.pl-carte__client')?.textContent.includes('Villa Bennani'))
    expect(bandes.map((x) => [x.dataset.du, x.dataset.au])).toEqual([['2026-12-23', '2026-12-25']])
    expect(pile.contains(bandes[0])).toBe(false)
    expect(Number(pile.style.gridRow.split(' / ')[0])).toBeGreaterThan(Number(bandes[0].style.gridRow))
  })

  it('tour 2 (6) · « Proposé ici » se voit même pour une personne sans ligne, et se dit hors de la semaine', async () => {
    const d = lot3()
    Object.assign(d.conflits[0].remede, { equipe_id: null, equipe_nom: null })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const bande = bandeDe('Karim Bennis')
    expect(bande).toHaveTextContent('Proposé ici : Riad Fassi')
    // Le serveur n'a rien servi d'autre sur cette personne : ses jours ne se disent pas « Libre ».
    expect(bande).not.toHaveTextContent('Libre')
    cleanup()
    const plusTard = lot3()
    Object.assign(plusTard.conflits[0].remede, { date: '2026-12-29', equipe_id: plusTard.equipes[1].equipe_id })
    servir(plusTard)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(within(bandeDe(plusTard.equipes[1].nom)).getByRole('button', { name: 'Riad Fassi proposé ici le mar. 29 décembre' })).toHaveTextContent(/^mar. 29$/)
    expect(document.querySelector('.pl-equipe__ailleurs')).toHaveTextContent(/^Proposé/)
    expect(document.querySelector('.pl-propose')).toBeNull()
  })

  it('à placer · sous un conflit, plus de deux cartes se serrent pour se voir ensemble ; l’équipe se lit en entier dans la charge', async () => {
    const d = lot3()
    while (d.a_placer.length < 5) d.a_placer.push({ ...d.a_placer[1], installation_id: 700 + d.a_placer.length, client: `Client ${d.a_placer.length}` })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const carte = document.querySelector('.pl-placer__item')
    expect(style(carte).paddingTop).toBe('3px')
    expect(style(carte).marginBottom).toBe('4px')
    expect(style(document.querySelector('.pl-charge__ligne > span')).textOverflow).not.toBe('ellipsis')
  })

  it('tour 3 (E5) · la proposition de la semaine suivante est annoncée, y mène, et y a sa case pointillée à valider', async () => {
    const d = lot3()
    deuxSemaines(d)
    renderPage('responsable', droits)
    const renvoi = await screen.findByRole('button', { name: 'Riad Fassi proposé ici le mar. 29 décembre' })
    expect(renvoi.closest('.pl-bande')).toHaveTextContent(d.equipes[1].nom)
    await userEvent.click(renvoi)
    await screen.findByText('Semaine du 28 décembre')
    const bande = bandeDe(d.equipes[1].nom)
    const boite = bande.querySelector('.pl-propose')
    expect(boite).toHaveTextContent('Proposé ici : Riad Fassi')
    expect(boite).toHaveAttribute('data-du', '2026-12-29')
    appliquerFeuille()
    expect(style(boite).borderTopStyle).toBe('dashed')
    await userEvent.click(within(boite).getByRole('button', { name: 'Valider la proposition : Riad Fassi' }))
    expect(await screen.findByText('Replanifier la pose · Riad Fassi')).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-29')
  })

  it('tour 8 · « Valider » : tant que la liste se charge, la personne proposée est nommée et rien ne s’envoie ; ensuite elle est présélectionnée', async () => {
    let servirComptes
    crm.getAssignableUsers.mockReturnValue(new Promise((ok) => { servirComptes = ok }))
    const { remede } = lot3().conflits[0]
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: /^Régler le conflit de/ }))
    const choix = await screen.findByLabelText('Technicien')
    expect(choix).toBeDisabled()
    expect(choix.selectedOptions[0]).toHaveTextContent('la liste se charge…')
    expect(screen.getByRole('button', { name: 'Replanifier la pose' })).toBeDisabled()
    servirComptes({ data: [{ id: remede.technicien_id, username: 'karim.b', first_name: 'Karim' }] })
    await waitFor(() => expect(choix).toHaveValue(String(remede.technicien_id)))
    expect(choix).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Replanifier la pose' })).toBeEnabled()
  })

  it('tour 3 (G4) · deux conflits, un même créneau : une seule proposition, le second attend', async () => {
    const d = lot3()
    const c = d.equipes[0].jours[2].cartes[0]
    d.equipes[0].jours[2].cartes.push({ ...c, intervention_id: 888, installation_id: 188, client: 'Omar Test' })
    d.conflits.push({ ...d.conflits[0], date: '2026-12-23', cartes: [c.intervention_id, 888], remede: { ...d.conflits[0].remede, installation_id: 188 } })
    d.equipes.push({ ...d.equipes[1], equipe_id: d.conflits[0].remede.equipe_id, nom: 'Équipe Karim' })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect([...document.querySelectorAll('.pl-propose__titre')].map((e) => e.textContent)).toEqual(['Proposé ici : Riad Fassi'])
    expect(document.querySelector('.pl-conflit')).toHaveTextContent('mercredi 23. Son créneau sera cherché une fois le premier conflit réglé.')
  })

  it('FID6-1 · une semaine quittée ne prend pas le créneau : le panneau et la grille proposent le même chantier', async () => {
    const d = lot3()
    const suivante = deuxSemaines(d)
    const carte = { ...d.equipes[0].jours[0].cartes[0], intervention_id: 911, installation_id: 191, client: 'Omar Test' }
    suivante.equipes[0].jours[0].cartes = [carte, { ...carte, intervention_id: 912, installation_id: 192, client: 'Usine Test' }]
    suivante.conflits = [{ ...d.conflits[0], date: '2026-12-28', cartes: [911, 912], remede: { ...d.conflits[0].remede, installation_id: 191 } }]
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Riad Fassi proposé ici le mar. 29 décembre' }))
    await screen.findByText('Semaine du 28 décembre')
    await waitFor(() => expect(document.querySelector('.pl-conflit')).toHaveTextContent('Décaler Omar Test au mardi 29 décembre'))
    expect([...document.querySelectorAll('.pl-propose__titre')].map((e) => e.textContent)).toEqual(['Proposé ici : Omar Test'])
  })

  it('proposesDe · deux poses ne se proposent jamais le même jour sur la même ligne, jours suivants compris', () => {
    const pose = (installation_id, equipe_id, jours, suite = {}) => ({ installation_id, equipe_id, date: jours[0], jours, ...suite })
    const garde = proposesDe([pose(1, 7, ['2026-12-28', '2026-12-29']), pose(2, 7, ['2026-12-29']), pose(3, 8, ['2026-12-29']), pose(4, 7, ['2026-12-30'], { empeche: 'x' }), pose(5, 7, ['2026-12-30'])])
    expect(garde.map((x) => x.installation_id)).toEqual([1, 3, 5])
  })

  it('FID6-4 · la grille contient ses éléments hors flux : rien n’allonge la page sous la légende', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    expect(style(document.querySelector('.pl-grille')).position).toBe('relative')
    expect(style(document.querySelector('.pl-placer')).position).toBe('relative')
    expect(document.querySelector('.pl-rang--alerte .sr-only')).toBeNull()
  })

  it('ACHT1527 · l’entrée « conflit » de la légende servie montre un cadre plein et le signe ⚠', async () => {
    const d = lot3()
    const libelle = 'Cadre rouge et ⚠ : équipe ou personne prise deux fois le même jour'
    d.legende = [...d.legende.filter((l) => l.cle !== 'conflit'), { cle: 'conflit', libelle }]
    servir(d)
    renderPage('responsable', droits)
    const entree = (await screen.findByText(libelle)).closest('.pl-legende > span')
    appliquerFeuille()
    const cadre = entree.querySelector('[data-forme="conflit"]')
    expect([style(cadre).borderTopStyle, style(cadre).borderTopWidth]).toEqual(['solid', '2px'])
    expect(entree.querySelector('.pl-legende__alerte svg')).not.toBeNull()
    expect(document.querySelectorAll('.pl-legende__alerte')).toHaveLength(1)
  })

  it('« Proposé ici » s’étend sur les jours de la pose, et la charge les compte une fois validés', async () => {
    const d = lot3()
    Object.assign(d.conflits[0].remede, { date: '2026-12-24', equipe_id: 7, equipe_nom: 'Équipe Hamza' })
    servir(d)
    const jourDePose = (id, date) => ({ id, type_intervention: 'pose', statut: 'a_preparer', date_prevue: date })
    api.getInterventions.mockResolvedValue({ data: [jourDePose(302, '2026-12-21'), jourDePose(390, '2026-12-22')] })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    await waitFor(() => expect(document.querySelector('.pl-propose')).toHaveAttribute('data-au', '2026-12-25'))
    const propose = document.querySelector('.pl-propose')
    expect(propose).toHaveAttribute('data-du', '2026-12-24')
    expect(propose.style.gridColumn).toBe('5 / 7')
    const hamza = screen.getByRole('img', { name: /^Équipe Hamza : / })
    expect(hamza.querySelector('.pl-charge__ligne')).toHaveTextContent(/^Équipe Hamza2jours · 4 avec Riad Fassi$/)
    expect(hamza).toHaveAccessibleName(/lun\. 21|lundi 21/)
    expect(hamza).toHaveAccessibleName(/4 avec Riad Fassi/)
    expect([...hamza.querySelectorAll('.pl-charge__barre > span')].map((x) => x.dataset.etat).slice(3, 5)).toEqual(['propose', 'propose'])
  })

  it('tour 4 (M6) · un remède posé après le raccordement déjà fixé le dit, au panneau et dans la fenêtre', async () => {
    const d = lot3()
    const c = d.equipes[0].jours[0].cartes.find((x) => x.intervention_id === 302)
    d.equipes[0].jours[1].cartes.push({ ...c, intervention_id: 390, type: 'raccordement', type_libelle: 'Raccordement', conflit: false })
    servir(d)
    api.getInterventions.mockResolvedValue({ data: [{ id: 390, type_intervention: 'raccordement', type_intervention_display: 'Raccordement', statut: 'a_preparer', date_prevue: '2026-12-22' }] })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-conflit')).toHaveTextContent('Déplace aussi son raccordement du mar. 22.')
    // Une seule phrase continue : un paragraphe de plus repoussait la dernière carte d'« À placer ».
    expect(document.querySelectorAll('.pl-conflit__action ~ .pl-conflit__texte, .pl-conflit__texte + .pl-conflit__texte')).toHaveLength(0)
    await ouvrirRemede()
    expect(await screen.findByText(/^Raccordement prévu le mardi 22 décembre, avant la fin de cette pose/)).toHaveClass('pl-avis')
    fireEvent.change(screen.getByLabelText('Date de pose'), { target: { value: '2026-12-22' } })
    expect(screen.queryByText(/^Raccordement prévu/)).toBeNull()
  })

  it('tour 4 (F7) · deux chantiers « ne bougent pas tout seuls »', async () => {
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: /^Équipe indisponible/ }))
    await userEvent.selectOptions(screen.getByLabelText('Équipe'), '7')
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-21' } })
    expect(await screen.findByText(/Ces chantiers ne bougent pas tout seuls : changez leur date\./)).toBeInTheDocument()
  })

  it('tour 5 (M1) · après un enregistrement, « Proposé ici » reste sur la semaine affichée, recalculé', async () => {
    api.saisirIndisponibiliteEquipe.mockResolvedValue({ data: {} })
    const d = lot3()
    const suivante = deuxSemaines(d)
    suivante.peut_saisir_indisponibilite = true
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Riad Fassi proposé ici le mar. 29 décembre' }))
    await screen.findByText('Proposé ici : Riad Fassi')
    // Le serveur recalcule : la proposition passe au mercredi 30.
    d.conflits[0].remede.date = '2026-12-30'
    await userEvent.click(screen.getByRole('button', { name: /^Équipe indisponible/ }))
    fireEvent.change(screen.getByLabelText('Équipe'), { target: { value: String(d.equipes[1].equipe_id) } })
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-29' } })
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    await waitFor(() => expect(document.querySelector('.pl-propose')).toHaveAttribute('data-du', '2026-12-30'))
    expect(screen.getByText('Semaine du 28 décembre')).toBeInTheDocument()
  })

  // Tour 6 (M3) — Riad Fassi : pose du lundi 21, raccordement du mardi 22, proposé le jeudi 24.
  const avecRaccordement = () => {
    servir(lot3())
    api.getInterventions.mockResolvedValue({ data: [
      { id: 302, type_intervention: 'pose', statut: 'a_preparer', date_prevue: '2026-12-21' },
      { id: 390, type_intervention: 'raccordement', type_intervention_display: 'Raccordement', statut: 'a_preparer', date_prevue: '2026-12-22' }] })
  }

  it('tour 6 (M3) · la proposition dit d’emblée ce qu’elle déplace, et la validation le déplace', async () => {
    avecRaccordement()
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    // Le raccordement n'est sur aucune carte servie : la proposition le lit comme la fenêtre.
    await waitFor(() => expect(document.querySelector('.pl-conflit')).toHaveTextContent('Déplace aussi son raccordement du mar. 22 au ven. 25.'))
    await ouvrirRemede()
    expect(await screen.findByLabelText('Déplacer aussi son raccordement au vendredi 25 décembre')).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    // ACHT1935 — la pose et ce qui la suit partent dans le même appel : tout bouge, ou rien.
    await waitFor(() => expect(api.deplacerPose).toHaveBeenCalledTimes(1))
    expect(api.deplacerPose.mock.calls[0][1]).toMatchObject({ jours: [{ intervention: 302, date: '2026-12-24' }], jalons: [{ intervention: 390, date: '2026-12-25' }] })
    expect(api.planifierPose).not.toHaveBeenCalled()
    expect(api.updateIntervention).not.toHaveBeenCalled()
  })

  it('tour 6 (M3) · case décochée : le raccordement ne bouge pas ; refusé, c’est dit', async () => {
    avecRaccordement()
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    const un = renderPage('responsable', droits)
    await ouvrirRemede()
    await userEvent.click(await screen.findByLabelText(/^Déplacer aussi son raccordement/))
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.deplacerPose.mock.calls[0][1]).not.toHaveProperty('jalons')
    expect(api.updateIntervention).not.toHaveBeenCalled()
    un.unmount()
    api.deplacerPose.mockRejectedValue(sansPhrase)
    renderPage('responsable', droits)
    await ouvrirRemede()
    await screen.findByLabelText(/^Déplacer aussi son raccordement/)
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    // ACHT1935 — le refus vaut pour l'ensemble : jamais « la pose est déplacée, mais pas… ».
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Vous n’avez pas ce droit.')
    expect(alerte).not.toHaveTextContent(/mais pas/)
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(document.querySelector('.pl-placee')).toBeNull()
  })

  it('tour 6 (M3) · journées non visibles avec ce compte : ce qui n’a pas suivi est dit, et redit', async () => {
    const d = lot3()
    servir(d)
    // La proposition a lu le raccordement ; la pose, elle, n'est pas dans la liste lue.
    api.getInterventions.mockResolvedValue({ data: [{ id: 390, type_intervention: 'raccordement', type_intervention_display: 'Raccordement', statut: 'a_preparer', date_prevue: '2026-12-22' }] })
    api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 302 } } } })
    api.updateIntervention.mockImplementation((id) => (id === 390 ? Promise.reject(sansPhrase) : Promise.resolve({ data: {} })))
    renderPage('responsable', droits)
    await ouvrirRemede()
    await screen.findByLabelText(/^Déplacer aussi son raccordement/)
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    const phrase = 'a pose est déplacée, mais pas son raccordement (mardi 22 décembre) : Vous n’avez pas ce droit.'
    expect(await screen.findByRole('alert')).toHaveTextContent(`L${phrase}`)
    // Fenêtre fermée, le bandeau redit ce qui n'a pas suivi : jamais « pose déplacée » tout court.
    await userEvent.click(screen.getAllByRole('button', { name: 'Fermer' }).find((b) => b.classList.contains('pl-bouton')))
    await waitFor(() => expect(document.querySelector('.pl-placee')).toHaveTextContent(`l${phrase}`))
  })

  it('tour 6 (M3) · un créneau où l’équipe est déjà prise n’est pas proposé : le panneau dit pourquoi', async () => {
    const d = lot3()
    const { remede } = d.conflits[0]
    const c = d.equipes[0].jours[2].cartes[0]
    const eq = { ...d.equipes[1], equipe_id: remede.equipe_id, technicien_id: null, nom: 'Équipe Karim', jours: d.equipes[1].jours.map((j) => ({ ...j, cartes: j.date === remede.date ? [{ ...c, installation_id: 950, intervention_id: 950, client: 'École Test' }] : [] })) }
    d.equipes = [...d.equipes.filter((e) => e.equipe_id !== remede.equipe_id), eq]
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-propose')).toBeNull()
    expect(document.querySelector('.pl-conflit')).toHaveTextContent('Aucun créneau sûr à proposer pour Riad Fassi : Équipe Karim est déjà sur École Test le jeudi 24 décembre')
  })

  it('tour 6 (F1, F2) · l’enregistrement se dit aussitôt, ne se ferme pas à moitié, et relit la grille avant le message', async () => {
    servir(sansConflit())
    let ecrire
    let lien
    api.planifierPose.mockReturnValue(new Promise((r) => { ecrire = r }))
    api.getLienWhatsappChantier.mockReturnValue(new Promise((r) => { lien = r }))
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    fireEvent.change(await screen.findByLabelText('Date de pose'), { target: { value: '2026-12-22' } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByText('Enregistrement en cours…')).toHaveAttribute('role', 'status')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    const lectures = api.getPlanningSemaine.mock.calls.length
    ecrire({ data: {} })
    expect(await screen.findByText('Pose enregistrée. Le message au client se prépare…')).toBeInTheDocument()
    await waitFor(() => expect(api.getPlanningSemaine.mock.calls.length).toBeGreaterThan(lectures))
    // Fermée avant le message : le bandeau « Remettre » est là, la fenêtre ne revient pas.
    await userEvent.click(screen.getByText('Fermer', { selector: '.pl-bouton' }))
    expect(document.querySelector('.pl-placee')).toHaveTextContent('Riad Fassi : pose déplacée du')
    lien({ data: { wa_url: 'https://wa.me/?text=x' } })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

// Passe 3 de fidélité (Planning.dc.html) : la proposition dit pourquoi, le ciel et le matériel servis.
describe('PlanificationPage — Planning : les mots de la maquette (passe 3)', () => {
  const proposition = (change = {}) => {
    const d = lot3()
    const { remede } = d.conflits[0]
    for (const c of cartesDe(d, remede.installation_id)) Object.assign(c, { ville: 'Fès', materiel_manques: 0, materiel_en_route: null }, change)
    d.equipes.push({ ...d.equipes[1], equipe_id: remede.equipe_id, nom: 'Équipe Karim', jours: d.jours.map((j) => ({ ...j, cartes: [] })) })
    d.meteo = { ...d.meteo, par_ville: [],
      risques: [{ date: '2026-12-22', installation_id: remede.installation_id, intervention_id: 390, client: 'Riad Fassi', ville: 'Fès', nature: 'electricite', causes: ['pluie'], texte: 'pluie' }],
      ciels: ['2026-12-24', '2026-12-25'].map((date) => ({ date, ville: 'Fès', source: 'site', ciel: 'soleil', temperature_c: 12 })) }
    return d
  }
  const lignesDe = (carte) => [...carte.querySelectorAll('.pl-propose__qui')].map((e) => e.textContent)

  it('« Proposé ici » : la flèche, « Pose … · électricité … », puis « Sec à Fès, matériel arrivé »', async () => {
    servir(proposition())
    api.getInterventions.mockResolvedValue({ data: [
      { id: 302, type_intervention: 'pose', statut: 'a_preparer', date_prevue: '2026-12-21' },
      { id: 390, type_intervention: 'raccordement', type_intervention_display: 'Raccordement', statut: 'a_preparer', date_prevue: '2026-12-22' }] })
    renderPage('responsable', droits)
    const carte = (await screen.findByText('Proposé ici : Riad Fassi')).closest('.pl-propose')
    await waitFor(() => expect(lignesDe(carte)).toEqual(['Pose jeu. 24 · électricité ven. 25', 'Sec à Fès, matériel arrivé']))
    expect(carte.querySelector('.pl-propose__titre > svg')).not.toBeNull()
    expect(document.querySelector('.pl-conflit')).toHaveTextContent('(Équipe Karim) : après la pluie, et le matériel est arrivé.')
  })

  it('une pose de deux jours : « à jeudi 24 et vendredi 25 », les jours en entier sur la carte étirée', async () => {
    servir(proposition({ materiel_en_route: { livraison_prevue: '2026-12-23' } }))
    api.getInterventions.mockResolvedValue({ data: ['2026-12-21', '2026-12-22'].map((date_prevue, i) => ({ id: 302 + i, type_intervention: 'pose', statut: 'a_preparer', date_prevue })) })
    renderPage('responsable', droits)
    await waitFor(() => expect(document.querySelector('.pl-conflit')).toHaveTextContent('Décaler Riad Fassi à jeudi 24 et vendredi 25 avec Karim Bennis (Équipe Karim) : après la pluie, et le matériel sera arrivé.'))
    expect(lignesDe(document.querySelector('.pl-propose'))).toEqual(['Pose jeudi et vendredi', 'Sec à Fès, matériel en route'])
  })

  it('aucune prévision lue pour le créneau : ni « sec », ni « après la pluie »', async () => {
    const d = proposition()
    d.meteo.ciels = []
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Proposé ici : Riad Fassi')
    expect(document.querySelector('.pl-propose')).not.toHaveTextContent(/sec/i)
    expect(document.querySelector('.pl-conflit')).not.toHaveTextContent(/après la pluie/)
    expect(document.querySelector('.pl-conflit')).toHaveTextContent(': libre ce jour-là, et le matériel est arrivé.')
  })

  it('« Fès · électricité », « Réception … / Rabat », et « Reprise » avec le triangle du retard', async () => {
    const d = poseLongue()
    const longue = cartesDe(d, 101)
    longue.forEach((c, i) => Object.assign(c, { jour_rang: i + 2, jour_total: 4, retard_jours: 2 }))
    const c = d.equipes[0].jours[0].cartes[0]
    d.equipes[1].jours[0].cartes = [{ ...c, installation_id: 970, intervention_id: 970, client: 'Villa Chraibi', ville: 'Rabat', type: 'reception', type_libelle: 'Réception', jour_rang: 1, jour_total: 1, conflit: false },
      { ...c, installation_id: 971, intervention_id: 971, client: 'Riad Test', ville: 'Fès', type: 'raccordement', type_libelle: 'Raccordement', jour_rang: 1, jour_total: 1, conflit: false }]
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const detail = (nom) => screen.getByText(nom, { selector: '.pl-carte__client' }).closest('.pl-carte').querySelector('.pl-carte__detail').textContent
    expect(detail('Réception Villa Chraibi')).toBe('Rabat')
    expect(detail('Riad Test')).toBe('Fès\u00a0· électricité')
    const reprise = carteDe('Villa Bennani')
    expect(reprise).toHaveTextContent('Reprise · 12 panneaux · 6,96 kWc')
    expect(reprise).not.toHaveTextContent('jours 2 à 4')
    expect(reprise.title).toContain('jours 2 à 4 sur 4')
    const signe = within(reprise).getByText('En retard de 2 jours').querySelector('svg')
    expect(signe).not.toBeNull()
    expect(signe.closest('.pl-pile')).toBeNull()
  })
})
