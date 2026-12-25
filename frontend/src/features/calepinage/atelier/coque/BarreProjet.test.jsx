/* Nouveau fichier car : aucun test existant ne porte `BarreProjet` (ACAL2023).
   « Montrer au client » s'ouvre depuis la barre : l'entrée ne porte AUCUN chiffre et ne calcule AUCUNE estimation — elle ouvre la
   vue client (`/calepinage/:id/client`), qui lit la conception courante servie (client/VueClient.test.jsx, ACAL2023). */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within, act } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import BarreProjet from './BarreProjet'
import { separerRaison } from './raisonValeur'
import { sousTitrePose } from './projet'
import CoqueAtelier from './CoqueAtelier'
import { PART_VOLUME_ATELIER } from '@roofpro/cadrageToit'
import { SCENE_COURTE_PX, SCENE_COURTE_RETOUR_PX, hauteurSceneUtile, margesCouvertes, sceneEstCourte, placementPile, PILE_ZOOM_PX,
  PILE_PLEIN_ECRAN_PX, PILE_BOUSSOLE_PX, PILE_BOUSSOLE_DECALAGE_PX, placementTelephone, TOIT_MIN_PX, ORDRE_DE_REPLI,
  PART_CADRAGE_TELEPHONE, ZONE_TOIT_MIN_PX, HAUTEUR_PUCE_PX, hauteurSuffisante } from './cadrageZoneLibre'
import BandeauDevisLie from './BandeauDevisLie'
import BandeauBrouillon from '../BandeauBrouillon'
import { CarteSoleil } from './etapes/EtapePanneaux'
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

const boite = (el, [x, y, r, b]) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: r, bottom: b, width: r - x, height: b - y, x, y }) }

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

describe('FERMETURE — sous-titre « — enregistré : … » : le chiffre enregistré ne se coupe pas', () => {
  it('le sous-titre qui porte la mention est marqué, et la feuille 56b le laisse passer à la ligne', () => {
    render(<MemoryRouter><BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa"
      sousTitre="20 panneaux · 14,20 kWc — enregistré : 21 panneaux · 14,91 kWc" onExpert={() => {}} /></MemoryRouter>)
    expect(screen.getByTestId('cal-projet-sous-titre')).toHaveAttribute('data-enregistre', '1')
    const feuille = readFileSync('src/styles/calepinage/56b-coque-fermeture.css', 'utf8')
    expect(feuille).toMatch(/\.cal-projet-sous-titre\[data-enregistre\] \{[^}]*white-space: normal/)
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

/* UN-CHIFFRE-ENTETE (rejeu 3, 4a) — entre l'enregistrement et la relecture de `resultat/`, la réponse tenue est celle de
   l'ANCIENNE pose : l'en-tête ne la dit pas quand la pose à l'écran est autre (la règle de l'étape Panneaux, `autrePose`). */
describe('UN-CHIFFRE-ENTETE — après l’enregistrement, l’en-tête ne dit plus la pose servie d’avant', () => {
  it.each([
    ['autre compte', 14, 9.94],
    ['même compte, autre module', 12, 6],
  ])('%s : rien de l’ancienne pose pendant la relecture, puis la nouvelle', async (_nom, panneaux, kwc) => {
    const exemple = exempleContrat('calepinage', 'calepinage_resultat', 'exemple') // 12 panneaux · 8,64 kWc
    let servir
    api.resultat.mockResolvedValue({ data: exemple })
    api.get.mockResolvedValue({ data: { ...exempleContrat('calepinage', 'calepinage_detail', 'exemple'), layout_nb_panneaux: panneaux } })
    let pose = { panneaux: 12, kwc: 8.64 }
    const builderApi = { serializeLayout: () => ({ zones: [{ geometry: {
      panels: Array.from({ length: pose.panneaux }, () => ({})), count: pose.panneaux, kwc: pose.kwc } }] }) }
    const { Provider } = await import('react-redux')
    const { configureStore } = await import('@reduxjs/toolkit')
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: ['calepinage_gerer'] }) => s } })
    const coque = (le, modifiee) => (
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
    const sousTitre = () => screen.queryByTestId('cal-projet-sous-titre')?.textContent ?? ''
    const { rerender } = render(coque('2026-12-24T09:00:00Z', false))
    await waitFor(() => expect(sousTitre()).toMatch(/8,64 kWc/))
    pose = { panneaux, kwc }
    rerender(coque('2026-12-24T09:00:00Z', true)) // le geste, pas encore enregistré : la nouvelle pose est à l'écran
    await waitFor(() => expect(sousTitre()).toMatch(new RegExp(`${kwc.toFixed(2).replace('.', ',')} kWc.*enregistré :`)), { timeout: 5_000 })
    api.resultat.mockImplementation(() => new Promise((r) => { servir = r }))
    rerender(coque('2026-12-24T09:05:00Z', false))
    expect(sousTitre()).not.toMatch(/8,64/)
    await waitFor(() => expect(servir).toBeTypeOf('function'))
    await act(async () => { servir({ data: { ...exemple, pose: { ...exemple.pose, total_modules: panneaux, kwc } } }) })
    await waitFor(() => expect(sousTitre()).toMatch(new RegExp(`${panneaux} panneaux · ${kwc.toFixed(2).replace('.', ',')} kWc`)))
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

  // CALX387 — à 1280 px la phrase « devis refusé » (15rem) prenait la place du nom : Guidé | Expert partait dans « Plus » et
  // le bouton « Expert » ne se cliquait plus. Au bureau elle a un plancher (`.cal-barre-motif`) : elle cède, les boutons restent.
  describe('CALX387 : un motif au repos ne chasse pas Guidé | Expert', () => {
    const rendreRefus = () => render(
      <MemoryRouter initialEntries={['/calepinage/7']}>
        <Routes><Route path="/calepinage/:id" element={(
          <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa Les Orangers — Toiture Sud Est 40c"
            onExpert={() => {}} onDevis={() => {}} refusDevis="Aucun panneau posé : posez des panneaux à l’étape « Panneaux »." />
        )} /></Routes>
      </MemoryRouter>,
    )
    const mesurer = (plancher) => {
      const style = document.createElement('style')
      style.textContent = plancher ? `.cal-barre-motif { min-width: ${plancher}; }` : ''
      document.head.appendChild(style)
      const restaurer = simulerLargeurs({ bandeau: 1246, contenu: 1246, titre: 150, naturel: 382, espace: 0 })
      try {
        rendreRefus()
        relire(); relire(); relire()
        const bandeau = screen.getByTestId('cal-barre-projet')
        expect(within(bandeau).getByTestId('cal-devis-refus-connu-haut')).toHaveClass('cal-barre-attente', 'cal-barre-motif')
        return { plus: bandeau.querySelector('.cal-barre-plus'), expert: within(bandeau).getByRole('button', { name: 'Expert' }) }
      } finally { restaurer(); style.remove() }
    }

    it('au bureau (plancher posé) : aucun menu « Plus », « Expert » reste dans le bandeau', () => {
      const { plus, expert } = mesurer('112px')
      expect(plus).toBeNull()
      expect(expert.closest('.cal-barre-plus')).toBeNull()
      const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
      expect(css).toMatch(/@media \(min-width: 1024px\) \{\s*\.cal-coque \.cal-barre-motif \{ min-width: 7rem; \}/)
    })

    it('sans plancher (sous 1 024 px) : le repli est celui d’avant', () => {
      expect(mesurer(null).plus).not.toBeNull()
    })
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

/* TEL-390 (rejeu 3, point 8) — au téléphone, la poignée qui porte les valeurs prend la largeur de son texte (96 px sinon :
   le résumé débordait à droite, 413 px pour 390) ; « N à régler » passe sous lui s'il manque de place. */
describe('TEL-390 — le résumé de la poignée tient dans l’écran', () => {
  let css = ''
  const regles = (selecteur) => css.split('\n').filter((l) => l.trim().startsWith(`${selecteur} {`)).join(' ')
  it('la poignée suit la largeur du texte et passe à la ligne au besoin', async () => {
    const { readFileSync } = await import('node:fs')
    css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    expect(regles('.cal-coque .cal-tiroir-poignee:has(.cal-tiroir-resume)')).toMatch(/[{;] width: auto;/)
    expect(regles('.cal-coque .cal-tiroir-poignee:has(.cal-tiroir-resume)')).toContain('flex-wrap: wrap')
  })
})

/* Lot 50 (CI 50534152399, ACAL1824 à 820 × 1180) — la pile publiée à la tablette (zoom, plein écran, boussole) couvrait un
   sommet du toit cadré : le toit se cadre désormais à gauche de sa colonne. */
describe('Lot 50 — margesCouvertes : le toit se cadre hors de la colonne de la pile publiée (tablette)', () => {
  afterEach(() => { document.body.innerHTML = '' })
  const poser = (pile) => {
    document.body.innerHTML = `<div class="cal-coque"${pile ? ` data-pile="${pile}" data-pile-boussole="1"` : ''}>
      <nav data-testid="cal-rail-etapes"></nav><div id="rp9-map" class="maplibregl-map"><div class="maplibregl-ctrl-top-right"></div>
      <div id="rp9-compass"></div></div></div>`
    boite(document.querySelector('[data-testid="cal-rail-etapes"]'), [0, 1116, 820, 1180])
    boite(document.getElementById('rp9-map'), [0, 100, 820, 1100])
    boite(document.querySelector('.maplibregl-ctrl-top-right'), [782, 300, 811, 389])
    boite(document.getElementById('rp9-compass'), [760, 441, 804, 485])
  }
  it('pile posée avec sa boussole : marge droite = colonne la plus à gauche (boussole) + écart', () => {
    poser('posee')
    expect(margesCouvertes(document).droite).toBe(820 - 760 + 8)
  })
  it('pile masquée ou non publiée : la marge droite ne change pas', () => {
    poser('masquee')
    expect(margesCouvertes(document).droite).toBe(0)
    poser(null)
    expect(margesCouvertes(document).droite).toBe(0)
  })
})

/* Lot 49 — la VRAIE feuille 56 sous le placement (règles sans média : `data-pl` n'existe qu'au téléphone). */
describe('Lot 49 — feuille 56 : les pièces prennent leur rang, les pièces repliées ne sont plus peintes', () => {
  const style = () => {
    const s = document.createElement('style')
    s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    document.head.appendChild(s)
    return s
  }
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })

  it('rangs : la rangée d’adresse et les chiffres en haut, la barre d’outils et « Raccorder » en bas, au px publié', () => {
    style()
    document.body.innerHTML = `<div class="cal-coque" data-etape="toit" data-avance="0" data-sans-toit="1" data-pl="1" data-pl-adresse="posee"
      data-pl-outils="posee" data-pl-resume="posee" data-pl-raccorder="posee"><div id="rp9-studio-scene" class="cal-coque-scene"
      style="--cal-pl-adresse: 52px; --cal-pl-outils: 8px; --cal-pl-resume: 116px; --cal-pl-raccorder: 72px; --cal-statut-bande: 44px">
      <form id="rp9-search"></form><div class="cal-coque-sur-carte"><div class="cal-sur-carte-resume"></div>
      <div class="cal-barre-outils-carte"></div><div class="cel-barre"></div></div></div></div>`
    const vu = (s) => getComputedStyle(document.querySelector(s))
    expect(vu('#rp9-search').top).toBe('var(--cal-pl-adresse)')
    expect(vu('.cal-barre-outils-carte').bottom).toBe('var(--cal-pl-outils)')
    expect(vu('.cel-barre').bottom).toBe('var(--cal-pl-raccorder)')
    expect(vu('.cal-sur-carte-resume').top).toBe('calc(var(--cal-pl-resume) - var(--cal-statut-bande))')
  })

  it('repliées : pastille masquée (display none), chiffres et adresse masqués (plus peints ni touchables)', () => {
    style()
    document.body.innerHTML = `<div class="cal-coque" data-etape="toit" data-pl="1" data-pl-statut="masquee" data-pl-resume="masquee"
      data-pl-adresse="masquee" data-pl-legende="masquee" data-pl-outils="masquee"><div id="rp9-studio-scene"><div class="cal-coque-statut" data-masque="0">
      <span id="rp9-status">Toit tracé.</span></div><form id="rp9-search"></form><div class="cal-coque-sur-carte">
      <div class="cal-sur-carte-resume"></div><div class="cel-legende"></div><div class="cal-barre-outils-carte"></div></div></div></div>`
    const vu = (s) => getComputedStyle(document.querySelector(s))
    expect(vu('.cal-coque-statut').display).toBe('none')
    for (const s of ['.cal-sur-carte-resume', '#rp9-search', '.cel-legende', '.cal-barre-outils-carte']) {
      expect(vu(s).visibility, s).toBe('hidden')
      expect(vu(s).pointerEvents, s).toBe('none')
    }
  })

  it('carte du soleil ouverte sans place (`masquee`) : ni la carte ni le lecteur ne sont peints ; puce masquée : pas de puce', () => {
    style()
    document.body.innerHTML = `<div class="cal-coque" data-pl="1" data-pl-soleil="masquee" data-pl-lecteur="masquee" data-pl-puce="masquee">
      <div class="cal-carte-soleil" data-ouvert="1"><div class="cal-pan-legende"></div><div class="cal-pan-lecteur"></div>
      <button class="cal-soleil-puce"></button></div></div>`
    for (const s of ['.cal-pan-legende', '.cal-pan-lecteur', '.cal-soleil-puce']) expect(getComputedStyle(document.querySelector(s)).display, s).toBe('none')
  })

  it('consigne du tracé : posée à son rang publié (sous la pastille), masquée sans plus être peinte ni touchable', () => {
    style()
    document.body.innerHTML = `<div class="cal-coque rp9-host" data-avance="0" data-pl="1" data-pl-consigne="posee"><div id="rp9-studio-scene"
      style="--cal-pl-consigne: 116px; --cal-statut-bande: 44px"><div class="rp9-map-wrap"><div id="rp9-etat-vide"></div></div></div></div>`
    const vu = () => getComputedStyle(document.getElementById('rp9-etat-vide'))
    expect(vu().top).toBe('calc(var(--cal-pl-consigne) - var(--cal-statut-bande))')
    document.querySelector('.cal-coque').setAttribute('data-pl-consigne', 'masquee')
    expect(vu().visibility).toBe('hidden')
    expect(vu().pointerEvents).toBe('none')
  })

  it('barre du tracé (Expert) : posée à son rang publié au-dessus de la consigne, plus au-dessus du tiroir', () => {
    style()
    document.body.innerHTML = `<div class="cal-coque rp9-host" data-expert="1" data-pl="1" data-pl-consigne="posee" data-pl-trace="posee">
      <div id="rp9-studio-scene" style="--cal-pl-trace: 8px; --cal-pl-consigne: 60px; --cal-statut-bande: 0px"><div class="rp9-map-wrap">
      <div id="rp9-etat-vide"></div><div id="barre"><button id="rp9-finish"></button><button id="rp9-undo-point"></button></div></div></div></div>`
    const vu = () => getComputedStyle(document.getElementById('barre'))
    expect(vu().top).toBe('calc(var(--cal-pl-trace) - var(--cal-statut-bande))')
    expect(vu().bottom).toBe('auto')
    document.querySelector('.cal-coque').removeAttribute('data-pl-trace')
    expect(vu().top).not.toBe('calc(var(--cal-pl-trace) - var(--cal-statut-bande))')
  })

  it('pastille compacte : une ligne', () => {
    style()
    document.body.innerHTML = `<div class="cal-coque" data-pl="1" data-pl-statut="compacte"><div id="rp9-studio-scene">
      <div class="cal-coque-statut" data-masque="0"><span id="rp9-status">Toit tracé.</span></div></div></div>`
    expect(getComputedStyle(document.getElementById('rp9-status')).webkitLineClamp ?? getComputedStyle(document.getElementById('rp9-status')).getPropertyValue('-webkit-line-clamp')).toBe('1')
  })
})

/* Lot 49 — bandeau « Brouillon non enregistré du … » au téléphone (ToitureDesign.jsx, classes seules ; il est rendu DANS le
   bandeau d'alertes de la coque) : le titre se lit EN ENTIER (il passe à la ligne, jamais de points de suspension) et les
   boutons restent dans l'écran. CI 50498196658 (ACAL1824) : les règles du bandeau d'alertes (une ligne, colonne au
   téléphone, scène courte) l'emportaient sur celles du lot 49 ; la rangée des actions partait en seconde colonne
   (« Reprendre » centré en x 661 sur 390). Les VRAIES feuilles 50 et 56, avec toutes ces règles en lice ; la largeur se
   mesure en e2e. */
describe('Lot 49 — bandeau du brouillon au téléphone : titre entier, boutons dans l’écran', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  it('dans le bandeau d’alertes (scène courte, replié) : grille, titre entier, détail replié non peint, deux boutons de 44 px côte à côte', () => {
    for (const f of ['50-coque-atelier.css', '56-coque-responsive.css']) {
      const s = document.createElement('style')
      s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')
      document.head.appendChild(s)
    }
    document.body.innerHTML = `<div class="cal-coque" data-pl="1" data-scene-courte="1"><div class="cal-coque-alertes" data-deplie="0">
      <div class="cal-coque-alertes-contenu"><div class="cal-brouillon-bandeau" data-testid="cal-brouillon-bandeau">
      <p class="cal-brouillon-titre">Brouillon non enregistré du 05/12/2026 à 14:10</p><p data-testid="cal-brouillon-detail" role="status">Un brouillon…</p>
      <button data-testid="cal-brouillon-detail-toggle" aria-expanded="false">Voir le détail</button>
      <div class="cal-brouillon-actions"><button class="cal-brouillon-bouton">Reprendre le brouillon</button>
      <button class="cal-brouillon-bouton">Effacer ce brouillon</button></div></div></div></div></div>`
    const vu = (s) => getComputedStyle(document.querySelector(s))
    expect(vu('.cal-brouillon-bandeau').display).toBe('grid')
    const titre = vu('.cal-brouillon-titre')
    expect(titre.whiteSpace).toBe('normal')
    expect(titre.textOverflow).not.toBe('ellipsis')
    expect(titre.overflowWrap).toBe('anywhere')
    expect(titre.maxWidth).toBe('none')
    // CI 50508888148 : la règle non stratifiée de la scène courte (« > p { display:block } ») peignait le détail replié
    // (le `hidden` de Tailwind est dans une couche) : bandeau de 307 px, adresse sous le bandeau. Replié = non peint.
    expect(vu('[data-testid="cal-brouillon-detail"]').display).toBe('none')
    // Les actions ne forment plus une boîte : les deux boutons sont des cases de la grille, côte à côte (rangée 3).
    expect(vu('.cal-brouillon-actions').display).toBe('contents')
    const [reprendre, effacer] = document.querySelectorAll('.cal-brouillon-bouton')
    expect(getComputedStyle(reprendre).gridColumn).toMatch(/^1/)
    expect(getComputedStyle(effacer).gridColumn).toMatch(/^2/)
    document.querySelector('[data-testid="cal-brouillon-detail-toggle"]').setAttribute('aria-expanded', 'true')
    expect(vu('[data-testid="cal-brouillon-detail"]').display).not.toBe('none')
    const bouton = vu('.cal-brouillon-bouton')
    expect(bouton.whiteSpace).toBe('normal')
    expect(bouton.minWidth).toBe('0px')
    expect(bouton.minHeight).toBe('44px')
    // ACAL2155 — hauteur libre (jamais fixée) : un libellé long passe à la ligne DANS le bouton. La date, elle, vit dans le titre.
    expect(getComputedStyle(reprendre).height).not.toMatch(/px$/)
  })

  // CI 50508888148 (ACAL1824, « Site non localisé », 390 × 664) — la carte passait sous le tiroir replié : la marge basse du
  // cadrage (tiroir + barre d'outils) dépassait la borne de 60 % du moteur (zoneLibre.ts::borneMarge) et le toit se cadrait
  // sous la barre d'outils. Tiroir replié, la carte finit au haut du tiroir ; déplié, elle ne bouge pas.
  it('tiroir replié : la carte finit au haut du tiroir (--cal-pl-dessous) ; déplié ou plein écran, elle ne bouge pas', () => {
    for (const f of ['50-coque-atelier.css', '56-coque-responsive.css']) {
      const s = document.createElement('style')
      s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')
      document.head.appendChild(s)
    }
    const monter = (deplie, plein = '0') => {
      document.body.innerHTML = `<div class="cal-coque" data-pl="1"><div class="cal-coque-scene" id="rp9-studio-scene" style="--cal-pl-dessous: 96px">
        <div class="rp9-map-wrap" data-plein-ecran="${plein}"></div></div><aside class="cal-panneau-etape" data-tiroir="1" data-deplie="${deplie}"></aside></div>`
      return getComputedStyle(document.querySelector('.rp9-map-wrap')).marginBottom
    }
    expect(monter('0')).toMatch(/cal-pl-dessous|96px/)
    expect(monter('1')).not.toMatch(/cal-pl-dessous|96px/)
    expect(monter('0', '1')).not.toMatch(/cal-pl-dessous|96px/)
  })
})

/* Rejeu 18 (code 619773feb) — la pile de zoom et la boussole entrent dans le placement (cadrageZoneLibre.js::placementPile).
   Téléphone (1980, 390 × 664, simulation périmée) : la pile couvrait la barre d'outils (44 × 25, 44 × 31) et le tiroir la
   coupait (44 × 5). Tablette (820 × 1180) : le résumé couvrait + et − (44 × 44) et la boussole (44 × 29), la consigne
   mordait la pile (13 × 12). Les recouvrements à l'écran se mesurent en e2e (calepinage-mesures-ecran.spec.js). */
describe('Rejeu 18 — placementPile : la pile de zoom et la boussole se posent dans la zone libre', () => {
  const COLONNE = { gauche: 758, droite: 804 }
  const elements = (p) => {
    if (p.etat === 'masquee') return []
    const r = [{ nom: 'zoom', haut: p.haut, bas: p.haut + PILE_ZOOM_PX }]
    if (p.etat === 'posee') r.push({ nom: 'plein', haut: p.haut + PILE_ZOOM_PX, bas: p.haut + PILE_ZOOM_PX + PILE_PLEIN_ECRAN_PX })
    if (p.boussole) r.push({ nom: 'boussole', haut: p.haut + PILE_BOUSSOLE_DECALAGE_PX, bas: p.haut + PILE_BOUSSOLE_DECALAGE_PX + PILE_BOUSSOLE_PX })
    return r
  }
  const touche = (p, obstacles) => elements(p).flatMap((e) => obstacles.filter((o) => o.gauche < COLONNE.droite && o.droite > COLONNE.gauche
    && o.haut < e.bas && o.bas > e.haut).map((o) => `${e.nom}×${o.nom}`))

  it('téléphone : la pile se pose en haut de la zone libre, au-dessus de la bande du bas et du tiroir', () => {
    const p = placementPile({ haut: 122, bas: 318 })
    expect(p).toMatchObject({ etat: 'posee', haut: 122, boussole: false })
    expect(p.haut + p.hauteur).toBeLessThanOrEqual(318)
  })

  it('téléphone, zone courte : la puce plein écran cède d’abord (+ et − seuls), puis toute la pile ; jamais sous le bas', () => {
    expect(placementPile({ haut: 122, bas: 230 })).toMatchObject({ etat: 'compacte', haut: 122, hauteur: PILE_ZOOM_PX })
    expect(placementPile({ haut: 122, bas: 200 })).toMatchObject({ etat: 'masquee', haut: null })
    for (let bas = 100; bas <= 400; bas += 7) {
      const p = placementPile({ haut: 122, bas })
      if (p.etat !== 'masquee') expect(p.haut + p.hauteur, `bas ${bas}`).toBeLessThanOrEqual(bas)
    }
  })

  it('tablette, simulation périmée : sous le résumé agrandi et la consigne, la boussole sous la puce, rien ne se touche', () => {
    const obstacles = [
      { nom: 'resume', haut: 92, bas: 214, gauche: 16, droite: 804 },
      { nom: 'consigne', haut: 92, bas: 150, gauche: 300, droite: 770 },
      { nom: 'hors-colonne', haut: 300, bas: 400, gauche: 16, droite: 300 },
      { nom: 'outils', haut: 900, bas: 956, gauche: 16, droite: 804 },
    ]
    const p = placementPile({ haut: 166, bas: 992, obstacles, colonne: COLONNE, boussole: true, milieu: 500 })
    expect(p).toMatchObject({ etat: 'posee', boussole: true, haut: 222 })
    expect(touche(p, obstacles)).toEqual([])
    expect(PILE_BOUSSOLE_DECALAGE_PX).toBeGreaterThanOrEqual(PILE_ZOOM_PX + PILE_PLEIN_ECRAN_PX)
  })

  it('tablette : une pièce dans la colonne sous le résumé repousse la pile ; à l’étroit la boussole cède, puis la puce', () => {
    const resume = { nom: 'resume', haut: 92, bas: 214, gauche: 16, droite: 804 }
    const legende = { nom: 'legende', haut: 260, bas: 320, gauche: 600, droite: 804 }
    const p = placementPile({ haut: 166, bas: 992, obstacles: [resume, legende], colonne: COLONNE, boussole: true, milieu: 200 })
    expect(p.haut).toBe(328)
    expect(touche(p, [resume, legende])).toEqual([])
    expect(placementPile({ haut: 166, bas: 400, obstacles: [resume], colonne: COLONNE, boussole: true, milieu: 200 }))
      .toMatchObject({ etat: 'posee', boussole: false, haut: 222 })
    expect(placementPile({ haut: 166, bas: 330, obstacles: [resume], colonne: COLONNE, boussole: true, milieu: 200 }))
      .toMatchObject({ etat: 'compacte', boussole: false, haut: 222 })
  })

  it('feuille 56 : la pile, la puce et la boussole suivent --cal-pile-haut au téléphone et à la tablette ; repliées, elles se taisent', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    expect(css).toMatch(/\[data-pl='1'\]\[data-pile\] \.maplibregl-ctrl-top-right \{ top: var\(--cal-pile-haut\); \}/)
    expect(css).toMatch(/\[data-pile\] \.maplibregl-ctrl-top-right \{ top: max\(calc\(var\(--cal-libre-haut\) \+ 74px\), var\(--cal-pile-haut, 0px\)\); \}/)
    expect(css).toMatch(/\[data-pile-boussole='1'\]\[data-etape\] #rp9-compass \{[^}]*\+ 141px\)/)
    expect(css).toMatch(/\[data-pile='compacte'\] \.rp9-chip\.rp9-carte-puce\.cal-carte-plein-ecran/)
    expect(css).toMatch(/\[data-pile='masquee'\] \.maplibregl-ctrl-top-right/)
    expect(css).toMatch(/\[data-pile-boussole='0'\] #rp9-compass/)
    expect(PILE_BOUSSOLE_DECALAGE_PX).toBe(141)
  })
})

/* Lot 48 — la VRAIE feuille 56 (règles sans média : le drapeau n'existe qu'au téléphone) : la puce paraît et masque la
   carte du soleil sur une scène courte, l'ouvre au toucher, et reste muette hors scène courte. */
describe('Lot 48 — feuille 56 : la puce du soleil et la carte repliée', () => {
  const styles = []
  afterEach(() => { styles.splice(0).forEach((s) => s.remove()); cleanup() })
  function monter(courte) {
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    document.head.appendChild(style)
    styles.push(style)
    // Lot 49 — la puce est posée par LE placement (`data-pl-soleil="puce"`, `data-pl-puce="posee"`), plus par la scène courte.
    render(<div className="cal-coque" data-expert="0" data-pl="1" data-pl-soleil={courte === '1' ? 'puce' : 'posee'}
      data-pl-puce={courte === '1' ? 'posee' : undefined}>
      <CarteSoleil><div className="cal-pan-legende" data-testid="legende">Légende</div></CarteSoleil></div>)
    return { puce: screen.getByTestId('cal-carte-soleil').querySelector('.cal-soleil-puce'), legende: screen.getByTestId('legende') }
  }
  const affiche = (el) => getComputedStyle(el).display

  it('carte du soleil repliée par le placement : la puce s’affiche, la légende est repliée ; un toucher la montre, un second la replie', () => {
    const { puce, legende } = monter('1')
    expect(affiche(puce)).not.toBe('none')
    expect(affiche(legende)).toBe('none')
    fireEvent.click(puce)
    expect(affiche(legende)).not.toBe('none')
    fireEvent.click(puce)
    expect(affiche(legende)).toBe('none')
  })

  it('carte du soleil posée : pas de puce, la légende reste affichée comme avant', () => {
    const { puce, legende } = monter('0')
    expect(affiche(puce)).toBe('none')
    expect(affiche(legende)).not.toBe('none')
  })
})

describe('Lot 48 — le seuil de la scène courte (cadrageZoneLibre)', () => {
  it('sous le seuil, courte ; au-dessus, normale ; entre les deux, l’état précédent tient (pas de va-et-vient)', () => {
    expect(sceneEstCourte(SCENE_COURTE_PX - 1, false, true)).toBe(true)
    expect(sceneEstCourte(SCENE_COURTE_PX, false, true)).toBe(false)
    expect(sceneEstCourte(SCENE_COURTE_RETOUR_PX - 1, true, true)).toBe(true) // les bandeaux se resserrent : la scène regagne des pixels, elle reste courte
    expect(sceneEstCourte(SCENE_COURTE_RETOUR_PX, true, true)).toBe(false)
    expect(sceneEstCourte(SCENE_COURTE_PX + 40, false, true)).toBe(false)
  })

  // ACAL1807 — 390 × 664, étape Panneaux sans alerte : bandeau du projet sur trois rangées (187 px), rail (64 px) ⇒ scène de 413 px ;
  // la carte visible (413 − 44 de ligne d'état − 96 de tiroir réduit) ne faisait que 273 px, sous les 45 % de 664 (299 px).
  it('390 × 664 à l’étape Panneaux (scène de 413 px) : courte, le bandeau se replie ; 390 × 844 (593 px) : jamais', () => {
    expect(sceneEstCourte(413, false, true)).toBe(true)
    expect(sceneEstCourte(593, false, true)).toBe(false)
    expect(sceneEstCourte(465, true, true)).toBe(true) // le bandeau resserré rend ~50 px : la scène reste courte, sans va-et-vient
  })

  it('jamais courte hors téléphone, ni sans mesure (scène absente, masquée ou plein écran)', () => {
    expect(sceneEstCourte(120, false, false)).toBe(false)
    expect(sceneEstCourte(0, true, true)).toBe(false)
    expect(sceneEstCourte(Number.NaN, false, true)).toBe(false)
  })

  it('hauteurSceneUtile lit la scène de la coque ; 0 sans scène ou en plein écran', () => {
    document.body.innerHTML = '<div class="cal-coque"><div id="rp9-studio-scene"></div></div>'
    boite(document.getElementById('rp9-studio-scene'), [0, 100, 390, 230])
    expect(hauteurSceneUtile(document.querySelector('.cal-coque'))).toBe(130)
    document.getElementById('rp9-studio-scene').setAttribute('data-plein-ecran', '1')
    expect(hauteurSceneUtile(document.querySelector('.cal-coque'))).toBe(0)
    document.body.innerHTML = '<div class="cal-coque"></div>'
    expect(hauteurSceneUtile(document.querySelector('.cal-coque'))).toBe(0)
    document.body.innerHTML = ''
  })
})

/* Lot 69 — tracé Expert : poser le premier coin ne change pas la place des rangées (la carte garde sa hauteur). */
describe('Lot 69 — feuille 42 : la rangée des cotes et la saisie du coin se gardent leur place', () => {
  const ouvrir = (expert, toitCotesHidden, coteHidden) => {
    const s = document.createElement('style')
    s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/42-trace-toit.css`, 'utf8')
    document.head.appendChild(s)
    document.body.innerHTML = `<div class="cal-coque" data-expert="${expert}"><form id="rp9-toit-cotes" ${toitCotesHidden ? 'hidden' : ''}></form>
      <div id="rp9-trace-chips"><span id="rp9-cote" ${coteHidden ? 'hidden' : ''}></span></div></div>`
    return (id) => getComputedStyle(document.getElementById(id))
  }
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })

  it('avant le premier coin : la place de la saisie du coin est tenue, invisible', () => {
    const vu = ouvrir(1, false, true)
    expect(vu('rp9-cote').display).toBe('inline-flex')
    expect(vu('rp9-cote').visibility).toBe('hidden')
    expect(vu('rp9-toit-cotes').visibility).not.toBe('hidden')
  })

  it('après le premier coin : la rangée des cotes retirée par le script garde sa place, invisible', () => {
    const vu = ouvrir(1, true, false)
    expect(vu('rp9-toit-cotes').display).toBe('flex')
    expect(vu('rp9-toit-cotes').visibility).toBe('hidden')
    expect(vu('rp9-cote').visibility).not.toBe('hidden')
  })

  it('en Guidé, rien ne change : les rangées retirées restent hors du flux', () => {
    const vu = ouvrir(0, true, false)
    expect(vu('rp9-toit-cotes').display).toBe('none')
  })
})

/* ACAL2166 — Expert, tracé en cours : à 136 px du bas (place de la pastille d'état du Guidé) la bande des deux boutons remontait
   sur la consigne « un clic par coin » dès que la carte est courte (1 100 px de large). La règle est lue (jsdom n'évalue pas
   @media) ; la géométrie se mesure au navigateur. */
describe('ACAL2166 — feuille 42 : en Expert hors téléphone, la bande du tracé reste au bas de la carte', () => {
  it('bottom 12 px, dans un bloc min-width 640 px', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/42-trace-toit.css`, 'utf8')
    expect(css).toMatch(/@media \(min-width: 640px\) \{\s*\.cal-coque\.cal-coque\[data-expert='1'\] [^{]*> div:has\(> #rp9-finish\) \{\s*bottom: 12px;/)
  })
})

/* Lot 73 — thème sombre : la pastille d'état sur la carte (#rp9-status, #rp9-jeu-reglages) est lisible (4,5:1 mini). */
describe('Lot 73 — thème sombre : la pastille d’état de la carte garde un fond plein et le texte principal', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  const monter = (sombre) => {
    const s = document.createElement('style')
    s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
    document.head.appendChild(s)
    document.body.innerHTML = `<div class="${sombre ? 'dark' : ''}"><div class="cal-coque"><div class="cal-coque-statut">
      <p id="rp9-status">Imagerie indisponible.</p><p id="rp9-jeu-reglages">Réglages</p></div></div></div>`
    return (sel) => getComputedStyle(document.querySelector(sel))
  }
  it('sombre : fond opaque (jeton carte) et texte en jeton de texte principal', () => {
    const vu = monter(true)
    expect(vu('.cal-coque-statut').backgroundColor).toBe('var(--card)')
    expect(vu('#rp9-status').color).toBe('var(--foreground)')
    expect(vu('#rp9-jeu-reglages').color).toBe('var(--foreground)')
  })
  it('clair : inchangé (texte atténué, fond non forcé)', () => {
    const vu = monter(false)
    expect(vu('.cal-coque-statut').backgroundColor).not.toBe('var(--card)')
    expect(vu('#rp9-status').color).toBe('var(--muted-foreground)')
  })
})

/* Lot 69, P90-8 — à 768 et 1024, « Effacer ce brouillon » passait sous « En savoir plus » ou hors de l'écran : la rangée
   des actions ne rétrécissait pas. jsdom ne mesure rien : on prouve les règles qui l'autorisent à passer à la ligne,
   avec les VRAIES feuilles en lice ; le recouvrement se revoit à l'écran. */
describe('P90-8 — bandeau du brouillon hors téléphone : les deux actions restent dans la ligne', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  it('replié : le bandeau passe à la ligne et les actions peuvent rétrécir et se replier', () => {
    for (const f of ['styles/calepinage/50-coque-atelier.css', 'styles/calepinage/56-coque-responsive.css', 'features/calepinage/atelier/coque/tablette.css']) {
      const s = document.createElement('style')
      s.textContent = readFileSync(`${globalThis.process.cwd()}/src/${f}`, 'utf8')
      document.head.appendChild(s)
    }
    document.body.innerHTML = `<div class="cal-coque"><div class="cal-coque-alertes" data-deplie="0"><div class="cal-coque-alertes-contenu">
      <div class="cal-brouillon-bandeau"><p class="cal-brouillon-titre">Brouillon non enregistré</p><p data-testid="cal-brouillon-detail">Un brouillon…</p>
      <div class="cal-brouillon-actions"><button class="cal-brouillon-bouton">Reprendre le brouillon</button><button class="cal-brouillon-bouton">Effacer ce brouillon</button></div>
      </div></div></div></div>`
    const vu = (s) => getComputedStyle(document.querySelector(s))
    expect(vu('.cal-brouillon-bandeau').flexWrap).toBe('wrap')
    const actions = vu('.cal-brouillon-actions')
    expect(actions.flexWrap).toBe('wrap')
    expect(actions.flexShrink).toBe('1')
    expect(actions.minWidth).toBe('0px')
    expect(actions.maxWidth).toBe('100%')
    expect(vu('[data-testid="cal-brouillon-detail"]').flexBasis).toBe('200px')
  })
})

// ACAL1835 (5) : le repli s'arrête à 1 179 px ; dès 1 180 px (maquette Tablette) le lecteur tient à droite de la légende.
describe('P90-12 — lecteur du soleil entre 1024 et 1179 px : toute la largeur, curseur rétrécissable', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  it('le lecteur est borné à droite, son curseur rétrécit, la légende se pose au-dessus', () => {
    const poser = (texte) => {
      const s = document.createElement('style')
      s.textContent = texte
      document.head.appendChild(s)
      return s
    }
    const lire = (f) => readFileSync(`${globalThis.process.cwd()}/src/${f}`, 'utf8')
    const feuille = poser(lire('styles/calepinage/56-coque-responsive.css'))
    const tablette = [...feuille.sheet.cssRules].filter((r) => r.media?.mediaText === '(min-width: 1024px) and (max-width: 1179px)')
    const regles = tablette.flatMap((r) => [...r.cssRules]).map((r) => r.cssText).join('\n')
    expect(regles).toContain('.cal-pan-curseur')
    feuille.remove()
    poser(lire('styles/calepinage/52-etape-panneaux.css'))
    poser(lire('styles/calepinage/56-coque-responsive.css'))
    poser(regles)
    document.body.innerHTML = `<div class="cal-coque"><div class="cal-carte-soleil"><div class="cal-pan-legende"></div>
      <div class="cal-pan-lecteur"><div class="cal-pan-curseur"></div></div></div></div>`
    const vu = (s) => getComputedStyle(document.querySelector(s))
    expect(vu('.cal-pan-lecteur').left).toBe('16px')
    expect(vu('.cal-pan-lecteur').right).toBe('16px')
    expect(vu('.cal-pan-curseur').flexShrink).toBe('1')
    expect(vu('.cal-pan-curseur').minWidth).toBe('0px')
    expect(vu('.cal-pan-legende').bottom).toBe('calc(96px)')
  })
})

/* P101-09 — jsdom n'évalue pas `@media` : on lit les règles « au doigt » dans le CSSOM. */
describe('P101-09 — au doigt, les petites commandes relevées font 44 px', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()) })
  it('les règles existent sous `pointer: coarse`, et la zone de 44 px vaut aussi au téléphone', () => {
    const s = document.createElement('style')
    s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    document.head.appendChild(s)
    const dans = (requete) => [...s.sheet.cssRules].filter((r) => r.media?.mediaText === requete)
      .flatMap((r) => [...r.cssRules]).map((r) => r.cssText).join('\n')
    const doigt = dans('(pointer: coarse)')
    for (const cible of ['cel-avances-lien', 'cal-panneaux-disposition', 'cal-res-legende > button', 'cal-brouillon-bouton']) {
      expect(doigt).toContain(cible)
    }
    expect(dans('(pointer: coarse) and (max-width: 639px)')).toContain('.cal-cible-tactile::after')
  })
  it('CHAMPS-36 : « Longueur », « Largeur » d’un obstacle et le « Réessayer » du chargement font 44 px au doigt', () => {
    const s = document.createElement('style')
    s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    document.head.appendChild(s)
    document.body.innerHTML = `<div class="cal-coque"><input id="rp9-obs-length"><input id="rp9-obs-width">
      <p data-testid="cal-erreur-chargement"><button type="button">Réessayer</button></p></div>`
    const doigt = [...s.sheet.cssRules].filter((r) => r.media?.mediaText === '(pointer: coarse)').flatMap((r) => [...r.cssRules])
    for (const el of document.querySelectorAll('input, button')) {
      expect(doigt.some((r) => r.style.minHeight === '44px' && el.matches(r.selectorText))).toBe(true)
    }
  })
})

/* Lot 69, P90-12 — à 1024 × 768, le lecteur du soleil partait à droite de la légende avec un curseur à largeur fixe : « Été »
   passait sous le volet de l'étape. jsdom n'évalue pas `@media` : on lit la requête dans le CSSOM, puis on pose ses règles
   sur les VRAIES feuilles ; la largeur se revoit à l'écran. */
describe('P101-08 — tablette en hauteur : l’état « non enregistré » laisse sa place au nom', () => {
  it('la règle existe entre 640 et 899 px', () => {
    const s = document.createElement('style')
    s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    document.head.appendChild(s)
    const regles = [...s.sheet.cssRules].filter((r) => r.media?.mediaText === '(min-width: 640px) and (max-width: 899px)')
      .flatMap((r) => [...r.cssRules]).map((r) => r.cssText).join('\n')
    s.remove()
    expect(regles).toMatch(/cal-etat-modifie\s*\{[^}]*white-space: normal/)
  })
})

describe('Devis envoyé — le bandeau dit aussi ce qui reste modifiable', () => {
  const ENVOYE = { modifiable: true, permissions: { peut_modifier: true }, calepinage: { devis_lie: { id: 7, reference: 'DEV-1', statut: 'envoye' } } }

  it('dossier modifiable : l’envoi, et ce qui se modifie encore', () => {
    render(<BandeauDevisLie contexte={ENVOYE} />)
    const bandeau = screen.getByTestId('cal-devis-envoye')
    expect(bandeau).toHaveTextContent('Le devis DEV-1 est chez le client et ne change plus')
    expect(bandeau).toHaveTextContent('Le toit, les panneaux et l’étude restent modifiables ici')
  })

  it('conception figée par le serveur : rien n’est annoncé modifiable', () => {
    render(<BandeauDevisLie contexte={{ ...ENVOYE, modifiable: false }} />)
    expect(screen.getByTestId('cal-devis-envoye')).not.toHaveTextContent('modifiables')
  })
})

describe('Lot 69 — bandeau du brouillon périmé : ce qui s’est passé, sans dire qui', () => {
  afterEach(cleanup)
  it('dit que la conception a été enregistrée depuis le brouillon, jamais « une autre session » (c’est parfois soi-même)', () => {
    render(<BandeauBrouillon brouillon={{ layout: { zones: [] }, horodatage: '2026-10-05T09:00:00.000Z', perime: true }} />)
    expect(screen.getByTestId('cal-brouillon-perime')).toHaveTextContent('le dossier a été modifié depuis')
    const detail = screen.getByTestId('cal-brouillon-detail')
    expect(detail).toHaveTextContent('la conception a été enregistrée depuis que ce brouillon a été écrit')
    expect(detail).toHaveTextContent('il remplacera ce qui a été enregistré entre-temps')
    expect(detail.textContent).not.toMatch(/autre (session|poste|personne)/)
  })
})

// ACAL1346 — téléphone 390 × 844 : un toast du haut recouvrait « Enregistrer le calepinage » (bandeau sur quatre rangées,
// bas mesuré à 162 px). Atelier monté, les toasts passent SOUS le bandeau ; le Toaster partagé ne change pas ailleurs.
describe('Toasts de l’atelier au téléphone (ACAL1346)', () => {
  it('sous le bandeau du projet, à la largeur où le Toaster se place en haut, et seulement atelier monté', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/58-telephone.css`, 'utf8')
    expect(css).toMatch(/@media \(max-width: 640px\) \{\s*body\[data-cal-atelier\] \[data-sonner-toaster\]\[data-y-position='top'\] \{ top: calc\(env\(safe-area-inset-top, 0px\) \+ 176px\); \}/)
  })
})

/* Lot 49 « téléphone » — UN SEUL placement décide qui occupe quoi sur la scène (cadrageZoneLibre.js::placementTelephone) :
   bande du haut (pastille d'état dans le flux, rangée d'adresse, bulle, chiffres, légende des chaînes) et bande du bas (barre
   d'outils avec Plan/3D, « Raccorder automatiquement », barre du soleil, carte du soleil, puce du soleil), rangs calculés ; la
   zone libre est ce qui reste, le toit s'y cadre. Sans place pour TOIT_MIN_PX de toit, les pièces se replient dans l'ordre
   ORDRE_DE_REPLI (le geste passe avant l'information), puis seulement le toit rétrécit. jsdom ne dispose rien : on juge la
   fonction, l'état publié sur la coque et les règles de la vraie feuille 56 ; les pixels se mesurent en e2e (« Lot 49 »). */
const posees = (pl) => Object.entries(pl.pieces).filter(([, p]) => p.etat === 'posee' || p.etat === 'compacte')
// Intervalles verticaux [haut, bas[ de chaque pièce posée, en px depuis le haut de la scène.
const intervalles = (pl, H) => posees(pl).map(([nom, p]) => (p.bande === 'haut'
  ? { nom, a: p.haut, b: p.haut + p.hauteur } : { nom, a: H - p.bas - p.hauteur, b: H - p.bas }))
function sansRecouvrement(pl, H) {
  const iv = intervalles(pl, H)
  for (let i = 0; i < iv.length; i += 1) for (let j = i + 1; j < iv.length; j += 1) {
    if (Math.min(iv[i].b, iv[j].b) - Math.max(iv[i].a, iv[j].a) > 0) return `${iv[i].nom} / ${iv[j].nom}`
  }
  // Lot 52 (choix 3) : la carte du soleil ouverte PAR-DESSUS (`soleilDessus`) peut couvrir le toit, donc la zone libre.
  const dessus = (nom) => pl.soleilDessus && (nom === 'soleil' || nom === 'lecteur')
  for (const x of iv) if (!dessus(x.nom) && x.b > pl.libre.haut && x.a < pl.libre.bas) return `${x.nom} dans la zone libre`
  return ''
}
const TOIT = { statut: { present: true, hauteur: 44 }, resume: { present: true, hauteur: 62 }, outils: { present: true, hauteur: 56 } }
const PANNEAUX = { statut: { present: true, hauteur: 44 }, resume: { present: true, hauteur: 62 },
  lecteur: { present: true, hauteur: 56 }, soleil: { present: true, hauteur: 54 } }
const ELEC = { statut: { present: true, hauteur: 44 }, resume: { present: true, hauteur: 76 }, legende: { present: true, hauteur: 40 },
  raccorder: { present: true, hauteur: 56 } }
describe('Lot 49 — placementTelephone : un seul placement, bandes calculées, zone libre et toit minimal', () => {
  it('390 × 664 sans brouillon (scène utile de 390 px) : rien ne se replie, le toit dispose d’au moins TOIT_MIN_PX', () => {
    for (const pieces of [TOIT, PANNEAUX, ELEC]) {
      const pl = placementTelephone({ hauteur: 390, pieces, toit: true })
      expect(pl.replis).toEqual([])
      expect(pl.toitMinimal).toBe(true)
      expect(pl.libre.bas - pl.libre.haut).toBeGreaterThanOrEqual(TOIT_MIN_PX)
      expect(sansRecouvrement(pl, 390)).toBe('')
    }
    const pl = placementTelephone({ hauteur: 390, pieces: TOIT, toit: true })
    expect(pl.pieces.statut).toMatchObject({ etat: 'posee', bande: 'haut', rang: 0, haut: 0 })
    expect(pl.pieces.resume).toMatchObject({ etat: 'posee', bande: 'haut', rang: 1, haut: 52 })
    expect(pl.pieces.outils).toMatchObject({ etat: 'posee', bande: 'bas', rang: 0, bas: 8 })
  })

  // ACAL1807 — fenêtre courte : lecteur et légende du soleil en puce d'emblée (la zone du toit suffirait), un toucher les rouvre.
  it('fenêtre courte (replieSoleil) : lecteur et légende repliés en puce même avec la place, la carte ouverte les rend', () => {
    const libre = placementTelephone({ hauteur: 390, pieces: PANNEAUX, toit: true })
    expect(libre.pieces.lecteur.etat).toBe('posee')
    const court = placementTelephone({ hauteur: 390, pieces: PANNEAUX, toit: true, replieSoleil: true })
    expect(court.pieces.soleil.etat).toBe('puce')
    expect(court.pieces.lecteur.etat).toBe('puce')
    expect(court.pieces.puce).toMatchObject({ etat: 'posee', bande: 'bas', hauteur: 44 })
    expect(sansRecouvrement(court, 390)).toBe('')
    const ouvert = placementTelephone({ hauteur: 390, pieces: PANNEAUX, toit: true, replieSoleil: true, soleilOuvert: true })
    expect(ouvert.pieces.lecteur.etat).toBe('posee')
    expect(ouvert.pieces.soleil.etat).toBe('posee')
  })

  it('390 × 664 avec le bandeau du brouillon (128 px) : l’information se replie avant le geste, la barre d’outils reste', () => {
    const pl = placementTelephone({ hauteur: 128, pieces: TOIT, toit: true })
    expect(pl.pieces.outils.etat).toBe('posee')
    expect(pl.pieces.statut.etat).toBe('masquee')
    expect(pl.pieces.resume.etat).toBe('masquee')
    expect(pl.replis).toEqual(['statut:compacte', 'resume:masquee', 'statut:masquee'])
    expect(pl.toitMinimal).toBe(false) // plus rien à replier : le toit rétrécit, en dernier
    expect(pl.deborde).toBe(false)
    expect(sansRecouvrement(pl, 128)).toBe('')
    const pan = placementTelephone({ hauteur: 128, pieces: PANNEAUX, toit: true })
    expect(pan.pieces.soleil.etat).toBe('puce')
    expect(pan.pieces.lecteur.etat).toBe('puce')
    expect(pan.pieces.puce).toMatchObject({ etat: 'posee', bande: 'bas', bas: 8, hauteur: 44 })
    expect(sansRecouvrement(pan, 128)).toBe('')
    const elec = placementTelephone({ hauteur: 128, pieces: ELEC, toit: true })
    expect(elec.pieces.raccorder).toMatchObject({ etat: 'posee', bas: 8 }) // « Raccorder automatiquement » ne se replie jamais
    expect(elec.pieces.legende.etat).toBe('masquee')
    expect(sansRecouvrement(elec, 128)).toBe('')
  })

  it('adresse longue, étape Toit sans toit : la rangée d’adresse et la barre d’outils ne se recouvrent jamais', () => {
    const pieces = { statut: { present: true, hauteur: 44 }, adresse: { present: true, hauteur: 56 }, outils: { present: true, hauteur: 56 } }
    const large = placementTelephone({ hauteur: 390, pieces, toit: false })
    expect(large.replis).toEqual([])
    expect(large.pieces.adresse).toMatchObject({ etat: 'posee', bande: 'haut', haut: 52 })
    expect(sansRecouvrement(large, 390)).toBe('')
    const courte = placementTelephone({ hauteur: 160, pieces, toit: false })
    expect(courte.pieces.adresse.etat).toBe('posee') // la pastille cède d'abord
    expect(courte.pieces.statut.etat).not.toBe('posee')
    expect(sansRecouvrement(courte, 160)).toBe('')
    // CI 50498196658 (Lot 48 brouillon) — sans toit, l'adresse EST le geste de l'étape : elle ne se replie jamais ; faute de
    // place pour les deux, c'est la barre d'outils qui cède (avant : l'adresse masquée, la barre gardée).
    const etroite = placementTelephone({ hauteur: 128, pieces, toit: false })
    expect(etroite.pieces.adresse.etat).toBe('posee')
    expect(etroite.pieces.outils.etat).toBe('masquee')
    expect(etroite.deborde).toBe(false)
    expect(sansRecouvrement(etroite, 128)).toBe('')
    const avecToit = placementTelephone({ hauteur: 128, pieces, toit: true })
    expect(avecToit.pieces.outils.etat).toBe('posee') // avec un toit, la barre d'outils ne cède jamais
  })

  it('scène de 40 px : seuls les gestes restent, le placement dit qu’il déborde et que le toit minimal n’est pas tenu', () => {
    const pl = placementTelephone({ hauteur: 40, pieces: TOIT, toit: true })
    expect(pl.pieces.outils.etat).toBe('posee')
    expect(pl.pieces.statut.etat).toBe('masquee')
    expect(pl.pieces.resume.etat).toBe('masquee')
    expect(pl.deborde).toBe(true)
    expect(pl.toitMinimal).toBe(false)
  })

  it('1980 (Panneaux, scène de 260 px) : le toit de 18 × 6 px devient au moins TOIT_MIN_PX, la carte du soleil se replie d’abord', () => {
    const pl = placementTelephone({ hauteur: 260, pieces: PANNEAUX, toit: true })
    expect(pl.toitMinimal).toBe(true)
    expect(pl.libre.bas - pl.libre.haut).toBeGreaterThanOrEqual(TOIT_MIN_PX)
    expect(pl.replis[0]).toBe('soleil:puce')
    // Zone de ZONE_TOIT_MIN_PX : à 260 px le lecteur passe aussi en puce, mais APRÈS toute l'information (geste en dernier).
    expect(pl.replis.indexOf('lecteur:puce')).toBeGreaterThan(pl.replis.indexOf('statut:masquee'))
    expect(sansRecouvrement(pl, 260)).toBe('')
  })

  it('carte du soleil ouverte d’un toucher : légende et barre reviennent, la puce reste pour refermer, d’autres pièces cèdent', () => {
    const pl = placementTelephone({ hauteur: 370, pieces: PANNEAUX, toit: true, soleilOuvert: true })
    expect(pl.pieces.soleil.etat).toBe('posee')
    expect(pl.pieces.lecteur.etat).toBe('posee')
    expect(pl.pieces.puce.etat).toBe('posee')
    expect(pl.toitMinimal).toBe(true)
    expect(sansRecouvrement(pl, 370)).toBe('')
  })

  // Lot 52 (choix 3, geste voulu) — un toucher sur la puce ouvre la carte du soleil TOUJOURS, quelle que soit la place. Si elle
  // ne tient pas dans une bande, elle se pose PAR-DESSUS (`soleilDessus`) : elle peut couvrir le toit (la zone libre reste
  // celle de la carte fermée, le toit ne bouge pas), jamais la barre d'outils (au-dessus de la puce, elle-même au-dessus des
  // gestes) ni le tiroir (la boîte finit à son haut). Avant (CI 50508888148) : `masquee`, le toucher n'ouvrait rien.
  it('carte du soleil ouverte : toujours posée, par-dessus le toit si la bande manque, jamais sur la barre d’outils ni sous la boîte', () => {
    const avecOutils = { ...PANNEAUX, outils: { present: true, hauteur: 56 } }
    for (const H of [128, 200, 260, 300]) {
      const ferme = placementTelephone({ hauteur: H, pieces: avecOutils, toit: true })
      const pl = placementTelephone({ hauteur: H, pieces: avecOutils, toit: true, soleilOuvert: true })
      expect(pl.pieces.soleil.etat, `H ${H}`).toBe('posee')
      expect(pl.pieces.lecteur.etat, `H ${H}`).toBe('posee')
      expect(pl.pieces.puce.etat, `H ${H}`).toBe('posee') // pour la refermer
      const outils = pl.pieces.outils
      expect(outils).toMatchObject({ etat: 'posee', bas: 8 })
      expect(pl.pieces.lecteur.bas, `H ${H}`).toBeGreaterThanOrEqual(pl.pieces.puce.bas + HAUTEUR_PUCE_PX + 8)
      expect(pl.pieces.puce.bas, `H ${H}`).toBeGreaterThanOrEqual(outils.bas + outils.hauteur + 8)
      if (pl.soleilDessus) expect(pl.libre, `H ${H}`).toEqual(ferme.libre)
      if (!pl.deborde) expect(sansRecouvrement(pl, H), `H ${H}`).toBe('')
    }
    expect(placementTelephone({ hauteur: 128, pieces: avecOutils, toit: true, soleilOuvert: true }).soleilDessus).toBe(true)
    expect(placementTelephone({ hauteur: 370, pieces: PANNEAUX, toit: true, soleilOuvert: true }).soleilDessus).toBeFalsy()
  })

  it('toutes hauteurs de 40 à 700 px, toutes étapes : jamais deux pièces sur le même pixel, sauf débordement annoncé', () => {
    for (const pieces of [TOIT, PANNEAUX, ELEC, { ...TOIT, adresse: { present: true, hauteur: 56 }, bulle: { present: true, hauteur: 70 } }]) {
      for (let H = 40; H <= 700; H += 6) {
        for (const [toit, soleilOuvert] of [[true, false], [false, false], [true, true]]) {
          const pl = placementTelephone({ hauteur: H, pieces, toit, soleilOuvert })
          if (!pl.deborde) expect(sansRecouvrement(pl, H), `H ${H}`).toBe('')
          if (pl.toitMinimal) expect(pl.libre.bas - pl.libre.haut).toBeGreaterThanOrEqual(toit ? ZONE_TOIT_MIN_PX : 0)
        }
      }
    }
  })

  // CI 50498196658 (390 × 844) — toit cadré de 58 à 94 px alors que le placement disait « il tient » : le cadrage
  // (cadrageToit.ts::cadrerToit, marges mesurées) ne donne au toit que PART_VOLUME_ATELIER = 0,72 du plus petit côté de la
  // zone libre (69 px pour 96). Ce n'est pas le zoom maximal (z 24 : un toit de 10 m y ferait ≈ 2 500 px).
  // CI 50498196658 (390 × 664, brouillon) — la puce était empilée AU-DESSUS de la carte ouverte : elle sortait de la scène,
  // sous le bandeau du brouillon (« Reprendre » interceptait le toucher qui la referme). Elle reste désormais juste au-dessus
  // des gestes (barre d'outils, « Raccorder »), à la même place carte ouverte ou fermée ; la carte s'empile au-dessus d'elle.
  it('puce du soleil : même place carte ouverte ou fermée, juste au-dessus de la barre d’outils, jamais hors de la boîte', () => {
    const avecOutils = { ...PANNEAUX, outils: { present: true, hauteur: 56 } }
    let vues = 0
    for (const H of [200, 260, 330, 390, 500]) {
      const ferme = placementTelephone({ hauteur: H, pieces: avecOutils, toit: true })
      const ouvert = placementTelephone({ hauteur: H, pieces: avecOutils, toit: true, soleilOuvert: true })
      for (const pl of [ferme, ouvert]) {
        if (pl.pieces.puce.etat !== 'posee') continue
        vues += 1
        expect(pl.pieces.puce.bas, `H ${H}`).toBe(8 + 56 + 8)
        expect(pl.pieces.puce.bas + HAUTEUR_PUCE_PX, `H ${H}`).toBeLessThanOrEqual(H)
      }
    }
    expect(vues).toBeGreaterThan(4)
  })

  it('scène de 40 px à Panneaux : la puce cède en tout dernier plutôt que de déborder de la scène', () => {
    const pl = placementTelephone({ hauteur: 40, pieces: PANNEAUX, toit: true })
    expect(pl.pieces.puce.etat).toBe('masquee')
    expect(pl.deborde).toBe(false)
    expect(sansRecouvrement(pl, 40)).toBe('')
    expect(placementTelephone({ hauteur: 128, pieces: PANNEAUX, toit: true }).pieces.puce.etat).toBe('posee') // seulement pour ne pas déborder
  })

  // 390 × 560 avec le bandeau du brouillon : boîte de 63 px ; la puce (8 + 44) y tient, elle reste.
  it('ACAL2121 : scène de 63 px à Panneaux, la puce du soleil tient dans la scène et reste posée', () => {
    const pl = placementTelephone({ hauteur: 63, pieces: PANNEAUX, toit: true })
    expect(pl.pieces.puce.etat).toBe('posee')
    expect(pl.pieces.puce.bas + pl.pieces.puce.hauteur).toBeLessThanOrEqual(63)
    expect(sansRecouvrement(pl, 63)).toBe('')
  })

  // CI 50498196658 (ACAL1824, 390 × 664) — la consigne du tracé (#rp9-etat-vide, « 1 · Localisez le toit… ») passait sous la
  // barre d'outils : elle n'était pas dans le placement. Elle entre dans la bande du haut, sous l'adresse.
  it('consigne du tracé : pièce de la bande du haut sous l’adresse, repliée après les chiffres, avant les gestes', () => {
    const pieces = { statut: { present: true, hauteur: 44 }, adresse: { present: true, hauteur: 56 }, consigne: { present: true, hauteur: 48 },
      outils: { present: true, hauteur: 56 } }
    const large = placementTelephone({ hauteur: 390, pieces, toit: false })
    expect(large.pieces.consigne).toMatchObject({ etat: 'posee', bande: 'haut', haut: 52 + 56 + 8, hauteur: 48 })
    expect(sansRecouvrement(large, 390)).toBe('')
    // CI 50508888148 (ACAL1824, 390 × 664 sans bandeau) — la consigne repliée laissait l'atelier sans son geste (« 1 · Localisez
    // le toit… » masqué). C'est l'instruction de l'étape : elle ne se replie JAMAIS, l'information cède autour d'elle.
    const avecToit = { ...TOIT, consigne: { present: true, hauteur: 48 } }
    const pl = placementTelephone({ hauteur: 250, pieces: avecToit, toit: true })
    expect(pl.pieces.consigne.etat).toBe('posee')
    expect(pl.replis).toEqual(['statut:compacte', 'resume:masquee', 'statut:masquee'])
    expect(sansRecouvrement(pl, 250)).toBe('')
    expect(ORDRE_DE_REPLI.map(([n]) => n)).not.toContain('consigne')
    for (const H of [128, 200, 304]) expect(placementTelephone({ hauteur: H, pieces: avecToit, toit: true }).pieces.consigne.etat, `H ${H}`).toBe('posee')
  })

  // B62-G5-F1 (ACAL1272 c4, Expert, 390 × 664 et 390 × 844, deux coins posés) — « Terminer le tracé » et « Annuler le dernier
  // point », remontés par la feuille 56 au-dessus du tiroir, couvraient la consigne du tracé (2 880 + 4 600 px²) : la barre
  // n'était pas dans le placement. Elle entre dans la bande du haut, AU-DESSUS de la consigne (sous elle, elle paraissait au
  // premier coin là où le doigt trace), et ne se replie jamais (geste).
  it('barre du tracé : pièce de la bande du haut au-dessus de la consigne, jamais sur elle, jamais repliée', () => {
    const pieces = { consigne: { present: true, hauteur: 96 }, trace: { present: true, hauteur: 44 }, outils: { present: true, hauteur: 56 } }
    for (const H of [300, 390, 600]) {
      const pl = placementTelephone({ hauteur: H, pieces, toit: false })
      expect(pl.pieces.trace, `H ${H}`).toMatchObject({ etat: 'posee', bande: 'haut', hauteur: 44 })
      expect(pl.pieces.consigne.haut, `H ${H}`).toBe(pl.pieces.trace.haut + 44 + 8)
      expect(sansRecouvrement(pl, H), `H ${H}`).toBe('')
    }
    expect(ORDRE_DE_REPLI.map(([n]) => n)).not.toContain('trace')
    const serree = placementTelephone({ hauteur: 128, pieces: { ...TOIT, ...pieces }, toit: true })
    expect(serree.pieces.trace.etat).toBe('posee')
    expect(serree.pieces.consigne.haut).toBeGreaterThanOrEqual(serree.pieces.trace.haut + 44 + 8)
  })

  it('zone libre d’au moins TOIT_MIN_PX / 0,72 = 134 px : entre 96 et 134 px, l’information se replie encore', () => {
    expect(PART_CADRAGE_TELEPHONE).toBe(PART_VOLUME_ATELIER) // la part que l’outil applique vraiment au cadrage
    expect(ZONE_TOIT_MIN_PX).toBe(134)
    expect(Math.round(ZONE_TOIT_MIN_PX * PART_CADRAGE_TELEPHONE)).toBeGreaterThanOrEqual(TOIT_MIN_PX)
    const pl = placementTelephone({ hauteur: 304, pieces: TOIT, toit: true }) // tout posé : 110 px de zone, 79 px de toit
    expect(pl.replis).toEqual(['statut:compacte', 'resume:masquee'])
    expect(pl.toitMinimal).toBe(true)
    expect(pl.libre.hauteur).toBeGreaterThanOrEqual(ZONE_TOIT_MIN_PX)
  })

  it('l’ordre de repli est explicite : l’information d’abord, les gestes (outils, raccordement) jamais', () => {
    expect(ORDRE_DE_REPLI.map(([n]) => n)).not.toContain('outils')
    expect(ORDRE_DE_REPLI.map(([n]) => n)).not.toContain('raccorder')
    const rang = (cle) => ORDRE_DE_REPLI.findIndex(([n, e]) => `${n}:${e}` === cle)
    expect(rang('soleil:puce')).toBeLessThan(rang('lecteur:puce'))
    expect(rang('statut:masquee')).toBeLessThan(rang('lecteur:puce'))
    expect(rang('lecteur:puce')).toBeLessThan(rang('adresse:masquee'))
  })
})

/* Lot 52 (choix 2 de l'orchestrateur) — CI 50561184133 à 390 × 500 : boîte de 40 px au Toit (0/49 points du toit visibles), de
   0 px sous « Site non localisé » (la rangée d'adresse et la consigne sous le tiroir). Le placement se DÉCLARE trop petit
   (`tropPetit`) : avec un toit, moins de 24 px de zone libre une fois tout replié ; sans toit, des pièces qui débordent. La
   coque grandit alors jusqu'à `hauteurSuffisante` et défile : rien ne se recouvre, consigne et barre restent atteignables. */
describe('Lot 52 — le placement se déclare trop petit, et la boîte qui suffit', () => {
  const sansToit = { statut: { present: true, hauteur: 44 }, adresse: { present: true, hauteur: 56 }, consigne: { present: true, hauteur: 48 },
    outils: { present: true, hauteur: 56 } }
  it('tropPetit : vrai à 390 × 500 (boîte de 40 px au Toit, 0 px sans site), faux à 390 × 664 même avec le brouillon', () => {
    expect(placementTelephone({ hauteur: 40, pieces: TOIT, toit: true }).tropPetit).toBe(true)
    expect(placementTelephone({ hauteur: 0, pieces: sansToit, toit: false }).tropPetit).toBe(true)
    expect(placementTelephone({ hauteur: 128, pieces: TOIT, toit: true }).tropPetit).toBe(false) // brouillon à 390 × 664
    for (const pieces of [TOIT, PANNEAUX, ELEC]) expect(placementTelephone({ hauteur: 390, pieces, toit: true }).tropPetit).toBe(false)
    expect(placementTelephone({ hauteur: 390, pieces: sansToit, toit: false }).tropPetit).toBe(false)
  })
  it('hauteurSuffisante : la plus petite boîte où le toit garde sa zone, rien ne déborde et la barre d’outils reste', () => {
    expect(hauteurSuffisante({ hauteur: 40, pieces: TOIT, toit: true })).toBe(214) // 8 + ZONE_TOIT_MIN_PX + 8 + 56 + 8
    expect(placementTelephone({ hauteur: 213, pieces: TOIT, toit: true }).toitMinimal).toBe(false)
    const h = hauteurSuffisante({ hauteur: 0, pieces: sansToit, toit: false })
    const pl = placementTelephone({ hauteur: h, pieces: sansToit, toit: false })
    expect(pl.tropPetit).toBe(false)
    for (const nom of ['adresse', 'consigne', 'outils']) expect(pl.pieces[nom].etat, nom).toBe('posee')
    expect(sansRecouvrement(pl, h)).toBe('')
    expect(placementTelephone({ hauteur: h - 1, pieces: sansToit, toit: false }).pieces.outils.etat).toBe('masquee')
    expect(hauteurSuffisante({ hauteur: 390, pieces: TOIT, toit: true })).toBe(390) // rien à ajouter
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
