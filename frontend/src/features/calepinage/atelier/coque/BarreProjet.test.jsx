/* Nouveau fichier car : aucun test existant ne porte `BarreProjet` (ACAL2023).
   « Montrer au client » s'ouvre depuis la barre : l'entrée ne porte AUCUN chiffre et ne calcule AUCUNE estimation — elle ouvre la
   vue client (`/calepinage/:id/client`), qui lit la conception courante servie (client/VueClient.test.jsx, ACAL2023). */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import BarreProjet from './BarreProjet'
import { separerRaison } from './raisonValeur'
import { sousTitrePose } from './projet'
import CoqueAtelier from './CoqueAtelier'
import { publierMateriel } from '../../../../api/calepinageMateriel'
import { formaterHeureBrouillon, formaterMomentCalcul } from '../contexteAtelier'
import { exempleContrat, reponseContrat } from '../../../../test/fixtures/contractSamples'

/* ACAL2079 — la coque montée lit `resultat/` et `calepinages/<id>/` (relecture de l'enregistrement) ; le reste de l'API est
   une doublure PERMISSIVE (les écrans d'étape montés en chemin ne tombent sur aucune méthode absente). */
const api = vi.hoisted(() => ({ resultat: vi.fn(), get: vi.fn() }))
vi.mock('../../../../api/calepinageApi', async () => (await import('../../../../test/fixtures/proxyPermissif')).moduleApiPermissif({
  calepinages: new Proxy({}, { get: (_c, prop) => (prop === 'resultat' ? (...a) => api.resultat(...a)
    : prop === 'get' ? (...a) => api.get(...a)
      : prop === 'parcours' ? () => Promise.resolve({ data: { etapes: [], manque: [] } }) : () => Promise.resolve({ data: {} })) }),
}))

afterEach(cleanup)

const rendre = () => render(
  <MemoryRouter initialEntries={['/calepinage/7']}>
    <Routes>
      <Route path="/calepinage/:id" element={(
        <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa Bennani" sousTitre="5 panneaux · 3,55 kWc"
          onExpert={() => {}} />
      )} />
    </Routes>
  </MemoryRouter>,
)

describe('BarreProjet — l’entrée « Montrer au client »', () => {
  it('ouvre la vue client du calepinage, sans chiffre ni estimation propres', () => {
    rendre()
    const entree = screen.getByTestId('cal-barre-montrer-client')
    expect(entree).toHaveAttribute('href', '/calepinage/7/client')
    expect(entree).toHaveTextContent('Montrer au client')
    expect(entree.textContent).not.toMatch(/\d|kWh|%|MAD|estimation/)
  })
})

describe('BarreProjet — ACAL2176 : au doigt, « Montrer au client » s’atteint d’un toucher depuis la barre', () => {
  const surLeDoigt = () => {
    const avant = window.matchMedia
    window.matchMedia = (q) => ({ matches: q.includes('coarse'), media: q, addEventListener: () => {}, removeEventListener: () => {} })
    return () => { window.matchMedia = avant }
  }
  it('téléphone : « Relevé » et « Montrer au client » sont deux liens de la barre, le second vers la vue client existante', () => {
    const restaurer = surLeDoigt()
    try {
      rendre()
      const barre = screen.getByTestId('cal-barre-projet')
      const client = within(barre).getByTestId('cal-barre-montrer-client')
      expect(client).toHaveAttribute('href', '/calepinage/7/client')
      expect(within(barre).getByRole('link', { name: 'Montrer au client' })).toBe(client)
      expect(within(barre).getByTestId('cal-barre-releve')).toHaveAttribute('href', '/calepinage/7/releve')
      expect(client).toHaveClass('cal-barre-entree') // la règle 58-telephone.css lui donne 44 × 44
    } finally { restaurer() }
  })
  it('tablette (P89-9) : « Relevé » et « Montrer au client » sont rangés dans « Plus », les deux liens restent', () => {
    const avant = window.matchMedia
    window.matchMedia = (q) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })
    try {
      rendre()
      const plus = screen.getByText('Plus').closest('details')
      expect(within(plus).getByTestId('cal-barre-releve')).toHaveAttribute('href', '/calepinage/7/releve')
      expect(within(plus).getByTestId('cal-barre-montrer-client')).toHaveAttribute('href', '/calepinage/7/client')
      expect(screen.getAllByTestId('cal-barre-montrer-client')).toHaveLength(1)
    } finally { window.matchMedia = avant }
  })
  it('à la souris : « Montrer au client » seul, pas de « Relevé »', () => {
    rendre()
    expect(screen.getByTestId('cal-barre-montrer-client')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-barre-releve')).toBeNull()
  })
})

describe('BarreProjet — ACAL2139 : titre et sous-titre portent leur texte entier', () => {
  it('titre long : title entier (titre et sous-titre)', () => {
    const titre = 'Calepinage 1980 — Casablanca'
    const sous = '5 panneaux · 3,55 kWc · 1 onduleur'
    render(
      <MemoryRouter initialEntries={['/calepinage/7']}>
        <Routes><Route path="/calepinage/:id" element={(
          <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre={titre} sousTitre={sous} onExpert={() => {}} />
        )} /></Routes>
      </MemoryRouter>,
    )
    expect(screen.getByTestId('cal-projet-titre')).toHaveAttribute('title', titre)
    expect(screen.getByTestId('cal-projet-sous-titre')).toHaveAttribute('title', sous)
  })
})

describe('BarreProjet — l’ordre du bandeau suit la maquette v2 (Main.dc.html)', () => {
  it('nom, enregistrement, segmenté Guidé / Expert, « Générer le devis » en dernier ; l’entrée « Montrer au client » ne le pousse pas', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/7']}>
          <Routes><Route path="/calepinage/:id" element={(
            <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa" onExpert={() => {}} onDevis={() => {}}
              enregistrement={<span data-testid="enr">Enregistré</span>} />
          )} /></Routes>
        </MemoryRouter>
      </Provider>,
    )
    const ordre = [...screen.getByTestId('cal-barre-projet').children].map((n) => n.getAttribute('data-testid') ?? n.getAttribute('role'))
    const apres = (a, b) => ordre.indexOf(a) < ordre.indexOf(b)
    expect(ordre).toContain('group')
    expect(apres('cal-barre-montrer-client', 'enr')).toBe(true)
    expect(apres('enr', 'group')).toBe(true)
    expect(ordre.at(-1)).toBe('cal-generer-devis-haut')
    expect(ordre.indexOf('group')).toBe(ordre.length - 2) // le segmenté touche « Générer le devis » : rien entre eux
  })
})

describe('BarreProjet — D4 : le bouton du haut pendant la création du devis', () => {
  it('ACAL2096 — la phrase d’attente de la simulation se lit près du bouton du haut, seulement pendant l’attente', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    const monter = (attenteSimulation, devisEnCours = true) => render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/7']}>
          <Routes>
            <Route path="/calepinage/:id" element={(
              <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa" onExpert={() => {}}
                onDevis={() => {}} devisEnCours={devisEnCours} attenteSimulation={attenteSimulation} />
            )} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    const { unmount } = monter(false)
    expect(screen.queryByTestId('cal-devis-attente-simulation-haut')).toBeNull()
    unmount()
    // R41-10 — attente lancée par le bouton du BAS : la phrase se lit en bas seulement, pas une 2e fois ici.
    const bas = monter(true)
    expect(screen.queryByTestId('cal-devis-attente-simulation-haut')).toBeNull()
    expect(screen.getByTestId('cal-generer-devis-haut')).toBeDisabled()
    bas.unmount()
    // Clic sur le bouton du HAUT : la phrase se lit près de lui, et il reste désactivé pendant l'attente.
    const clic = monter(false, false)
    fireEvent.click(screen.getByTestId('cal-generer-devis-haut'))
    clic.unmount()
    monter(true, false)
    expect(screen.getByTestId('cal-generer-devis-haut')).toBeDisabled()
    expect(screen.getByTestId('cal-generer-devis-haut')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByTestId('cal-devis-attente-simulation-haut'))
      .toHaveTextContent('La simulation de la pose est en cours… le devis sera créé à sa fin')
    // R41-12 — la phrase touche le bouton qu'elle explique (plus d'espace extensible entre eux).
    expect(screen.getByTestId('cal-generer-devis-haut').previousElementSibling)
      .toBe(screen.getByTestId('cal-devis-attente-simulation-haut'))
  })

  it('dit « Génération du devis… » et ne se reclique pas tant qu’une création est en cours', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    const surDevis = vi.fn()
    const monter = (devisEnCours) => render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/7']}>
          <Routes>
            <Route path="/calepinage/:id" element={(
              <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa" onExpert={() => {}}
                onDevis={surDevis} devisEnCours={devisEnCours} />
            )} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    const { unmount } = monter(false)
    expect(screen.getByTestId('cal-generer-devis-haut')).toHaveTextContent('Générer le devis')
    expect(screen.getByTestId('cal-generer-devis-haut')).not.toBeDisabled()
    unmount()
    monter(true)
    const haut = screen.getByTestId('cal-generer-devis-haut')
    expect(haut).toHaveTextContent('Génération du devis…')
    expect(haut).toBeDisabled()
    haut.click()
    expect(surDevis).not.toHaveBeenCalled()
    cleanup()
    // R41-11 / R41-20 — DÈS le clic du haut (le bas n'a encore rien publié) : occupé, « Enregistrement… », un seul geste.
    monter(false)
    const vif = screen.getByTestId('cal-generer-devis-haut')
    fireEvent.click(vif)
    fireEvent.click(vif)
    expect(vif).toBeDisabled()
    expect(vif).toHaveAttribute('aria-busy', 'true')
    expect(vif).toHaveTextContent('Enregistrement…')
    expect(surDevis).toHaveBeenCalledTimes(1)
  })
})

describe('ACAL2078 — le bouton « Générer le devis » du haut lance la génération du bloc, sans défiler', () => {
  it('un clic clique UNE fois le vrai bouton du bloc (même route) et ne change pas d’étape', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    api.resultat.mockResolvedValue({ data: {} })
    api.get.mockResolvedValue({ data: {} })
    const vrai = document.createElement('button')
    vrai.setAttribute('data-testid', 'cal-generer-devis')
    const lance = vi.fn()
    vrai.addEventListener('click', lance)
    document.body.appendChild(vrai)
    try {
      render(
        <Provider store={store}>
          <MemoryRouter initialEntries={['/calepinage/1']}>
            <Routes><Route path="/calepinage/:id" element={(
              <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
                ecranProps={{ builderApi: { serializeLayout: () => ({ zones: [] }) } }} />
            )} /></Routes>
          </MemoryRouter>
        </Provider>,
      )
      const etape = screen.getByTestId('cal-coque').getAttribute('data-etape')
      fireEvent.click(screen.getByTestId('cal-generer-devis-haut'))
      expect(lance).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', etape)
    } finally { vrai.remove() }
  })

  it('lot 69 — un clic pendant la lecture de la fiche n’est pas perdu : le bouton lit, le clic attend, puis part une fois', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    api.resultat.mockResolvedValue({ data: {} })
    api.get.mockResolvedValue({ data: {} })
    const vrai = Object.assign(document.createElement('button'), { disabled: true })
    vrai.setAttribute('data-testid', 'cal-generer-devis')
    vrai.setAttribute('data-lecture', 'oui')
    const lance = vi.fn()
    vrai.addEventListener('click', lance)
    document.body.appendChild(vrai)
    vi.useFakeTimers()
    try {
      render(
        <Provider store={store}>
          <MemoryRouter initialEntries={['/calepinage/1']}>
            <Routes><Route path="/calepinage/:id" element={<CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
              ecranProps={{ builderApi: { serializeLayout: () => ({ zones: [] }) } }} />} /></Routes>
          </MemoryRouter>
        </Provider>,
      )
      fireEvent.click(screen.getByTestId('cal-generer-devis-haut'))
      act(() => { vi.advanceTimersByTime(20000) })
      expect(lance).not.toHaveBeenCalled()
      vrai.disabled = false
      act(() => { vi.advanceTimersByTime(200) })
      expect(lance).toHaveBeenCalledTimes(1)
    } finally { vi.useRealTimers(); vrai.remove() }
  })
})

/* Lot 69 (v2-reserves) — le clic du haut qui attend la lecture de la fiche : il se DIT, il a une borne dure (30 s) et une lecture
   en échec l'arrête tout de suite ; jamais un « Générer le devis » parti seul bien plus tard. */
describe('lot 69 — l’attente du clic pendant la lecture de la fiche est dite, bornée et arrêtée par un échec', () => {
  const monterEnLecture = async (lectureFiche) => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    api.resultat.mockResolvedValue({ data: {} })
    api.get.mockImplementation(lectureFiche)
    const vrai = Object.assign(document.createElement('button'), { disabled: true })
    vrai.setAttribute('data-testid', 'cal-generer-devis')
    vrai.setAttribute('data-lecture', 'oui')
    const lance = vi.fn()
    vrai.addEventListener('click', lance)
    document.body.appendChild(vrai)
    vi.useFakeTimers()
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/1']}>
          <Routes><Route path="/calepinage/:id" element={<CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
            ecranProps={{ builderApi: { serializeLayout: () => ({ zones: [] }) } }} />} /></Routes>
        </MemoryRouter>
      </Provider>,
    )
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    return { vrai, lance }
  }

  it('le bouton du haut dit « Lecture de la fiche… » (annoncé en statut) tant que le clic attend', async () => {
    const { vrai } = await monterEnLecture(() => Promise.resolve({ data: {} }))
    try {
      fireEvent.click(screen.getByTestId('cal-generer-devis-haut'))
      act(() => { vi.advanceTimersByTime(200) })
      expect(screen.getByTestId('cal-generer-devis-haut')).toHaveTextContent('Lecture de la fiche…')
      expect(screen.getByTestId('cal-devis-attente-lecture-haut')).toHaveAttribute('role', 'status')
    } finally { vi.useRealTimers(); vrai.remove() }
  })

  it('au-delà de 30 s le clic en attente est abandonné : la fiche arrivant après ne lance rien', async () => {
    const { vrai, lance } = await monterEnLecture(() => Promise.resolve({ data: {} }))
    try {
      fireEvent.click(screen.getByTestId('cal-generer-devis-haut'))
      act(() => { vi.advanceTimersByTime(31000) })
      expect(screen.queryByTestId('cal-devis-attente-lecture-haut')).toBeNull()
      expect(screen.getByTestId('cal-generer-devis-haut')).toHaveTextContent('Générer le devis')
      vrai.disabled = false
      act(() => { vi.advanceTimersByTime(1000) })
      expect(lance).not.toHaveBeenCalled()
    } finally { vi.useRealTimers(); vrai.remove() }
  })

  it('une lecture de la fiche en échec arrête l’attente tout de suite', async () => {
    const { vrai, lance } = await monterEnLecture(() => Promise.reject(new Error('réseau')))
    try {
      fireEvent.click(screen.getByTestId('cal-generer-devis-haut'))
      act(() => { vi.advanceTimersByTime(500) })
      expect(screen.queryByTestId('cal-devis-attente-lecture-haut')).toBeNull()
      vrai.disabled = false
      act(() => { vi.advanceTimersByTime(1000) })
      expect(lance).not.toHaveBeenCalled()
    } finally { vi.useRealTimers(); vrai.remove() }
  })
})

describe('BarreProjet — « Générer le devis » selon le droit (D-ACAL-106)', () => {
  it('sans `calepinage_gerer` (Technicien) le bouton n\'est pas proposé ; avec, il l\'est', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const boutique = (permissions) => configureStore({ reducer: { auth: (s = { role: 'technicien', permissions }) => s } })
    const monter = (permissions) => render(
      <Provider store={boutique(permissions)}>
        <MemoryRouter initialEntries={['/calepinage/7']}>
          <Routes>
            <Route path="/calepinage/:id" element={(
              <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa" onExpert={() => {}} onDevis={() => {}} />
            )} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    const { unmount } = monter(['calepinage_voir', 'calepinage_releve'])
    expect(screen.queryByTestId('cal-generer-devis-haut')).toBeNull()
    unmount()
    monter(['calepinage_voir', 'calepinage_gerer'])
    expect(screen.getByTestId('cal-generer-devis-haut')).toBeInTheDocument()
  })

  it('lot 69 (parcours-suite) — un point bloquant servi désactive le bouton du haut comme celui du pied, sauf pour un approbateur', async () => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const { publierLecturePret, perimerLecturePret } = await import('../../commun/lecturePretAEnvoyer')
    const controle = exempleContrat('calepinage', 'calepinage_pret_a_envoyer', 'exemple_points').controle
    const onDevis = vi.fn()
    const monter = (permissions) => render(
      <Provider store={configureStore({ reducer: { auth: (s = { role: 'commercial', permissions }) => s } })}>
        <MemoryRouter initialEntries={['/calepinage/7']}>
          <Routes>
            <Route path="/calepinage/:id" element={(
              <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa" onExpert={() => {}} onDevis={onDevis} />
            )} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    publierLecturePret('7', null, [controle])
    try {
      const { unmount } = monter(['calepinage_voir', 'calepinage_gerer'])
      const bouton = screen.getByTestId('cal-generer-devis-haut')
      expect(bouton.disabled).toBe(true)
      expect(screen.getByTestId('cal-devis-bloque-avant-haut').textContent).toBe(`Devis bloqué : ${controle.libelle}.`)
      fireEvent.click(bouton)
      expect(onDevis).not.toHaveBeenCalled()
      unmount()
      monter(['calepinage_voir', 'calepinage_gerer', 'calepinage_approuver'])
      expect(screen.getByTestId('cal-generer-devis-haut').disabled).toBe(false)
      expect(screen.queryByTestId('cal-devis-bloque-avant-haut')).toBeNull()
    } finally {
      perimerLecturePret('7', Number.MAX_SAFE_INTEGER)
    }
  })
})

describe('en-tête du projet — onduleur à désigner (lot 69, onduleur-sol)', () => {
  // La forme SERVIE (contrat `calepinage_resultat.json`) : `electrique.onduleur_a_designer`, posé par le serveur ;
  // `exemple_vide` = posé, aucun onduleur retenu ; `exemple` = un onduleur servi.
  const vide = () => structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide'))
  const servi = () => structuredClone(exempleContrat('calepinage', 'calepinage_resultat', 'exemple'))

  it('pose présente, `onduleur_a_designer` servi vrai : l’en-tête le dit, sans séparateur orphelin', () => {
    expect(vide().electrique.onduleur_a_designer).toBe(true)
    const ligne = sousTitrePose(vide())
    expect(ligne).toBe('12 panneaux · 8,64 kWc · onduleur à désigner')
    expect(ligne).not.toMatch(/undefined|· ·|·\s*$/)
  })

  it('drapeau faux ou absent : l’en-tête se tait, même si la phrase « non désigné » est dans les avertissements', () => {
    const r = vide()
    r.electrique.onduleur_a_designer = false
    r.avertissements = ['onduleur non désigné — désignez-le dans l’onglet Matériel électrique']
    expect(sousTitrePose(r)).toBe('12 panneaux · 8,64 kWc')
    delete r.electrique.onduleur_a_designer
    expect(sousTitrePose(r)).toBe('12 panneaux · 8,64 kWc')
  })

  it('pas de pose : rien ; pompage : jamais ; un onduleur servi garde son texte', () => {
    expect(sousTitrePose({ ...vide(), pose: { ...vide().pose, total_modules: 0, kwc: 0 } })).toBe('')
    expect(sousTitrePose(vide(), null, { pompage: true })).toBe('12 panneaux · 8,64 kWc')
    expect(servi().electrique.onduleur_a_designer).toBe(false)
    expect(sousTitrePose(servi())).toMatch(/^12 panneaux · 8,64 kWc · .*10 kW/)
  })
})

describe('en-tête du projet — la pose ENREGISTRÉE, le brouillon dit à part (ACAL2079)', () => {
  // Le serveur tient 23 panneaux et un onduleur de 5 kW ; la scène non enregistrée en porte 27.
  const servi = { pose: { total_modules: 23, kwc: 16.56 }, electrique: { onduleurs: [{ nombre: 1, taille_kw: 5 }] } }

  it('un brouillon différent : l’état en cours d’abord, étiqueté « non enregistré », puis l’enregistré nommé « enregistré : »', () => {
    const ligne = sousTitrePose(servi, { panneaux: 27, kwc: '19,44 kWc' })
    expect(ligne).toBe('27 panneaux · 19,44 kWc · 1 onduleur 5 kW — enregistré : 23 panneaux · 16,56 kWc')
  })

  // Lot 69 (parcours suite, point 4) — module changé (715 W → 710 W) sans enregistrer : 7 panneaux des deux côtés, la carte
  // dit 4,97 kWc ; l'en-tête disait 5,01 kWc sans le nommer. Le kWc en cours est celui de la carte, l'enregistré est nommé.
  it('même nombre de panneaux, autre kWc : l’écart est dit, jamais le kWc enregistré présenté comme celui en cours', () => {
    const enregistre = { pose: { total_modules: 7, kwc: 5.01 }, electrique: { onduleurs: [{ nombre: 1, taille_kw: 5 }] } }
    expect(sousTitrePose(enregistre, { panneaux: 7, kwc: '4,97 kWc' }))
      .toBe('7 panneaux · 4,97 kWc · 1 onduleur 5 kW — enregistré : 5,01 kWc')
    expect(sousTitrePose(enregistre, { panneaux: 7, kwc: '5,01 kWc' })).toBe('7 panneaux · 5,01 kWc · 1 onduleur 5 kW')
  })

  // ACAL2155 — le constat : un autre module, 6 panneaux des deux côtés ; l'en-tête répétait tout sur trois lignes.
  it('même nombre de panneaux, kWc différent : la valeur en cours d’abord, seul le kWc enregistré est redit', () => {
    const six = { pose: { total_modules: 6, kwc: 4.29 }, electrique: { onduleurs: [] } }
    expect(sousTitrePose(six, { panneaux: 6, kwc: '4,26 kWc' })).toBe('6 panneaux · 4,26 kWc — enregistré : 4,29 kWc')
  })

  // Un kWc VIVANT inconnu (`constructeur.js` rend `kwc: null`) n'est jamais un écart : la ligne enregistrée seule.
  it('même nombre de panneaux, kWc vivant inconnu : la ligne enregistrée seule, sans faux écart', () => {
    const sept = { pose: { total_modules: 7, kwc: 5.01 }, electrique: { onduleurs: [{ nombre: 1, taille_kw: 5 }] } }
    expect(sousTitrePose(sept, { panneaux: 7, kwc: null })).toBe('7 panneaux · 5,01 kWc · 1 onduleur 5 kW')
  })

  it('un brouillon identique ou absent : la ligne enregistrée seule, sans mention', () => {
    const seule = '23 panneaux · 16,56 kWc · 1 onduleur 5 kW'
    expect(sousTitrePose(servi, { panneaux: 23, kwc: '16,56 kWc' })).toBe(seule)
    expect(sousTitrePose(servi, null)).toBe(seule)
  })

  it('un brouillon vidé : « aucun panneau » est dit non enregistré, l’enregistré reste', () => {
    expect(sousTitrePose(servi, { panneaux: 0, kwc: null }))
      .toBe('aucun panneau — enregistré : 23 panneaux · 16,56 kWc')
  })

  it('rien d’enregistré : le brouillon est dit non enregistré (jamais comme une pose enregistrée), sans onduleur inventé', () => {
    expect(sousTitrePose(null, { panneaux: 5, kwc: '3,60 kWc' })).toBe('non enregistré : 5 panneaux · 3,60 kWc')
    expect(sousTitrePose(null, { panneaux: 0, kwc: null })).toBe('Aucun panneau posé')
    expect(sousTitrePose(null, null)).toBe('')
  })

  it('pompage : jamais d’onduleur, l’enregistré et le brouillon restent séparés', () => {
    expect(sousTitrePose(servi, { panneaux: 27, kwc: null }, { pompage: true }))
      .toBe('27 panneaux — enregistré : 23 panneaux · 16,56 kWc')
  })

  /* Lot 67 — à la station, sur le même état, « 1 onduleur 10 kW » puis « 1 onduleur 15 kW » : la conception du lead,
     périmée par l'enregistrement, se recalculait en file et `resultat/` servait l'onduleur de l'ancienne version. Le
     serveur le dit (`conception.en_recalcul`, contrat) : l'en-tête ne donne pas ce chiffre-là, il dit le recalcul. */
  it('conception en recalcul : l’onduleur n’est pas chiffré, il est dit en recalcul ; à jour : le chiffre revient', () => {
    const conception = exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception')
    const ancien = { ...servi, electrique: { onduleurs: [{ nombre: 1, taille_kw: 10 }] } }
    const ligne = sousTitrePose({ ...ancien, conception: { ...conception, en_recalcul: true } }, null)
    expect(ligne).toBe('23 panneaux · 16,56 kWc · onduleur en recalcul')
    expect(ligne).not.toMatch(/10 kW/)
    expect(sousTitrePose({ ...ancien, conception: { ...conception, en_recalcul: false } }, null))
      .toBe('23 panneaux · 16,56 kWc · 1 onduleur 10 kW')
    expect(sousTitrePose({ ...ancien, conception: { ...conception, en_recalcul: true } }, null, { pompage: true }))
      .toBe('23 panneaux · 16,56 kWc')
  })
})

/* ACAL2079 (R93 D6) — la VRAIE coque : le serveur tient 12 panneaux, 8,64 kWc, 1 onduleur 10 kW (contract_samples
   `calepinage_resultat`) ; le document enregistré et la scène en portent 14. On parcourt les cinq étapes par le rail, sans
   rien modifier, puis avec une modification signalée : l'en-tête redit à CHAQUE étape la pose servie, onduleur compris, et le
   brouillon n'est dit, à part, que quand il existe. */
describe('ACAL2079 — en-tête de la coque montée : la pose servie à chaque étape, le brouillon dit à part', () => {
  const SERVI = '12 panneaux · 8,64 kWc · 1 onduleur 10 kW'
  const parcourir = async (modifiee) => {
    const servi = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    expect([servi.pose.total_modules, servi.pose.kwc, servi.electrique.onduleurs.map((o) => [o.nombre, o.taille_kw])])
      .toEqual([12, 8.64, [[1, 10]]]) // la ligne attendue est celle du serveur
    const detail = { ...exempleContrat('calepinage', 'calepinage_detail', 'exemple'), layout_nb_panneaux: 14 }
    api.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple')) // l'exemple du contrat, tel quel
    api.get.mockResolvedValue({ data: detail })
    const builderApi = { serializeLayout: () => ({ zones: [{ geometry: { panels: Array.from({ length: 14 }, () => ({})) } }] }) }
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/1']}>
          <Routes><Route path="/calepinage/:id" element={(
            <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
              enregistreLe={detail.versions.derniere_le} ecranProps={{ builderApi }}
              enregistrement={{ libelle: 'Enregistrer le calepinage', enregistreLe: detail.versions.derniere_le, modifiee, hydratee: true }} />
          )} /></Routes>
        </MemoryRouter>
      </Provider>,
    )
    const vues = []
    for (const etape of ['toit', 'panneaux', 'electrique', 'resultats', 'documents', 'toit']) {
      fireEvent.click(screen.getByTestId(`cal-etape-${etape}`))
      await waitFor(() => expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', etape), { timeout: 10_000 })
      await waitFor(() => expect(screen.getByTestId('cal-projet-sous-titre').textContent).toMatch(/12 panneaux · 8,64 kWc/))
      vues.push([etape, screen.getByTestId('cal-projet-sous-titre').textContent])
    }
    return vues
  }

  it('ACAL2079 — rien de modifié : 12 panneaux et 1 onduleur 10 kW à chacune des cinq étapes, jamais « non enregistré »', async () => {
    const vues = await parcourir(false)
    expect(vues).toEqual([['toit', SERVI], ['panneaux', SERVI], ['electrique', SERVI], ['resultats', SERVI], ['documents', SERVI], ['toit', SERVI]])
  }, 60_000)

  it('ACAL2079 — une modification signalée : « non enregistré : 14 panneaux » d’abord, la pose servie nommée, à chaque étape', async () => {
    const vues = await parcourir(true)
    // La phrase ENTIÈRE, chiffres compris, à chacune des six vues : le brouillon (les 14 panneaux de la scène, SANS kWc :
    // ses panneaux ne portent aucune puissance, rien d'inventé) puis la pose servie nommée « enregistré : ».
    const ligne = '14 panneaux · 1 onduleur 10 kW — enregistré : 12 panneaux · 8,64 kWc'
    expect(vues).toEqual([['toit', ligne], ['panneaux', ligne], ['electrique', ligne], ['resultats', ligne], ['documents', ligne], ['toit', ligne]])
  }, 60_000)

  /* Lot 67 — même état, aucun enregistrement : la conception du lead se recalcule en file (`conception.en_recalcul`).
     L'en-tête ne chiffre pas l'onduleur de l'ancienne version, relit seul le résultat et dit le nouveau une fois rangé. */
  it('lot 67 — conception en recalcul : « onduleur en recalcul », puis relu seul, le nouvel onduleur', async () => {
    const exemple = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    const conception = exempleContrat('calepinage', 'calepinage_resultat', 'acal2015_conception')
    let rangee = false
    api.resultat.mockImplementation(async () => ({
      data: rangee
        ? { ...exemple, conception: { ...conception, en_recalcul: false },
          electrique: { ...exemple.electrique, onduleurs: [{ ...exemple.electrique.onduleurs[0], taille_kw: 15 }] } }
        : { ...exemple, conception: { ...conception, en_recalcul: true } },
    }))
    const detail = exempleContrat('calepinage', 'calepinage_detail', 'exemple')
    api.get.mockResolvedValue({ data: detail })
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/1']}>
          <Routes><Route path="/calepinage/:id" element={(
            <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
              enregistreLe={detail.versions.derniere_le} ecranProps={{}}
              enregistrement={{ libelle: 'Enregistrer le calepinage', enregistreLe: detail.versions.derniere_le, modifiee: false, hydratee: true }} />
          )} /></Routes>
        </MemoryRouter>
      </Provider>,
    )
    const sousTitre = () => screen.getByTestId('cal-projet-sous-titre').textContent
    await waitFor(() => expect(sousTitre()).toBe('12 panneaux · 8,64 kWc · onduleur en recalcul'))
    expect(sousTitre()).not.toMatch(/10 kW/)
    rangee = true // la relance est finie : la nouvelle version est rangée, aucun enregistrement
    await waitFor(() => expect(sousTitre()).toBe('12 panneaux · 8,64 kWc · 1 onduleur 15 kW'), { timeout: 8_000 })
  }, 30_000)
})

/* R41-8 — le devis lié (brouillon) que le serveur dit à jour : le bouton du haut dit l'état (« Devis à jour » + référence,
   « Ouvrir le devis ») et « Resynchroniser le devis » reste un lien discret ; sinon, le bouton « Générer / Resynchroniser ». */
describe('R41-8 — bandeau : devis lié à jour', () => {
  const rendreAvecDevis = async (props) => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/7']}>
          <Routes><Route path="/calepinage/:id" element={(
            <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa" onExpert={() => {}} {...props} />
          )} /></Routes>
        </MemoryRouter>
      </Provider>,
    )
  }

  it('à jour : l’état, le lien vers le devis, la resynchronisation en lien (qui lance le même geste)', async () => {
    const onDevis = vi.fn()
    await rendreAvecDevis({ onDevis, libelleDevis: 'Resynchroniser le devis', devisAJour: { id: 3, reference: 'DEV-2612-0003' } })
    const bloc = screen.getByTestId('cal-devis-a-jour-haut')
    expect(bloc).toHaveTextContent('Devis à jour · DEV-2612-0003')
    expect(screen.getByTestId('cal-ouvrir-devis-haut')).toHaveAttribute('href', '/ventes/devis/3')
    expect(screen.queryByTestId('cal-generer-devis-haut')).toBeNull()
    const resync = screen.getByTestId('cal-resynchroniser-devis-haut')
    expect(resync.className).toMatch(/underline/)
    fireEvent.click(resync)
    expect(onDevis).toHaveBeenCalledTimes(1)
  })

  // Lot 66 / relance (calepinage 2366) — le devis porte la pose enregistrée MAIS la simulation servie est périmée
  // (`resultat/` › `simulation_perimee`) : jamais « Devis à jour », la phrase dit la simulation à relancer.
  it('simulation périmée : « Simulation à relancer », jamais « Devis à jour », et la phrase entière dans title', async () => {
    const { publierResultat } = await import('../simulationFraiche')
    publierResultat('7', { simule: true, simulation_perimee: true })
    try {
      await rendreAvecDevis({ onDevis: () => {}, libelleDevis: 'Resynchroniser le devis', devisAJour: { id: 3, reference: 'DEV-2612-0003' } })
      const bloc = screen.getByTestId('cal-devis-a-jour-haut')
      expect(bloc).not.toHaveTextContent('Devis à jour')
      expect(bloc).toHaveTextContent('Simulation à relancer')
      expect(within(bloc).getByRole('status').getAttribute('title')).toMatch(/simulation de la pose n’est plus à jour/)
      expect(screen.getByTestId('cal-ouvrir-devis-haut')).toHaveAttribute('href', '/ventes/devis/3')
      act(() => { publierResultat('7', { simule: true, simulation_perimee: false }) })
      expect(screen.getByTestId('cal-devis-a-jour-haut')).toHaveTextContent('Devis à jour · DEV-2612-0003')
    } finally {
      publierResultat('7', { simule: true, simulation_perimee: false })
    }
  })

  // ACAL2099 (rejeu 8) — « Devis à jour · DEV-… » ne pousse plus le segmenté Guidé / Expert : le libellé se tronque (points de
  // suspension, classe `cal-etat-texte`), le texte entier reste dans `title` ; le bloc porte la classe que la coque borne.
  it('ACAL2099 — à jour : le libellé se tronque, le texte entier reste dans title', async () => {
    await rendreAvecDevis({ onDevis: () => {}, libelleDevis: 'Resynchroniser le devis', devisAJour: { id: 3, reference: 'DEV-2612-0003' } })
    const bloc = screen.getByTestId('cal-devis-a-jour-haut')
    expect(bloc).toHaveClass('cal-devis-a-jour')
    const etat = within(bloc).getByRole('status')
    expect(etat).toHaveAttribute('title', 'Devis à jour · DEV-2612-0003')
    expect(etat).toHaveTextContent('Devis à jour · DEV-2612-0003')
  })

  // ACAL2099 + R44-9 (rejeu 9) — le bloc borné à 24rem poussait encore Guidé / Expert (x 880 au lieu de 1125 à 1440) : il occupe
  // EXACTEMENT la place du bouton « Générer le devis » (un gabarit caché du même bouton fixe sa largeur) ; à 390 c'est le libellé
  // « Devis à jour » qui cède, jamais le numéro du devis.
  it('ACAL2099 / R44-9 — à jour : le bloc du bandeau prend la largeur du bouton « Générer le devis », le numéro reste entier', async () => {
    await rendreAvecDevis({ onDevis: () => {}, libelleDevis: 'Resynchroniser le devis', devisAJour: { id: 3, reference: 'DEV-2612-0003' } })
    const bloc = screen.getByTestId('cal-devis-a-jour-haut')
    const gabarit = bloc.querySelector('.cal-devis-gabarit')
    expect(gabarit).not.toBeNull()
    expect(gabarit).toHaveClass('cal-bouton-devis')
    expect(gabarit).toHaveTextContent('Générer le devis')
    expect(gabarit).toHaveAttribute('aria-hidden', 'true')
    expect(gabarit).toHaveAttribute('tabindex', '-1')
    const etat = within(bloc).getByRole('status')
    expect(etat.querySelector('.cal-etat-reference')).toHaveTextContent('DEV-2612-0003')
    expect(etat.querySelector('.cal-etat-texte')).not.toHaveTextContent('DEV-2612-0003')
    expect(within(bloc).getByRole('button', { name: 'Resynchroniser le devis' })).toHaveAttribute('title', 'Resynchroniser le devis')
  })

  // ACAL2099 / R45-9 (rejeu 10) — à 1440, Guidé / Expert glissait à x 1050 (au lieu de 1124) quand le devis était à jour : les
  // liens insécables élargissaient la colonne au-delà du gabarit. Sous la VRAIE feuille, le corps ne pèse rien dans la colonne
  // (largeur 0) et s'étire à toute la case (min-width 100 %) : seul le gabarit fixe la largeur.
  it('ACAL2099 / R45-9 — à jour : sous la vraie feuille, seul le gabarit dimensionne la case (le corps et ses liens ne la poussent pas)', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
    document.head.appendChild(style)
    document.body.classList.add('cal-coque')
    try {
      await rendreAvecDevis({ onDevis: () => {}, libelleDevis: 'Resynchroniser le devis', devisAJour: { id: 3, reference: 'DEV-2612-0003' } })
      const bloc = screen.getByTestId('cal-devis-a-jour-haut')
      const corps = bloc.querySelector('.cal-devis-a-jour-corps')
      expect(corps).not.toBeNull()
      expect(within(corps).getByRole('link', { name: /Ouvrir le devis/ })).toBeInTheDocument()
      expect(getComputedStyle(bloc).display).toBe('grid')
      expect(getComputedStyle(corps).width).toBe('0px')
      expect(getComputedStyle(corps).minWidth).toBe('100%')
      expect(getComputedStyle(bloc.querySelector('.cal-devis-gabarit')).visibility).toBe('hidden')
    } finally {
      style.remove()
      document.body.classList.remove('cal-coque')
    }
  })

  // R46-3 (rejeu 11) — dans la case du gabarit on lisait « ✓ D… DEV-… / Ouvrir le devis  Resyn… » : « Devis à jour · » a sa
  // ligne et ne se coupe plus, le numéro (lien nommé « Ouvrir le devis DEV-… ») et la resynchronisation (icône nommée) la suivante.
  it('R46-3 — à jour : « Devis à jour · » sur sa ligne, non coupé ; numéro-lien et resynchronisation en icône nommée dessous', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
    document.head.appendChild(style)
    document.body.classList.add('cal-coque')
    try {
      const onDevis = vi.fn()
      await rendreAvecDevis({ onDevis, libelleDevis: 'Resynchroniser le devis', devisAJour: { id: 3, reference: 'DEV-2612-0003' } })
      const [ligne1, ligne2] = within(screen.getByTestId('cal-devis-a-jour-haut')).getByRole('status').querySelectorAll('.cal-etat-ligne')
      expect(ligne1).toHaveTextContent('Devis à jour ·')
      expect(ligne1).not.toHaveTextContent('DEV-2612-0003')
      expect(getComputedStyle(ligne1.querySelector('.cal-etat-texte')).textOverflow).toBe('clip')
      const lien = within(ligne2).getByRole('link', { name: 'Ouvrir le devis DEV-2612-0003' })
      expect(lien).toHaveAttribute('href', '/ventes/devis/3')
      expect(lien).toHaveTextContent('DEV-2612-0003')
      const resync = within(ligne2).getByRole('button', { name: 'Resynchroniser le devis' })
      expect(resync).toHaveAttribute('title', 'Resynchroniser le devis')
      expect(resync.textContent).toBe('')
      fireEvent.click(resync)
      expect(onDevis).toHaveBeenCalledTimes(1)
    } finally {
      style.remove()
      document.body.classList.remove('cal-coque')
    }
  })

  it('pas à jour : le bouton d’avant', async () => {
    await rendreAvecDevis({ onDevis: () => {}, libelleDevis: 'Resynchroniser le devis' })
    expect(screen.queryByTestId('cal-devis-a-jour-haut')).toBeNull()
    expect(screen.getByTestId('cal-generer-devis-haut')).toHaveTextContent('Resynchroniser le devis')
  })

  it('devisAJourDuContexte : seul un brouillon que le serveur dit à jour (true) compte', async () => {
    const { devisAJourDuContexte } = await import('./projet')
    const ctx = (lie) => ({ calepinage: { devis_lie: lie } })
    expect(devisAJourDuContexte(ctx({ id: 3, reference: 'DEV-1', statut: 'brouillon', a_jour: true }))).toEqual({ id: 3, reference: 'DEV-1' })
    expect(devisAJourDuContexte(ctx({ id: 3, reference: 'DEV-1', statut: 'brouillon', a_jour: false }))).toBeNull()
    expect(devisAJourDuContexte(ctx({ id: 3, reference: 'DEV-1', statut: 'brouillon', a_jour: null }))).toBeNull()
    expect(devisAJourDuContexte(ctx({ id: 3, reference: 'DEV-1', statut: 'envoye', a_jour: true }))).toBeNull()
    expect(devisAJourDuContexte(ctx(null))).toBeNull()
  })
})

/* Lot 41 — « Enregistrer le calepinage » réapparaissait le temps d'une relecture (celle qui suit « Générer le devis ») alors
   que la scène n'avait pas changé : la relecture remettait `lu` à faux, donc `hydratee`. Document non modifié : la barre
   garde « ✓ Enregistré » ; scène modifiée puis enregistrée : elle attend toujours la relecture (T4-U4-015, lot 23 / O-1). */
describe('Lot 41 — la barre d’enregistrement pendant une relecture', () => {
  const monter = async () => {
    const detail = { ...exempleContrat('calepinage', 'calepinage_detail', 'exemple'), layout_nb_panneaux: 14 }
    api.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple'))
    api.get.mockResolvedValue({ data: detail })
    const builderApi = { serializeLayout: () => ({ zones: [{ geometry: { panels: Array.from({ length: 14 }, () => ({})) } }] }) }
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    const coque = (le, modifiee = false) => (
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/1']}>
          <Routes><Route path="/calepinage/:id" element={(
            <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
              enregistreLe={le} ecranProps={{ builderApi }}
              enregistrement={{ libelle: 'Enregistrer le calepinage', enregistreLe: le, modifiee, hydratee: true }} />
          )} /></Routes>
        </MemoryRouter>
      </Provider>
    )
    const vue = render(coque(detail.versions.derniere_le))
    const barre = () => screen.getByTestId('cal-enregistrer-calepinage')
    await waitFor(() => expect(barre()).toHaveTextContent('Enregistré'))
    expect(barre().querySelector('button')).toBeNull()
    return { vue, coque, barre }
  }

  it('document non modifié : pendant la relecture, « ✓ Enregistré » reste, aucun bouton « Enregistrer »', async () => {
    const { vue, coque, barre } = await monter()
    const avant = barre().textContent
    const appels = api.get.mock.calls.length
    api.get.mockReturnValue(new Promise(() => {})) // la relecture ne revient pas pendant le test
    vue.rerender(coque('2026-12-18T10:20:00Z'))
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(appels))
    expect(barre().querySelector('button')).toBeNull()
    expect(barre()).toHaveTextContent(avant)
  }, 30_000)

  it('scène modifiée puis enregistrée : jamais « ✓ Enregistré » avant la relecture', async () => {
    const { vue, coque, barre } = await monter()
    vue.rerender(coque(exempleContrat('calepinage', 'calepinage_detail', 'exemple').versions.derniere_le, true))
    await waitFor(() => expect(barre().querySelector('button')).not.toBeNull())
    const appels = api.get.mock.calls.length
    api.get.mockReturnValue(new Promise(() => {}))
    vue.rerender(coque('2026-12-18T10:25:00Z'))
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(appels))
    expect(barre().querySelector('button')).toHaveTextContent('Enregistrer le calepinage')
  }, 30_000)
})

/* R26-6 — le bandeau ne déborde jamais : le nom passe à la ligne sans être coupé (ACAL2139) et ce qui ne tient pas
   passe dans le menu « Plus », jamais caché. La largeur (scrollWidth = innerWidth) se mesure au navigateur ; ici, la
   mise en page est simulée (largeurs lues par le bandeau). */
describe('BarreProjet — R26-6 : le bandeau ne déborde jamais', () => {
  // `naturel` : largeur du nom sur UNE ligne (lue en `nowrap`) ; `espace` : l'espace libre qui suit le nom.
  const simulerLargeurs = ({ bandeau, contenu, titre, naturel = 0, espace = 300 }) => {
    const est = (el) => el?.dataset?.testid === 'cal-barre-projet'
    const espions = [
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function () { return est(this) ? bandeau : 0 }),
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function () {
        if (this.dataset?.testid === 'cal-projet-titre') return this.style.whiteSpace === 'nowrap' ? naturel : Math.min(naturel, titre)
        return est(this) ? contenu : 0
      }),
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
        const w = this.classList?.contains('cal-projet') ? titre : this.classList?.contains('cal-barre-espace') ? espace : 300
        return { x: 0, y: 0, top: 0, left: 0, bottom: 44, right: w, width: w, height: 44, toJSON: () => ({}) }
      }),
    ]
    // Le bandeau se relit à chaque changement de taille : la doublure globale est muette, celle-ci se déclenche à la demande.
    const RO = globalThis.ResizeObserver
    const rappels = new Set()
    globalThis.ResizeObserver = class { constructor(f) { this.f = f } observe() { rappels.add(this.f) } unobserve() {} disconnect() { rappels.delete(this.f) } }
    relire = () => act(() => { rappels.forEach((f) => f([])) })
    return () => { espions.forEach((e) => e.mockRestore()); globalThis.ResizeObserver = RO }
  }
  let relire = () => {}
  const rendreLong = (onExpert = () => {}) => render(
    <MemoryRouter initialEntries={['/calepinage/7']}>
      <Routes><Route path="/calepinage/:id" element={(
        <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa Les Orangers — Toiture Sud Est 40c"
          onExpert={onExpert} onDevis={() => {}} attenteSimulation />
      )} /></Routes>
    </MemoryRouter>,
  )

  it('trop étroit : Guidé | Expert et l’entrée de visite passent dans « Plus », aucune action perdue, le nom entier en infobulle', async () => {
    const restaurer = simulerLargeurs({ bandeau: 600, contenu: 820, titre: 0 })
    try {
      const onExpert = vi.fn()
      rendreLong(onExpert)
      relire(); relire(); relire()
      const bandeau = screen.getByTestId('cal-barre-projet')
      const titre = screen.getByTestId('cal-projet-titre')
      // Le retour à la ligne du nom (56-coque-responsive.css, ACAL2139) se mesure au navigateur ; ici : le nom entier reste lu en infobulle.
      expect(titre).toHaveAttribute('title', 'Villa Les Orangers — Toiture Sud Est 40c')
      await within(bandeau).findByText('Plus')
      const menu = bandeau.querySelector('.cal-barre-plus > .cal-barre-plus-menu')
      expect(menu).not.toBeNull()
      expect(within(menu).getByTestId('cal-barre-montrer-client')).toHaveAttribute('href', '/calepinage/7/client')
      expect(within(menu).getByRole('group', { name: 'Mode' })).toBeInTheDocument()
      // Aucune action perdue : chacune est dans le bandeau, directement ou par « Plus », et une seule fois.
      for (const id of ['cal-retour-liste', 'cal-barre-montrer-client', 'cal-generer-devis-haut']) {
        expect(within(bandeau).getAllByTestId(id)).toHaveLength(1)
      }
      expect(within(bandeau).getAllByRole('button', { name: 'Expert' })).toHaveLength(1)
      fireEvent.click(within(menu).getByRole('button', { name: 'Expert' }))
      expect(onExpert).toHaveBeenCalledWith(true)
    } finally { restaurer() }
  })

  it('assez large : aucun menu « Plus », tout reste dans le bandeau', () => {
    const restaurer = simulerLargeurs({ bandeau: 1200, contenu: 1200, titre: 300 })
    try {
      rendreLong()
      relire(); relire()
      const bandeau = screen.getByTestId('cal-barre-projet')
      expect(bandeau.querySelector('.cal-barre-plus')).toBeNull()
      expect(within(bandeau).getByTestId('cal-barre-montrer-client')).toBeInTheDocument()
      expect(within(bandeau).getByRole('button', { name: 'Expert' })).toBeInTheDocument()
    } finally { restaurer() }
  })

  // ACAL2139 (rejeu des mesures, lot 62, deux passes) — à 820 × 1 180 le nom se lisait coupé en « … » (382 px dans 212) : il passe
  // à la ligne (deux lignes au plus) et réclame la place qui le tient sur deux lignes ; sinon Guidé | Expert passe dans « Plus ».
  it('ACAL2139 : un nom qui ne tient pas sur deux lignes fait passer Guidé | Expert dans « Plus »', async () => {
    const restaurer = simulerLargeurs({ bandeau: 780, contenu: 780, titre: 150, naturel: 382, espace: 0 })
    try {
      rendreLong()
      relire(); relire(); relire()
      const bandeau = screen.getByTestId('cal-barre-projet')
      await within(bandeau).findByText('Plus')
      expect(within(bandeau.querySelector('.cal-barre-plus-menu')).getByRole('group', { name: 'Mode' })).toBeInTheDocument()
    } finally { restaurer() }
  })
})

/* Lot 66 (B) — étape Toit, sous la VRAIE feuille 50-coque-atelier.css : le sous-titre du bandeau (« Lead · facture … MAD /
   mois ») et la consigne du constructeur (« 1 · Localisez le toit… », posée dans la carte MapLibre qui impose « Helvetica
   Neue ») prennent la police de l'atelier ; au repos, la carte d'adresse flottante n'étend plus d'aplat entre le champ et
   « Localiser ». jsdom ne propage pas les polices : seule la règle posée sur l'élément lui-même compte. */
describe('Lot 66 (B) — étape Toit : la police de l’atelier partout, pas de bande entre le champ d’adresse et « Localiser »', () => {
  let style
  const POLICE = 'var(--cal-police-texte, var(--font-brand))'
  const monterFeuille = async () => {
    const { readFileSync } = await import('node:fs')
    style = document.createElement('style')
    // La feuille de MapLibre pose sa police sur la carte : la consigne en héritait.
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
      + '\n.maplibregl-map { font-family: "Helvetica Neue", Arial, Helvetica, sans-serif; }'
    document.head.appendChild(style)
  }
  afterEach(() => { style?.remove(); document.body.innerHTML = '' })

  it('le sous-titre « Lead · facture 900 MAD / mois » est dans la police de l’atelier', async () => {
    await monterFeuille()
    const { container } = render(
      <div className="cal-coque">
        <MemoryRouter initialEntries={['/calepinage/7']}>
          <Routes><Route path="/calepinage/:id" element={(
            <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Calepinage 7"
              sousTitre="Lead · facture 900 MAD / mois" onExpert={() => {}} />
          )} /></Routes>
        </MemoryRouter>
      </div>,
    )
    expect(getComputedStyle(within(container).getByTestId('cal-projet-sous-titre')).fontFamily).toBe(POLICE)
  })

  it('la consigne #rp9-etat-vide (posée dans la carte MapLibre) est dans la police de l’atelier', async () => {
    await monterFeuille()
    document.body.innerHTML = '<div class="rp9-host cal-coque" data-avance="0"><div id="rp9-map" class="maplibregl-map">'
      + '<div id="rp9-etat-vide" style="position:absolute;left:50%;top:12px">1 · Localisez le toit</div></div></div>'
    expect(getComputedStyle(document.getElementById('rp9-etat-vide')).fontFamily).toBe(POLICE)
  })

  it('carte d’adresse flottante : sans aplat au repos (champ et bouton ombrés), fond et filet seulement en saisie', async () => {
    await monterFeuille()
    document.body.innerHTML = '<div class="rp9-host cal-coque" data-avance="0" data-sans-toit="1"><div class="cal-coque-scene">'
      + '<form id="rp9-search"><div class="relative"><input id="rp9-address"></div><button type="submit">Localiser</button></form></div></div>'
    const carte = document.getElementById('rp9-search')
    expect(getComputedStyle(carte).backgroundColor).toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/)
    expect(getComputedStyle(carte).boxShadow).toBe('none')
    expect(getComputedStyle(document.getElementById('rp9-address')).boxShadow).toBe('var(--shadow-md)')
    expect(getComputedStyle(carte.querySelector('button[type="submit"]')).boxShadow).toBe('var(--shadow-md)')
    // En saisie (jsdom garde ses styles calculés jusqu'à la prochaine mutation : la carte est reposée, puis le champ pris).
    const repos = document.body.innerHTML
    document.body.innerHTML = ''
    document.body.innerHTML = repos
    document.getElementById('rp9-address').focus()
    const enSaisie = document.getElementById('rp9-search')
    expect(enSaisie.matches(':focus-within')).toBe(true)
    expect(getComputedStyle(enSaisie).boxShadow).toBe('0 0 0 1px var(--cal-filet-fort), var(--shadow-md)')
    expect(getComputedStyle(enSaisie).backgroundColor).toBe('var(--card)')
  })
})

describe('Lot 69 — lead agricole : le bouton du haut mène au devis agricole', () => {
  it.each([
    [{ id: 7, reference: 'DEV-2026-0007' }, 'Ouvrir le devis agricole DEV-2026-0007', '/ventes/devis/7'],
    [null, 'Créer le devis agricole', '/ventes/devis/nouveau?lead=12&calepinage=1'],
    // Fiche passée en agricole, conception périmée : le critère servi du refus serveur prime.
    [null, 'Créer le devis agricole', '/ventes/devis/nouveau?lead=12&calepinage=1', 'residentiel', true],
  ])('devis agricole %o', async (devis, libelle, href, marche = 'agricole', requis = null) => {
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    api.resultat.mockResolvedValue({ data: {} })
    api.get.mockResolvedValue({ data: {} })
    const base = exempleContrat('calepinage', 'calepinage_design_context')
    const contexte = { ...base, devis_agricole_requis: requis, chiffrage: { ...base.chiffrage, marche },
      calepinage: { ...base.calepinage, lead: 12 }, cible: { ...base.cible, devis_agricole: devis } }
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/calepinage/1']}>
          <Routes><Route path="/calepinage/:id" element={(
            <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
              devisPossible={false} ecranProps={{ contexte, builderApi: { serializeLayout: () => ({ zones: [] }) } }} />
          )} /></Routes>
        </MemoryRouter>
      </Provider>,
    )
    const lien = within(screen.getByTestId('cal-barre-projet')).getByRole('link', { name: libelle })
    expect(lien).toHaveAttribute('href', href)
    expect(lien).toHaveAttribute('data-testid', 'cal-generer-devis-haut')
    expect(screen.queryByText(/Générer le devis/)).toBeNull()
  })
})

/* ACAL2177 — un onduleur enregistré (ou toute saisie électrique) ne crée aucune version : la coque relit le détail et
   affiche la plus récente des deux heures SERVIES. `publierMateriel` est ce que le client d'API publie après chaque POST
   `entree-electrique/` réussi, carte de l'étape et onglet Matériel compris. */
describe('ACAL2177 — l’heure de l’en-tête après une saisie électrique', () => {
  it('avant : l’heure de la version ; après la saisie publiée : l’heure de saisie servie', async () => {
    const DETAIL = exempleContrat('calepinage', 'calepinage_detail', 'exemple')
    const version = '2026-09-19T11:30:00Z'
    const saisie = '2026-09-19T15:45:00Z'
    const servi = (le) => ({ data: { ...DETAIL, versions: { ...DETAIL.versions, derniere_le: version }, saisie_electrique_le: le } })
    api.get.mockResolvedValue(servi(DETAIL.saisie_electrique_le))
    api.resultat.mockResolvedValue({ data: {} })
    render(
      <MemoryRouter initialEntries={['/calepinage/1']}>
        <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
          enregistrement={{ libelle: 'Enregistrer le calepinage', enregistreLe: null, modifiee: false, hydratee: true }} />
      </MemoryRouter>,
    )
    const barre = () => screen.getByTestId('cal-enregistrer-calepinage')
    await waitFor(() => expect(barre()).toHaveTextContent(formaterHeureBrouillon(version)))
    api.get.mockResolvedValue(servi(saisie))
    act(() => publierMateriel(9999)) // un autre calepinage : rien
    expect(barre()).toHaveTextContent(formaterHeureBrouillon(version))
    act(() => publierMateriel(1))
    await waitFor(() => expect(barre()).toHaveTextContent(formaterHeureBrouillon(saisie)))
  })
})

describe('Simulation à jour : la date dès que le calcul n’est pas du jour (P95-15)', () => {
  it('du jour : l’heure seule ; un autre jour : date et heure du Maroc ; illisible : rien', () => {
    const maintenant = new Date('2026-12-23T10:00:00Z')
    expect(formaterMomentCalcul('2026-12-23T03:48:00Z', maintenant)).toBe('03:48')
    expect(formaterMomentCalcul('2026-12-15T03:48:00Z', maintenant)).toBe('15/12/2026 à 03:48')
    expect(formaterMomentCalcul('', maintenant)).toBe('')
  })
})

/* T109 (téléphone) — placés ici : BandeauxCoque.test.jsx frôle 2 000 lignes. */
const feuille = (f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')
const poser = (texte) => { const s = document.createElement('style'); s.textContent = texte; document.head.appendChild(s); return s }

/* T109-1 — au téléphone, une raison écrite à la place d'un chiffre a sa propre rangée : « facture manquante » (puce Panneaux,
   TEL-FACTURE) et « surface refusée » (bande du Toit). jsdom n'évalue pas les requêtes de média : les règles « téléphone » des
   feuilles réelles sont appliquées à la main, puis les styles calculés lus. */
describe('T109-1 — au téléphone, la raison ne chevauche plus les chiffres voisins', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  const appliquer = (medias) => {
    const posees = ['49-jetons-v2.css', '50-coque-atelier.css', '51-etape-toit.css', '52-etape-panneaux.css', '56-coque-responsive.css']
      .map((f) => poser(feuille(f)))
    const regles = posees.flatMap((s) => [...s.sheet.cssRules]).filter((r) => medias.includes(r.media?.mediaText))
    expect(regles.length).toBeGreaterThan(0)
    poser(regles.flatMap((r) => [...r.cssRules].map((c) => c.cssText)).join('\n'))
  }
  const vu = (s) => getComputedStyle(document.querySelector(s))

  it('390 px, facture manquante : Production passe seule sur sa ligne, sous Panneaux et Puissance (kWc)', () => {
    appliquer(['(max-width: 639px)', '(max-width: 1023px)'])
    document.body.innerHTML = `<div class="rp9-host cal-coque" data-expert="0"><div class="cal-coque-sur-carte">
      <div class="cal-carte-flottante cal-pan-puce"><div class="cal-indicateur cal-pan-puce-garde">Panneaux</div>
      <div class="cal-indicateur cal-pan-puce-garde">17,16 kWc</div><div class="cal-indicateur cal-pan-puce-garde cal-pan-puce-ligne">
      <span class="cal-indicateur-valeur">non calculée : renseignez la facture</span></div></div></div></div>`
    expect(vu('.cal-pan-puce').flexWrap).toBe('wrap')
    expect(vu('.cal-pan-puce-ligne').flexBasis).toBe('100%')
    expect(vu('.cal-pan-puce-ligne').order).toBe('1')
    expect(vu('.cal-indicateur-valeur').whiteSpace).toBe('normal')
  })

  it.each([['(max-width: 639px)'], ['(min-width: 640px) and (max-width: 1023px)']])('surface refusée, média %s', (requete) => {
    appliquer([requete])
    document.body.innerHTML = `<div class="rp9-host cal-coque" data-expert="0"><div class="cal-coque-sur-carte">
      <div class="cal-carte-flottante cal-sur-carte-resume" data-raison="1"><div>a</div><div>b</div><div>c</div>
      <p class="cal-raison-valeur">Surface du toit refusée — un motif long</p></div></div></div>`
    expect(vu('.cal-sur-carte-resume').flexWrap).toBe('wrap')
    expect(vu('.cal-sur-carte-resume').height).not.toBe('62px')
    expect(vu('.cal-raison-valeur').display).toBe('block')
    expect(vu('.cal-raison-valeur').flexBasis).toBe('100%')
    expect(vu('.cal-raison-valeur').whiteSpace).toBe('normal')
  })
})

/* T109-2 — téléphone couché (844 × 390) : le corps de la feuille de droite garde une hauteur utile. Mêmes moyens que
   ci-dessus : les règles des requêtes de média concernées sont appliquées à la main, dans l'ordre des feuilles. */
describe('T109-2 — écran couché et bas : la tête de la feuille de droite se replie, le corps défile', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  const COUCHE = '(min-width: 640px) and (max-width: 1279px) and (max-height: 520px)'
  it('en-tête réduit au titre, pied à 44 px, corps défilant, poignée dans la feuille', () => {
    const posees = ['49-jetons-v2.css', '50-coque-atelier.css', '56-coque-responsive.css']
      .map((f) => poser(feuille(f)))
    const toutes = posees.flatMap((s) => [...s.sheet.cssRules])
    expect(toutes.some((r) => r.media?.mediaText === COUCHE)).toBe(true)
    const requetes = ['(min-width: 640px)', '(max-width: 1279px)', '(min-width: 640px) and (max-width: 1279px)', COUCHE]
    poser(toutes.filter((r) => requetes.includes(r.media?.mediaText)).flatMap((r) => [...r.cssRules].map((c) => c.cssText)).join('\n'))
    document.body.innerHTML = `<div class="rp9-host cal-coque" data-expert="0"><aside class="cal-panneau-etape">
      <button class="cal-tiroir-poignee" data-bord="gauche"></button>
      <div class="cal-panneau-etape-tete"><div class="cal-progression-etapes"></div><p class="cal-panneau-etape-rang">Étape 1 sur 5</p>
      <h2 class="cal-panneau-etape-titre">Le toit</h2></div>
      <div class="cal-panneau-etape-corps">réglages</div>
      <div class="cal-panneau-etape-pied"><button class="cal-bouton-or-plein">Poser les panneaux</button></div></aside></div>`
    const vu = (s) => getComputedStyle(document.querySelector(s))
    expect(vu('.cal-progression-etapes').display).toBe('none')
    expect(vu('.cal-panneau-etape-rang').position).toBe('absolute')
    expect(vu('.cal-panneau-etape-titre').fontSize).toBe('1rem')
    expect(vu('.cal-panneau-etape-tete').paddingTop).toBe('8px')
    expect(vu('.cal-bouton-or-plein').height).toBe('44px')
    expect(vu('.cal-panneau-etape-corps').overflowY).toBe('auto')
    expect(vu('.cal-panneau-etape-corps').minHeight).toBe('0px')
    expect(vu('.cal-panneau-etape-pied').overflowY).toBe('auto')
    expect(vu('.cal-tiroir-poignee').top).not.toBe('280px')
  })
})

/* T109-6 — téléphone : le bandeau du projet tient en deux rangées (retour · nom · mode · entrée, puis enregistrer · devis). */
describe('T109-6 — au téléphone le bandeau du projet tient en deux rangées', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  it('enregistrement et devis partagent la seconde rangée ; mode et entrée restent sur la première', () => {
    const posees = ['49-jetons-v2.css', '50-coque-atelier.css', '56-coque-responsive.css', '58-telephone.css']
      .map((f) => poser(feuille(f)))
    poser(posees.flatMap((s) => [...s.sheet.cssRules])
      .filter((r) => ['(max-width: 639px)', 'all and (max-width: 639px)'].includes(r.media?.mediaText))
      .flatMap((r) => [...r.cssRules].map((c) => c.cssText)).join('\n'))
    document.body.innerHTML = `<div class="rp9-host cal-coque"><header class="cal-barre-projet">
      <a class="cal-retour"></a><h1 class="cal-projet"><span class="cal-projet-titre">Calepinage 890 — Casablanca</span></h1>
      <span class="cal-barre-espace"></span><a class="cal-barre-entree"></a>
      <div class="cal-barre-enregistrement"><span class="cal-etat-modifie">Modifications non enregistrées</span><button></button></div>
      <div class="cal-segmente"></div><button class="cal-bouton-devis"></button><div class="cal-devis-a-jour"></div></header></div>`
    const vu = (s) => getComputedStyle(document.querySelector(s))
    const rang = (s) => Number(vu(s).order)
    const coupure = rang('.cal-barre-espace')
    for (const s of ['.cal-retour', '.cal-projet', '.cal-segmente', '.cal-barre-entree']) expect(rang(s)).toBeLessThan(coupure)
    for (const s of ['.cal-barre-enregistrement', '.cal-bouton-devis', '.cal-devis-a-jour']) expect(rang(s)).toBeGreaterThan(coupure)
    expect(rang('.cal-barre-enregistrement')).toBeLessThan(rang('.cal-bouton-devis'))
    expect(vu('.cal-barre-enregistrement').flexDirection).toBe('column')
    expect(vu('.cal-barre-enregistrement').flexBasis).toBe('0%')
    expect(vu('.cal-projet-titre').whiteSpace).toBe('normal')
  })
})

describe('T109-9 — au téléphone, date du soleil entière, liens de 44 px ; couché, la pile de zoom tient', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  const appliquer = (medias) => {
    const posees = ['49-jetons-v2.css', '50-coque-atelier.css', '52-etape-panneaux.css', '56-coque-responsive.css', '58-telephone.css']
      .map((f) => poser(feuille(f)))
    poser(posees.flatMap((s) => [...s.sheet.cssRules]).filter((r) => medias.includes(r.media?.mediaText))
      .flatMap((r) => [...r.cssRules].map((c) => c.cssText)).join('\n'))
  }
  const vu = (s) => getComputedStyle(document.querySelector(s))

  it('390 px : la date du curseur prend sa propre ligne, les deux liens font 44 px', () => {
    appliquer(['(max-width: 639px)', 'all and (max-width: 639px)', 'all and (max-width: 639px), all and (pointer: coarse)'])
    document.body.innerHTML = `<div class="rp9-host cal-coque"><div class="cal-pan-curseur-tete"><span>8 h</span>
      <strong>21 décembre · 12 h</strong><span>16 h</span></div><p><a class="cal-pan-lien">Renseigner la facture du lead</a></p>
      <details class="cal-pan-section"><summary class="cal-pan-titre">Personnaliser la disposition</summary></details></div>`
    expect(vu('.cal-pan-curseur-tete').flexWrap).toBe('wrap')
    expect(vu('.cal-pan-curseur-tete > strong').whiteSpace).toBe('normal')
    expect(vu('.cal-pan-curseur-tete > strong').flexBasis).toBe('100%')
    expect(vu('a.cal-pan-lien').minHeight).toBe('44px')
    expect(vu('summary.cal-pan-titre').minHeight).toBe('44px')
  })

  it('844 × 390 : + et − côte à côte, plein écran à leur gauche, la carte « Soleil » se tait', () => {
    appliquer(['all and (min-width: 640px) and (max-width: 1279px) and (max-height: 520px)'])
    document.body.innerHTML = `<div class="rp9-host cal-coque" data-avance="0"><div class="rp9-map-wrap">
      <div class="maplibregl-ctrl-top-right"><div class="maplibregl-ctrl maplibregl-ctrl-group"><button></button><button></button></div></div>
      <button class="rp9-chip rp9-carte-puce cal-carte-plein-ecran"></button></div>
      <div class="cal-coque-sur-carte"><div class="cal-toit-soleil"></div></div></div>`
    expect(vu('.maplibregl-ctrl-group').display).toBe('flex')
    expect(vu('.cal-carte-plein-ecran').right).toContain('96px')
    expect(vu('.cal-carte-plein-ecran').top).not.toContain('89px')
    expect(vu('.cal-toit-soleil').display).toBe('none')
  })
})

describe('T109-1 — la case garde le mot court, la raison entière se lit à part', () => {
  const motif = 'Données insuffisantes pour dimensionner le devis : renseignez la facture du lead.'
  it('sépare « non calculée : motif » et « refusée — motif »', () => {
    expect(separerRaison('Production · hors ombres proches', `non calculée : ${motif}`))
      .toEqual({ court: 'non calculée', raison: `Production non calculée : ${motif}` })
    expect(separerRaison('Surface du toit', 'refusée — le tracé dépasse 10 hectares'))
      .toEqual({ court: 'refusée', raison: 'Surface du toit refusée — le tracé dépasse 10 hectares' })
  })
  it('laisse une valeur chiffrée, ou sans motif, telle quelle', () => {
    for (const valeur of ['17,16 kWc', 'non calculée', null, undefined, 24]) expect(separerRaison('Production', valeur)).toBeNull()
  })
})
