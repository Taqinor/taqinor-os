import { lazy, useEffect, useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ColonneDocuments from '../documents/ColonneDocuments'
import EtatEcranAtelier from './EtatEcranAtelier'
import { MemoryRouter, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'

/* ============================================================================
   CALX1 — LE RAIL D'ONGLETS, ET LA PREUVE QU'AUCUNE ROUTE NE RESTE ORPHELINE.
   ----------------------------------------------------------------------------
   Ce que ce fichier empêche de revenir :
     1. les treize écrans servis par le routeur et visés par AUCUN lien — un
        écran qu'on ne peut pas ouvrir n'existe pas (incident du 03/08/2026) ;
     2. un onglet inscrit au registre qui ne monterait pas son composant ;
     3. un `?onglet=` fautif qui rendrait un écran blanc ;
     4. une route AJOUTÉE plus tard à `module.config.jsx` sans être rendue
        atteignable : le test ITÈRE sur `config.routes` et n'en compte JAMAIS
        le nombre — une quatorzième route ne le périme pas, elle le fait
        rougir tant qu'elle n'est ni un item de nav, ni un onglet du rail, ni
        un lien rendu par l'atelier.

   L'API DU MODULE EST DOUBLÉE PAR UN PROXY PERMISSIF : ce fichier juge le RAIL
   (il monte le bon panneau pour la bonne clé), pas le contenu de chacun des
   treize panneaux — chacun a, ou aura, son propre test. Le proxy rend une
   promesse résolue pour n'importe quel appel, donc aucun panneau ne tombe sur
   une méthode absente : un rouge ici désigne le rail, jamais une doublure
   oubliée.
   ========================================================================== */

vi.mock('../../../api/calepinageApi', async () => (await import('../../../test/fixtures/proxyPermissif')).moduleApiPermissif({
  calepinages: new Proxy({}, { get: (_c, prop) => (prop === 'parcours' ? (...a) => mocks.parcours(...a)
    : prop === 'modulesDisponibles' ? (...a) => mocks.modulesDisponibles(...a)
      : prop === 'simuler' ? (...a) => mocks.simuler(...a)
        : prop === 'get' ? (...a) => mocks.get(...a)
        : prop === 'resultat' ? (...a) => mocks.resultat(...a)
        : prop === 'versions' ? () => mocks.versions()
        : prop === 'pretAEnvoyer' ? (...a) => mocks.pretAEnvoyer(...a)
        : prop === 'sorties' ? (...a) => mocks.sorties(...a)
          : prop === 'entreeElectrique' ? (...a) => mocks.entreeElectrique(...a) : () => Promise.resolve({ data: {} })) }),
}))
vi.mock('../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

/* CALX349 — l'onglet « Approbation » lit `useHasPermission`, qui va chercher
   le store redux : aucun rendu de ce fichier n'en monte un (même double que
   `AtelierPanneaux.test.jsx`). Sans lui, le panneau lève et le rail affiche
   son bandeau d'échec au lieu du contenu. */
const mocks = vi.hoisted(() => ({
  hasPermission: vi.fn(() => false), get: vi.fn(() => Promise.resolve({ data: {} })), parcours: vi.fn(), versions: vi.fn(() => Promise.resolve({ data: [] })), resultat: vi.fn(() => Promise.resolve({ data: {} })), modulesDisponibles: vi.fn(), simuler: vi.fn(),
  pretAEnvoyer: vi.fn(() => Promise.resolve({ data: {} })), entreeElectrique: vi.fn(() => Promise.resolve({ data: {} })), sorties: vi.fn(() => Promise.resolve({ data: {} })),
}))
vi.mock('../../../hooks/useHasPermission', () => ({
  useHasPermission: (code) => mocks.hasPermission(code),
  useIsAdmin: () => false, useCanListAssignableUsers: () => true,
}))

import AtelierPanneaux from '../AtelierPanneaux'
import config from '../module.config.jsx'
import Rail from './Rail'
import { RAISON_LECTURE_SEULE, RAISON_SANS_DROIT_MODIFIER } from '../conflitEcriture'
import CoqueAtelier from './coque/CoqueAtelier'
import RailGuide from '../commun/RailGuide'
import { mockMatchMedia } from '../../../test/matchMedia'
import { BoutonCalculer } from '../production/PanneauProduction'
import { BoutonOr, BoutonMarine, Segmente, Tuile, Indicateur, SectionEtape } from './coque/primitives'
import { GLOSSAIRE_ONGLETS } from '../commun/glossaireOnglets'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { ETAPES, ESSENTIELS, ecranGuideDeOnglet, ongletDansLaFeuille, ongletsVisibles, vueParcours } from './parcoursGuide'
import { HAUTEUR_RESERVEE, ONGLETS, PARAM_ONGLET, ongletParCle, ongletsTries, resoudreOnglet } from './onglets'

/* D-ACAL-177 : les panneaux de l'atelier vivent dans UN module. Sa première transformation sous vitest dure plus que le
   délai d'un test : on la paie ici, une fois, pour tout le fichier. */
await import('./panneauxAtelier')

const ID = '7'

const rendreRail = (recherche = '') => render(
  <MemoryRouter initialEntries={[`/calepinage/${ID}${recherche}`]}>
    <Routes>
      <Route path="/calepinage/:id" element={<Rail />} />
    </Routes>
  </MemoryRouter>,
)

/* Le panneau ouvert, une fois le module paresseux chargé ET son premier rendu
   utile passé. Les deux attentes sont RÉELLES : le composant arrive par
   `import()` (un tick), puis la plupart des panneaux traversent un état de
   chargement muet (une roue sans texte) avant d'écrire quoi que ce soit — d'où
   un délai large, et une attente sur le CONTENU plutôt que sur un simple
   montage. Un écran blanc durable fait donc rougir ce helper. */
const DELAI_PANNEAU = 15_000

async function panneauOuvert() {
  const panneau = await screen.findByTestId('cal-onglet-panneau', {}, { timeout: DELAI_PANNEAU })
  await waitFor(() => {
    const texte = panneau.textContent.trim()
    expect(texte, 'le panneau est resté sur son écran d’attente')
      .not.toMatch(/Ouverture de l’onglet|Ouverture de l'onglet/)
    expect(texte.length, 'le panneau n’a rien affiché — écran blanc').toBeGreaterThan(0)
  }, { timeout: DELAI_PANNEAU })
  return panneau
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => { cleanup(); vi.clearAllMocks() })

/* ACAL437 — ce cas DOIT rester le premier à ouvrir un panneau paresseux de ce
   fichier : `lazy()` garde le composant résolu une fois chargé, et les cas
   suivants (boucle sur tous les onglets) ne montreraient plus le repli. */
describe('ACAL437 — le repli du rail est un squelette, pas une roue seule', () => {
  it('pendant le chargement du panneau : squelette à la forme du contenu, sous role=status « Chargement… »', async () => {
    rendreRail('?onglet=production')
    const panneau = await screen.findByTestId('cal-onglet-panneau')
    const etat = within(panneau).getByRole('status', { name: 'Chargement…' })
    expect(etat.querySelector('.skeleton-shimmer'), 'la roue seule : aucun squelette').not.toBeNull()
  })

  it('ACAL437 — repli propre du rail (chargement jamais résolu) : carte + deux lignes de texte, onglet inchangé dans l’URL', async () => {
    const entree = ONGLETS.find((o) => o.cle === 'production')
    const original = entree.composant
    /* Un lazy qui ne se résout jamais : le Suspense du RAIL reste sur son repli, sans l'aide du préchargement ni de
       l'état propre du panneau. */
    entree.composant = lazy(() => new Promise(() => {}))
    try {
      let recherche = ''
      const Sonde = () => { recherche = useLocation().search; return null }
      render(
        <MemoryRouter initialEntries={[`/calepinage/${ID}?onglet=production`]}>
          <Sonde />
          <Routes>
            <Route path="/calepinage/:id" element={<Rail />} />
          </Routes>
        </MemoryRouter>,
      )
      const panneau = await screen.findByTestId('cal-onglet-panneau')
      const etat = within(panneau).getByRole('status', { name: 'Chargement…' })
      /* carte (avatar + 2 lignes + 3 lignes de texte) puis 2 lignes de texte */
      expect(etat.querySelectorAll('.skeleton-shimmer')).toHaveLength(8)
      expect(etat.querySelector('.rounded-xl'), 'pas de carte squelette').not.toBeNull()
      expect(recherche).toBe('?onglet=production')
    } finally {
      entree.composant = original
    }
  })

  it('ACAL437 — Production et Pertes : le repli réserve la hauteur du contenu ; les autres onglets non', async () => {
    for (const [cle, attendu] of [['production', HAUTEUR_RESERVEE], ['pertes', HAUTEUR_RESERVEE], ['pente', '']]) {
      const entree = ONGLETS.find((o) => o.cle === cle)
      const original = entree.composant
      entree.composant = lazy(() => new Promise(() => {}))
      try {
        rendreRail(`?onglet=${cle}&mode=expert`)
        const panneau = await screen.findByTestId('cal-onglet-panneau')
        const etat = within(panneau).getByRole('status', { name: 'Chargement…' })
        expect(etat.style.minHeight, cle).toBe(attendu)
      } finally {
        entree.composant = original
        cleanup()
      }
    }
  })

  it('ACAL437 — le contenu réel remplace le squelette sans changer l’URL ni l’onglet', async () => {
    const entree = ONGLETS.find((o) => o.cle === 'production')
    const original = entree.composant
    let arrivee
    entree.composant = lazy(() => new Promise((ok) => { arrivee = ok }))
    try {
      let recherche = ''
      const Sonde = () => { recherche = useLocation().search; return null }
      render(
        <MemoryRouter initialEntries={[`/calepinage/${ID}?onglet=production`]}>
          <Sonde />
          <Routes>
            <Route path="/calepinage/:id" element={<Rail />} />
          </Routes>
        </MemoryRouter>,
      )
      const panneau = await screen.findByTestId('cal-onglet-panneau')
      within(panneau).getByRole('status', { name: 'Chargement…' })
      arrivee({ default: () => <p data-testid="acal437-contenu">Contenu réel</p> })

      expect(await within(panneau).findByTestId('acal437-contenu')).toBeInTheDocument()
      expect(within(panneau).queryByRole('status', { name: 'Chargement…' })).toBeNull()
      expect(recherche).toBe('?onglet=production')
      expect(screen.getByTestId('cal-onglet-production')).toHaveAttribute('aria-selected', 'true')
    } finally {
      entree.composant = original
    }
  })
})

/* ACAL437 — jsdom ne mesure rien : la règle testée est « la hauteur du contenu attendu est réservée PENDANT le chargement, et
   seulement là ». Production et Pertes réservent `HAUTEUR_RESERVEE`, la hauteur que leur carte chargée garde (registre
   `onglets.js`, seule source) : plus jamais 2 600 px qui se referment. Relevés à l'écran : Schéma 1 391 px, Dossiers 144. */
describe('ACAL437 — la hauteur du contenu attendu, pendant le chargement seulement', () => {
  const reservees = (panneau) => [panneau, ...panneau.querySelectorAll('*')].map((n) => n.style.minHeight).filter(Boolean)

  it.each([
    ['production', HAUTEUR_RESERVEE], ['pertes', HAUTEUR_RESERVEE], ['schema', '1390px'], ['dossiers', '192px'],
  ])('onglet %s : %s sous les deux squelettes, rien sous le contenu ni sous l’erreur', async (cle, hauteur) => {
    const entree = ongletParCle(cle)
    const original = entree.composant
    let arrivee
    entree.composant = lazy(() => new Promise((ok) => { arrivee = ok }))
    const Contenu = () => {
      const [lu, setLu] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setLu(true)}>fin de lecture</button>
          <EtatEcranAtelier id={ID} loading={!lu} error="Indisponible." testIdErreur="acal437-erreur" />
        </>
      )
    }
    try {
      rendreRail(`?mode=expert&onglet=${cle}`)
      const panneau = await screen.findByTestId('cal-onglet-panneau')
      within(panneau).getByRole('status', { name: 'Chargement…' })
      expect(reservees(panneau)).toEqual([hauteur])
      arrivee({ default: Contenu })
      // Le panneau est monté, sa propre lecture court encore.
      const fin = await within(panneau).findByRole('button', { name: 'fin de lecture' })
      expect(reservees(panneau)).toEqual([hauteur])
      fireEvent.click(fin)
      within(panneau).getByTestId('acal437-erreur')
      expect(reservees(panneau)).toEqual([])
    } finally {
      entree.composant = original
    }
  })
})

describe('CALX1 — le registre `atelier/onglets.js`', () => {
  it('chaque entrée porte la forme attendue, avec une clé et un ordre uniques', () => {
    expect(ONGLETS.length, 'registre vide').toBeGreaterThan(0)
    const cles = []
    const ordres = []
    for (const onglet of ONGLETS) {
      expect(typeof onglet.cle, `clé manquante : ${JSON.stringify(onglet)}`).toBe('string')
      expect(onglet.cle.length).toBeGreaterThan(0)
      expect(typeof onglet.libelle, `libellé manquant : ${onglet.cle}`).toBe('string')
      expect(onglet.libelle.trim().length, `libellé vide : ${onglet.cle}`).toBeGreaterThan(0)
      expect(typeof onglet.groupe, `groupe manquant : ${onglet.cle}`).toBe('string')
      expect(Number.isFinite(onglet.ordre), `ordre non numérique : ${onglet.cle}`).toBe(true)
      expect(onglet.composant, `composant manquant : ${onglet.cle}`).toBeTruthy()
      cles.push(onglet.cle)
      ordres.push(onglet.ordre)
    }
    expect(new Set(cles).size, `clés en double : ${cles.join(', ')}`).toBe(cles.length)
    expect(new Set(ordres).size, `ordres en double : ${ordres.join(', ')}`).toBe(ordres.length)
  })

  it('`?onglet=` absent n’ouvre rien, une clé inconnue retombe sur le PREMIER onglet', () => {
    expect(resoudreOnglet(null)).toBeNull()
    expect(resoudreOnglet('')).toBeNull()
    expect(resoudreOnglet('cle-qui-n-existe-pas')).toBe(ongletsTries()[0])
    const premier = ongletsTries()[0]
    expect(resoudreOnglet(premier.cle)).toBe(premier)
  })

  /* CALX18/CALX25 — un onglet NEUF n'a pas forcément de route profonde
     héritée : le rail est désormais le chemin normal pour l'ouvrir, et
     `module.config.jsx` n'est plus rouvert pour chaque panneau (D-CALX 13).
     L'ancien test symétrique (chaque onglet ⇔ une route de même clé) tenait
     par coïncidence pour les treize onglets fondateurs, mais AUCUNE des deux
     directions n'est une vraie invariante du module : `variantes` a une route
     profonde sans être un onglet du rail (c'est un écran à part), et un
     onglet neuf peut n'avoir aucune route héritée. La protection qui reste
     réellement utile — une route déjà servie ne devient jamais introuvable —
     est celle du test « aucune route du module ne reste orpheline » plus bas,
     qui accepte plusieurs chemins d'accès (nav, onglet, lien rendu). */
})

describe('CALX1 — le rail monte le panneau de l’onglet demandé', () => {
  it('sans `?onglet=`, le rail guidé montre 5 étapes et les seuls essentiels de l’étape active', () => {
    rendreRail()

    expect(screen.getByTestId('cal-rail-onglets')).toBeTruthy()
    for (const cle of ['toit', 'panneaux', 'electrique', 'resultats', 'documents']) {
      expect(screen.getByTestId(`cal-etape-${cle}`), `étape absente : ${cle}`).toBeTruthy()
    }
    // ACAL393 — étape active par défaut = toit : ses seuls essentiels.
    expect(screen.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('data-testid')))
      .toEqual(['cal-onglet-pente'])
    expect(screen.queryByTestId('cal-onglet-panneau')).toBeNull()
  })

  // ACAL1190 — l'étape Toit guidée = le panneau de la maquette (un onglet) ; Terrain et Ombrière restent ouvrables.
  it('mode guidé, étape Toit ⇒ seul `cal-onglet-pente` ; mode expert ⇒ Terrain et Ombrière présents', async () => {
    window.localStorage.clear()
    const utilisateur = userEvent.setup()
    rendreRail()
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('data-testid'))).toEqual(['cal-onglet-pente'])
    expect(ongletsVisibles('toit')).toEqual(['pente'])
    expect(ongletsVisibles('toit', 'terrain')).toEqual(['pente', 'terrain']) // `?onglet=terrain` l'ouvre encore
    try {
      await utilisateur.click(screen.getByTestId('cal-mode-expert'))
      expect(screen.getByTestId('cal-onglet-terrain')).toBeTruthy()
      expect(screen.getByTestId('cal-onglet-ombriere')).toBeTruthy()
    } finally { window.localStorage.clear() } // le mode expert est mémorisé : ne pas le laisser aux cas suivants
  })

  // ACAL1192 — l'étape Résultats guidée = Production et Pertes ; Batterie et Économie restent ouvrables.
  it('mode guidé, étape Résultats ⇒ Production et Pertes seules ; mode expert ⇒ Batterie et Économie présentes', async () => {
    window.localStorage.clear()
    const utilisateur = userEvent.setup()
    rendreRail('?onglet=production')
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('data-testid')))
      .toEqual(['cal-onglet-production', 'cal-onglet-pertes'])
    expect(ongletsVisibles('resultats')).toEqual(['production', 'pertes'])
    expect(ongletsVisibles('resultats', 'economie')).toEqual(['production', 'pertes', 'economie']) // `?onglet=economie` l'ouvre encore
    try {
      await utilisateur.click(screen.getByTestId('cal-mode-expert'))
      expect(screen.getByTestId('cal-onglet-batterie')).toBeTruthy()
      expect(screen.getByTestId('cal-onglet-economie')).toBeTruthy()
    } finally { window.localStorage.clear() } // le mode expert est mémorisé : ne pas le laisser aux cas suivants
  })

  // ACAL1193 — l'étape Documents guidée = l'écran de fin ; Dossiers et Approbation restent ouvrables.
  it('mode guidé, étape Documents ⇒ Documents seul, `?onglet=approbation` l’ouvre ; mode expert ⇒ Dossiers et Approbation présents', async () => {
    window.localStorage.clear()
    const utilisateur = userEvent.setup()
    expect(ongletsVisibles('documents')).toEqual(['documents'])
    expect(ongletsVisibles('documents', 'approbation')).toEqual(['documents', 'approbation'])
    rendreRail('?onglet=documents')
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('data-testid'))).toEqual(['cal-onglet-documents'])
    cleanup()
    rendreRail('?onglet=approbation')
    expect(screen.getByTestId('cal-onglet-approbation')).toHaveAttribute('aria-selected', 'true')
    cleanup()
    rendreRail('?onglet=documents')
    try {
      await utilisateur.click(screen.getByTestId('cal-mode-expert'))
      expect(screen.getByTestId('cal-onglet-dossiers')).toBeTruthy()
      expect(screen.getByTestId('cal-onglet-approbation')).toBeTruthy()
    } finally { window.localStorage.clear() } // le mode expert est mémorisé : ne pas le laisser aux cas suivants
  })

  it('chaque clé de ONGLETS est dans la table du parcours, une seule fois', () => {
    const dans = ETAPES.flatMap((e) => e.onglets)
    expect([...dans].sort()).toEqual(ONGLETS.map((o) => o.cle).sort())
    for (const cle of ESSENTIELS) expect(dans, `essentiel inconnu : ${cle}`).toContain(cle)
    expect(ESSENTIELS).toHaveLength(7)
  })

  it('ACAL1731 — l’étape mémorisée sur cet appareil prime sur la première non faite ; un `?onglet=` garde la priorité ; stockage refusé ⇒ repli', async () => {
    const cle = `calepinage.etape.${ID}`
    try {
      window.localStorage.setItem(cle, 'toit')
      mocks.parcours.mockResolvedValue(reponseContrat('calepinage', 'calepinage_parcours_guide'))
      const { unmount } = rendreRail()
      // contrat : toit fait, panneaux en_cours ; la mémoire dit « toit » : l'atelier rouvre sur le Toit.
      await waitFor(() => expect(screen.getByTestId('cal-etape-toit')).toHaveAttribute('data-etat', 'fait'))
      expect(screen.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
      unmount()
      // Un lien `?onglet=` prime sur la mémoire.
      const lien = rendreRail('?onglet=fiches')
      await waitFor(() => expect(screen.getByTestId('cal-etape-panneaux')).toHaveAttribute('aria-current', 'step'))
      lien.unmount()
      // Une valeur mémorisée qui n'est pas une étape, ou le stockage refusé : la première étape non faite.
      window.localStorage.setItem(cle, 'inconnue')
      const repli = rendreRail()
      await waitFor(() => expect(screen.getByTestId('cal-etape-panneaux')).toHaveAttribute('aria-current', 'step'))
      repli.unmount()
    } finally { window.localStorage.removeItem(cle); mocks.parcours.mockReset() }
  })

  it('la pastille d’état vient du parcours (contrat) et l’étape active est la première non faite', async () => {
    mocks.parcours.mockResolvedValueOnce(reponseContrat('calepinage', 'calepinage_parcours_guide'))
    rendreRail()
    // contrat : toit fait, panneaux en_cours => étape active « panneaux ».
    await waitFor(() => expect(screen.getByTestId('cal-etape-panneaux'))
      .toHaveAttribute('aria-current', 'step'))
    expect(screen.getByTestId('cal-etape-toit')).toHaveAttribute('data-etat', 'fait')
    expect(screen.getByTestId('cal-etape-resultats-etat')).toHaveTextContent('bloqué')
    expect(screen.getByTestId('cal-onglet-fiches')).toBeTruthy()
  })

  it('un `?onglet=` expert l’ouvre quand même, dans son étape', async () => {
    rendreRail(`?${PARAM_ONGLET}=releve`)
    expect(screen.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByTestId('cal-onglet-releve')).toHaveAttribute('aria-selected', 'true')
    await panneauOuvert()
  }, 30_000)

  /* ITÉRATION sur le registre : chaque entrée, sans exception, rend SON
     composant. Deux garde-fous plutôt qu'un texte attendu par onglet (qui
     figerait le contenu de treize écrans dans un test du rail) :
       - le panneau n'est NI vide NI l'écran d'attente ;
       - il ne rend pas le bandeau d'échec (un panneau qui plante est un rouge,
         pas un « une erreur est survenue » qui passerait inaperçu). */
  for (const onglet of ONGLETS) {
    it(`onglet « ${onglet.libelle} » (?onglet=${onglet.cle}) : son composant est monté`, async () => {
      rendreRail(`?${PARAM_ONGLET}=${onglet.cle}`)

      await panneauOuvert()
      expect(screen.queryByTestId('cal-onglet-erreur'),
        `le panneau « ${onglet.cle} » a échoué au rendu`).toBeNull()
      // ACAL395 : en guidé, les 7 onglets électriques sont des sections d'UNE
      // page portée par l'onglet `ouverture` ; la section demandée est dépliée
      // (sous « Réglages avancés », déplié avec elle). L'onglet d'ouverture lui-même
      // ne déplie plus rien (maquette Electrique, L3) : « Réglages avancés » reste replié.
      const ecran = ecranGuideDeOnglet(onglet.cle)
      expect(screen.getByTestId(`cal-onglet-${ecran ? ecran.ouverture : onglet.cle}`))
        .toHaveAttribute('aria-selected', 'true')
      if (ecran?.ouverture === 'verdict-electrique' && onglet.cle === ecran.ouverture) {
        expect(screen.getByTestId('cal-electrique-avances')).toHaveAttribute('data-state', 'closed')
      } else if (ecran?.ouverture === 'verdict-electrique') {
        expect(screen.getByTestId(`cal-electrique-section-${onglet.cle}`))
          .toHaveAttribute('data-state', 'open')
      }
    }, 30_000)
  }

  it('une clé inconnue ouvre le PREMIER onglet — jamais un écran blanc', async () => {
    const premier = ongletsTries()[0]
    rendreRail(`?${PARAM_ONGLET}=onglet-supprime-en-2019`)

    await panneauOuvert()
    expect(screen.queryByTestId('cal-onglet-erreur')).toBeNull()
    expect(screen.getByTestId(`cal-onglet-${premier.cle}`))
      .toHaveAttribute('aria-selected', 'true')
  }, 30_000)

  it('cliquer un onglet écrit `?onglet=` dans l’URL — le lien reste partageable', async () => {
    const utilisateur = userEvent.setup()
    const cible = ongletParCle('production')
    expect(cible, 'l’onglet « production » a disparu du registre').toBeTruthy()

    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}`]}>
        <Routes>
          <Route
            path="/calepinage/:id"
            element={(
              <>
                <Rail />
                <TemoinUrl />
              </>
            )}
          />
        </Routes>
      </MemoryRouter>,
    )

    // production est le premier essentiel de l'étape Résultats.
    await utilisateur.click(screen.getByTestId('cal-etape-resultats'))

    await waitFor(() => expect(screen.getByTestId('temoin-url'))
      .toHaveTextContent(`onglet=${cible.cle}`))
    expect(await panneauOuvert()).toBeTruthy()
  })
})

describe('ACAL394 — l’interrupteur « Mode expert »', () => {
  beforeEach(() => { try { window.localStorage.clear() } catch { /* ignoré */ } })

  it('guidé par défaut ; cocher montre tous les onglets rangés sous leur étape, et survit à un rechargement', async () => {
    const utilisateur = userEvent.setup()
    const premier = rendreRail()
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    await utilisateur.click(screen.getByTestId('cal-mode-expert'))
    expect(screen.getAllByRole('tab')).toHaveLength(ETAPES[0].onglets.length)
    let total = 0
    for (const etape of ETAPES) {
      await utilisateur.click(screen.getByTestId(`cal-etape-${etape.cle}`))
      total += screen.getAllByRole('tab').length
    }
    expect(total).toBe(ONGLETS.length)

    premier.unmount()
    // rechargement : la mémoire du navigateur garde l’expert.
    rendreRail()
    expect(screen.getByTestId('cal-mode-expert')).toBeChecked()
    expect(screen.getAllByRole('tab')).toHaveLength(ETAPES[0].onglets.length)
  }, 30_000)

  it('`?mode=expert` force le mode expert', () => {
    rendreRail('?mode=expert')
    expect(screen.getByTestId('cal-mode-expert')).toBeChecked()
    expect(screen.getAllByRole('tab')).toHaveLength(ETAPES[0].onglets.length)
  })

  // ACAL600 — le niveau expert est tenu par l'atelier et descend au rail : cocher
  // « Mode expert » dans le rail fait apparaître « Comparer d'autres modules ».
  it('cocher « Mode expert » dans le rail fait apparaître le bouton', async () => {
    const DISPO = exempleContrat('calepinage', 'calepinage_modules_disponibles')
    const complet = DISPO.modules[0]
    mocks.modulesDisponibles.mockResolvedValue({ data: { ...DISPO, modules: [
      complet, { ...complet, module: { ...complet.module, id: 'produit-9001' } }] } })
    const utilisateur = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}`]}>
        <Routes>
          <Route path="/calepinage/:id"
            element={<AtelierPanneaux calepinageId={ID} contexte={{ cible: null, calepinage: null }} />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByTestId('cal-comparer-modules')).toBeNull()
    await utilisateur.click(screen.getByTestId('cal-mode-expert'))
    expect(await screen.findByTestId('cal-comparer-modules')).toBeInTheDocument()
    expect(screen.getByTestId('cal-mode-expert')).toBeChecked()
  }, 30_000)
})

describe('ACAL409 — « Comparer les variantes » et « Photos du site » sont des onglets du rail', () => {
  it('le registre passe à 43 onglets (ACAL628 : +1 « controle-chaine » ; ACAL847 : +1 « consommation-mesuree » ; ACAL888 : +1 « livre-prevu »), la table du parcours couvre `variantes` (Résultats) et `photos` (Toit)', () => {
    expect(ONGLETS).toHaveLength(43)
    expect(ETAPES.find((e) => e.cle === 'resultats').onglets).toContain('variantes')
    expect(ETAPES.find((e) => e.cle === 'toit').onglets).toContain('photos')
  })

  it('`?onglet=variantes` monte VariantesCompare dans l’étape Résultats, `?onglet=photos` PhotoSiteCalage dans Toit', async () => {
    const premier = rendreRail(`?${PARAM_ONGLET}=variantes`)
    expect(screen.getByTestId('cal-etape-resultats')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByTestId('cal-onglet-variantes')).toHaveAttribute('aria-selected', 'true')
    await panneauOuvert()
    premier.unmount()
    rendreRail(`?${PARAM_ONGLET}=photos`)
    expect(screen.getByTestId('cal-etape-toit')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByTestId('cal-onglet-photos')).toHaveAttribute('aria-selected', 'true')
    await panneauOuvert()
  }, 30_000)

  it('les routes profondes `/variantes` et `/photos` redirigent comme les autres', () => {
    for (const segment of ['variantes', 'photos']) {
      const route = config.routes.find((r) => r.path === `/calepinage/:id/${segment}`)
      const redirection = config.routes.find((r) => r.path === '/calepinage/:id/fiches')
      expect(route?.component, segment).toBe(redirection.component)
    }
  })
})

describe('ACAL395 — l’étape Électrique en UNE page', () => {
  const SECTIONS = ['equipements-electriques', 'cheminement-cables', 'raccordement', 'verdict-electrique',
    'materiel-electrique', 'saisies-electriques', 'decisions-electriques', 'controle-chaine']
  const parcoursElectrique = (etat) => {
    const base = reponseContrat('calepinage', 'calepinage_parcours_guide')
    const ligne = (code) => ({ code, message: 'm', etape: 'electrique', cible: { onglet: 'verdict-electrique', champ: '' }, gravite: 'a_regler', nombre: 1 })
    return {
      ...base,
      data: {
        ...base.data,
        etapes: base.data.etapes.map((e) => (e.cle === 'electrique' ? { ...e, etat } : e)),
        manque: [...base.data.manque, ligne('a'), ligne('b')],
      },
    }
  }
  beforeEach(() => { try { window.localStorage.clear() } catch { /* ignoré */ } })

  /* ACAL865 — le compte de l'étape vient du panneau « Prêt à envoyer ? »
     (contrat `calepinage_pret_a_envoyer.json`), jamais de `manque[]`. */
  const pret = reponseContrat('calepinage', 'calepinage_pret_a_envoyer')
  const pretAvec = (controles) => ({
    ...pret,
    data: {
      ...pret.data,
      controles,
      nombre_bloquants: controles.filter((c) => c.etat === 'bloquant').length,
      nombre_a_regler: controles.filter((c) => c.etat === 'a_regler').length,
      pret: !controles.some((c) => ['bloquant', 'a_regler'].includes(c.etat)),
    },
  })
  const ok = pret.data.controles.find((c) => c.etat === 'ok')
  const orange = pret.data.controles.find((c) => c.etat === 'a_regler')
  const info = pret.data.controles.find((c) => c.etat === 'info')

  it('guidé : UNE page, « N point à régler » sur les seuls contrôles ÉLECTRIQUES, les 8 sections derrière « Réglages avancés » (replié)', async () => {
    mocks.parcours.mockResolvedValue(parcoursElectrique('bloque'))
    // `manque[]` (2 lignes électriques) et l'orange de l'étape Résultats (`simulation_fraiche`) ne comptent pas :
    // seul le contrôle électrique à régler (`chutes_tension`) fait le compte (maquette Electrique, `filtre`).
    mocks.pretAEnvoyer.mockResolvedValue(pretAvec([ok, orange, { ...orange, code: 'chutes_tension' }]))
    const utilisateur = userEvent.setup()
    rendreRail()
    await utilisateur.click(screen.getByTestId('cal-etape-electrique'))
    expect(await screen.findByTestId('cal-etape-electrique-ecran', {}, { timeout: DELAI_PANNEAU })).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('cal-electrique-synthese')).toHaveTextContent('1 point à régler'))
    // L3 — plus aucun déclencheur de premier niveau : « Réglages avancés » (replié) porte les 8 sections.
    expect(screen.getByTestId('cal-electrique-avances')).toHaveAttribute('data-state', 'closed')
    for (const cle of SECTIONS) expect(screen.queryByTestId(`cal-electrique-section-${cle}`), cle).toBeNull()
    await utilisateur.click(within(screen.getByTestId('cal-electrique-avances')).getAllByRole('button', { name: 'Réglages avancés' })[0])
    for (const cle of SECTIONS) expect(await screen.findByTestId(`cal-electrique-section-${cle}`), cle).toBeTruthy()
    expect(screen.getByTestId('cal-electrique-section-raccordement')).toHaveAttribute('data-state', 'closed')
    // une seule page : pas un onglet par panneau.
    expect(screen.queryByTestId('cal-onglet-raccordement')).toBeNull()
  }, 30_000)

  it('ACAL865 — tout ok ⇒ « Prêt à envoyer », même si « ce qui manque » a des lignes électriques', async () => {
    mocks.parcours.mockResolvedValue(parcoursElectrique('fait'))
    mocks.pretAEnvoyer.mockResolvedValue(pretAvec([ok]))
    rendreRail(`?${PARAM_ONGLET}=verdict-electrique`)
    await waitFor(() => expect(screen.getByTestId('cal-electrique-synthese')).toHaveTextContent('Prêt à envoyer'))
    expect(mocks.pretAEnvoyer).toHaveBeenCalledWith(ID, { etape: 'electrique' }) // H3 : `?etape=electrique`
  }, 30_000)

  it('ACAL865 — un orange électrique ⇒ UN seul « 1 point à régler », et « Régler » pousse `?onglet=…&champ=…`', async () => {
    mocks.parcours.mockResolvedValue(parcoursElectrique('bloque'))
    const cible = { etape: 'toit', onglet: 'pertes', champ: 'pente' }
    // L3 — l'orange de l'échantillon (`simulation_fraiche`) est de l'étape Résultats : filtré ici ; un code électrique compte.
    mocks.pretAEnvoyer.mockResolvedValue(pretAvec([ok, info, { ...orange, code: 'chutes_tension', cible }]))
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}?${PARAM_ONGLET}=verdict-electrique`]}>
        <Routes>
          <Route path="/calepinage/:id" element={<><Rail /><TemoinUrl /></>} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByTestId('cal-electrique-synthese')).toHaveTextContent('1 point à régler'))
    // un seul compte : `manque[]` (2 lignes électriques) n'est plus compté ici.
    expect(screen.queryAllByText(/points? à régler/)).toHaveLength(1)
    expect(screen.getByTestId(`cal-pret-ligne-${info.code}`)).toHaveTextContent(info.valeur_texte)
    await userEvent.setup().click(screen.getByTestId('cal-pret-regler-chutes_tension'))
    const recherche = new URLSearchParams(screen.getByTestId('temoin-url').textContent)
    expect(recherche.get(PARAM_ONGLET)).toBe('pertes')
    expect(recherche.get('champ')).toBe('pente')
  }, 30_000)

  it('ACAL865 / L3 — la liste COURTE de l’étape montre toutes ses lignes, les réussies comprises (maquette Electrique)', async () => {
    mocks.parcours.mockResolvedValue(parcoursElectrique('fait'))
    mocks.pretAEnvoyer.mockResolvedValue(pretAvec([ok, { ...orange, code: 'chutes_tension' }]))
    rendreRail(`?${PARAM_ONGLET}=verdict-electrique`)
    // ACAL1830 (maquette v2) : les contrôles réussis sont rangés dans la section « Contrôles · N bons », DÉPLIÉE
    // (la maquette montre toutes les lignes) ; un tap la replie, un second la rouvre. Le repli « Voir les n contrôles
    // réussis » de PretAEnvoyer n'existe pas ici.
    const ligne = await screen.findByTestId(`cal-pret-ligne-${ok.code}`, {}, { timeout: DELAI_PANNEAU })
    const bons = screen.getByTestId('cal-pret-bons')
    expect(bons.open).toBe(true)
    expect(within(bons).getByTestId(`cal-pret-ligne-${ok.code}`)).toBe(ligne)
    expect(ligne).toBeVisible()
    const utilisateur = userEvent.setup()
    await utilisateur.click(bons.querySelector('summary'))
    expect(bons.open).toBe(false)
    await utilisateur.click(bons.querySelector('summary'))
    expect(bons.open).toBe(true)
    expect(ligne).toBeVisible()
    expect(screen.queryByTestId('cal-pret-reussis')).toBeNull()
  }, 30_000)

  it('R3-10 — la ligne du dossier électrique ne répète pas la pastille qui dit la même chose', async () => {
    mocks.parcours.mockResolvedValue(parcoursElectrique('bloque'))
    const dossier = { ...orange, code: 'verdict_electrique', libelle: 'Dossier électrique', valeur_texte: 'À compléter : 3 points' }
    mocks.pretAEnvoyer.mockResolvedValue(pretAvec([dossier, info]))
    rendreRail(`?${PARAM_ONGLET}=verdict-electrique`)
    const ligne = await screen.findByTestId('cal-pret-ligne-verdict_electrique', {}, { timeout: DELAI_PANNEAU })
    expect(ligne.textContent.match(/À compléter : 3 points/g)).toHaveLength(1)
    // une valeur que la pastille ne dit pas reste affichée.
    expect(screen.getByTestId(`cal-pret-ligne-${info.code}`)).toHaveTextContent(info.valeur_texte)
  }, 30_000)

  it('ACAL1952 — en Guidé, le panneau de l’étape dit « Repris du devis <référence> » avec l’écart d’une saisie contraire', async () => {
    const entree = exempleContrat('calepinage', 'calepinage_entree_electrique')
    mocks.entreeElectrique.mockResolvedValue({ data: entree })
    mocks.parcours.mockResolvedValue(parcoursElectrique('fait'))
    mocks.pretAEnvoyer.mockResolvedValue(pretAvec([ok]))
    rendreRail(`?${PARAM_ONGLET}=verdict-electrique`)
    const bloc = await screen.findByTestId('cal-elec-devis-retenu', {}, { timeout: DELAI_PANNEAU })
    expect(bloc).toHaveTextContent(`Repris du devis ${entree.devis_retenu.reference} (option sans batterie)`)
    expect(bloc).toHaveTextContent(`Écart avec le devis — ${entree.devis_retenu.ecarts[0]}`)
    // sans devis lié : aucune mention
    cleanup()
    mocks.entreeElectrique.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_entree_electrique', 'exemple_vide') })
    rendreRail(`?${PARAM_ONGLET}=verdict-electrique`)
    await screen.findByTestId('cal-elec-onduleur', {}, { timeout: DELAI_PANNEAU })
    expect(screen.queryByTestId('cal-elec-devis-retenu')).toBeNull()
  }, 30_000)

  it('un lien `?onglet=raccordement` déplie le Raccordement (et « Réglages avancés » avec lui)', async () => {
    rendreRail(`?${PARAM_ONGLET}=raccordement`)
    expect(await screen.findByTestId('cal-electrique-section-raccordement', {}, { timeout: DELAI_PANNEAU }))
      .toHaveAttribute('data-state', 'open')
    // ACAL1191 — le lien d'une section avancée déplie AUSSI « Réglages avancés ».
    expect(screen.getByTestId('cal-electrique-avances')).toHaveAttribute('data-state', 'open')
  }, 30_000)

  it('en mode expert, les 7 onglets restent', () => {
    rendreRail(`?${PARAM_ONGLET}=raccordement&mode=expert`)
    for (const cle of SECTIONS) expect(screen.getByTestId(`cal-onglet-${cle}`), cle).toBeTruthy()
    expect(screen.queryByTestId('cal-etape-electrique-ecran')).toBeNull()
  })
})

describe('ELEC-EXPERT — en Expert, « Raccorder » s’atteint depuis l’étape Électrique', () => {
  it('un geste visible sous les onglets ouvre « Affectation des chaînes »', async () => {
    const utilisateur = userEvent.setup()
    rendreRail(`?${PARAM_ONGLET}=verdict-electrique&mode=expert`)
    const geste = screen.getByTestId('cal-rail-raccorder')
    expect(geste).toHaveTextContent('Raccorder les panneaux')
    await utilisateur.click(geste)
    expect(await screen.findByTestId('cal-onglet-affectation', {}, { timeout: DELAI_PANNEAU }))
      .toHaveAttribute('data-state', 'active')
    expect(screen.queryByTestId('cal-rail-raccorder')).toBeNull()
  }, 30_000)

  it('ni en guidé (le geste est sur la carte), ni en Expert hors de l’étape Électrique', () => {
    rendreRail(`?${PARAM_ONGLET}=verdict-electrique`)
    expect(screen.queryByTestId('cal-rail-raccorder')).toBeNull()
    cleanup()
    rendreRail(`?${PARAM_ONGLET}=production&mode=expert`)
    expect(screen.queryByTestId('cal-rail-raccorder')).toBeNull()
  })
})

describe('ACAL397 — `?champ=` ouvre le champ exact', () => {
  const rendreAvecChamp = (champ) => render(
    <MemoryRouter initialEntries={[`/calepinage/${ID}?${PARAM_ONGLET}=pertes&champ=${champ}`]}>
      <Routes>
        <Route path="/calepinage/:id" element={<><input id="champ-norme" /><Rail /></>} />
      </Routes>
    </MemoryRouter>,
  )

  it('fait défiler jusqu’à l’élément d’id `champ` et lui donne le focus', async () => {
    rendreAvecChamp('champ-norme')
    await waitFor(() => expect(document.getElementById('champ-norme')).toHaveFocus())
  })

  it('R48-3 — le champ visé porte la marque de l’anneau de focus, et la perd quand le focus s’en va', async () => {
    rendreAvecChamp('champ-norme')
    const champ = document.getElementById('champ-norme')
    await waitFor(() => expect(champ).toHaveFocus())
    expect(champ).toHaveAttribute('data-champ-vise')
    act(() => champ.blur())
    expect(champ).not.toHaveAttribute('data-champ-vise')
  })

  it('ACAL2132 — une case qui n’existe qu’après plus d’une seconde (section différée puis lue) reçoit quand même le focus', async () => {
    const champ = 'acal154-champ-justification_continuite'
    function CaseTardive() {
      const [la, setLa] = useState(false)
      useEffect(() => { const t = setTimeout(() => setLa(true), 1500); return () => clearTimeout(t) }, [])
      return la ? <input type="checkbox" id={champ} /> : null
    }
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}?${PARAM_ONGLET}=pertes&champ=${champ}`]}>
        <Routes>
          <Route path="/calepinage/:id" element={<><CaseTardive /><Rail /></>} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(document.getElementById(champ)).toHaveFocus(), { timeout: 6000 })
  }, 20_000)

  // ACAL2141 — « Régler » (refus de la terre) ouvre « Décisions » ; la case n'existe qu'après la lecture `entree-electrique/`.
  // Elle a le focus DÈS son montage, horloge arrêtée ; l'en-tête « Décisions » ne l'a pas pris pendant la lecture.
  it('ACAL2141 — la case visée par « Régler » a le focus à son montage, sans tic d’horloge ; l’en-tête ne l’a pas pris avant', async () => {
    const champ = 'acal154-champ-justification_continuite'
    const livraisons = [] // toutes les lectures en attente (l'étape lit aussi `entree-electrique/`)
    mocks.entreeElectrique.mockImplementation(() => new Promise((r) => { livraisons.push(r) }))
    try {
      rendreRail(`?${PARAM_ONGLET}=decisions-electriques&champ=${champ}`)
      const section = await screen.findByTestId('cal-electrique-section-decisions-electriques', {}, { timeout: DELAI_PANNEAU })
      await within(section).findByTestId('cal-retour-atelier', {}, { timeout: DELAI_PANNEAU }) // « Décisions » monté, en lecture
      const entete = within(section).getByRole('button', { name: 'Décisions' })
      expect(entete).not.toHaveFocus()
      vi.useFakeTimers()
      await act(async () => { livraisons.forEach((livrer) => livrer({ data: {} })) })
      expect(document.getElementById(champ)).toHaveFocus()
    } finally {
      vi.useRealTimers()
      mocks.entreeElectrique.mockImplementation(() => Promise.resolve({ data: {} }))
    }
  }, 30_000)

  it('R92-06 — la case visée est ramenée à l’écran une fois le volet déplié', async () => {
    const amener = vi.fn()
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function espion() { amener(this.id) }
    try {
      const champ = 'acal154-champ-justification_continuite'
      render(
        <MemoryRouter initialEntries={[`/calepinage/${ID}?${PARAM_ONGLET}=pertes&champ=${champ}`]}>
          <Routes>
            <Route path="/calepinage/:id" element={<><input type="checkbox" id={champ} /><Rail /></>} />
          </Routes>
        </MemoryRouter>,
      )
      await waitFor(() => expect(amener.mock.calls.filter(([vu]) => vu === champ)).toHaveLength(2), { timeout: 6000 })
    } finally {
      Element.prototype.scrollIntoView = avant
    }
  }, 20_000)

  it('un `champ` sans élément n’ouvre que le panneau, sans erreur', async () => {
    rendreAvecChamp('introuvable')
    await panneauOuvert()
    expect(screen.queryByTestId('cal-onglet-erreur')).toBeNull()
  }, 30_000)
})

describe('T4-X3-007 — un lien profond vers un panneau que l’étape ne montre pas ouvre « Avancé »', () => {
  // Les 16 clés relevées par le relecteur : quatre seulement tombent sur l'écran ordinaire de leur étape.
  const SEIZE = ['variantes', 'pompage', 'plan', 'photos', 'terrain', 'ombriere', 'schema', 'horizon',
    'course-soleil', 'dossiers', 'affectation', 'detection-toit', 'fiches', 'pente', 'production', 'pertes']

  it('exactement fiches, pente, production et pertes, et jamais en mode expert', () => {
    expect(SEIZE.filter((cle) => ongletDansLaFeuille(cle))).toEqual(['fiches', 'pente', 'production', 'pertes'])
    expect(SEIZE.filter((cle) => ongletDansLaFeuille(cle, true))).toEqual([])
    expect(ongletDansLaFeuille(null)).toBe(false)
  })
})

describe('ACAL1815 — `?onglet=horizon&mode=expert` ouvre l’onglet Horizon, pas Toit', () => {
  it('en expert, la vue du rail est l’onglet Horizon (aucun écran guidé ne le remplace)', () => {
    expect(resoudreOnglet('horizon').cle).toBe('horizon')
    const vue = vueParcours('horizon', {}, true)
    expect(vue.ecran).toBeNull()
    expect(vue.cleVue).toBe('horizon')
  })
})

describe('CALX1 — aucune route du module ne reste orpheline', () => {
  /* On ITÈRE sur `config.routes`. Une route est atteignable en deux clics
     quand elle est : (a) un item de nav du module ; (b) l'atelier lui-même ;
     (c) un onglet du rail — `/calepinage/:id/<cle>` avec `<cle>` au registre ;
     (d) un lien RÉELLEMENT rendu par l'atelier (les hrefs sont relevés sur le
     rendu, pas recopiés dans une liste qui pourrait mentir). */
  it('chaque route déclarée est atteignable depuis l’atelier', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}`]}>
        <Routes>
          <Route
            path="/calepinage/:id"
            element={<AtelierPanneaux calepinageId={ID} contexte={{ cible: null, calepinage: null }} />}
          />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByTestId('cal-atelier-panneaux')).toBeTruthy())

    const liensRendus = new Set(
      [...container.querySelectorAll('a[href]')]
        .map((a) => a.getAttribute('href').split('?')[0])
        // Le calepinage rendu porte l'identifiant `ID` : on le re-généralise
        // pour comparer au gabarit `/calepinage/:id/...` du registre de routes.
        .map((href) => href.replace(`/calepinage/${ID}`, '/calepinage/:id')),
    )
    const navItems = new Set(config.nav.items.map((i) => i.to))

    const orphelines = []
    for (const route of config.routes) {
      const segment = route.path.startsWith('/calepinage/:id/')
        ? route.path.slice('/calepinage/:id/'.length)
        : null
      const atteignable = navItems.has(route.path)
        || route.path === '/calepinage/:id'
        || (segment !== null && ongletParCle(segment) !== null)
        || liensRendus.has(route.path)
      if (!atteignable) orphelines.push(route.path)
    }

    expect(
      orphelines,
      `route(s) servie(s) mais introuvable(s) depuis l’atelier : ${orphelines.join(', ')} — `
      + 'inscrivez le panneau au registre `atelier/onglets.js`, ou posez un lien.',
    ).toEqual([])
  })
})

/* ============================================================================
   CALX222 — `builderApi` DESCEND JUSQU'AU PANNEAU.
   ----------------------------------------------------------------------------
   Le panneau « Équipements électriques » sait armer une pose dans la scène 3D
   depuis CALX222, mais personne ne lui passait l'API du constructeur : le
   bouton répondait « outil 3D non prêt » même dans l'atelier. Ces deux essais
   figent LE FIL (écran → `AtelierPanneaux` → `Rail` → panneau) et l'aveu
   honnête quand le fil n'existe pas — jamais une pose armée dans le vide.
   ========================================================================== */
describe('CALX222 — l’API du constructeur atteint les panneaux d’onglet', () => {
  const ONGLET = `?${PARAM_ONGLET}=equipements-electriques`

  it('le rail relaie `builderApi` : « Armer la pose » atteint la scène', async () => {
    const armerPose = vi.fn()
    const utilisateur = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}${ONGLET}`]}>
        <Routes>
          <Route
            path="/calepinage/:id"
            element={<Rail builderApi={{ electrique: { armerPose } }} />}
          />
        </Routes>
      </MemoryRouter>,
    )

    await panneauOuvert()
    await utilisateur.click(await screen.findByTestId('calx222-armer'))

    expect(armerPose).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('calx222-armement-motif')).toBeNull()
  }, 30_000)

  it('sans `builderApi`, le panneau DIT que l’outil 3D n’est pas prêt', async () => {
    const utilisateur = userEvent.setup()
    rendreRail(ONGLET)

    await panneauOuvert()
    await utilisateur.click(await screen.findByTestId('calx222-armer'))

    expect(await screen.findByTestId('calx222-armement-motif'))
      .toHaveTextContent('Outil 3D non prêt')
  }, 30_000)

  it('l’atelier passe SON `builderApi` au rail — le fil complet', async () => {
    const armerPose = vi.fn()
    const utilisateur = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}${ONGLET}`]}>
        <Routes>
          <Route
            path="/calepinage/:id"
            element={(
              <AtelierPanneaux
                calepinageId={ID}
                contexte={{ cible: null, calepinage: null }}
                builderApi={{ electrique: { armerPose } }}
              />
            )}
          />
        </Routes>
      </MemoryRouter>,
    )

    await panneauOuvert()
    await utilisateur.click(await screen.findByTestId('calx222-armer'))

    expect(armerPose).toHaveBeenCalledTimes(1)
  }, 30_000)
})

/* ACAL44 — le rail relaie `lectureSeule` à l'onglet ACTIF : le bouton
   d'écriture du panneau monté est désactivé. */
describe('ACAL44 — lecture seule relayée', () => {
  it('lectureSeule est relayée à l’onglet actif', async () => {
    render(
      // Refonte 22/11 : en guidé, « Postes de pertes » est replié dans l'écran Résultats (EtapeResultats,
      // « Détail des pertes et réglages ») ; en expert l'onglet monte son panneau, où l'écriture est désactivée.
      <MemoryRouter initialEntries={[`/calepinage/${ID}?${PARAM_ONGLET}=postes-pertes&mode=expert`]}>
        <Routes>
          <Route path="/calepinage/:id" element={<Rail lectureSeule />} />
        </Routes>
      </MemoryRouter>,
    )
    const bouton = await screen.findByTestId('cal-pertes-enregistrer', {},
      { timeout: DELAI_PANNEAU })
    expect(bouton).toBeDisabled()
  }, DELAI_PANNEAU + 5_000)
})

/* VAR-OUTILS-FERMES — chaque état de lecture seule de la source de l'atelier, rendu PAR LE RAIL : « Comparer les
   variantes » n'offre aucun geste d'écriture, dit la raison une fois, et le geste pour en sortir quand il existe. */
describe('VAR-OUTILS-FERMES — « Comparer les variantes » dit pourquoi ses gestes sont fermés', () => {
  const servi = (exemple) => exempleContrat('calepinage', 'calepinage_design_context', exemple)
  const ACCEPTE = servi('exemple_accepte')
  const REMPLACE = servi('exemple_remplace')
  const VARIANTE = servi('exemple_variante')
  // La phrase de `services/archivage.py::MESSAGE_ARCHIVE`, servie comme raison (aucun exemple « archivé » au contrat).
  const ARCHIVE = 'Calepinage archivé : restaurez-le avant toute modification.'
  const SANS_DROIT = { ...servi('exemple'), permissions: { ...servi('exemple').permissions, peut_modifier: false } }

  it.each([
    ['archivé', { ...ACCEPTE, archive: true, raison_lecture_seule: ARCHIVE, revision_possible: false },
      ARCHIVE, /« Restaurer le dossier », en haut de l’atelier/],
    ['devis accepté, révisable', ACCEPTE, ACCEPTE.raison_lecture_seule, /« Réviser \(nouvelle version\) » rouvre l’écriture/],
    ['devis remplacé, sans révision', REMPLACE, REMPLACE.raison_lecture_seule, null],
    ['variante d’un devis', VARIANTE, 'Vous êtes sur une variante du calepinage.', /Ouvrir le calepinage principal/],
    ['variante d’un devis figé franchissable (Directeur)', {
      ...VARIANTE, modifiable: false, raison_lecture_seule: ACCEPTE.raison_lecture_seule,
      calepinage: { ...VARIANTE.calepinage, devis_lie: { id: 2, statut: 'accepte', conception_franchissable: true } },
    }, 'Vous êtes sur une variante du calepinage.', /Ouvrir le calepinage principal/],
    ['compte sans droit', SANS_DROIT, RAISON_SANS_DROIT_MODIFIER, /compte commercial ou direction/],
    ['lecture seule sans motif connu', null, RAISON_LECTURE_SEULE, null],
  ])('%s', async (_nom, contexte, raison, geste) => {
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}?${PARAM_ONGLET}=variantes&mode=expert`]}>
        <Routes>
          <Route path="/calepinage/:id" element={<Rail lectureSeule contexte={contexte} />} />
        </Routes>
      </MemoryRouter>,
    )
    const titre = await screen.findByRole('heading', { name: 'Comparer les variantes' }, { timeout: DELAI_PANNEAU })
    const panneau = titre.closest('[data-testid="cal-onglet-panneau"]')
    const zone = panneau.querySelector('[data-zone="variantes-fermees"]')
    expect(zone).not.toBeNull()
    expect(within(panneau).getAllByText(raison, { exact: false })).toHaveLength(1)
    if (geste) expect(zone).toHaveTextContent(geste)
    else expect(zone.textContent).toBe(raison)
    expect(within(panneau).queryByRole('button', { name: /variante depuis/ })).not.toBeInTheDocument()
  }, DELAI_PANNEAU + 5_000)

  it('atelier ouvert aux écritures : aucune phrase de fermeture', async () => {
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}?${PARAM_ONGLET}=variantes&mode=expert`]}>
        <Routes>
          <Route path="/calepinage/:id" element={<Rail contexte={servi('exemple')} />} />
        </Routes>
      </MemoryRouter>,
    )
    await screen.findByRole('button', { name: /variante depuis/ }, { timeout: DELAI_PANNEAU })
    expect(document.querySelector('[data-zone="variantes-fermees"]')).toBeNull()
  }, DELAI_PANNEAU + 5_000)
})

/** Témoin minimal : il rend la recherche de l'URL du ROUTEUR (MemoryRouter ne
    touche jamais `window.location`), pour l'assertion sur `?onglet=`. */
function TemoinUrl() {
  return <span data-testid="temoin-url">{useLocation().search}</span>
}

describe('ACAL419 — une bulle d’aide par onglet', () => {
  it('chaque onglet de ONGLETS a une bulle d’aide non vide, et le glossaire n’a rien en trop', () => {
    const cles = ONGLETS.map((o) => o.cle).sort()
    expect(Object.keys(GLOSSAIRE_ONGLETS).sort()).toEqual(cles)
    for (const c of cles) expect(GLOSSAIRE_ONGLETS[c].trim().length).toBeGreaterThan(0)
  })

  it('le « ? » est rendu hors de l’onglet (hors trajet des flèches)', async () => {
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}?onglet=series&mode=expert`]}>
        <Routes><Route path="/calepinage/:id" element={<Rail calepinageId={ID} />} /></Routes>
      </MemoryRouter>,
    )
    const aide = await screen.findByRole('button', { name: /À quoi sert « Séries »/ })
    expect(aide.closest('[role="tab"]')).toBeNull()
  })
})

describe('ACAL868 — le rail publie l’étape à la barre fixe', () => {
  const ACTIONS = { toit: 'Poser les panneaux', panneaux: 'Raccorder les panneaux', electrique: 'Voir les résultats', resultats: 'Préparer les documents' }

  it('chaque étape guidée sauf Documents porte `action` (libellé de la maquette)', () => {
    for (const e of ETAPES) {
      if (e.cle === 'documents') expect(e.action).toBeUndefined()
      else expect(e.action, `étape ${e.cle}`).toBe(ACTIONS[e.cle])
    }
  })

  it('`onEtape` reçoit l’étape et le mode ; `allerA` ouvre l’étape suivante', async () => {
    try { window.localStorage.clear() } catch { /* ignoré */ }
    const onEtape = vi.fn()
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}`]}>
        <Routes>
          <Route path="/calepinage/:id" element={<><Rail onEtape={onEtape} /><TemoinUrl /></>} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(onEtape).toHaveBeenCalled())
    const publie = onEtape.mock.calls.at(-1)[0]
    expect(publie).toMatchObject({ expert: false })
    const suivante = ETAPES[ETAPES.findIndex((e) => e.cle === publie.etape) + 1].cle
    publie.allerA(suivante)
    await waitFor(() => expect(screen.getByTestId('temoin-url')).toHaveTextContent('onglet='))
    await waitFor(() => expect(onEtape.mock.calls.at(-1)[0]).toMatchObject({ etape: suivante, expert: false }))
    expect(await panneauOuvert()).toBeTruthy()
  })
})

describe('ACAL867 — l’étape Documents guidée : panneau, bouton de devis, documents', () => {
  const rendreAvecDevis = (recherche) => render(
    <MemoryRouter initialEntries={[`/calepinage/${ID}${recherche}`]}>
      <Routes>
        <Route path="/calepinage/:id" element={<Rail actionDevis={<button type="button" data-testid="cal-generer-devis">Générer le devis</button>} />} />
      </Routes>
    </MemoryRouter>,
  )

  // Refonte 22/11 (maquette Documents) : deux colonnes ; le bouton relayé est au pied de la carte « Prêt à envoyer ? ».
  it('guidé : le bouton relayé s’affiche dans l’écran, au pied de « Prêt à envoyer ? » (colonne de gauche) ; un seul bouton', async () => {
    try { window.localStorage.clear() } catch { /* ignoré */ }
    rendreAvecDevis(`?${PARAM_ONGLET}=documents`)
    const ecran = await screen.findByTestId('cal-etape-documents-ecran', {}, { timeout: DELAI_PANNEAU })
    expect(ecran.children).toHaveLength(2)
    expect(ecran.children[0]).toContainElement(screen.getByTestId('cal-generer-devis'))
    expect(screen.getAllByTestId('cal-generer-devis')).toHaveLength(1)
  }, 30_000)

  it('mode expert : l’onglet documents est inchangé (aucun écran d’étape, aucun bouton relayé)', async () => {
    rendreAvecDevis(`?${PARAM_ONGLET}=documents&mode=expert`)
    await panneauOuvert()
    expect(screen.queryByTestId('cal-etape-documents-ecran')).toBeNull()
    expect(screen.queryByTestId('cal-generer-devis')).toBeNull()
  }, 30_000)
})

/* ACAL1280 — les pièces partagées de la coque se manipulent au clavier. */
describe('ACAL1280 — pièces de la coque : clavier et rôles', () => {
  afterEach(() => cleanup())

  it('tuile de choix : atteignable par Tab, activée par Entrée et Espace, état dans aria-pressed', async () => {
    const user = userEvent.setup()
    const clic = vi.fn()
    render(<Tuile choisie onClick={clic}>Toit plat</Tuile>)
    const tuile = screen.getByRole('button', { name: 'Toit plat' })
    expect(tuile).toHaveAttribute('aria-pressed', 'true')
    await user.tab()
    expect(tuile).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(clic).toHaveBeenCalledTimes(2)
  })

  it('bascule à segments : groupe nommé, un bouton par option, aria-pressed suit la valeur, Tab + Entrée/Espace', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<Segmente libelle="Vue" valeur="plan" onChange={change}
      options={[{ valeur: 'plan', libelle: 'Plan' }, { valeur: '3d', libelle: '3D' }]} />)
    expect(screen.getByRole('group', { name: 'Vue' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plan' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '3D' })).toHaveAttribute('aria-pressed', 'false')
    await user.tab()
    await user.tab()
    expect(screen.getByRole('button', { name: '3D' })).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(change).toHaveBeenCalledWith('3d')
    expect(change).toHaveBeenCalledTimes(2)
  })

  it('boutons or et marine : vrais <button>, activés par Entrée et Espace', async () => {
    const user = userEvent.setup()
    const or = vi.fn()
    const marine = vi.fn()
    render(<><BoutonOr plein fleche onClick={or}>Poser</BoutonOr><BoutonMarine onClick={marine}>Confirmer</BoutonMarine></>)
    await user.tab()
    expect(screen.getByRole('button', { name: 'Poser' })).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.tab()
    await user.keyboard(' ')
    expect(or).toHaveBeenCalledTimes(1)
    expect(marine).toHaveBeenCalledTimes(1)
  })

  it('pastille et carte d’étape : lisibles (texte), jamais focalisables', () => {
    render(<SectionEtape titre="Pose"><Indicateur libelle="Surface" valeur="42 m²" /></SectionEtape>)
    expect(screen.getByRole('heading', { name: 'Pose' })).toBeInTheDocument()
    expect(screen.getByText('Surface')).toBeInTheDocument()
    expect(screen.getByText('42 m²')).toBeInTheDocument()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  /* Tailles de texte (maquette v2, D-ACAL-233) et cibles de 44 px, lues par jsdom sur la feuille RÉELLE de la coque appliquée
     aux pièces rendues. LIMITE : jsdom ne peint rien (ni `::before` de la bascule, ni focus visible) : ce reste est à l'écran. */
  it('tailles et cibles : la feuille réelle de la coque donne aux pièces rendues les tailles de la maquette v2', async () => {
    // `css: false` (vitest.config.js) vide tout import de feuille : elle est lue sur le disque puis APPLIQUÉE (aucun motif sur son texte).
    const { readFile } = await import('node:fs/promises')
    const { fileURLToPath } = await import('node:url')
    const chemin = fileURLToPath(new globalThis.URL('../../../styles/calepinage/50-coque-atelier.css', import.meta.url))
    const feuille = document.createElement('style')
    feuille.textContent = await readFile(chemin, 'utf8')
    document.head.appendChild(feuille)
    try {
      render(
        <div className="cal-coque">
          <Segmente libelle="Vue" valeur="plan" options={[{ valeur: 'plan', libelle: 'Plan' }]} />
          <BoutonOr>Poser</BoutonOr><BoutonOr plein>Suivant</BoutonOr><BoutonMarine>Confirmer</BoutonMarine>
          <Tuile>Toit plat</Tuile>
          <SectionEtape titre="Pose"><Indicateur libelle="Surface" valeur="42 m²" /></SectionEtape>
        </div>,
      )
      const px = (el, prop) => {
        const v = getComputedStyle(el)[prop]
        return v.endsWith('rem') ? parseFloat(v) * 16 : parseFloat(v)
      }
      const bouton = (nom) => screen.getByRole('button', { name: nom })
      expect(px(bouton('Plan'), 'fontSize')).toBe(13)
      expect(px(bouton('Poser'), 'fontSize')).toBe(14)
      expect(px(bouton('Suivant'), 'fontSize')).toBe(15)
      expect(px(bouton('Confirmer'), 'fontSize')).toBe(14)
      expect(px(bouton('Toit plat'), 'fontSize')).toBe(12)
      expect(px(screen.getByText('Surface'), 'fontSize')).toBe(12)
      expect(px(screen.getByText('42 m²'), 'fontSize')).toBe(20)
      expect(px(screen.getByRole('heading', { name: 'Pose' }), 'fontSize')).toBe(14)
      expect(px(bouton('Plan'), 'minWidth')).toBeGreaterThanOrEqual(44)
      for (const nom of ['Poser', 'Suivant', 'Confirmer']) expect(px(bouton(nom), 'height')).toBeGreaterThanOrEqual(44)
      expect(px(bouton('Toit plat'), 'minHeight')).toBeGreaterThanOrEqual(44)
    } finally {
      feuille.remove()
    }
  })
})

/* T4-U1-023 (rejeu R5B, 26/11) — cheminée et voisin posés PUIS enregistrés : l'Expert les voyait, l'étape Panneaux et les
   Résultats disaient encore « aucune ombre signalée » — le parcours n'était lu qu'à l'ouverture. Relu à chaque enregistrement. */
describe('useParcours — relu à chaque enregistrement (T4-U1-023)', () => {
  it('une nouvelle heure d’enregistrement relit « ce qui manque » : la ligne des ombres posées remplace l’ancienne', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { useParcours } = await import('./parcoursGuide')
    const ligne = (code) => ({ code, message: code, etape: 'resultats', gravite: 'a_regler', nombre: 1, cible: { onglet: '', champ: '' } })
    mocks.parcours.mockReset()
    mocks.parcours.mockResolvedValueOnce({ data: { etapes: [], manque: [ligne('acces_solaire_absent')] } })
    mocks.parcours.mockResolvedValueOnce({ data: { etapes: [], manque: [ligne('ombres_non_mesurees')] } })
    const { result, rerender } = renderHook(({ le }) => useParcours(ID, le), { initialProps: { le: null } })
    await waitFor(() => expect(result.current.manque.map((m) => m.code)).toEqual(['acces_solaire_absent']))
    rerender({ le: '2026-11-26T10:00:00Z' })
    await waitFor(() => expect(result.current.manque.map((m) => m.code)).toEqual(['ombres_non_mesurees']))
    expect(mocks.parcours).toHaveBeenCalledTimes(2)
    mocks.parcours.mockReset()
  })

  /* Revue de T4-U1-023 (26/11) — la relecture après un enregistrement nourrit `etapeActive` (coque : `cleEtape`, `onEtape`) :
     sans `?onglet=` ni étape mémorisée, un enregistrement qui marque le Toit « fait » faisait passer l'écran à Panneaux
     sans un clic. Le choix automatique est fait UNE fois (première réponse), puis tenu. */
  it('sans étape mémorisée : un enregistrement qui rend le Toit « fait » laisse l’étape active sur le Toit', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { useParcours, etapeActive } = await import('./parcoursGuide')
    window.localStorage.removeItem(`calepinage.etape.${ID}`)
    const etapes = (toit, panneaux) => ({ data: { etapes: [{ cle: 'toit', etat: toit }, { cle: 'panneaux', etat: panneaux }], manque: [] } })
    mocks.parcours.mockReset()
    mocks.parcours.mockResolvedValueOnce(etapes('en_cours', 'a_faire'))
    mocks.parcours.mockResolvedValueOnce(etapes('fait', 'en_cours'))
    const { result, rerender } = renderHook(({ le }) => useParcours(ID, le), { initialProps: { le: null } })
    const active = () => etapeActive(null, result.current.etats, result.current.memorisee)
    await waitFor(() => expect(result.current.etats.toit).toBe('en_cours'))
    expect(active()).toBe('toit')
    rerender({ le: '2026-11-26T11:00:00Z' }) // l'enregistrement : le Toit devient « fait »
    await waitFor(() => expect(result.current.etats.toit).toBe('fait'))
    expect(result.current.etats.panneaux).toBe('en_cours') // les états, eux, sont à jour (pastilles)
    expect(active()).toBe('toit')
    mocks.parcours.mockReset()
  })
})

/* ACAL1268 (D-ACAL-66 = outil_pose) — le VRAI rail : pour un lead de pompage, les onglets de résultats et d'électrique du réseau
   (expert ET guidé) ne s'ouvrent pas ; ils disent le renvoi au devis agricole. Un autre marché : le panneau d'avant. */
describe('ACAL1268 — le rail d’un lead de pompage', () => {
  const CTX = (marche) => ({ calepinage: { lead: 5 }, chiffrage: { marche }, cible: { devis_agricole: { id: 9, reference: 'DEV-AGR-9' } } })
  const rendreAvec = (contexte, recherche) => render(
    <MemoryRouter initialEntries={[`/calepinage/${ID}${recherche}`]}>
      <Routes><Route path="/calepinage/:id" element={<Rail contexte={contexte} />} /></Routes>
    </MemoryRouter>,
  )
  const zone = () => document.querySelector('[data-zone="pompage-outil-pose"]')

  it.each([
    ['?onglet=production&mode=expert'], ['?onglet=pertes&mode=expert'], ['?onglet=economie&mode=expert'],
    ['?onglet=raccordement&mode=expert'], ['?onglet=verdict-electrique'],
  ])('%s : carte de renvoi au lieu du panneau, lien vers CE devis', async (recherche) => {
    rendreAvec(CTX('agricole'), recherche)
    const panneau = await screen.findByTestId('cal-onglet-panneau', {}, { timeout: DELAI_PANNEAU })
    expect(zone()).not.toBeNull()
    expect(within(panneau).getByRole('link', { name: 'Ouvrir le devis agricole DEV-AGR-9' })).toHaveAttribute('href', '/ventes/devis/9')
  })

  it('avant le devis, la carte dit ce qui manque avec son action ; le calcul du pompage reste accessible', async () => {
    const sansDevis = { calepinage: { id: ID, lead: 5 }, chiffrage: { marche: 'agricole' }, cible: { devis_agricole: null } }
    const { unmount } = rendreAvec(sansDevis, '?onglet=verdict-electrique')
    await screen.findByTestId('cal-onglet-panneau', {}, { timeout: DELAI_PANNEAU })
    const lien = (nom) => within(zone()).getByRole('link', { name: nom })
    expect(lien('dessiner le champ')).toHaveAttribute('href', expect.stringContaining('onglet=terrain'))
    expect(lien('calculer le pompage')).toHaveAttribute('href', expect.stringContaining('onglet=pompage'))
    unmount()
    rendreAvec({ ...sansDevis, pompage_saisie: { hmt_saisie: 80 } }, '?onglet=verdict-electrique')
    await screen.findByTestId('cal-onglet-panneau', {}, { timeout: DELAI_PANNEAU })
    expect(within(zone()).queryByRole('link', { name: 'calculer le pompage' })).toBeNull()
    expect(lien('Ouvrir le calcul du pompage')).toHaveAttribute('href', expect.stringContaining('onglet=pompage'))
  })

  it('un autre marché : aucune carte de renvoi', async () => {
    rendreAvec(CTX('residentiel'), '?onglet=production&mode=expert')
    await panneauOuvert()
    expect(zone()).toBeNull()
  })

  /* Lot 8, relecture finale (D-ACAL-106) — un lecteur sans droit sur les devis reçoit `{id: null, reference: null}` :
     la carte dit qu'un devis agricole existe, sans lien ni référence, et jamais « Créer le devis agricole ». */
  it('devis agricole non nommé : ni lien, ni référence, ni « Créer »', async () => {
    rendreAvec({ ...CTX('agricole'), cible: { devis_agricole: { id: null, reference: null } } }, '?onglet=production&mode=expert')
    const panneau = await screen.findByTestId('cal-onglet-panneau', {}, { timeout: DELAI_PANNEAU })
    expect(zone()).not.toBeNull()
    expect(within(zone()).queryByRole('link')).toBeNull()
    expect(within(panneau).getByText('Un devis agricole du lead porte ce champ (accès réservé aux rôles du module Ventes).')).toBeInTheDocument()
    expect(within(panneau).queryByText(/Créer le devis agricole/)).toBeNull()
  })
})

/* ACAL1714 — en Expert l'onglet ouvert vit tout en bas d'un panneau très haut : l'ouvrir (par le rail OU par `?onglet=`,
   comme après « Créer les variantes et comparer ») amène son panneau dans la vue, sans défilement à la main. */
describe('ACAL1714 — ouvrir un onglet en Expert défile jusqu’à son panneau', () => {
  const amenes = []
  let original
  beforeEach(() => {
    amenes.length = 0
    original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function defiler(options) { amenes.push({ el: this, options }) }
  })
  afterEach(() => { Element.prototype.scrollIntoView = original })

  it('clic sur un onglet du rail : le panneau (cal-onglet-panneau) est amené en haut de la vue', async () => {
    const utilisateur = userEvent.setup()
    rendreRail('?onglet=production&mode=expert')
    await panneauOuvert()
    amenes.length = 0
    await utilisateur.click(screen.getByTestId('cal-onglet-pertes'))
    await waitFor(() => expect(screen.getByTestId('cal-onglet-panneau')).toBeInTheDocument())
    await waitFor(() => expect(amenes.some((a) => a.el === screen.getByTestId('cal-onglet-panneau'))).toBe(true))
    expect(amenes.find((a) => a.el === screen.getByTestId('cal-onglet-panneau')).options).toMatchObject({ block: 'start' })
  })

  // `scrollIntoView` fait défiler TOUS les conteneurs qui défilent, `overflow: hidden` compris : en Expert la coque
  // glissait et sa barre du haut sortait de l'écran. jsdom ne défile pas : la VRAIE feuille 50 doit l'interdire (`clip`).
  it('la coque n’est pas un conteneur qui défile : amener un panneau ne peut pas déplacer sa barre du haut', async () => {
    const feuille = document.createElement('style')
    const { readFile } = await import('node:fs/promises')
    feuille.textContent = await readFile(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
    const coque = document.createElement('div')
    coque.className = 'rp9-host cal-coque'
    document.head.appendChild(feuille)
    document.body.appendChild(coque)
    try {
      expect(getComputedStyle(coque).overflow).toBe('clip')
    } finally {
      feuille.remove()
      coque.remove()
    }
  })

  it('arrivée par `?onglet=` (navigation après « Créer les variantes ») : le panneau est amené dans la vue', async () => {
    rendreRail('?onglet=variantes&mode=expert')
    const panneau = await panneauOuvert()
    await waitFor(() => expect(amenes.some((a) => a.el === panneau)).toBe(true))
  })
})

/* PANNEAUX-EXPERT — choisir l'ÉTAPE Panneaux (`state.etapeChoisie`) n'est pas demander ses fiches : le panneau de
   l'étape s'ouvre en haut, sur les réglages de pose. Un lien de manque vers une fiche, lui, y défile. */
describe('PANNEAUX-EXPERT — l’étape Panneaux s’ouvre en haut en Expert', () => {
  let original
  let amenes
  beforeEach(() => {
    amenes = []
    original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function defiler() { amenes.push(this) }
  })
  afterEach(() => { Element.prototype.scrollIntoView = original })

  const arriver = (state) => render(
    <MemoryRouter initialEntries={[{ pathname: `/calepinage/${ID}`, search: '?onglet=fiches&mode=expert', state }]}>
      <div className="cal-panneau-etape-corps" data-testid="corps">
        <Routes><Route path="/calepinage/:id" element={<Rail />} /></Routes>
      </div>
    </MemoryRouter>,
  )

  it('étape choisie : aucun défilement vers les fiches, le corps du panneau revient en haut', async () => {
    const hauts = []
    const trace = vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function noter(v) { hauts.push([this.className, v]) })
    try {
      arriver({ etapeChoisie: true })
      const panneau = await panneauOuvert()
      expect(amenes).not.toContain(panneau)
      expect(hauts).toContainEqual(['cal-panneau-etape-corps', 0])
    } finally { trace.mockRestore() }
  })

  it('lien de manque vers une fiche (sans étape choisie) : le défilement a lieu', async () => {
    arriver(undefined)
    const panneau = await panneauOuvert()
    await waitFor(() => expect(amenes).toContain(panneau))
  })
})

/* ACAL1650 — le refus 409 de la simulation (réglages météo vides) nomme LE vrai blocage : la liste « Ce qui manque
   encore » met ses lignes en tête, les autres restent dessous (« Pour un résultat complet »), et la pastille de l'étape
   Résultats du rail dit le même compte que le refus. Entrée réelle : le bouton de simulation (POST 409). */
describe('ACAL1650 — le refus météo est nommé par la liste et par le rail', () => {
  const refusMeteo = {
    response: {
      status: 409,
      data: {
        'parametres.simulation.mode_meteo': ['Choisissez le mode météo.'],
        manquants: [
          { champ: 'parametres.simulation.mode_meteo', motif: 'Choisissez le mode météo.',
            cible: { onglet: 'reglages', champ: 'calx69-mode_meteo' } },
          { champ: 'parametres.simulation.fenetre_annees', motif: 'Choisissez la fenêtre d’années météo.',
            cible: { onglet: 'reglages', champ: 'calx69-fenetre_annees' } },
        ],
      },
    },
  }
  const ligneManque = (code, message, champ) => ({
    code, message, etape: 'resultats', gravite: 'a_regler', nombre: 1, cible: { onglet: 'reglages', champ },
  })
  const manque = [
    ligneManque('norme_absente', 'La norme n’est pas choisie.', 'norme'),
    ligneManque('ombrage', 'L’ombrage n’est pas mesuré.', 'ombrage'),
    ligneManque('dossier', 'La longueur de dossier manque.', 'dossier'),
    ligneManque('temperatures', 'Les températures manquent.', 'temperatures'),
  ]
  const etats = { toit: 'fait', panneaux: 'fait', electrique: 'fait', resultats: 'a_faire' }

  it('409 météo : « 2 à régler » sur le rail, les deux lignes du refus en tête, le reste sous « Pour un résultat complet »', async () => {
    mocks.hasPermission.mockImplementation(() => true)
    mocks.simuler.mockRejectedValue(refusMeteo)
    const utilisateur = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}`]}>
        <RailGuide vertical calepinageId={ID} etapeActive="resultats" etats={etats} manque={manque} onChoisir={() => {}} />
        <BoutonCalculer calepinageId={ID} data={null} manque={manque} />
      </MemoryRouter>,
    )
    // avant le refus : la liste lue (illisible ici) puis le parcours servi (4 lignes) fait le compte
    expect(await within(screen.getByTestId('cal-etape-resultats')).findByText('4 à régler')).toBeInTheDocument()
    await utilisateur.click(screen.getByTestId('calx48-lancer-bouton'))
    await waitFor(() => expect(within(screen.getByTestId('cal-etape-resultats')).getByText('2 à régler')).toBeInTheDocument())
    const liste = screen.getByTestId('calx48-manques')
    const lignes = within(liste).getAllByTestId('calx48-manque-ligne')
    expect(lignes.map((l) => l.textContent).slice(0, 2))
      .toEqual(['Choisissez le mode météo.', 'Choisissez la fenêtre d’années météo.'])
    expect(lignes).toHaveLength(6)
    expect(within(liste).getByText('Pour un résultat complet')).toBeInTheDocument()
    expect(lignes[0]).toHaveAttribute('href', '/calepinage/reglages#calx69-mode_meteo')
    // un nouveau lancement efface le refus : le rail redit le compte du parcours
    mocks.simuler.mockReturnValue(new Promise(() => {}))
    await utilisateur.click(screen.getByTestId('calx48-lancer-bouton'))
    await waitFor(() => expect(within(screen.getByTestId('cal-etape-resultats')).getByText('4 à régler')).toBeInTheDocument())
  })

  it('Lot 11 — une étape « fait » qui garde des points à régler n’est jamais dite « fait » (un seul état)', async () => {
    const manqueElec = [{ ...ligneManque('ratio_dc_ac', 'Ratio.', 'ratio_dc_ac'), etape: 'electrique' }]
    // La lecture de la liste est illisible ici (le rail retombe sur le parcours) : on ne dépend pas d'un test voisin.
    mocks.pretAEnvoyer.mockImplementationOnce(() => Promise.reject(new Error('réseau')))
    render(
      <MemoryRouter initialEntries={[`/calepinage/${ID}`]}>
        {/* id propre à ce test : la lecture « Prêt à envoyer ? » est un registre du module, partagé entre les tests du fichier */}
        <RailGuide vertical calepinageId="lot11-etat-unique" etapeActive="electrique" etats={etats} manque={manqueElec} onChoisir={() => {}} />
      </MemoryRouter>,
    )
    const bouton = screen.getByTestId('cal-etape-electrique')
    // Lot 22 (R81) — la liste n'est pas encore lue : ni « fait » ni « à régler » ; puis (lecture impossible ici) le parcours servi.
    expect(bouton).toHaveAttribute('data-etat', '')
    expect(await within(bouton).findByText('1 à régler')).toBeInTheDocument()
    expect(bouton).toHaveAttribute('data-etat', 'en_cours')
  })
})

/* Lot 65 (images) — « Ce qui manque encore » (panneau Production) sur un calepinage sans matériel, tel que la pile locale
   le sert (20/12) : « module PV non désigné » deux fois, « onduleur non désigné » trois fois sous trois formes (la phrase du
   contrôle « Matériel électrique désigné » qui les joint par « ; », trois avertissements `divers`), en minuscule. Une ligne
   par geste, la cible du point le plus grave, une majuscule ; les autres lignes restent. Mutant : clé au seul texte, ou
   phrase jointe non coupée ⇒ échec. (Ici et non dans PanneauProduction.test.jsx : fichier mur de plus de 2 000 lignes.) */
describe('lot 65 — « Ce qui manque encore » : une ligne par geste, avec une majuscule', () => {
  it('« désigner le module » et « désigner l’onduleur » une fois chacun, vers Matériel électrique', () => {
    mocks.hasPermission.mockImplementation(() => true)
    const geste = 'désignez-le dans l\'onglet Matériel électrique'
    const elec = { etape: 'electrique', gravite: 'a_regler', nombre: 1, cible: { onglet: 'materiel-electrique', champ: '' } }
    const divers = { etape: 'resultats', gravite: 'info', nombre: 1, code: 'divers', cible: { onglet: 'production', champ: '' } }
    const manque = [
      { ...elec, code: 'norme_absente', nombre: 2, cible: { onglet: 'reglages', champ: 'norme' }, message: 'Aucune norme n’est choisie.' },
      { ...elec, code: 'materiel_designe', message: `module PV non désigné — ${geste} ; onduleur non désigné — ${geste}` },
      { ...elec, code: 'chutes_tension', cible: { onglet: 'cheminement-cables', champ: '' }, message: 'aucun cheminement n’est tracé.' },
      { ...divers, message: `onduleur : aucun onduleur désigné — ${geste}` },
      { ...divers, message: `module PV non désigné — ${geste}` },
      { ...divers, message: `onduleur non désigné — ${geste}` },
      { ...divers, code: 'coefficients_non_sources', cible: { onglet: 'reglages', champ: '' }, message: 'températures supposées' },
    ]
    render(<MemoryRouter><BoutonCalculer calepinageId={1} data={null} manque={manque} /></MemoryRouter>)
    const lignes = screen.getAllByTestId('calx48-manque-ligne')
    const textes = lignes.map((l) => l.textContent)
    expect(textes).toEqual(['Aucune norme n’est choisie.', `Module PV non désigné — ${geste}`, `Onduleur non désigné — ${geste}`,
      'Aucun cheminement n’est tracé.', 'Températures supposées'])
    expect(lignes.slice(1, 3).map((l) => l.getAttribute('href'))).toEqual(Array(2).fill('/calepinage/1?onglet=materiel-electrique'))
    expect(screen.getByText('× 2')).toBeInTheDocument()
  })
})

/* ACAL1727 (D-ACAL-179) — les cadres pleins Résultats et Documents n'ont AUCUNE tête visible : « Étape N sur 5 » et le
   titre ne sont lus que par les lecteurs d'écran. Par la VRAIE coque. */
describe('ACAL1727 — la position de l’étape est annoncée aux lecteurs d’écran, sans tête visible', () => {
  it.each([
    ['production', 'Étape 4 sur 5', 'Les résultats'],
    ['documents', 'Étape 5 sur 5', 'Les documents'],
  ])('ACAL1727 — ?onglet=%s annonce « %s — %s » dans un bloc sr-only', async (onglet, position, titre) => {
    mocks.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    render(
      <MemoryRouter initialEntries={[`/calepinage/1?onglet=${onglet}`]}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} />
        )} /></Routes>
      </MemoryRouter>,
    )
    const tete = await screen.findByTestId('cal-plein-etape-tete', {}, { timeout: DELAI_PANNEAU })
    expect(tete).toHaveClass('sr-only')
    expect(within(tete).getByText(position)).toBeInTheDocument()
    expect(within(tete).getByRole('heading', { level: 2, name: titre })).toBeInTheDocument()
  })
})

/* ACAL1803 — les cinq traits du panneau d'étape lisent l'état du PARCOURS servi, par la VRAIE coque (le câblage
   `etats={parcours.etats}`), aux étapes à panneau. */
describe('ACAL1803 — les traits de progression de la coque lisent le parcours servi', () => {
  it('ACAL1803 — étape Panneaux, Toit « fait » au parcours : traits fait / actif / à venir ×3', async () => {
    try { window.localStorage.clear() } catch { /* ignoré */ }
    mocks.parcours.mockResolvedValue({ data: { etapes: [{ cle: 'toit', etat: 'fait' }, { cle: 'panneaux', etat: 'en_cours' }], manque: [] } })
    render(
      <MemoryRouter initialEntries={['/calepinage/1?onglet=fiches']}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} />
        )} /></Routes>
      </MemoryRouter>,
    )
    const traits = await screen.findByTestId('cal-progression-etapes', {}, { timeout: DELAI_PANNEAU })
    await waitFor(() => expect([...traits.children].map((t) => t.getAttribute('data-etat')))
      .toEqual(['fait', 'actif', 'a-venir', 'a-venir', 'a-venir']))
  }, 60_000)
})

/* N7 — « Versions de la pose » ouvre `?onglet=versions`, rangé sous Documents : la barre des étapes garde l'étape d'où
   l'on vient (ou n'en allume aucune à l'arrivée par le lien), jamais « Documents » d'elle-même. */
describe('N7 — le panneau des versions n’allume pas l’étape Documents', () => {
  function OuvrirVersions() {
    const [, setParametres] = useSearchParams()
    return <button type="button" onClick={() => setParametres({ onglet: 'versions' }, { state: { etapeChoisie: true } })}>versions</button>
  }
  const monter = (adresse) => render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes><Route path="/calepinage/:id" element={(
        <><CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} /><OuvrirVersions /></>
      )} /></Routes>
    </MemoryRouter>,
  )
  const allumees = () => ETAPES.map((e) => e.cle)
    .filter((cle) => screen.getByTestId(`cal-etape-${cle}`).getAttribute('aria-current') === 'step')
  beforeEach(() => {
    try { window.localStorage.clear() } catch { /* ignoré */ }
    mocks.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
  })

  it('N7 — depuis les Résultats, l’étape Résultats reste allumée', async () => {
    monter('/calepinage/1?onglet=production')
    await waitFor(() => expect(allumees()).toEqual(['resultats']), { timeout: DELAI_PANNEAU })
    fireEvent.click(screen.getByRole('button', { name: 'versions' }))
    await act(async () => {})
    expect(allumees()).toEqual(['resultats'])
  }, 60_000)

  it('N7 — à l’arrivée par le lien, aucune étape allumée', async () => {
    monter('/calepinage/1?onglet=versions')
    await screen.findByTestId('cal-etape-documents')
    await act(async () => {})
    expect(allumees()).toEqual([])
  }, 60_000)

  it('N24 — la page rechargée après « Confirmer » garde allumée l’étape d’origine, une seule fois', async () => {
    mocks.versions.mockResolvedValue({ data: [{ id: 3, libelle: 'Version 3' }, { id: 2, libelle: 'Version 2' }] })
    const recharger = vi.fn()
    const premier = render(
      <MemoryRouter initialEntries={['/calepinage/1?onglet=production']}>
        <Routes><Route path="/calepinage/:id" element={(
          <><CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} ecranProps={{ onRecharger: recharger }} /><OuvrirVersions /></>
        )} /></Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(allumees()).toEqual(['resultats']), { timeout: DELAI_PANNEAU })
    fireEvent.click(screen.getByRole('button', { name: 'versions' }))
    fireEvent.click(await screen.findByTestId('cal-versions-restaurer-2', {}, { timeout: DELAI_PANNEAU }))
    fireEvent.click(screen.getByTestId('cal-versions-confirmer-2'))
    await waitFor(() => expect(recharger).toHaveBeenCalled())
    premier.unmount() // la page est rechargée
    const second = monter('/calepinage/1?onglet=versions')
    await screen.findByTestId('cal-etape-documents')
    await act(async () => {})
    expect(allumees()).toEqual(['resultats'])
    second.unmount()
    monter('/calepinage/1?onglet=versions') // une arrivée suivante par le lien
    await screen.findByTestId('cal-etape-documents')
    await act(async () => {})
    expect(allumees()).toEqual([])
    mocks.versions.mockImplementation(() => Promise.resolve({ data: [] }))
  }, 60_000)
})

/* ACAL1300 — l'étape guidée Électrique, par la VRAIE coque : « Étape 3 sur 5 », « Le raccordement » et le bouton de pied
   « Voir les résultats → » qui ouvre l'étape suivante. */
describe('ACAL1300 — l’étape Électrique : « Étape 3 sur 5 · Le raccordement » et le pied « Voir les résultats → »', () => {
  it('ACAL1300 — ?onglet=verdict-electrique montre la position, le titre et le bouton ; un clic ouvre les résultats', async () => {
    try { window.localStorage.clear() } catch { /* ignoré */ }
    mocks.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    render(
      <MemoryRouter initialEntries={[`/calepinage/1?onglet=verdict-electrique`]}>
        <Routes><Route path="/calepinage/:id" element={(
          <><CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} /><TemoinUrl /></>
        )} /></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Étape 3 sur 5', {}, { timeout: DELAI_PANNEAU })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Le raccordement' })).toBeInTheDocument()
    const pied = await screen.findByTestId('cal-action-etape-suivante', {}, { timeout: DELAI_PANNEAU })
    expect(pied).toHaveTextContent('Voir les résultats')
    fireEvent.click(pied)
    await waitFor(() => expect(screen.getByTestId('temoin-url').textContent).toMatch(/onglet=(production|pertes|postes-pertes|series)/))
    await waitFor(() => expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'resultats'))
  }, 60_000)
})

/* Lot 64 — `?mode=expert` imposait l'expert pour toujours : « Guidé » ne faisait rien. Par la VRAIE coque. */
describe('Lot 64 — « Guidé » fonctionne quand l’adresse porte ?mode=expert', () => {
  it('le clic sur « Guidé » passe en Guidé, retire mode= de l’adresse et garde onglet=', async () => {
    try { window.localStorage.clear() } catch { /* ignoré */ }
    mocks.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    render(
      <MemoryRouter initialEntries={['/calepinage/1?onglet=verdict-electrique&mode=expert']}>
        <Routes><Route path="/calepinage/:id" element={(
          <><CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} /><TemoinUrl /></>
        )} /></Routes>
      </MemoryRouter>,
    )
    const guide = await screen.findByRole('button', { name: 'Guidé' }, { timeout: DELAI_PANNEAU })
    expect(screen.getByRole('button', { name: 'Expert' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(guide)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guidé' })).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByRole('button', { name: 'Expert' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('temoin-url').textContent).toBe('?onglet=verdict-electrique')
  }, 60_000)
})

/* ACAL1253 — la duplication se confirme depuis « Avancé » : la liste « Lead de la copie » est un popover Radix (rôle
   `dialog`, posé hors de la feuille). L'ouvrir ne referme pas la feuille ; un vrai dialogue ouvert depuis elle, si. */
describe('ACAL1253 — « Avancé » reste ouvert quand une liste s’ouvre depuis lui', () => {
  const rendre = async (popover) => {
    mocks.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    render(
      <MemoryRouter initialEntries={['/calepinage/1']}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
            renderAtelierPanneaux={() => (
              <button type="button" onClick={() => {
                const hote = document.createElement('div')
                if (popover) hote.setAttribute('data-radix-popper-content-wrapper', '')
                hote.setAttribute('data-testid', 'temoin-ouvert')
                hote.innerHTML = '<div role="dialog"></div>'
                document.body.appendChild(hote)
              }}>Lead de la copie</button>
            )} />
        )} /></Routes>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByTestId('cal-rail-avance', {}, { timeout: DELAI_PANNEAU }))
    const feuille = screen.getByRole('dialog', { name: 'Avancé' })
    fireEvent.click(within(feuille).getByRole('button', { name: 'Lead de la copie' }))
    // La feuille relit les dialogues 50, 400 puis 1 500 ms après le clic.
    await act(() => new Promise((suite) => setTimeout(suite, 600)))
  }
  afterEach(() => { document.querySelectorAll('[data-testid="temoin-ouvert"]').forEach((n) => n.remove()) })

  it('ACAL1253 — la liste déroulante (popover) laisse la feuille ouverte', async () => {
    await rendre(true)
    expect(screen.getByRole('dialog', { name: 'Avancé' })).toBeVisible()
  }, 60_000)

  it('ACAL1253 — un vrai dialogue ouvert depuis la feuille la referme toujours', async () => {
    await rendre(false)
    expect(screen.queryByRole('dialog', { name: 'Avancé' })).toBeNull()
  }, 60_000)
})

/* ACAL1801 — Documents (comme Résultats) est un cadre PLEIN : la coque ne porte pas `data-cadre='carte'`, donc le bandeau et
   le rail restent opaques sur le papier (la règle de feuille est gardée par themeAtelier.test.mjs). Par la VRAIE coque. */
describe('ACAL1801 — Résultats et Documents sont en cadre plein (papier, pièces opaques)', () => {
  it.each(['production', 'documents'])('ACAL1801 — ?onglet=%s : la coque est en cadre plein, jamais en cadre carte', async (onglet) => {
    mocks.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    render(
      <MemoryRouter initialEntries={[`/calepinage/1?onglet=${onglet}`]}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} />
        )} /></Routes>
      </MemoryRouter>,
    )
    await screen.findByTestId('cal-plein-etape-tete', {}, { timeout: DELAI_PANNEAU })
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-cadre', 'plein')
  })
})

/* ACAL1931 — l'en-tête de l'étape Documents, par la VRAIE coque : l'heure vient de `versions.derniere_le` relu à chaque
   enregistrement (`enregistreLe` change), jamais de l'heure lue au premier rendu. */
describe('ACAL1931 — « version enregistrée à … » suit l’enregistrement, relayé par la coque', () => {
  it('ACAL1931 — un nouvel enregistrement relit la dernière version : l’en-tête passe de 11:18 à 12:40', async () => {
    mocks.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    mocks.get.mockResolvedValue({ data: { versions: { derniere_le: '2026-11-23T11:18:00Z' } } })
    const arbre = (enregistreLe) => (
      <MemoryRouter initialEntries={['/calepinage/1?onglet=documents']}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" enregistreLe={enregistreLe} retour={{ to: '/calepinage', libelle: 'Calepinages' }} />
        )} /></Routes>
      </MemoryRouter>
    )
    const { rerender } = render(arbre('2026-11-23T11:19:30Z'))
    const liste = await screen.findByTestId('cal-docs-liste', {}, { timeout: DELAI_PANNEAU })
    await waitFor(() => expect(liste).toHaveTextContent(/version enregistrée à 11:18\./))
    mocks.get.mockResolvedValue({ data: { versions: { derniere_le: '2026-11-23T12:40:00Z' } } })
    rerender(arbre('2026-11-23T12:41:30Z'))
    await waitFor(() => expect(screen.getByTestId('cal-docs-liste')).toHaveTextContent(/version enregistrée à 12:40\./))
    expect(screen.getByTestId('cal-docs-liste')).not.toHaveTextContent('11:18')
  }, 60_000)
})

/* N22 — après « Enregistrer », la lecture tenue par la coque est celle d'AVANT : tant que la relecture n'est pas là, le
   bandeau ne dit pas « Simulation à jour » avec l'heure de l'ancien calcul. */
describe('N22 — l’enregistrement périme la lecture tenue par la coque', () => {
  it('N22 — « enregistré le » change, relecture encore en vol : plus de « Simulation à jour » du calcul d’avant', async () => {
    mocks.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    const lu = exempleContrat('calepinage', 'calepinage_resultat', 'exemple') // simulation_perimee : false au contrat
    mocks.resultat.mockResolvedValue({ data: lu })
    const arbre = (enregistreLe) => (
      <MemoryRouter initialEntries={['/calepinage/1?onglet=production']}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" enregistreLe={enregistreLe} retour={{ to: '/calepinage', libelle: 'Calepinages' }}
            enregistrement={{ libelle: 'Enregistrer le calepinage', enregistreLe }} />
        )} /></Routes>
      </MemoryRouter>
    )
    const { rerender } = render(arbre('2026-11-26T12:00:00Z'))
    const etat = () => screen.getByTestId('cal-etat-enregistrement')
    await waitFor(() => expect(etat()).toHaveTextContent('Simulation à jour'), { timeout: DELAI_PANNEAU })
    mocks.resultat.mockReturnValue(new Promise(() => {}))
    rerender(arbre('2026-11-26T12:41:30Z'))
    expect(etat()).not.toHaveTextContent('Simulation à jour')
    mocks.resultat.mockImplementation(() => Promise.resolve({ data: {} }))
  }, 60_000)
})

/* Lot 73 (E), preuve rendue au lot 69 — chaînes non calculables : la carte DXF de l'étape Documents, par la VRAIE coque,
   dit la cause SERVIE (`exemple_chaines_non_calculables` du contrat `calepinage_sorties.json`), porte la pastille « manque »,
   ne propose pas « Affecter les chaînes » et son geste mène à l'onglet servi (`?onglet=materiel-electrique`). */
describe('Lot 73 (E) — Documents : la carte DXF dit pourquoi le plan ne porte pas les chaînes', () => {
  it('chaînes non calculables : cause servie, pastille « manque », geste vers le matériel électrique', async () => {
    mocks.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    mocks.sorties.mockResolvedValue(reponseContrat('calepinage', 'calepinage_sorties', 'exemple_chaines_non_calculables'))
    const motif = exempleContrat('calepinage', 'calepinage_sorties', 'exemple_chaines_non_calculables').dxf_sans_chaines_motif
    render(
      <MemoryRouter initialEntries={['/calepinage/1?onglet=documents']}>
        <Routes><Route path="/calepinage/:id" element={(
          <><CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} /><TemoinUrl /></>
        )} /></Routes>
      </MemoryRouter>,
    )
    const avis = await screen.findByTestId('cal-docs-avis-dxf', {}, { timeout: DELAI_PANNEAU })
    expect(avis).toHaveTextContent(`Le plan ne porte pas les chaînes : ${motif.cause}`)
    expect(screen.getByTestId('cal-docs-pastille-dxf')).toHaveAttribute('data-ton', 'manque')
    expect(screen.queryByRole('button', { name: 'Affecter les chaînes' })).toBeNull()
    const geste = screen.getByTestId('cal-docs-regler-chaines')
    expect(geste).toHaveTextContent(motif.geste)
    fireEvent.click(geste)
    await waitFor(() => expect(screen.getByTestId('temoin-url').textContent).toBe(`?onglet=${motif.cible.onglet}`))
  }, 60_000)
})

/* ACAL2143 (lot 51) — au téléphone (< 640 px), l'alerte du Toit vit dans le tiroir FERMÉ et le rail n'a que ses pictogrammes :
   la poignée du tiroir porte le total « N à régler » du rail, lu par le lecteur d'écran, absent à 0. Par la VRAIE coque. */
describe('ACAL2143 — téléphone : le « N à régler » sur la poignée du tiroir fermé', () => {
  it.each([
    ['un point au Toit', 'acal2143-un', [{ code: 'obstacle_hors_toit', message: 'L’obstacle est hors du toit.', etape: 'toit', gravite: 'a_regler', nombre: 1 }], '1 à régler'],
    ['rien à régler', 'acal2143-zero', [], null],
  ])('ACAL2143 — %s : poignée du tiroir fermé', async (_cas, id, manque, attendu) => {
    const avant = window.matchMedia
    mockMatchMedia(true)
    mocks.pretAEnvoyer.mockImplementation(() => Promise.reject(new Error('réseau'))) // liste illisible : le rail lit le parcours
    mocks.parcours.mockResolvedValue({ data: { etapes: [{ cle: 'toit', etat: 'en_cours' }], manque } })
    try {
      render(
        <MemoryRouter initialEntries={[`/calepinage/${id}`]}>
          <Routes><Route path="/calepinage/:id" element={<CoqueAtelier calepinageId={id} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} />} /></Routes>
        </MemoryRouter>,
      )
      const poignee = screen.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
      expect(poignee).toHaveAttribute('aria-expanded', 'false')
      await waitFor(() => expect(screen.getByTestId('cal-rail-etapes')).not.toHaveAttribute('aria-busy'))
      if (attendu) {
        await waitFor(() => expect(poignee).toHaveAccessibleDescription(attendu))
        expect(within(poignee).getByText(attendu)).toBeVisible()
      } else {
        expect(poignee).not.toHaveAttribute('aria-describedby')
        expect(poignee).not.toHaveTextContent(/à régler/)
      }
    } finally {
      window.matchMedia = avant
      mocks.pretAEnvoyer.mockImplementation(() => Promise.resolve({ data: {} }))
    }
  }, 60_000)

  // ACAL2138 — à l'étape Panneaux, la carte résumé est repliée au téléphone : ses trois valeurs se lisent sur la poignée FERMÉE.
  it('ACAL2138 — Panneaux : les trois valeurs de la carte résumé sur la poignée du tiroir fermé, nommées', async () => {
    const avant = window.matchMedia
    mockMatchMedia(true)
    mocks.parcours.mockResolvedValue({ data: { etapes: [{ cle: 'panneaux', etat: 'en_cours' }], manque: [] } })
    const reco = document.createElement('div')
    reco.innerHTML = '<p id="rp9-reco-panels">12 × 580 W</p><p id="rp9-reco-kwc">6,96 kWc</p><p id="rp9-reco-prod">11 480 kWh/an</p>'
    document.body.appendChild(reco)
    try {
      render(
        <MemoryRouter initialEntries={['/calepinage/acal2138?onglet=fiches']}>
          <Routes><Route path="/calepinage/:id" element={<CoqueAtelier calepinageId="acal2138" titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} />} /></Routes>
        </MemoryRouter>,
      )
      const poignee = screen.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
      expect(poignee).toHaveAttribute('aria-expanded', 'false')
      await waitFor(() => expect(within(poignee).getByText('12 panneaux · 6,96 kWc · 11 480 kWh / an · estimation')).toBeVisible(), { timeout: DELAI_PANNEAU })
      expect(poignee).toHaveAccessibleDescription('Panneaux : 12 ; Puissance : 6,96 kWc ; Production · estimation : 11 480 kWh / an · hors ombres proches')
    } finally {
      reco.remove()
      window.matchMedia = avant
    }
  }, 60_000)

  // ACAL2029 — en Guidé, la carte « Recommandation » du constructeur est rangée sous « Avancé » : sa ligne « valeurs du dernier
  // calcul, hors ligne » (optimizer.ts::etiquetteEconomie) se lit à côté des chiffres de la carte résumé et sur la poignée ;
  // ACAL2029 point 2 — « valeurs du dernier calcul, recalcul en cours » aussi (réseau revenu, bloc relu pas encore à la taille de la pose).
  it.each([['hors ligne'], ['recalcul en cours'], ['relecture impossible']])('ACAL2029 — Guidé, pose changée : « valeurs du dernier calcul, %s » à côté des chiffres ; recalcul revenu : absente', async (court) => {
    const phrase = `valeurs du dernier calcul, ${court}`
    const avant = window.matchMedia
    mockMatchMedia(true)
    mocks.parcours.mockResolvedValue({ data: { etapes: [{ cle: 'panneaux', etat: 'en_cours' }], manque: [] } })
    const reco = document.createElement('div')
    reco.innerHTML = '<p id="rp9-reco-panels">12 × 580 W</p><p id="rp9-reco-kwc">6,96 kWc</p><p id="rp9-reco-prod">11 480 kWh/an</p>'
      + '<dl><dd id="rp9-reco-savings">9 800 MAD</dd><p data-economie-etat>au dernier enregistrement</p></dl>'
    document.body.appendChild(reco)
    const ligne = reco.querySelector('[data-economie-etat]')
    try {
      render(
        <MemoryRouter initialEntries={['/calepinage/acal2029?onglet=fiches']}>
          <Routes><Route path="/calepinage/:id" element={<CoqueAtelier calepinageId="acal2029" titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} />} /></Routes>
        </MemoryRouter>,
      )
      const poignee = screen.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
      await waitFor(() => expect(within(poignee).getByText('12 panneaux · 6,96 kWc · 11 480 kWh / an · estimation')).toBeVisible(), { timeout: DELAI_PANNEAU })
      // La pose change, le recalcul ne répond pas : le constructeur garde ses derniers chiffres et le dit.
      reco.querySelector('#rp9-reco-panels').textContent = '14 × 580 W'
      reco.querySelector('#rp9-reco-kwc').textContent = '8,12 kWc'
      ligne.textContent = phrase
      const carte = screen.getByTestId('cal-sur-carte-resume')
      expect(await within(carte).findByText(phrase, {}, { timeout: DELAI_PANNEAU })).toBeInTheDocument()
      // La carte se rend d'abord ; la poignée la suit d'un rendu (publication en effet, `usePublierResume`) : on l'attend.
      await waitFor(() => expect(within(poignee).getByText(`14 panneaux · 8,12 kWc · 11 480 kWh / an · estimation · ${court}`)).toBeVisible(), { timeout: DELAI_PANNEAU })
      expect(poignee).toHaveAccessibleDescription(new RegExp(`Calcul : ${phrase}$`))
      // Le recalcul revient : la ligne du constructeur ne dit plus « hors ligne », la phrase s'en va partout.
      ligne.textContent = 'au dernier enregistrement'
      await waitFor(() => expect(within(poignee).getByText('14 panneaux · 8,12 kWc · 11 480 kWh / an · estimation')).toBeVisible(), { timeout: DELAI_PANNEAU })
      expect(within(screen.getByTestId('cal-sur-carte-resume')).queryByText(phrase)).toBeNull()
      expect(poignee).not.toHaveTextContent(court)
    } finally {
      reco.remove()
      window.matchMedia = avant
    }
  }, 60_000)
})

// ACAL2155 — la pastille de péremption de la carte de Documents (composant voisin du rail).
describe('ColonneDocuments — péremption de la simulation (ACAL2155)', () => {
  // la note et le rapport disent leur péremption ; schéma et DXF « Provisoire » par `sorties/` ; le plan reste prêt.
  it('la pastille de la carte dit la simulation en cours, à relancer (avec son lien) ou la conception en recalcul', () => {
    const jeu = (simulation) => render(<MemoryRouter><ColonneDocuments calepinageId={7} cartes={[{ cle: 'note_calcul', titre: 'N', description: 'd', disponible: false, motif: 'périmée', entree: { format: 'pdf' }, simulation }]} enCoursDe={() => false} erreursDe={() => null} onTelecharger={() => {}} onApercu={() => {}} /></MemoryRouter>)
    jeu('en_cours'); expect(screen.getByTestId('cal-docs-pastille-note_calcul')).toHaveTextContent('Simulation en cours'); expect(screen.queryByTestId('cal-docs-relancer-note_calcul')).toBeNull(); cleanup()
    jeu('a_relancer'); expect(screen.getByTestId('cal-docs-relancer-note_calcul')).toHaveAttribute('href', expect.stringContaining('/7')); cleanup()
    jeu('conception_en_recalcul'); expect(screen.getByTestId('cal-docs-pastille-note_calcul')).toHaveTextContent('Conception en recalcul'); expect(screen.queryByTestId('cal-docs-relancer-note_calcul')).toBeNull()
  })

  it('une note que le serveur sert « sans objet » (pompage) ne se dit pas « Pas encore prête »', () => {
    const carte = { cle: 'note_calcul', titre: 'N', description: 'd', disponible: false, motif: 'Un pompage n\'a pas de simulation de production.', entree: { format: 'pdf', sans_objet: true } }
    render(<MemoryRouter><ColonneDocuments calepinageId={7} cartes={[carte]} enCoursDe={() => false} erreursDe={() => null} onTelecharger={() => {}} onApercu={() => {}} /></MemoryRouter>)
    expect(screen.getByTestId('cal-docs-pastille-note_calcul')).toHaveTextContent('Sans objet pour un pompage')
    expect(screen.queryByTestId('cal-docs-regler-chaines')).toBeNull()
  })
})

/* ACAL437 (D-ACAL-197) — Production et Pertes : le panneau du rail ne dépasse jamais la hauteur réservée ; le contenu plus
   haut défile DEDANS. Chargement et contenu chargé occupent donc la même boîte : la page ne saute pas (relevé : 720 → 2 671 px). */
describe('ACAL437 — un contenu plus haut que la réserve défile dans le rail', () => {
  it.each([
    ['production', HAUTEUR_RESERVEE, 'auto'], ['pertes', HAUTEUR_RESERVEE, 'auto'],
    ['pente', '', ''], ['schema', '', ''], ['dossiers', '', ''],
  ])('onglet %s : plafond « %s » pendant le chargement comme une fois chargé', async (cle, plafond, defile) => {
    const entree = ongletParCle(cle)
    const original = entree.composant
    let arrivee
    entree.composant = lazy(() => new Promise((ok) => { arrivee = ok }))
    try {
      rendreRail(`?mode=expert&onglet=${cle}`)
      const panneau = await screen.findByTestId('cal-onglet-panneau')
      expect([panneau.style.maxHeight, panneau.style.overflowY]).toEqual([plafond, defile])
      arrivee({ default: () => <p data-testid="acal437-haut" style={{ height: '2671px' }}>Contenu haut</p> })
      await within(panneau).findByTestId('acal437-haut')
      expect([panneau.style.maxHeight, panneau.style.overflowY]).toEqual([plafond, defile])
    } finally {
      entree.composant = original
    }
  })
})
