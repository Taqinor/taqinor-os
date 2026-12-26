import { describe, it, expect } from 'vitest'
import { screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import { api, preparer, appliquerFeuille, style, surLaCase, carteDe, renderPage, droits, lot3, avantLot3, cartesDe, poseLongue, servir, surDeuxLignes, lignePersonne, bandeDe, ouvrirRemede, deuxSemaines, poseSurAbsence, kasbah, sansConflit } from '../../test/planificationSemaineHarness'
import userEvent from '@testing-library/user-event'
import PlanificationPage from './PlanificationPage'
import { direJours } from './PlanningSemaine.helpers'
import { ContexteCoque } from '../../features/installations/coque/contexteCoque'
import { renderAvecAuth } from '../../test/renderAvecAuth'

/* « Planning » (`/planification`) — la grille de la semaine et le mois : cartes, bandes, légende, recherche. */

preparer()

describe('PlanificationPage — Planning de la semaine : grille', () => {
  it('ACHT1902 · serveur sans `confirmation_client` : aucune carte « à confirmer », le planning reste lisible', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: avantLot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-carte[data-attente]')).toBeNull()
  })

  it('ACHT1404 écart 1 · une case sans chantier dit « Libre » (maquette), plus « Aucun chantier »', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const vides = [...document.querySelectorAll('.pl-case')].filter((c) => surLaCase(c, '.pl-carte, .pl-indispo').length === 0)
    expect(vides.length).toBeGreaterThan(0)
    for (const c of vides) expect(c.querySelector('.pl-case__vide')).toHaveTextContent(/^Libre$/)
    expect(screen.queryByText('Aucun chantier')).toBeNull()
  })

  it('T8-2 · la carte dit la livraison attendue servie, jamais à côté d’un manque', async () => {
    const d = lot3()
    expect(cartesDe(d, 101)[0].materiel_en_route).toEqual({ livraison_prevue: '2026-12-22' })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(carteDe('Villa Bennani')).toHaveTextContent('Livraison mar. 22')
    expect(carteDe('Riad Fassi')).not.toHaveTextContent(/Livraison|en route/)
    cleanup()
    cartesDe(d, 101)[0].materiel_en_route = { livraison_prevue: null }
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(carteDe('Villa Bennani')).toHaveTextContent('Matériel en route')
  })

  it('ACHT1404 écart 2 · le détail d’une carte ne commence jamais une ligne par « · » ; le nom n’est pas coupé', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const details = [...document.querySelectorAll('.pl-carte__detail')].map((e) => e.textContent)
    expect(details.length).toBeGreaterThan(0)
    // Aucun « · » précédé d'une espace sécable : le retour à la ligne se fait APRÈS le point.
    for (const d of details) expect(d).not.toMatch(/ ·/)
    expect(document.querySelector('.pl-carte__morceau')).toBeNull()
    // Styles calculés sur la carte rendue : le nom et le détail passent à la ligne, sans ellipse.
    appliquerFeuille()
    for (const el of document.querySelectorAll('.pl-carte__client, .pl-carte__detail')) {
      expect(style(el).whiteSpace).toBe('normal')
      expect(style(el).textOverflow).not.toBe('ellipsis')
    }
  })

  it('tour 2 · en plein cadre, la grille défile dans son cadre : la légende et les têtes de jour restent en vue', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const de = (sel) => style(document.querySelector(sel))
    expect(de('.pl-semaine').height).toBe('calc(100vh - 104px)')
    expect(de('.pl-grille').overflowY).toBe('auto')
    expect(de('.pl-grille').minHeight).toMatch(/^0(px)?$/)
    expect(document.querySelector('.pl-grille').contains(document.querySelector('.pl-legende'))).toBe(false)
    expect(document.querySelector('.pl-semaine').contains(document.querySelector('.pl-legende'))).toBe(true)
    expect(de('.pl-grille__jour').position).toBe('sticky')
    // La colonne de côté descend aussi bas que le panneau ; « À placer » prend la place libre.
    expect(de('.pl-cote').height).toBe('calc(100vh - 104px)')
    expect(de('.pl-placer').flexGrow).toBe('1')
    // La grille se fait défiler au clavier.
    expect(screen.getByRole('region', { name: 'Grille de la semaine' })).toHaveAttribute('tabindex', '0')
  })

  it('ACHT1404 écart 4 · recherche de l’en-tête : la carte qui ne correspond pas est estompée, jamais retirée ; « Tout est à jour · heure »', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.getByText(/^Tout est à jour · \d{2}:\d{2}$/)).toBeInTheDocument()
    const champ = screen.getByRole('searchbox', { name: 'Rechercher dans le planning' })
    expect(champ).toHaveAttribute('placeholder', 'Chantier, équipe, ville ou référence')
    await userEvent.type(champ, 'fes')
    expect(screen.getByText('Riad Fassi').closest('.pl-carte')).not.toHaveAttribute('data-hors-recherche')
    expect(screen.getByText('Usine Atlas Plast').closest('.pl-carte')).toHaveAttribute('data-hors-recherche', 'oui')
    expect(screen.getByText('Villa Idrissi — Mohammedia').closest('.pl-placer__item')).toHaveAttribute('data-hors-recherche', 'oui')
    await userEvent.clear(champ)
    await userEvent.type(champ, 'équipe hamza')
    expect(document.querySelector('.pl-carte[data-hors-recherche]')).toBeNull()
    // PLA8-F1 — chaque mot est cherché séparément, dans le nom, la ville et l'équipe, sans accent ni casse.
    for (const mots of ['fassi FES', 'fes riad', 'riad hamza']) {
      await userEvent.clear(champ)
      await userEvent.type(champ, mots)
      expect(screen.getByText('Riad Fassi').closest('.pl-carte')).not.toHaveAttribute('data-hors-recherche')
      expect(screen.queryByText(/^Aucun résultat cette semaine/)).toBeNull()
    }
    await userEvent.clear(champ)
    await userEvent.type(champ, 'fassi agadir')
    expect(screen.getByText('Riad Fassi').closest('.pl-carte')).toHaveAttribute('data-hors-recherche', 'oui')
  })

  it('plein cadre : « Autres vues » va à droite de l’en-tête, hors de la rangée de recherche', async () => {
    const [emplacementRecherche, emplacementActions] = [document.createElement('div'), document.createElement('div')]
    document.body.append(emplacementRecherche, emplacementActions)
    try {
      renderAvecAuth(<ContexteCoque.Provider value={{ plein: true, emplacementRecherche, emplacementActions }}><PlanificationPage /></ContexteCoque.Provider>, { role: 'responsable', permissions: droits })
      expect(await within(emplacementRecherche).findByText(/^Tout est à jour · \d{2}:\d{2}$/)).toBeInTheDocument()
      expect(within(emplacementActions).getByText('Autres vues')).toBeInTheDocument()
      expect(within(emplacementRecherche).queryByText('Autres vues')).toBeNull()
    } finally { emplacementRecherche.remove(); emplacementActions.remove() }
  })

  it('ACHT1404 écart 4 · lecture en échec : pas de « Tout est à jour »', async () => {
    api.getPlanningSemaine.mockRejectedValue(new Error('réseau'))
    renderPage('responsable', droits)
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être lu')
    expect(screen.queryByText(/Tout est à jour/)).toBeNull()
  })

  it('forme 2 · une pose de plusieurs jours est UNE carte étirée, qui dit ses jours', async () => {
    servir(poseLongue())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const rang = carteDe('Villa Bennani').closest('.pl-rang')
    expect(rang).toHaveAttribute('data-du', '2026-12-23')
    expect(rang).toHaveAttribute('data-au', '2026-12-25')
    expect(rang.style.gridColumn).toBe('4 / 7')
    expect(rang).toHaveTextContent('Villa Bennani — CasablancaPose · 12 panneaux · 6,96 kWc · jours 1 à 3')
    // Les trois jours couverts ne se disent pas « Libre ».
    for (const j of ['2026-12-23', '2026-12-24', '2026-12-25']) {
      expect(rang.closest('.pl-bande').querySelector(`.pl-case[data-jour="${j}"] .pl-case__vide`)).toBeNull()
    }
  })

  it('G3 · une pose à confirmer est en pointillé sur TOUS ses jours, dans la semaine, le mois et la carte', async () => {
    const d = poseLongue()
    // Un jour d'écart : la pose se lit en deux cartes, les deux attendent la même réponse.
    const eq = d.equipes.find((e) => e.jours.some((j) => j.cartes.some((c) => c.installation_id === 101)))
    eq.jours[3].cartes = []
    for (const j of eq.jours) for (const c of j.cartes) Object.assign(c, { latitude: 33.5, longitude: -7.6 })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const bennani = () => screen.getAllByText('Villa Bennani', { selector: '.pl-carte__client' }).map((e) => e.closest('.pl-carte'))
    expect(bennani().map((c) => c.dataset.attente)).toEqual(['oui', 'oui'])
    const vues = within(screen.getByRole('group', { name: 'Affichage' }))
    await userEvent.click(vues.getByRole('button', { name: 'Carte' }))
    expect((await screen.findByTestId('carte-doublure')).textContent).toMatch(/Villa Bennani[^]*Client à confirmer/)
    await userEvent.click(vues.getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    const duMois = [...mois.querySelectorAll('.pl-mois__carte')].filter((c) => c.textContent.startsWith('Villa Bennani'))
    expect(duMois.length).toBeGreaterThan(1)
    for (const c of duMois) expect(c).toHaveAttribute('data-attente', 'oui')
    // Un chantier sans question en cours reste plein.
    expect([...mois.querySelectorAll('.pl-mois__carte')].find((c) => c.textContent === 'Usine Atlas Plast')).not.toHaveAttribute('data-attente')
  })

  it('G5 · dimanche servi : septième colonne en Semaine et en Mois ; six colonnes sans travail ce jour-là', async () => {
    const d = lot3()
    d.jours.push({ date: '2026-12-27' })
    const carte = { ...d.equipes[0].jours[2].cartes[0], intervention_id: 990, installation_id: 990, client: 'Pose Dominicale' }
    d.equipes.forEach((e, i) => e.jours.push({ date: '2026-12-27', cartes: i === 0 ? [carte] : [] }))
    api.getPlanningSemaine.mockImplementation((debut) => Promise.resolve({ data: !debut || debut === '2026-12-21' ? d : { ...lot3(), debut, equipes: [], conflits: [] } }))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelectorAll('.pl-grille__jour')).toHaveLength(7)
    expect(carteDe('Pose Dominicale').closest('.pl-rang')).toHaveAttribute('data-du', '2026-12-27')
    const vues = () => within(screen.getByRole('group', { name: 'Affichage' }))
    await userEvent.click(vues().getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    expect([...mois.querySelectorAll('.pl-mois__tete')].at(-1)).toHaveTextContent('Dim.')
    expect(mois.querySelectorAll('[data-jour="2026-12-27"]')).toHaveLength(1)
    expect(mois.querySelector('[data-jour="2026-12-27"]')).toHaveTextContent('Pose Dominicale')
    cleanup()
    api.getPlanningSemaine.mockImplementation((debut) => Promise.resolve({ data: { ...lot3(), ...(debut ? { debut } : {}) } }))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelectorAll('.pl-grille__jour')).toHaveLength(6)
    await userEvent.click(vues().getByRole('button', { name: 'Mois' }))
    expect((await screen.findByTestId('planning-mois')).querySelectorAll('.pl-mois__tete')).toHaveLength(6)
  })

  it('G10 · charge jeudi et samedi : les deux jours, jamais la plage qui compte le vendredi libre', async () => {
    const d = surDeuxLignes()
    const h = d.equipes.at(-1)
    h.jours[5].cartes = [{ ...h.jours[3].cartes[0], intervention_id: 803 }]
    Object.assign(d.charge.at(-1), { jours_occupes: 2, dernier_jour: '2026-12-26' })
    servir(d)
    renderPage('responsable', droits)
    const ligne = await screen.findByRole('img', { name: /^Hamza Chef : 2 jours/ })
    expect(ligne).toHaveTextContent('jours · jeu. 24, sam. 26')
    expect(ligne).not.toHaveTextContent('24 au')
  })

  it('charge coupée par un jour libre : trois jours de suite se disent en plage, la ligne tient', () => {
    const jours = [21, 22, 23, 24, 25, 26, 27].map((n) => `2026-12-${n}`)
    const dire = (...rangs) => direJours(rangs.map((n) => `2026-12-${n}`), jours, (d) => d.slice(-2))
    expect(dire(21, 22, 25, 26, 27)).toBe('21, 22, 25 au 27')
    expect(dire(24, 26)).toBe('24, 26')
    expect(dire(21, 22, 23, 25)).toBe('21 au 23, 25')
  })

  it('forme · bandes à la hauteur du contenu, barre sur une ligne, plan et note de la carte séparés', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    // Plus de part `1fr` ni de plancher de 112 px : une équipe sans carte ne prend pas la hauteur de la plus chargée.
    expect(style(document.querySelector('.pl-grille')).gridAutoRows).toBe('auto')
    for (const sel of ['.pl-case', '.pl-equipe']) expect(style(document.querySelector(sel)).minHeight).not.toBe('112px')
    expect(style(document.querySelector('.pl-conflit__action')).height).toBe('52px')
    for (const sel of ['.pl-barre__titre', '.pl-barre__sous', '.pl-vues__choix']) {
      expect(style(document.querySelector(sel)).whiteSpace, sel).toBe('nowrap')
    }
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Carte' }))
    const plan = (await screen.findByTestId('carte-doublure'))
    expect(style(plan).display).toBe('flex')
    expect(style(plan).flexDirection).toBe('column')
  })

  it('saisir une indisponibilité se range dans « Autres vues » : au clavier, le menu se ferme, la fenêtre s’ouvre, puis rend le focus au menu', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(within(document.querySelector('.pl-barre')).queryByRole('button', { name: /indisponibilité/ })).toBeNull()
    const menu = screen.getByText('Autres vues').closest('details')
    await userEvent.click(menu.querySelector('summary'))
    const geste = await within(menu).findByRole('button', { name: 'Équipe indisponible : saisir une indisponibilité' })
    // Hors de la liste des vues : ce n'en est pas une.
    expect(within(menu).getByRole('list', { name: 'Vues de la planification' })).not.toContainElement(geste)
    geste.focus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(menu.open).toBe(false)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(menu.querySelector('summary')).toHaveFocus()
  })

  it('sans le droit de l’écrire, le menu ne propose pas de saisir une indisponibilité', async () => {
    servir({ ...lot3(), peut_saisir_indisponibilite: false })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const menu = screen.getByText('Autres vues').closest('details')
    await userEvent.click(menu.querySelector('summary'))
    expect(within(menu).queryByRole('button', { name: /indisponibilité/ })).toBeNull()
  })

  it('tour 2 (1) · le nombre d’équipes ne compte ni les personnes seules ni « Sans équipe »', async () => {
    const d = lignePersonne(lot3(), 'Hamza Ouazzani')
    const nb = lot3().equipes.length
    d.equipes.push({ equipe_id: null, technicien_id: null, nom: 'Sans équipe', initiale: 'S', nb_membres: null, jours: d.jours.map((j) => ({ date: j.date, cartes: [] })) })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelectorAll('.pl-bande')).toHaveLength(nb + 2)
    expect(document.querySelector('.pl-barre__sous')).toHaveTextContent(new RegExp(`· ${nb} équipes?$`))
  })

  it('tour 2 (2) · au-delà de trois lignes, la pastille reste au-dessus du nom, à sa taille', async () => {
    const d = lot3()
    for (const id of [90, 91, 92]) d.equipes.push({ ...d.equipes[1], equipe_id: id, nom: `Équipe ${id}` })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const bande = bandeDe('Équipe 92')
    expect(style(bande.querySelector('.pl-equipe')).flexDirection).toBe('column')
    expect(style(bande.querySelector('.pl-equipe__initiale')).width).toBe('34px')
    expect(style(bande.querySelector('.pl-equipe__nom')).fontSize).toBe('14px')
  })

  it('T12 · changer de semaine se voit, et un second clic avant la réponse n’en saute pas deux', async () => {
    servir(lot3())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    let repondre
    api.getPlanningSemaine.mockClear()
    api.getPlanningSemaine.mockImplementation(() => new Promise((ok) => { repondre = ok }))
    const suivante = screen.getByRole('button', { name: 'Semaine suivante' })
    await userEvent.click(suivante)
    expect(screen.getByText('Lecture du 28 décembre…')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Grille de la semaine' })).toHaveAttribute('aria-busy', 'true')
    await userEvent.click(suivante)
    expect(api.getPlanningSemaine.mock.calls).toEqual([['2026-12-28']])
    repondre({ data: { ...lot3(), debut: '2026-12-28' } })
    expect(await screen.findByText('Semaine du 28 décembre')).toBeInTheDocument()
    expect(screen.queryByText(/^Lecture du/)).toBeNull()
    expect(suivante).not.toHaveAttribute('aria-disabled')
    await userEvent.click(suivante)
    expect(api.getPlanningSemaine).toHaveBeenLastCalledWith('2027-01-04')
  })

  it('T12-PLA-1 · les lignes du haut, la légende et la colonne de droite ont les hauteurs de la maquette, cadre plein compris', async () => {
    servir({ ...lot3(), meteo: null })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const { cssRules } = appliquerFeuille()
    const vu = (sel) => style(document.querySelector(sel))
    expect(vu('.pl-semaine').paddingTop).toBe('20px')
    expect(vu('.pl-barre').minHeight).toBe('44px')
    expect(vu('.pl-grille').marginTop).toBe('16px')
    expect(vu('.pl-grille__jour').lineHeight).toBe('44px')
    expect(vu('.pl-legende').minHeight).toBe('48px')
    expect(vu('.pl-cote').gap).toBe('16px')
    // Bande météo : le lien garde 44 px au doigt dans une ligne de 36, par deux débords de 11.
    const saisir = [...cssRules].find((r) => r.selectorText === '.chantiers-v2 .pl-meteo__saisir').style
    expect(saisir.marginTop || saisir.margin).toMatch(/^-11px/)
    // Aucune règle du cadre plein ne resserre la tête des jours.
    expect([...cssRules].filter((r) => /pl-grille(\[|$)/.test(r.selectorText ?? '')).map((r) => r.style.gridTemplateRows).filter(Boolean))
      .toEqual(['44px', '44px min-content'])
  })

  it('tour 3 (G7) · la recherche amène la première carte trouvée sous les yeux', async () => {
    const vus = []
    Element.prototype.scrollIntoView = function () { vus.push(this) }
    try {
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(vus).toHaveLength(0)
      fireEvent.change(screen.getByLabelText('Rechercher dans le planning'), { target: { value: 'bennani' } })
      expect(vus.at(-1)).toBe(carteDe('Villa Bennani'))
      fireEvent.change(screen.getByLabelText('Rechercher dans le planning'), { target: { value: 'idrissi' } })
      expect(vus.at(-1)).toHaveTextContent('Villa Idrissi')
      expect(vus.at(-1)).toHaveClass('pl-placer__item')
    } finally { delete Element.prototype.scrollIntoView }
  })

  // ── Tour 4 ──
  const chercher = (texte) => fireEvent.change(screen.getByLabelText('Rechercher dans le planning'), { target: { value: texte } })

  it('tour 4 (J1) · le menu « Plus » du rail passe devant le panneau collant du planning', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const rail = document.createElement('nav')
    rail.className = 'ch-rail'
    document.body.append(rail)
    try {
      expect(style(rail).zIndex).toMatch(/^(auto)?$/)
      appliquerFeuille()
      expect(style(document.querySelector('.pl-semaine')).position).toBe('sticky')
      expect(style(rail).zIndex).toContain('+ 2')
    } finally { rail.remove() }
  })

  it('tour 4 (M1) · recherche sans résultat : c’est dit, et le chantier posé une autre semaine s’ouvre d’un geste', async () => {
    const d = lot3()
    deuxSemaines(d)
    api.getInstallations.mockImplementation(({ search }) => Promise.resolve({ data: { count: search === 'Lahcen' ? 1 : 0, results: search === 'Lahcen' ? [{ id: 9, client_nom: 'Ferme Aït Lahcen', date_pose: '2026-12-28' }] : [] } }))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    chercher('bennani')
    expect(screen.queryByText(/^Aucun résultat/)).toBeNull()
    chercher('zzzz')
    expect(await screen.findByText('Aucun résultat cette semaine pour « zzzz ». Aucun autre chantier ne correspond.')).toBeInTheDocument()
    chercher('Lahcen')
    expect(screen.getByText('Aucun résultat cette semaine pour « Lahcen ».')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Ferme Aït Lahcen : lundi 28 décembre, y aller' }))
    expect(await screen.findByText('Semaine du 28 décembre')).toBeInTheDocument()
    expect(api.getInstallations).toHaveBeenCalledWith(expect.objectContaining({ search: 'Lahcen', annule: 'sans' }))
  })

  it('tour 4 (M1) · la recherche lit toutes les pages de la réponse, pas la première seule', async () => {
    const page = (n) => ({ data: { count: 4, next: n === 1 ? 'suite' : null, results: [2 * n - 1, 2 * n].map((id) => ({ id, client_nom: `Client ${id}`, date_pose: '2026-12-28' })) } })
    api.getInstallations.mockImplementation(({ page: n = 1 }) => Promise.resolve(page(n)))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    chercher('Client')
    // Le troisième vient de la page 2.
    expect(await screen.findByRole('button', { name: 'Client 3 : lundi 28 décembre, y aller' })).toBeInTheDocument()
    expect(screen.getByText('Et 1 autre : précisez la recherche.')).toBeInTheDocument()
    expect(api.getInstallations).toHaveBeenCalledWith(expect.objectContaining({ search: 'Client', page: 2 }))
  })

  it('tour 4 (M1) · en vue Mois aussi, et le bouton ouvre le mois du chantier', async () => {
    api.getInstallations.mockResolvedValue({ data: [{ id: 9, client_nom: 'Ferme Aït Lahcen', date_pose: '2027-02-02' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Mois' }))
    await screen.findByTestId('planning-mois')
    chercher('Lahcen')
    await userEvent.click(await screen.findByRole('button', { name: 'Ferme Aït Lahcen : mardi 2 février 2027, y aller' }))
    expect(await screen.findByText('Février 2027')).toBeInTheDocument()
  })

  it('tour 4 (F6) · le motif garde ses capitales : seule sa première lettre change', async () => {
    servir(poseSurAbsence())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-charge').textContent).toMatch(/relecture T4 formation/i)
    expect(document.body.textContent).not.toMatch(/t4 formation/)
    await userEvent.click(screen.getByRole('button', { name: 'Régler le conflit de mercredi' }))
    expect(await screen.findByText(/^Équipe Hamza : relecture T4 formation le mercredi 23 décembre\./)).toBeInTheDocument()
  })

  it('tour 4 (F1, F4, F5, F2) · renvoi sous le nom, bouton et légende sur une ligne, titre dégagé', async () => {
    const d = lot3()
    deuxSemaines(d)
    renderPage('responsable', droits)
    const renvoi = await screen.findByRole('button', { name: 'Riad Fassi proposé ici le mar. 29 décembre' })
    appliquerFeuille()
    // Le nom reste contre la pastille : le renvoi se lit après lui, et ses 44 px n'agrandissent pas la ligne.
    expect(document.querySelector('.pl-equipe__tete').children).toHaveLength(1)
    expect(renvoi.closest('.pl-bande').querySelector('.pl-equipe__nom').compareDocumentPosition(renvoi) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(style(renvoi).marginTop).toBe('-14px')
    expect(style(renvoi).minHeight).toBe('var(--ch-cible)')
    expect(style(screen.getByRole('button', { name: 'Changer la date : Riad Fassi' })).whiteSpace).toBe('nowrap')
    for (const x of document.querySelectorAll('.pl-legende > span')) expect(style(x).whiteSpace).toBe('nowrap')
    expect(document.querySelector('.pl-legende__alerte')).toHaveAttribute('data-court', 'Conflit')
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000?text=x' } })
    await ouvrirRemede()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(style(await screen.findByText('Prévenir Riad Fassi')).paddingTop).toBe('18px')
  })

  it('tour 5 (F2) · un chantier en retard porte un bord rouge, dans la semaine et dans le mois', async () => {
    kasbah(['terminee', 'validee', 'a_preparer'])
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const rouge = 'var(--ch-refus)'
    expect(style(carteDe('Hôtel Al Kasbah')).borderLeftColor).toBe(rouge)
    await userEvent.click(screen.getByRole('button', { name: 'Mois' }))
    const carte = within(await screen.findByTestId('planning-mois')).getAllByRole('link', { name: /^Hôtel Al Kasbah/ })[0]
    expect(style(carte).borderLeftColor).toBe(rouge)
    expect(carte).toHaveAttribute('title', expect.stringContaining('en retard de 2 jours'))
  })

  it('tour 7 (forme) · plein cadre : « Changer la date » tient DANS la carte, aucune ligne ajoutée à la bande', async () => {
    servir(sansConflit())
    appliquerFeuille()
    renderPage('responsable', droits)
    const geste = await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' })
    expect(style(geste).position).toBe('absolute')
    expect(style(geste.closest('.pl-rang')).position).toBe('relative')
    expect(style(geste.querySelector('svg')).display).toBe('block')
    expect(style(geste).height).toBe('var(--ch-cible)')
    // Le dernier texte de la carte laisse la place du signe.
    expect([...document.styleSheets].flatMap((f) => [...f.cssRules]).some((r) => r.selectorText?.endsWith(':last-child::after') && r.style.width === '20px')).toBe(true)
  })

  it('tour 5 (F1, mois) · une semaine du mois est haute comme son jour le plus chargé : aucun texte coupé', async () => {
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    appliquerFeuille()
    expect(style(mois).gridAutoRows).toBe('minmax(max-content, 1fr)')
    expect(style(mois.querySelector('.pl-mois__jour')).minHeight).toBe('88px')
  })

  it('tour 6 (F2) · « Passer outre » ouvert d’ici garde sa marge haute', () => {
    renderPage('responsable', droits)
    const commune = document.createElement('div')
    commune.setAttribute('role', 'alertdialog'); commune.className = 'safe-top'
    document.body.append(commune)
    // jsdom ne calcule pas `env()` : on vérifie que la règle d'ici vise bien la fenêtre commune.
    expect([...appliquerFeuille().cssRules].some((r) => r.selectorText?.startsWith('body:has(.pl-page)') && commune.matches(r.selectorText))).toBe(true)
    commune.remove()
  })

  // Les règles « au large » valent sous une double condition que jsdom n'évalue pas : elles sont levées d'ici.
  const auLargeAussi = () => {
    const feuille = appliquerFeuille()
    for (const regle of [...feuille.cssRules]) {
      if (!regle.media?.mediaText.includes('min-height: 880px')) continue
      for (const r of regle.cssRules) feuille.insertRule(r.cssText, feuille.cssRules.length)
    }
  }

  it('semaine peu chargée · chaque carte prend la hauteur de la maquette, sans couper un texte plus long', async () => {
    const d = lot3()
    d.equipes = d.equipes.slice(0, 3)
    d.a_placer = d.a_placer.slice(0, 2).map((p) => ({ ...p, avertissement_dossier: null }))
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    auLargeAussi()
    const hauteurs = { '.pl-conflit': '232px', '.pl-charge': '208px', '.pl-pile[data-conflit="oui"] .pl-carte': '62px', '.pl-pile:not([data-conflit]) .pl-carte': '86px', '.pl-indispo': '86px', '.pl-placer__item[data-prete="oui"]': '91px', '.pl-placer__item[data-prete="non"]': '109px' }
    for (const [sel, haut] of Object.entries(hauteurs)) {
      const carte = document.querySelector(sel)
      expect(carte, sel).toBeTruthy()
      expect(style(carte).minHeight, sel).toBe(haut)
      // Un minimum, jamais une hauteur fixe : un texte plus long agrandit la carte.
      expect(['', 'auto'], sel).toContain(style(carte).height)
      expect(['', 'none'], sel).toContain(style(carte).maxHeight)
    }
  })

  it('trois équipes et la ligne d’une personne seulement proposée : les mesures de la maquette restent', async () => {
    const d = lot3()
    while (d.equipes.length < 3) d.equipes.push({ ...d.equipes[1], equipe_id: 90, nom: 'Équipe 90' })
    Object.assign(d.conflits[0].remede, { equipe_id: null, equipe_nom: null })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    auLargeAussi()
    expect(document.querySelectorAll('.pl-bande')).toHaveLength(4)
    expect(document.querySelector('.pl-semaine')).toHaveAttribute('data-large', 'oui')
    expect(style(document.querySelector('.pl-pile[data-conflit="oui"]')).marginTop).toBe('8px')
    expect(style(document.querySelector('.pl-bande > .pl-rang, .pl-bande > .pl-pile:not([data-conflit]):not([data-sous])')).marginTop).toBe('14px')
  })

  it('semaine chargée · à quatre équipes, les cartes restent serrées', async () => {
    const d = lot3()
    while (d.equipes.length < 4) d.equipes.push({ ...d.equipes[1], equipe_id: 90 + d.equipes.length, nom: `Équipe ${90 + d.equipes.length}` })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    auLargeAussi()
    expect(document.querySelector('.pl-semaine')).not.toHaveAttribute('data-large')
    expect(style(document.querySelector('.pl-pile[data-conflit="oui"] .pl-carte')).minHeight).not.toBe('62px')
  })

  it('la suite d’une pose déjà commencée ne dit que son rang, le reste est dans l’infobulle', async () => {
    const d = sansConflit()
    const c = d.equipes.flatMap((e) => e.jours.flatMap((j) => j.cartes)).find((x) => x.client === 'Riad Fassi')
    Object.assign(c, { jour_rang: 4, jour_total: 4 })
    servir(d)
    renderPage('responsable', droits)
    const carte = await waitFor(() => { const x = carteDe('Riad Fassi'); expect(x).toBeTruthy(); return x })
    expect(carte).toHaveTextContent(/jour 4 sur 4/i)
    expect(carte).not.toHaveTextContent('Fès')
    expect(carte).toHaveAttribute('title', expect.stringContaining('Fès'))
  })

  it('cinq équipes sans conflit · les cartes montent dans la place de leur rang ; sous un conflit, elles restent serrées', async () => {
    const hauteur = async (d) => {
      cleanup()
      while (d.equipes.length < 5) d.equipes.push({ ...d.equipes[1], equipe_id: 80 + d.equipes.length, nom: `Équipe ${80 + d.equipes.length}` })
      servir(d)
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      auLargeAussi()
      const carte = document.querySelector('.pl-bande > .pl-rang > .pl-carte') ?? document.querySelector('.pl-bande > .pl-pile:not([data-conflit]) .pl-carte')
      return style(carte.closest('.pl-bande > *')).minHeight
    }
    expect(await hauteur(sansConflit())).toBe('min(100% - 8px, var(--pl-haut))')
    expect(await hauteur(lot3())).not.toContain('--pl-haut')
  })

  it('cinq équipes · les espaces de la première colonne se serrent, pastille et nom gardent leur taille', async () => {
    const d = lot3()
    while (d.equipes.length < 5) d.equipes.push({ ...d.equipes[1], equipe_id: 80 + d.equipes.length, nom: `Équipe ${80 + d.equipes.length}` })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const bande = bandeDe('Équipe 84')
    expect(style(bande.querySelector('.pl-equipe')).paddingTop).toBe('4px')
    expect(style(bande.querySelector('.pl-equipe__initiale')).width).toBe('34px')
    expect(style(document.querySelector('.pl-indispo__retirer')).minHeight).toBe('var(--ch-cible)')
  })
})
