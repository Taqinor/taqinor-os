import { describe, it, expect, vi } from 'vitest'
import { screen, cleanup, within } from '@testing-library/react'
import { api, preparer, renderPage, droits, lot3, avantLot3, servir } from '../../test/planificationSemaineHarness'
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
    expect(screen.getByText('1 chantier sans position : il n’est pas sur la carte.')).toBeInTheDocument()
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
      // PLA6-M1b — aucun écran ne saisit cette position : elle n'est pas réclamée.
      expect(document.querySelector('.pl-grille')).not.toHaveTextContent(/à renseigner/)
      expect(jour(23)).toHaveTextContent(`Météo inconnue pour 1 chantier : position du site inconnue (${bennani.client})`)
      // Aucun écran ne saisit la position : aucun lien vers une fiche sans ce champ (PLA6-M1).
      expect(jour(23).querySelector('a')).toBeNull()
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
      expect(document.querySelector('.pl-meteo__jour[data-du="2026-12-25"]')).toHaveTextContent('Météo inconnue pour 1 chantier : position du site inconnue (Villa Sans Point)')
    } finally { vi.useRealTimers() }
  })
})
