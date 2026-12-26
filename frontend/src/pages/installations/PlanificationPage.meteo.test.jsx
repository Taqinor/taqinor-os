import { describe, it, expect, vi } from 'vitest'
import { screen, cleanup, within } from '@testing-library/react'
import { api, preparer, renderPage, droits, lot3, avantLot3, servir, appliquerFeuille, style } from '../../test/planificationSemaineHarness'
import userEvent from '@testing-library/user-event'

/* « Planning » (`/planification`) — la météo par jour et la vue Carte. */

preparer()

describe('PlanificationPage — Planning de la semaine : meteo', () => {
  it('ACHT1901 · ligne météo : seul le jour à risque porte une pastille, la carte le redit ; rien sans prévision', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: lot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.getByText('Météo sur les sites')).toBeInTheDocument()
    const caseDu = (x) => [...document.querySelectorAll('.pl-meteo__jour')].find((m) => m.dataset.du <= x && x <= m.dataset.au)
    const d = lot3()
    // Une pastille les jours à risque, et eux seuls ; sa bulle dit les textes servis.
    d.jours.forEach((j) => {
      const textes = d.meteo.risques.filter((r) => r.date === j.date).map((r) => r.texte)
      const pastille = caseDu(j.date).querySelector('.pl-meteo__risque')
      if (textes.length) expect(pastille).toHaveAttribute('title', textes.join(' '))
      else expect(pastille).toBeNull()
    })
    expect(caseDu(d.jours[0].date)).toHaveTextContent('Pluie · Fès')
    expect(screen.getByText('Riad Fassi').closest('.pl-carte')).toHaveTextContent('Pluie annoncée')
    expect(screen.getByText('Usine Atlas Plast').closest('.pl-carte')).not.toHaveTextContent(/annoncé/)
    // Ni ciel ni température ne sont servis : jamais « Soleil · 19° ».
    expect(document.querySelector('.pl-grille')).not.toHaveTextContent(/Soleil|°/)
    cleanup()
    const vent = lot3()
    vent.meteo.risques[0].causes = ['pluie', 'vent']
    vent.meteo.risques.push({ ...vent.meteo.risques[0], installation_id: 105, intervention_id: 301, ville: 'Mohammedia', causes: ['vent'] })
    api.getPlanningSemaine.mockResolvedValue({ data: vent })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-meteo__jour')).toHaveTextContent('Pluie et Vent fort · 2 sites')
    expect(screen.getByText('Usine Atlas Plast').closest('.pl-carte')).toHaveTextContent('Vent fort annoncé')
  })

  it('ACHT1511 · « Carte » n’apparaît que si une position est servie ; elle place les chantiers et compte ceux sans position', async () => {
    const d = lot3()
    const cartes = d.equipes.flatMap((e) => e.jours.flatMap((j) => j.cartes))
    const places = new Set(cartes.filter((c) => c.latitude != null).map((c) => c.installation_id))
    const sans = new Set(cartes.filter((c) => c.latitude == null).map((c) => c.installation_id))
    expect(sans.size).toBe(1)
    api.getPlanningSemaine.mockResolvedValue({ data: d })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Carte' }))
    const liste = await screen.findByTestId('carte-doublure')
    expect(liste.children).toHaveLength(places.size)
    const fassi = within(liste).getByText('Riad Fassi — Fès · lun. 21 · Équipe Hamza · Client à confirmer')
    expect(fassi).toHaveAttribute('data-lat', String(cartes.find((c) => c.client === 'Riad Fassi').latitude))
    expect(screen.getByText('1 chantier sans position : il n’est pas sur la carte.', { exact: false })).toBeInTheDocument()
    expect(document.querySelector('.pl-grille')).toBeNull()
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Semaine' }))
    expect(document.querySelector('.pl-grille')).not.toBeNull()
  })

  it('ACHT1404 écart 4 · sélecteur « Affichage » Semaine / Mois ; « Autres vues » reste joignable ; pas de « Carte » sans position servie', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: avantLot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const groupe = screen.getByRole('group', { name: 'Affichage' })
    expect(within(groupe).getByRole('button', { name: 'Semaine' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(groupe).queryByRole('button', { name: 'Carte' })).toBeNull()
    expect(screen.getByText('Autres vues')).toBeInTheDocument()
    await userEvent.click(within(groupe).getByRole('button', { name: 'Mois' }))
    expect(await screen.findByTestId('planning-mois')).toBeInTheDocument()
    expect(screen.getByText('Décembre 2026')).toBeInTheDocument()
    // Décembre 2026 : du lundi 30 novembre au lundi 28 décembre, cinq lectures de la même route.
    const lus = api.getPlanningSemaine.mock.calls.map((c) => c[0])
    expect(lus).toEqual(expect.arrayContaining(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']))
    expect(document.querySelector('.pl-grille')).toBeNull()
    await userEvent.click(screen.getAllByRole('button', { name: 'Lundi 21 décembre : ouvrir la semaine' })[0])
    expect(await screen.findByText('Semaine du 21 décembre')).toBeInTheDocument()
    expect(api.getPlanningSemaine).toHaveBeenCalledWith('2026-12-21')
  })

  it('G6 · semaine sans aucune position : la vue Carte reste et dit pourquoi elle est vide', async () => {
    const d = lot3()
    for (const c of d.equipes.flatMap((e) => e.jours.flatMap((x) => x.cartes))) { c.latitude = null; c.longitude = null }
    servir(d)
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Carte' }))
    expect(await screen.findByText(/^Aucun chantier de cette semaine n’a de position/)).toBeInTheDocument()
  })

  it('tour 5 (M3) · météo par jour : risque, position à renseigner, pas encore disponible ; la bande ne disparaît jamais', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T10:00:00') })
    try {
      const d = lot3()
      d.meteo.par_ville = []
      const bennani = d.equipes[0].jours[2].cartes[0]
      const situee = { ...bennani, installation_id: 900, intervention_id: 900, client: 'Riad Situé', latitude: '34.0', longitude: '-5.0' }
      d.equipes[1].jours[4].cartes = [situee]
      servir(d)
      const { unmount } = renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      const etats = () => [...document.querySelectorAll('.pl-meteo__jour')].map((x) => [x.dataset.du.slice(8), x.dataset.au.slice(8), x.dataset.etat])
      expect(etats()).toEqual([['21', '21', 'risque'], ['22', '22', 'vide'], ['23', '23', 'sans'], ['24', '24', 'vide'], ['25', '25', 'calme'], ['26', '26', 'vide']])
      // Sans position : jamais la météo d'une autre ville.
      const jour = (n) => document.querySelector(`.pl-meteo__jour[data-du="2026-12-${n}"]`)
      // PLA6-M1b — elle se renseigne d'un geste, depuis la case.
      expect(within(jour(23)).getByRole('button', { name: `Météo inconnue pour 1 chantier. Renseigner la position : ${bennani.client}` })).toHaveTextContent('Position à saisir')
      expect(screen.getByText('Aucun risque annoncé')).toBeInTheDocument()
      unmount()
      // Aucune prévision lue, puis au-delà des huit jours lus : la bande reste et le dit.
      d.meteo = null
      d.equipes[1].jours[5].cartes = [{ ...situee, intervention_id: 901 }]
      servir(d)
      const deux = renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(etats().slice(-1)).toEqual([['25', '26', 'attente']])
      expect(screen.getAllByText('Prévision pas encore disponible')).toHaveLength(2)
      deux.unmount()
      vi.setSystemTime(new Date('2026-12-10T10:00:00'))
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(etats().map((x) => x[2])).toEqual(['attente', 'vide', 'attente', 'vide', 'attente'])
    } finally { vi.useRealTimers() }
  })

  it('sans position, la météo lue à la ville s’affiche et le dit ; un autre chantier non lu reste « à renseigner »', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T10:00:00') })
    try {
      const d = lot3()
      servir(d)
      const { unmount } = renderPage('responsable', droits)
      const jour = (n) => document.querySelector(`.pl-meteo__jour[data-du="2026-12-${n}"]`)
      await screen.findByText('Semaine du 21 décembre')
      expect(jour(23)).toHaveTextContent('Aucun risque annoncé (météo de la ville)')
      expect(jour(21)).not.toHaveTextContent('météo de la ville')
      unmount()
      const bennani = d.equipes[0].jours[2].cartes[0]
      d.equipes[1].jours[2].cartes = [{ ...bennani, installation_id: 901, intervention_id: 901, client: 'Villa Sans Point' }]
      d.meteo.risques.push({ ...d.meteo.risques[0], date: '2026-12-21', installation_id: 902, source: 'ville' })
      servir(d)
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(within(jour(23)).getByRole('button', { name: 'Météo inconnue pour 1 chantier. Renseigner la position : Villa Sans Point' })).toBeInTheDocument()
      expect(jour(21)).toHaveTextContent('météo de la ville')
    } finally { vi.useRealTimers() }
  })

  it('pastille météo · la cause et la ville se lisent en entier, sur deux lignes s’il le faut', async () => {
    const d = lot3()
    Object.assign(d.meteo.risques[0], { ville: 'Mohammedia', source: 'ville' })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const pastille = document.querySelector('.pl-meteo__risque')
    expect(pastille).toHaveTextContent('Pluie · Mohammedia*')
    expect(style(pastille).whiteSpace).toBe('normal')
    expect(style(pastille).overflow).not.toBe('hidden')
    expect(style(pastille.querySelector('span')).textOverflow).not.toBe('ellipsis')
  })

  it('T12-PLA-1 · la bande météo tient sur une ligne de 36 px : case courte, phrase entière lue, ville signalée sous le titre', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T10:00:00') })
    try {
      const d = lot3()
      servir(d)
      const { unmount } = renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      appliquerFeuille()
      const jour = (n) => document.querySelector(`.pl-meteo__jour[data-du="2026-12-${n}"]`)
      const titre = () => document.querySelector('.pl-meteo__titre')
      expect(style(jour(23)).minHeight).toBe('37px') // 36 px et le filet
      expect(style(titre()).minHeight).toBe('37px')
      expect(style(jour(23).querySelector('.pl-meteo__dit')).whiteSpace).toBe('nowrap')
      expect(jour(23).querySelector('[aria-hidden]')).toHaveTextContent(/^Sans risque\*$/)
      expect(titre()).toHaveTextContent('* météo de la ville')
      unmount()
      d.meteo.par_ville = []
      const bennani = d.equipes[0].jours[2].cartes[0]
      d.equipes[1].jours[3].cartes = [{ ...bennani, installation_id: 901, intervention_id: 901, client: 'Villa Sans Point' }]
      servir(d)
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(titre()).toHaveTextContent(/^Météo sur les sites$/)
      expect(within(jour(23)).getByRole('button', { name: /^Météo inconnue pour 2 chantiers/ })).toHaveTextContent(/^2 positions à renseigner$/)
    } finally { vi.useRealTimers() }
  })

  it('tour 6 (M1) · « Aucun risque annoncé » seulement si TOUS les chantiers du jour ont une position', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T10:00:00') })
    try {
      const d = lot3()
      const c = d.equipes[0].jours[2].cartes[0]
      const situee = { ...c, installation_id: 900, intervention_id: 900, client: 'Riad Situé', latitude: '34.0', longitude: '-5.0' }
      d.equipes[1].jours[4].cartes = [situee, { ...c, installation_id: 901, intervention_id: 901, client: 'Villa Sans Point', latitude: null, longitude: null }]
      servir(d)
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(screen.queryByText('Aucun risque annoncé')).toBeNull()
      expect(document.querySelector('.pl-meteo__jour[data-du="2026-12-25"]')).toHaveTextContent('Position à saisir')
    } finally { vi.useRealTimers() }
  })

  // ── PLA6-M1b (tour 8) : la position d'un chantier se saisit au Planning ──
  const sansPoint = () => {
    const d = lot3()
    const c = d.equipes[0].jours[2].cartes[0]
    d.equipes[1].jours[4].cartes = [{ ...c, installation_id: 901, intervention_id: 901, client: 'Villa Sans Point', ville: 'Témara', latitude: null, longitude: null, peut_modifier: true }]
    servir(d)
  }
  const ouvrir = async () => {
    await userEvent.click(await screen.findByRole('button', { name: /Renseigner la position : Villa Sans Point$/ }))
    return screen.findByLabelText('Villa Sans Point — Témara')
  }
  const jeudi = () => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T10:00:00') })

  it('PLA6-M1b · des coordonnées collées s’enregistrent sur le chantier et la semaine est relue', async () => {
    jeudi()
    try {
      sansPoint()
      api.enregistrerPosition.mockResolvedValue({ data: {} })
      renderPage('responsable', droits)
      const champ = await ouvrir()
      const lues = api.getPlanningSemaine.mock.calls.length
      // Inversées : dit, rien d'écrit.
      await userEvent.type(champ, '-6.9063, 33.9287')
      await userEvent.click(screen.getByRole('button', { name: 'Enregistrer la position' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('inversées')
      expect(api.enregistrerPosition).not.toHaveBeenCalled()
      await userEvent.clear(champ)
      await userEvent.type(champ, '33.9287, -6.9063')
      await userEvent.click(screen.getByRole('button', { name: 'Enregistrer la position' }))
      expect(await screen.findByText('Position enregistrée : Villa Sans Point.')).toBeInTheDocument()
      expect(api.enregistrerPosition.mock.calls).toEqual([[901, { gps_lat: '33.928700', gps_lng: '-6.906300' }]])
      expect(api.lirePositionSansAvis).not.toHaveBeenCalled()
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(api.getPlanningSemaine.mock.calls.length).toBeGreaterThan(lues)
    } finally { vi.useRealTimers() }
  })

  it('PLA6-M1b · un lien Google Maps est lu par le serveur ; une simple ville ou un refus se dit, sans rien écrire', async () => {
    jeudi()
    try {
      sansPoint()
      api.enregistrerPosition.mockResolvedValue({ data: {} })
      renderPage('responsable', droits)
      const champ = await ouvrir()
      const envoyer = () => userEvent.click(screen.getByRole('button', { name: 'Enregistrer la position' }))
      await envoyer()
      expect(await screen.findByRole('alert')).toHaveTextContent('Collez un lien Google Maps ou des coordonnées.')
      await userEvent.type(champ, 'https://maps.app.goo.gl/x')
      api.lirePositionSansAvis.mockResolvedValueOnce({ data: { gps_lat: '33.9', gps_lng: '-6.9', precision: 'ville' } })
      await envoyer()
      expect(await screen.findByText(/^Ce texte ne donne que la ville/)).toBeInTheDocument()
      api.lirePositionSansAvis.mockRejectedValueOnce({ response: { status: 404, data: { detail: 'Aucune position trouvée dans ce texte.' } } })
      await envoyer()
      expect(await screen.findByText('Aucune position trouvée dans ce texte.')).toBeInTheDocument()
      expect(api.enregistrerPosition).not.toHaveBeenCalled()
      api.lirePositionSansAvis.mockResolvedValueOnce({ data: { gps_lat: '33.9287001', gps_lng: '-6.9063', precision: 'lien' } })
      await envoyer()
      expect(await screen.findByText('Position enregistrée : Villa Sans Point.')).toBeInTheDocument()
      expect(api.enregistrerPosition.mock.calls).toEqual([[901, { gps_lat: '33.928700', gps_lng: '-6.906300' }]])
    } finally { vi.useRealTimers() }
  })

  it('PLA6-M1b · vue Carte vide : un bouton mène à la saisie ; sans le droit, elle dit qui s’en charge', async () => {
    const d = lot3()
    for (const c of d.equipes.flatMap((e) => e.jours.flatMap((j) => j.cartes))) Object.assign(c, { latitude: null, longitude: null, peut_modifier: true })
    servir(d)
    const { unmount } = renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Carte' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Renseigner la position/ }))
    const fenetre = await screen.findByRole('dialog', { name: /^Position d/ })
    expect(within(fenetre).getAllByRole('textbox').length).toBeGreaterThan(0)
    unmount()
    renderPage('commercial', ['installation_voir'])
    await userEvent.click(await screen.findByRole('button', { name: 'Carte' }))
    expect(await screen.findByText(/pas sur la carte\. Position à renseigner par un responsable des chantiers\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Renseigner la position/ })).toBeNull()
  })

  it('PLA6-M1b · sans le droit de planifier, la position manquante est dite, avec qui la renseigne', async () => {
    jeudi()
    try {
      sansPoint()
      renderPage('commercial', ['installation_voir'])
      await screen.findByText('Semaine du 21 décembre')
      const jour = document.querySelector('.pl-meteo__jour[data-du="2026-12-25"]')
      expect(jour).toHaveTextContent('Météo inconnue pour 1 chantier : position à renseigner par un responsable des chantiers (Villa Sans Point)')
      expect(jour.querySelector('.pl-meteo__court')).toHaveTextContent(/^Inconnue \(1\)$/)
      expect(within(jour).queryByRole('button')).toBeNull()
    } finally { vi.useRealTimers() }
  })
})
