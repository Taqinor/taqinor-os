/* Nouveau fichier car : BandeauxCoque.jsx n'avait aucun module de test voisin (ACAL1980).
   Le script du constructeur ne tourne pas sous vitest : le noeud qu'il écrit (`#rp9-pan-module-erreur`, marqué
   `data-ton="a-regler"` par zones.ts::direRefusModule) est posé à la main, comme il l'écrit ; la bande est jugée sur
   ce qu'elle LIT et CLIQUE. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { render, screen, cleanup, act, fireEvent, within, waitFor } from '@testing-library/react'
import { BandeauAlertes, StatutCarte } from './BandeauxCoque'
import { SCENE_COURTE_RETOUR_PX, margesCouvertes, RESERVE_PASTILLE_CHAINE_PX,
  ZONE_TOIT_MIN_PX, cadrerDansZoneLibre } from './cadrageZoneLibre'
import { apiCamera } from '@roofpro/cadrageToit'
import EtapePanneaux, { CarteSoleil } from './etapes/EtapePanneaux'
import { ContexteCoque } from './contexteCoque'
import PanneauEtape from './PanneauEtape'
import { publierLecturePret } from '../../commun/lecturePretAEnvoyer'
import { readFileSync } from 'node:fs'
import BarreEnregistrement from '../BarreEnregistrement'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import calepinageApi from '../../../../api/calepinageApi'
import { Combobox } from '../../../../ui/Combobox'
import BandeauDevisLie from './BandeauDevisLie'
import { exempleContrat } from '../../../../test/fixtures/contractSamples'
import BarreProjet from './BarreProjet'
import BoutonDevis, { ApercuResync } from '../../BoutonDevis'
import CoqueAtelier from './CoqueAtelier'
import AtelierCoque from './AtelierCoque'
import BandeauBrouillon from '../BandeauBrouillon'
import BandeauxAtelier from '../BandeauxAtelier'
import { partSelonLaSimulation } from './etapes/panneaux/sources'
import { Indicateur } from './primitives'

const FEUILLE_BANDE = () => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
const relances = []
const MOTIF = 'Zone 1 : le module « Module 715 W » ne figure plus dans le catalogue de la société — rechargez le catalogue, ou choisissez un module de la liste.'

function monter(etape = 'electrique', id = null) {
  const surEtape = vi.fn()
  const r = render(
    <div className="cal-coque" data-etape={etape}>
      <BandeauAlertes calepinageId={id} />
      <button type="button" data-testid="cal-reessayer-lecture" onClick={() => relances.push(1)} hidden />
      <button type="button" data-testid="cal-etape-panneaux" onClick={surEtape}>Panneaux</button>
      <p id="rp9-pan-module-erreur" role="alert" hidden />
    </div>)
  const noeud = r.container.querySelector('#rp9-pan-module-erreur')
  const ecrire = (motif, ton = 'a-regler', code = 'module-absent') => act(async () => {
    noeud.textContent = motif
    noeud.hidden = !motif
    if (motif && ton) { noeud.dataset.ton = ton; noeud.dataset.code = code } else { delete noeud.dataset.ton; delete noeud.dataset.code }
    await Promise.resolve()
  })
  return { ...r, ecrire, surEtape }
}

afterEach(cleanup)
describe('BandeauAlertes — « module absent du catalogue » au ton « À régler » (ACAL1980)', () => {
  it('étape Électrique : le motif posé par le script s’affiche dans la bande, avec « À régler » et le lien de réparation', async () => {
    const t = monter('electrique')
    expect(screen.queryByTestId('cal-a-regler-module')).toBeNull()
    await t.ecrire(MOTIF)
    const ligne = screen.getByTestId('cal-a-regler-module')
    // Rejeu R5b : la lecture servie ne liste pas le point, le bandeau était pourtant caché (display:none, ton « info »).
    expect(ligne.getAttribute('role')).toBe('alert') // la CSS repliée ne garde visible que `role=alert` (bande 50-coque-atelier)
    expect(ligne.getAttribute('data-ton')).toBe('a-regler')
    expect(ligne.textContent).toContain('À régler')
    expect(ligne.textContent).toContain(MOTIF)
    fireEvent.click(screen.getByRole('button', { name: /choisir un module/i }))
    expect(t.surEtape).toHaveBeenCalledTimes(1) // mène à l'étape Panneaux, où se choisit le module
  })

  it('le motif disparaît quand le script le retire (le module est revenu au catalogue)', async () => {
    const t = monter('electrique')
    await t.ecrire(MOTIF)
    expect(screen.getByTestId('cal-a-regler-module')).toBeTruthy()
    await t.ecrire('')
    expect(screen.queryByTestId('cal-a-regler-module')).toBeNull()
  })

  it('un refus sans le marqueur « À régler » (refus d’un geste) n’est pas répété dans la bande', async () => {
    const t = monter('electrique')
    await t.ecrire('Zone 1 : ce module est grisé.', null)
    expect(screen.queryByTestId('cal-a-regler-module')).toBeNull()
  })

  it('étape Panneaux : le sélecteur porte déjà le motif, la bande ne le répète pas', async () => {
    const t = monter('panneaux')
    await t.ecrire(MOTIF)
    expect(screen.queryByTestId('cal-a-regler-module')).toBeNull()
  })

  it('la lecture servie liste le point (materiel_designe à régler) : « À régler » reste', async () => {
    publierLecturePret('77', null, [{ code: 'materiel_designe', etat: 'a_regler' }])
    const t = monter('electrique', '77')
    await t.ecrire(MOTIF)
    await act(async () => { await Promise.resolve() })
    expect(screen.getByTestId('cal-a-regler-module').textContent).toContain('À régler')
    publierLecturePret('77', null, [])
  })

  it('catalogue illisible : ni « À régler » ni « Choisir un module » ; le geste est « Réessayer »', async () => {
    const t = monter('electrique')
    await t.ecrire('Zone 1 : le catalogue des modules n’a pas pu être lu.', 'info', 'catalogue-illisible')
    const ligne = screen.getByTestId('cal-catalogue-illisible')
    expect(ligne.textContent).not.toContain('À régler')
    expect(screen.queryByRole('button', { name: /choisir un module/i })).toBeNull()
    relances.length = 0
    fireEvent.click(screen.getByRole('button', { name: /réessayer/i }))
    expect(relances).toHaveLength(1)
    expect(t.surEtape).not.toHaveBeenCalled()
  })
})

describe('ACAL1302 (M3) — Résultats : l’alerte de deux lignes et l’unité des grands chiffres, sous les vraies feuilles', () => {
  it('l’alerte lue en entier garde 5 px d’air (Documents inchangé) ; « % » fait les 18 px de la maquette', () => {
    const styles = ['50-coque-atelier.css', '54-etape-resultats.css'].map((nom) => {
      const style = document.createElement('style')
      style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${nom}`, 'utf8')
      document.head.appendChild(style)
      return style
    })
    const rendu = (etape) => render(
      <div className="cal-coque" data-etape={etape}><div className="cal-coque-alertes" data-deplie="0"><div className="cal-coque-alertes-contenu">
        <div className="cal-alerte-entiere" data-testid={`alerte-${etape}`}><p>Lecture seule</p><p>Motif de deux lignes</p></div></div></div>
        <span className="cal-gros-u" data-testid={`unite-${etape}`}>%</span></div>)
    rendu('resultats'); rendu('documents')
    const vu = (id) => getComputedStyle(screen.getByTestId(id))
    expect([vu('alerte-resultats').paddingTop, vu('alerte-resultats').paddingBottom, vu('alerte-resultats').minHeight]).toEqual(['5px', '5px', '40px'])
    expect(vu('alerte-documents').paddingTop).toBe('0px')
    expect(vu('unite-resultats').fontSize).toBe('18px')
    styles.forEach((style) => style.remove())
  })
})

/* ACAL2076 (R87 D8) — la VRAIE coque montée (Expert, `?onglet=production`), sous les VRAIES feuilles de style du panneau
   (50-coque-atelier.css : le corps du panneau est une colonne flex ; 54-etape-resultats.css : la règle d'ordre). jsdom ne
   dispose rien : l'ordre visuel est recalculé comme le ferait un conteneur flex (propriété `order`, puis ordre du DOM). */
describe('ACAL2076 — Expert, étape Résultats : les onglets de résultat paraissent avant les groupes Toit et Pose', () => {
  const FEUILLES = ['50-coque-atelier.css', '54-etape-resultats.css', '55-etape-documents.css']
  const styles = []
  afterEach(() => { styles.splice(0).forEach((s) => s.remove()); try { window.localStorage.clear() } catch { /* ignoré */ } })

  function monterCoque(recherche) {
    for (const nom of FEUILLES) {
      const style = document.createElement('style')
      style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${nom}`, 'utf8')
      document.head.appendChild(style)
      styles.push(style)
    }
    render(
      <MemoryRouter initialEntries={[`/calepinage/1${recherche}`]}>
        <CoqueAtelier calepinageId={null} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
          groupes={{ toit: <p>Groupe Toit</p>, pose: <p>Groupe Pose</p> }}
          avance={<div role="tablist">{['Production', 'Pertes', 'Économie'].map((n) => <button key={n} type="button" role="tab">{n}</button>)}</div>} />
      </MemoryRouter>)
    const corps = document.querySelector('.cal-panneau-etape-corps')
    const visibles = [...corps.children]
      .map((e, i) => ({ e, i, o: Number(getComputedStyle(e).order) || 0 }))
      .filter(({ e }) => !e.hidden && getComputedStyle(e).display !== 'none')
      .sort((a, b) => a.o - b.o || a.i - b.i)
      .map(({ e }) => (e.querySelector('[role="tablist"]') ? 'onglets' : e.getAttribute('data-groupe')))
    return { corps, visibles }
  }

  it('ACAL2076 — Expert à l’étape Résultats : onglets, puis Toit, puis Pose, dans la colonne flex du panneau', () => {
    const { corps, visibles } = monterCoque('?mode=expert&onglet=production')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'resultats')
    expect(getComputedStyle(corps).display).toBe('flex')
    expect(visibles).toEqual(['onglets', 'toit', 'pose'])
  })

  it('L93K-1834-1 — Expert, « Documents » au rail : le bloc de l’étape passe devant le toit et la pose, et les documents viennent dans la vue', async () => {
    monterCoque('?mode=expert&onglet=pente')
    const amenes = []
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function amener() { amenes.push(this.id) }
    try {
      fireEvent.click(screen.getByRole('button', { name: /Documents/ }))
      await waitFor(() => expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'documents'))
      expect(getComputedStyle(document.querySelector('.cal-coque-avance')).order).toBe('-1')
      const titre = document.createElement('h2') // la liste des documents arrive après sa lecture
      titre.id = 'cdoc-docs-titre'
      document.querySelector('.cal-coque-avance').appendChild(titre)
      await waitFor(() => expect(amenes).toContain('cdoc-docs-titre'))
    } finally { Element.prototype.scrollIntoView = avant }
  })

  it('ACAL2076 — jumeau : Expert à l’étape Toit, l’ordre reste Toit, Pose, onglets', () => {
    const { visibles } = monterCoque('?mode=expert&onglet=pente')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'toit')
    expect(visibles).toEqual(['toit', 'pose', 'onglets'])
  })
})

/* ACAL1807 (reprise de la vérification) — puce en tête du tiroir, au téléphone : un libellé en une seule ligne débordait de
   sa colonne et couvrait le « ? » voisin (390 px : toucher sans effet). jsdom ne met rien en page : on juge les règles des
   vraies feuilles ; le toucher se mesure à l'écran. */
describe('ACAL1807 — puce du tiroir : aucun libellé ne sort de sa colonne, le « ? » reste au-dessus', () => {
  const styles = []
  afterEach(() => { styles.splice(0).forEach((s) => s.remove()) })

  it('le libellé revient à la ligne dans sa colonne ; le bouton « ? » passe au-dessus de ce qui le suit', () => {
    for (const nom of ['50-coque-atelier.css', '52-etape-panneaux.css']) {
      const style = document.createElement('style')
      style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${nom}`, 'utf8')
      document.head.appendChild(style)
      styles.push(style)
    }
    const { container } = render(
      <div className="cal-coque"><div className="cal-panneau-etape"><div className="cal-pan-puce">
        <Indicateur libelle={<>De la consommation<button type="button">?</button></>} valeur="53 %" />
      </div></div></div>)
    const libelle = getComputedStyle(container.querySelector('.cal-indicateur-libelle'))
    expect(libelle.whiteSpace).toBe('normal')
    expect(libelle.minWidth).toBe('0px')
    const bouton = getComputedStyle(container.querySelector('.cal-indicateur-libelle > button'))
    expect(bouton.position).toBe('relative')
    expect(bouton.zIndex).toBe('1')
  })
})

/* ACAL2138 — la pastille d'état (`#rp9-status`, écrite par le script) : au téléphone elle peut être coupée ; son texte entier
   reste lisible en `title`. Le script ne tourne pas sous vitest : on écrit le noeud à la main, comme il l'écrit. */
describe('ACAL2138 — StatutCarte : message long, title entier', () => {
  const LONG = 'Imagerie satellite indisponible — fond neutre : tracez et enregistrez normalement.'

  it('message long : le title de la pastille porte le texte entier, et le suit quand le message change', async () => {
    const { container } = render(<StatutCarte />)
    const hote = container.querySelector('.cal-coque-statut')
    const statut = container.querySelector('#rp9-status')
    await act(async () => { statut.textContent = LONG; await Promise.resolve() })
    expect(hote.getAttribute('title')).toBe(LONG)
    await act(async () => { statut.textContent = 'Toit tracé.'; await Promise.resolve() })
    expect(hote.getAttribute('title')).toBe('Toit tracé.')
  })
})

/* Lot 48 (ACAL1982 / ACAL2114 / ACAL2121) — scène COURTE au téléphone (390 × 664 avec un bandeau : 40 à 128 px de scène utile).
   jsdom ne dispose rien : on juge ici l'ÉTAT (le drapeau `data-scene-courte` posé sur la coque, sa valeur calculée par
   `cadrageZoneLibre`, la puce du soleil qui s'ouvre au toucher) ; ce que ces règles laissent à l'écran se mesure en
   Chromium (calepinage-mesures-ecran.spec.js, « Lot 48 »). */
const boite = (el, [x, y, r, b]) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: r, bottom: b, width: r - x, height: b - y, x, y }) }
describe('Lot 48 — la coque porte `data-scene-courte` selon la hauteur de la scène', () => {
  const avant = window.matchMedia
  afterEach(() => { window.matchMedia = avant; cleanup() })
  const telephone = (oui) => { window.matchMedia = vi.fn(() => ({ matches: oui, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) }
  function monterScene() {
    const r = render(<div className="cal-coque" data-etape="panneaux"><BandeauAlertes /><div id="rp9-studio-scene" /></div>)
    const scene = r.container.querySelector('#rp9-studio-scene')
    const regler = (h) => { boite(scene, [0, 100, 390, 100 + h]); act(() => { window.dispatchEvent(new Event('resize')) }) }
    return { coque: r.container.querySelector('.cal-coque'), regler, scene, ...r }
  }

  it('téléphone : le repli du bandeau rend 130 px (scène 430 → 560) : la scène reste courte, pas de va-et-vient', () => {
    telephone(true)
    const t = monterScene()
    t.regler(430)
    expect(t.coque.getAttribute('data-scene-courte')).toBe('1')
    t.regler(560)
    expect(t.coque.getAttribute('data-scene-courte')).toBe('1')
  })

  it('téléphone : une scène de 130 px pose le drapeau ; elle le garde jusqu’au seuil de retour, puis le retire', () => {
    telephone(true)
    const t = monterScene()
    t.regler(130)
    expect(t.coque.getAttribute('data-scene-courte')).toBe('1')
    t.regler(SCENE_COURTE_RETOUR_PX - 1)
    expect(t.coque.getAttribute('data-scene-courte')).toBe('1')
    t.regler(SCENE_COURTE_RETOUR_PX + 10)
    expect(t.coque.hasAttribute('data-scene-courte')).toBe(false)
  })

  it('une scène haute (390 × 844) ou un écran large ne pose jamais le drapeau', () => {
    telephone(true)
    const haute = monterScene()
    haute.regler(600)
    expect(haute.coque.hasAttribute('data-scene-courte')).toBe(false)
    cleanup()
    telephone(false)
    const large = monterScene()
    large.regler(120)
    expect(large.coque.hasAttribute('data-scene-courte')).toBe(false)
  })

  it('démontée, la bande retire le drapeau (rien ne reste sur la coque)', () => {
    telephone(true)
    const t = monterScene()
    t.regler(130)
    t.unmount()
    expect(t.coque.hasAttribute('data-scene-courte')).toBe(false)
  })
})

describe('ACAL1824 — la bande d’alertes posée sur la carte compte dans la marge du haut (1180 × 820)', () => {
  afterEach(() => { document.body.innerHTML = '' })
  const poser = () => {
    document.body.innerHTML = `<div class="cal-coque"><div data-testid="cal-barre-projet"></div>
      <div class="cal-coque-alertes"></div><div id="rp9-map"></div></div>`
    boite(document.getElementById('rp9-map'), [0, 0, 1180, 820])
    boite(document.querySelector('[data-testid="cal-barre-projet"]'), [16, 16, 1164, 76])
  }
  it('bande sous le bandeau du projet : le toit se cadre sous elle', () => {
    poser()
    boite(document.querySelector('.cal-coque-alertes'), [16, 92, 1164, 156])
    expect(margesCouvertes(document).haut).toBe(156)
  })
  it('bande masquée (boîte vide) : la marge reste celle du bandeau du projet', () => {
    poser()
    boite(document.querySelector('.cal-coque-alertes'), [0, 0, 0, 0])
    expect(margesCouvertes(document).haut).toBe(76)
  })
})

describe('Lot 48 — zone libre de la scène courte : le toit reste cadré dans l’espace qui reste', () => {
  const DOM = (courte) => `<div class="cal-coque" data-scene-courte="${courte}"><nav data-testid="cal-rail-etapes"></nav><div id="rp9-map"></div>
    <div class="cal-coque-sur-carte"><div class="cal-pan-puce"></div><div class="cal-carte-soleil"><button class="cal-soleil-puce"></button></div></div>
    <aside id="rp9-studio-inspecteur" data-tiroir="1"></aside></div>`
  const poser = (courte) => {
    document.body.innerHTML = DOM(courte)
    boite(document.querySelector('[data-testid="cal-rail-etapes"]'), [0, 600, 390, 664])
    boite(document.getElementById('rp9-map'), [0, 400, 390, 600])
    boite(document.querySelector('#rp9-studio-inspecteur'), [0, 504, 390, 600])
    boite(document.querySelector('.cal-pan-puce'), [12, 412, 378, 474])
    boite(document.querySelector('.cal-soleil-puce'), [12, 540, 56, 584])
  }
  afterEach(() => { document.body.innerHTML = '' })

  // Lot 49 — le drapeau « scène courte » ne règle plus que le bandeau d'alertes : au téléphone, la zone libre (et son minimum
  // de 24 px) vient du placement publié (`data-pl-libre`, describe « margesCouvertes lit la zone libre publiée »). Sans
  // placement, courte ou non, l'heuristique d'avant garde ses 64 px libres.
  it('carte de 200 px, pièces de 266 px, sans placement publié : 64 px libres, que la scène soit courte ou non', () => {
    poser('0')
    const normale = margesCouvertes(document)
    expect(normale.haut + normale.bas).toBeLessThanOrEqual(200 - 64)
    poser('1')
    const courte = margesCouvertes(document)
    expect(courte).toEqual(normale)
  })

  it('la puce du soleil posée sur la carte compte dans la marge du bas (comme la légende qu’elle remplace)', () => {
    poser('0')
    expect(margesCouvertes(document).bas).toBeGreaterThanOrEqual(600 - 540 + 8)
  })
})
describe('Lot 48 — la carte du soleil se replie en puce, qui s’ouvre au toucher', () => {
  it('la puce est un bouton replié ; un toucher ouvre la légende et le lecteur, un second les referme ; rien n’est retiré du DOM', () => {
    render(<CarteSoleil><p>Légende</p><p>Lecteur</p></CarteSoleil>)
    const bloc = screen.getByTestId('cal-carte-soleil')
    const puce = screen.getByRole('button', { name: /soleil/i })
    expect(bloc.getAttribute('data-ouvert')).toBe('0')
    expect(puce.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('Légende')).toBeTruthy() // la fonction reste : la règle de la feuille la masque, le DOM la garde
    fireEvent.click(puce)
    expect(bloc.getAttribute('data-ouvert')).toBe('1')
    expect(puce.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(puce)
    expect(bloc.getAttribute('data-ouvert')).toBe('0')
  })
})

/* Lot 49 — la coque publie le placement (BandeauxCoque.jsx::usePlacementTelephone) : drapeaux par pièce, rangs en variables
   CSS, zone libre. Boîtes posées à la main (jsdom ne dispose rien). */
describe('Lot 49 — la coque publie le placement au téléphone', () => {
  const avant = window.matchMedia
  afterEach(() => { window.matchMedia = avant; cleanup() })
  const telephone = (oui) => { window.matchMedia = vi.fn(() => ({ matches: oui, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) }
  function monterCoque({ brouillon = false, tiroirSurLeHaut = false, carte = false } = {}) {
    // `carte` : la carte MapLibre et sa pile de zoom, comme MapLibre les rend (le conteneur des commandes n'a AUCUNE hauteur :
    // ses coins sont posés en absolu sur `.maplibregl-map`).
    const r = render(<div className="cal-coque" data-etape="toit" data-expert="0"><BandeauAlertes /><div className="cal-coque-corps">
      <div id="rp9-studio-scene"><div className="cal-coque-statut" data-masque="0"><span id="rp9-status">Toit tracé.</span></div>
        {carte ? <div className="maplibregl-map"><div className="maplibregl-control-container"><div className="maplibregl-ctrl-top-right" /></div></div> : null}
        <div className="cal-coque-sur-carte"><div className="cal-sur-carte-resume" /><div className="cal-barre-outils-carte" /></div></div>
      <aside className="cal-panneau-etape" data-tiroir="1" /></div></div>)
    const q = (s) => r.container.querySelector(s)
    const H = brouillon ? 128 : 390
    boite(q('#rp9-studio-scene'), [0, 100, 390, 100 + H + 96])
    boite(q('.cal-coque-corps'), [0, 100, 390, 100 + H + 96 + 64]) // + le rail
    boite(q('.cal-panneau-etape'), tiroirSurLeHaut ? [0, 90, 390, 100 + H + 96] : [0, 100 + H, 390, 100 + H + 96])
    boite(q('.cal-sur-carte-resume'), [12, 0, 200, 62])
    boite(q('.cal-barre-outils-carte'), [12, 0, 378, 56])
    if (carte) {
      boite(q('.maplibregl-map'), [0, 144, 390, 100 + H + 96])
      boite(q('.maplibregl-control-container'), [0, 144, 0, 144])
      boite(q('.maplibregl-ctrl-top-right'), [332, 232, 378, 365])
    }
    act(() => { window.dispatchEvent(new Event('resize')) })
    return { coque: q('.cal-coque'), scene: q('#rp9-studio-scene'), ...r }
  }

  it('390 × 664 sans brouillon : tout est posé, rangs publiés, zone libre publiée', () => {
    telephone(true)
    const t = monterCoque()
    expect(t.coque.getAttribute('data-pl')).toBe('1')
    expect(t.coque.getAttribute('data-pl-statut')).toBe('posee')
    expect(t.coque.getAttribute('data-pl-resume')).toBe('posee')
    expect(t.coque.getAttribute('data-pl-outils')).toBe('posee')
    expect(t.scene.style.getPropertyValue('--cal-pl-resume')).toBe('52px')
    expect(t.scene.style.getPropertyValue('--cal-pl-outils')).toBe('8px')
    expect(t.scene.style.getPropertyValue('--cal-statut-bande')).toBe('44px')
    expect(t.scene.style.getPropertyValue('--cal-pl-dessous')).toBe('96px')
    expect(t.coque.getAttribute('data-pl-libre')).toBe('122,318')
    expect(t.coque.getAttribute('data-pl-toit-min')).toBe('1')
    expect(t.coque.hasAttribute('data-pl-trop-petit')).toBe(false) // Lot 52 : jamais à 390 × 664
  })

  it('ACAL1347 — pendant un glissé, les textes du geste et un attribut réécrit à l’identique ne remesurent rien ; un état qui change, si', async () => {
    telephone(true)
    const t = monterCoque()
    const bulle = Object.assign(document.createElement('div'), { id: 'rp9-glisse-cause', hidden: true })
    const autre = Object.assign(document.createElement('div'), { hidden: true })
    t.scene.append(bulle, autre)
    const image = () => act(() => new Promise((fini) => { requestAnimationFrame(() => requestAnimationFrame(fini)) }))
    await image()
    const lire = vi.spyOn(t.scene, 'getBoundingClientRect')
    for (let i = 0; i < 5; i += 1) { autre.hidden = true; bulle.hidden = false; bulle.textContent = `Ici : rive ${i} cm`; bulle.hidden = true }
    await image()
    expect(lire).not.toHaveBeenCalled()
    autre.hidden = false
    await image()
    expect(lire).toHaveBeenCalled()
  })

  it('390 × 664 avec brouillon (128 px) : la pastille cède sa bande (0 px), les chiffres sont masqués, la barre reste', () => {
    telephone(true)
    const t = monterCoque({ brouillon: true })
    expect(t.coque.getAttribute('data-pl-statut')).toBe('masquee')
    expect(t.scene.style.getPropertyValue('--cal-statut-bande')).toBe('0px')
    expect(t.coque.getAttribute('data-pl-resume')).toBe('masquee')
    expect(t.coque.getAttribute('data-pl-outils')).toBe('posee')
    expect(t.coque.getAttribute('data-pl-toit-min')).toBe('0')
    expect(t.coque.hasAttribute('data-pl-trop-petit')).toBe(false) // Lot 52 : pas même avec le brouillon
  })

  // B62-G5-F1 (ACAL1272 c4) — Expert : la barre du tracé (« Terminer le tracé », « Annuler le dernier point ») est mesurée et
  // publiée au-dessus de la consigne ; en mode guidé, la feuille 56 la garde au-dessus du tiroir : hors du placement.
  it('Expert : la barre du tracé est publiée au-dessus de la consigne ; guidé : elle reste hors du placement', () => {
    telephone(true)
    for (const expert of ['1', '0']) {
      const r = render(<div className="cal-coque" data-etape="toit" data-expert={expert} data-sans-toit="1"><BandeauAlertes /><div className="cal-coque-corps">
        <div id="rp9-studio-scene"><div className="rp9-map-wrap"><div id="rp9-map"><div id="rp9-etat-vide">2 · Touchez la carte</div></div>
          <div data-testid="barre-trace"><button type="button" id="rp9-finish">Terminer le tracé</button></div></div>
          <div className="cal-coque-sur-carte"><div className="cal-barre-outils-carte" /></div></div>
        <aside className="cal-panneau-etape" data-tiroir="1" /></div></div>)
      const q = (s) => r.container.querySelector(s)
      boite(q('#rp9-studio-scene'), [0, 100, 390, 100 + 390 + 96])
      boite(q('.cal-coque-corps'), [0, 100, 390, 100 + 390 + 96])
      boite(q('.cal-panneau-etape'), [0, 100 + 390, 390, 100 + 390 + 96])
      boite(q('#rp9-etat-vide'), [98, 108, 293, 204])
      boite(q('[data-testid="barre-trace"]'), [31, 300, 359, 344])
      boite(q('.cal-barre-outils-carte'), [12, 0, 378, 56])
      act(() => { window.dispatchEvent(new Event('resize')) })
      const coque = q('.cal-coque')
      const scene = q('#rp9-studio-scene')
      expect(coque.getAttribute('data-pl-consigne'), expert).toBe('posee')
      if (expert === '1') {
        expect(coque.getAttribute('data-pl-trace')).toBe('posee')
        expect(scene.style.getPropertyValue('--cal-pl-trace')).toBe('8px')
        expect(scene.style.getPropertyValue('--cal-pl-consigne')).toBe(`${8 + 96 + 8}px`) // B20 : deux rangées de boutons, tenues dès l’ouverture
      } else {
        expect(coque.hasAttribute('data-pl-trace')).toBe(false)
        expect(scene.style.getPropertyValue('--cal-pl-trace')).toBe('')
      }
      r.unmount()
    }
  })

  // ACAL1272 (Expert, téléphone) — avant le premier coin la barre du tracé n'est pas affichée : sa place est quand même
  // réservée, la consigne ne descend plus sur la zone de tracé quand la barre arrive après la première touche.
  it('Expert : la place de la barre du tracé est réservée avant le premier coin, la consigne ne bouge pas à son arrivée', () => {
    telephone(true)
    const poser = (barreVisible) => {
      const r = render(<div className="cal-coque" data-etape="toit" data-expert="1" data-sans-toit="1"><BandeauAlertes /><div className="cal-coque-corps">
        <div id="rp9-studio-scene"><div className="rp9-map-wrap"><div id="rp9-map"><div id="rp9-etat-vide">2 · Touchez la carte</div></div>
          <div data-testid="barre-trace" style={barreVisible ? undefined : { display: 'none' }}><button type="button" id="rp9-finish">Terminer le tracé</button></div></div>
          <div className="cal-coque-sur-carte"><div className="cal-barre-outils-carte" /></div></div>
        <aside className="cal-panneau-etape" data-tiroir="1" /></div></div>)
      const q = (s) => r.container.querySelector(s)
      boite(q('#rp9-studio-scene'), [0, 100, 390, 100 + 390 + 96])
      boite(q('.cal-coque-corps'), [0, 100, 390, 100 + 390 + 96])
      boite(q('.cal-panneau-etape'), [0, 100 + 390, 390, 100 + 390 + 96])
      boite(q('#rp9-etat-vide'), [98, 108, 293, 204])
      boite(q('[data-testid="barre-trace"]'), [31, 300, 359, 344])
      boite(q('.cal-barre-outils-carte'), [12, 0, 378, 56])
      act(() => { window.dispatchEvent(new Event('resize')) })
      const consigne = q('#rp9-studio-scene').style.getPropertyValue('--cal-pl-consigne')
      const trace = q('.cal-coque').getAttribute('data-pl-trace')
      r.unmount()
      return { consigne, trace }
    }
    const avant = poser(false)
    const apres = poser(true)
    expect(avant.trace).toBe('posee')
    expect(avant.consigne).toBe(apres.consigne)
  })

  // CI 50508888148 (390 × 664, brouillon) — le bandeau poussait le haut de la scène SOUS le haut du tiroir : le tiroir était
  // alors ignoré (boîte = scène entière) et la puce du soleil se posait sous lui (le titre « Les panneaux » captait le toucher).
  // Un tiroir qui couvre le haut de la scène laisse une boîte de 0 px : tout se replie, rien n'est posé sous lui.
  it('tiroir au-dessus du haut de la scène : boîte de 0 px, rien n’est posé sous le tiroir', () => {
    telephone(true)
    const t = monterCoque({ brouillon: true, tiroirSurLeHaut: true })
    expect(t.scene.style.getPropertyValue('--cal-pl-dessous')).toBe(`${128 + 96}px`)
    expect(t.coque.getAttribute('data-pl-statut')).toBe('masquee')
    expect(t.coque.getAttribute('data-pl-resume')).toBe('masquee')
    expect(t.coque.getAttribute('data-pl-toit-min')).toBe('1') // Lot 52 : placée dans la boîte agrandie (avant : '0')
    // Lot 52 : boîte brute de 90 − 100 = −10 px, suffisante à 214 px (TOIT) : la coque se déclare trop petite et le corps
    // (100 → 388, 288 px) grandit de 224 px ; le placement publié est celui de la boîte agrandie.
    expect(t.coque.getAttribute('data-pl-trop-petit')).toBe('1')
    expect(t.coque.style.getPropertyValue('--cal-pl-corps')).toBe(`${288 + 224}px`)
    expect(t.coque.getAttribute('data-pl-libre')).toBe('8,142')
    t.unmount()
    expect(t.coque.hasAttribute('data-pl-trop-petit')).toBe(false)
    expect(t.coque.style.getPropertyValue('--cal-pl-corps')).toBe('')
  })

  // PAGE-DEMESUREE (390 × 844, Expert, calepinage neuf) — la mesure `--cal-pl-dessous` devient la marge basse de la carte
  // (feuille 56), donc allonge une scène qui défile : mesurée sur le bas de la SCÈNE, elle grandissait sans fin (186 629 px).
  it('scène qui défile : --cal-pl-dessous reste la part cachée par le tiroir, deux passes rendent la même valeur', () => {
    telephone(true)
    const t = monterCoque()
    const scene = t.scene
    // Le formulaire d'adresse et les puces débordent de 341 px : la scène va sous le tiroir, et sa marge l'allonge d'autant.
    scene.getBoundingClientRect = () => {
      const bas = 586 + 341 + (parseFloat(scene.style.getPropertyValue('--cal-pl-dessous')) || 0)
      return { left: 0, top: 100, right: 390, bottom: bas, width: 390, height: bas - 100, x: 0, y: 100 }
    }
    const passes = [0, 1, 2, 3].map(() => {
      act(() => { window.dispatchEvent(new Event('resize')) })
      return scene.style.getPropertyValue('--cal-pl-dessous')
    })
    expect(passes).toEqual(['96px', '96px', '96px', '96px'])
  })

  it('Expert : le formulaire d’adresse, posé dans le flux, n’est jamais masqué par le placement (pas de vide au-dessus de la carte)', () => {
    telephone(true)
    const t = monterCoque()
    const form = t.scene.appendChild(document.createElement('form'))
    form.id = 'rp9-search'
    boite(form, [0, 100, 390, 100 + 600]) // plus haut que la zone libre : sans place
    act(() => { t.coque.setAttribute('data-expert', '1'); window.dispatchEvent(new Event('resize')) })
    expect(t.coque.getAttribute('data-pl-adresse')).toBeNull()
  })

  // Rejeu 16 (2030, 1980) — simulation PÉRIMÉE : le résumé gagne la ligne « Simulation à refaire… » et grandit ; le placement
  // prend sa hauteur MESURÉE et republie la zone libre dès que la pièce change de taille (pas seulement au changement d'étape).
  it('le résumé grandit (simulation périmée) : sa hauteur réelle est relue à son redimensionnement, la zone libre recule', async () => {
    telephone(true)
    const avantRO = globalThis.ResizeObserver
    const rappels = []
    globalThis.ResizeObserver = class { constructor(f) { rappels.push(f) } observe() {} unobserve() {} disconnect() {} }
    try {
      const t = monterCoque()
      expect(t.coque.getAttribute('data-pl-libre')).toBe('122,318')
      // 120 px (non plus 140) : la zone restante (138 px) reste au-dessus de ZONE_TOIT_MIN_PX, rien ne se replie.
      boite(t.container.querySelector('.cal-sur-carte-resume'), [12, 0, 200, 120])
      act(() => { rappels.forEach((f) => f([])) })
      await act(() => new Promise((r) => { window.requestAnimationFrame(r) }))
      expect(t.coque.getAttribute('data-pl-libre')).toBe('180,318')
    } finally { globalThis.ResizeObserver = avantRO }
  })

  // CI 50525910074 (rejeu 18, a44cc3108e) — « la place de la pile n'est pas publiée (data-pile) » à 390 × 664 et 820 × 1180 :
  // la coque mesurait `.maplibregl-control-container`, qui n'a aucune hauteur sous MapLibre (ses coins sont en absolu sur
  // `.maplibregl-map`) ; la pile n'était jamais placée. Le repère est la carte elle-même.
  it('téléphone, vraie pile MapLibre : la pile est publiée en haut de la zone libre, depuis le haut de la carte', () => {
    telephone(true)
    const t = monterCoque({ carte: true })
    expect(t.coque.getAttribute('data-pl-libre')).toBe('122,318')
    expect(t.coque.getAttribute('data-pile')).toBe('posee')
    expect(t.coque.style.getPropertyValue('--cal-pile-haut')).toBe(`${100 + 122 - 144}px`)
  })

  it('tablette, vraie pile MapLibre : la pile se pose sous le résumé qui croise sa colonne', () => {
    window.matchMedia = vi.fn((q) => ({ matches: q.includes('min-width: 640px'), addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
    const t = monterCoque({ carte: true })
    boite(t.container.querySelector('.maplibregl-map'), [0, 0, 820, 1000])
    boite(t.container.querySelector('.maplibregl-ctrl-top-right'), [762, 0, 808, 133])
    boite(t.container.querySelector('.cal-sur-carte-resume'), [16, 92, 804, 214])
    act(() => { window.dispatchEvent(new Event('resize')) })
    expect(t.coque.hasAttribute('data-pl')).toBe(false)
    expect(t.coque.getAttribute('data-pile')).toBe('posee')
    expect(t.coque.style.getPropertyValue('--cal-pile-haut')).toBe('222px')
  })

  it('hors téléphone ou démontée : aucun drapeau ni variable ne reste', () => {
    telephone(false)
    const large = monterCoque()
    expect(large.coque.hasAttribute('data-pl')).toBe(false)
    cleanup()
    telephone(true)
    const t = monterCoque()
    t.unmount()
    expect(t.coque.hasAttribute('data-pl')).toBe(false)
    expect(t.coque.hasAttribute('data-pl-outils')).toBe(false)
    expect(t.scene.style.getPropertyValue('--cal-pl-outils')).toBe('')
  })
})

/* Lot 49 — zone libre du placement : le toit se cadre ENTRE les bandes publiées (plus d'heuristique « moitié haute / basse »). */
describe('Lot 49 — margesCouvertes lit la zone libre publiée par le placement', () => {
  afterEach(() => { document.body.innerHTML = '' })
  it('carte sous la pastille (44 px) : marge haute = haut de la zone libre, marge basse = sous le bas de la zone libre', () => {
    document.body.innerHTML = `<div class="cal-coque" data-pl="1" data-pl-libre="122,318"><nav data-testid="cal-rail-etapes"></nav>
      <div id="rp9-studio-scene"><div id="rp9-map"></div><div class="cal-coque-sur-carte"><div class="cal-sur-carte-resume"></div></div></div>
      <aside class="cal-panneau-etape" data-tiroir="1"></aside></div>`
    boite(document.querySelector('[data-testid="cal-rail-etapes"]'), [0, 600, 390, 664])
    boite(document.getElementById('rp9-studio-scene'), [0, 100, 390, 586])
    boite(document.getElementById('rp9-map'), [0, 144, 390, 586])
    boite(document.querySelector('.cal-sur-carte-resume'), [12, 152, 200, 214])
    const m = margesCouvertes(document)
    expect(m.haut).toBe(100 + 122 - 144)
    expect(m.bas).toBe(586 - (100 + 318))
  })
  it('L93G-24 — étape Toit : les coins se cadrent à gauche de « + / − » et à droite de « Plein écran » ; hors de la bande libre ou à une autre étape, rien', () => {
    // Boîtes relevées à 390 × 844 en Expert : carte 480-780, zoom 328-374, « Plein écran » 12-56.
    const marges = (etape, hautZoom = 496, xPlein = 12) => {
      document.body.innerHTML = `<div class="cal-coque" data-pl="1" data-pl-libre="52,581" data-etape="${etape}"><div id="rp9-studio-scene"><div id="rp9-map"></div>
        <button class="cal-carte-plein-ecran"></button><div class="maplibregl-ctrl-top-right"></div></div></div>`
      boite(document.getElementById('rp9-studio-scene'), [0, 100, 390, 780])
      boite(document.getElementById('rp9-map'), [0, 480, 390, 780])
      boite(document.querySelector('.cal-carte-plein-ecran'), [xPlein, 552, xPlein + 44, 596])
      boite(document.querySelector('.maplibregl-ctrl-top-right'), [328, hautZoom, 374, hautZoom + 196])
      const { gauche, droite } = margesCouvertes(document)
      return { gauche, droite }
    }
    expect(marges('panneaux')).toEqual({ gauche: 0, droite: 0 })
    expect(marges('toit')).toEqual({ gauche: 56 + 8, droite: 390 - 328 + 8 })
    expect(marges('toit', 690)).toEqual({ gauche: 64, droite: 0 })
    expect(marges('toit', 496, 334), 'Guidé : tous les boutons à droite, la cote du bord gauche reste entière').toEqual({ gauche: 28, droite: 70 })
  })
})

/* ACAL2035 (rejeu 24) — « Réviser le devis » (étape Résultats) ouvre l'atelier du brouillon avec `state.versionCreee` :
   la coque le DIT dans sa bande, avec le lien, au lieu de lier l'atelier au brouillon sans prévenir. */
describe('ACAL2035 — la coque dit la version créée par la révision', () => {
  const monterApres = (state) => render(
    <MemoryRouter initialEntries={[{ pathname: '/ventes/devis/94/design', state }]}>
      <CoqueAtelier calepinageId={null} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} />
    </MemoryRouter>)

  it('après la révision : « Version 2 créée (brouillon …). Le devis envoyé n’a pas changé. », avec le lien', () => {
    monterApres({ versionCreee: { id: 94, reference: 'DEV-202612-0094', version: 2 } })
    const phrase = document.querySelector('[data-zone="version-creee"]')
    expect(phrase).toHaveTextContent('Version 2 créée (brouillon DEV-202612-0094). Le devis envoyé n’a pas changé.')
    expect(within(phrase).getByRole('link', { name: 'DEV-202612-0094' })).toHaveAttribute('href', '/ventes/devis/94')
  })

  it('arrivée ordinaire (aucune révision) : rien n’est dit', () => {
    monterApres(null)
    expect(document.querySelector('[data-zone="version-creee"]')).toBeNull()
  })
})

/* ACAL1830 — la pastille « Chaîne n » posée sur la carte ne passe jamais sous le bandeau « Chaînes | Onduleur | Câble ». */
describe('ACAL1830 — la marge haute garde la place des pastilles de chaîne sous le bandeau', () => {
  afterEach(() => { document.body.innerHTML = '' })
  const monterCarte = (avecLegende) => {
    document.body.innerHTML = `<div class="cal-coque"><nav data-testid="cal-rail-etapes"></nav>
      <div id="rp9-studio-scene"><div id="rp9-map"></div><div class="cal-coque-sur-carte"><div class="cal-sur-carte-resume cel-pastille"></div>${avecLegende ? '<div class="cel-legende"></div>' : ''}</div></div></div>`
    boite(document.querySelector('[data-testid="cal-rail-etapes"]'), [0, 156, 76, 884])
    boite(document.getElementById('rp9-studio-scene'), [0, 156, 1000, 884])
    boite(document.getElementById('rp9-map'), [0, 156, 1000, 884])
    boite(document.querySelector('.cel-pastille'), [16, 172, 393, 234])
    boite(document.querySelector('.cel-legende') ?? document.body, [16, 700, 160, 740])
    return margesCouvertes(document)
  }
  it('avec des chaînes colorées : le toit se cadre sous le bandeau ET sous la pastille de chaîne', () => {
    expect(monterCarte(true).haut).toBe(234 - 156 + 8 + RESERVE_PASTILLE_CHAINE_PX)
  })
  it('sans chaîne colorée : seulement sous le bandeau', () => {
    expect(monterCarte(false).haut).toBe(234 - 156 + 8)
  })
})

/* M1 — 844 × 390, étape Panneaux : la bulle (à gauche) et la pastille (à droite) comptaient chacune sur toute la largeur,
   la zone libre tombait à 64 px et le toit cadré à 46 px. */
describe('M1 — paysage court : le toit se cadre dans le plus grand rectangle libre entre les pièces', () => {
  afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals() })
  const PIECES = [
    ['<div data-testid="cal-barre-projet"></div>', [8, 8, 836, 60]], ['<div class="cal-coque-alertes"></div>', [8, 68, 836, 120]],
    ['<nav data-testid="cal-rail-etapes"></nav>', [8, 128, 76, 382]], ['<div class="cal-coque-sur-carte"><div class="cal-toit-bulle"></div></div>', [92, 136, 348, 199]],
    ['<div class="cal-coque-statut"></div>', [516, 276, 772, 318]], ['<div data-testid="cal-barre-outils-carte"></div>', [240, 326, 679, 382]],
    ['<button class="cal-tiroir-poignee"></button>', [816, 240, 844, 304]],
  ]
  it('aucune pièce dans la zone cadrée, et au moins 150 px sur son petit côté', () => {
    vi.stubGlobal('matchMedia', (q) => ({ matches: /max-height: 520px/.test(q) }))
    document.body.innerHTML = `<div class="cal-coque"><div id="rp9-map"></div>${PIECES.map(([html]) => `<div class="p">${html}</div>`).join('')}</div>`
    boite(document.getElementById('rp9-map'), [0, 0, 844, 390])
    document.querySelectorAll('.p').forEach((el, i) => boite(el.querySelector('[data-testid], nav, button, .cal-toit-bulle, .cal-coque-alertes, .cal-coque-statut'), PIECES[i][1]))
    const m = margesCouvertes(document)
    const zone = [m.gauche, m.haut, 844 - m.droite, 390 - m.bas]
    for (const [html, [x0, y0, x1, y1]] of PIECES) {
      expect([html, x0 < zone[2] && x1 > zone[0] && y0 < zone[3] && y1 > zone[1]]).toEqual([html, false])
    }
    expect(Math.min(zone[2] - zone[0], zone[3] - zone[1])).toBeGreaterThanOrEqual(150)
  })
})

/* Lot 69 (recouvrements, 1 180 × 820) — la barre de connexion posée sur le bas de la carte compte dans la marge basse. */
describe('Lot 69 — la marge basse garde la place de la barre de connexion', () => {
  afterEach(() => { document.body.innerHTML = '' })
  const monterBarre = (railVertical = true) => {
    document.body.innerHTML = `<div class="cal-coque"><nav data-testid="cal-rail-etapes"></nav>
      <div id="rp9-studio-scene"><div id="rp9-map"></div><div class="cal-coque-sur-carte"><div class="cel-barre"></div></div></div></div>`
    boite(document.querySelector('[data-testid="cal-rail-etapes"]'), railVertical ? [0, 156, 76, 884] : [0, 800, 1000, 884])
    boite(document.getElementById('rp9-studio-scene'), [0, 156, 1000, 884])
    boite(document.getElementById('rp9-map'), [0, 156, 1000, 884])
    boite(document.querySelector('.cel-barre'), [16, 660, 984, 760])
    return margesCouvertes(document)
  }
  it('rail vertical (bureau, tablette) : le toit se cadre au-dessus de la barre', () => {
    expect(monterBarre(true).bas).toBe(884 - 660 + 8)
  })
  it('rail en barre du bas (téléphone) : le placement des pièces s’en charge, rien n’est compté ici', () => {
    expect(monterBarre(false).bas).toBe(0)
  })
})

/* Rejeu 52 (390 × 664, « Montrer au client » puis retour) — « Invalid LngLat object: (NaN, NaN) ». La vue client laisse la
   caméra inclinée : le cadrage passe par le VOLUME (cadrageToit.ts::cadrerVolume). Il est re-posé au `idle` suivant ; avec les
   marges FIGÉES de l'appel, mesurées sur une carte plus haute, chacune bornée à 60 % de la carte devenue courte, la zone libre
   devenait négative : zoom NaN, puis la carte rejetait le centre. La re-pose mesure les pièces à son instant. */
describe('Rejeu 52 — la re-pose du cadrage ne donne jamais une coordonnée non finie à la carte', () => {
  afterEach(() => { document.body.innerHTML = '' })
  const poser = ([carte, haut, bas]) => {
    boite(document.getElementById('rp9-map'), carte)
    boite(document.querySelector('[data-testid="cal-barre-projet"]'), haut)
    boite(document.querySelector('[data-testid="cal-barre-outils-carte"]'), bas)
  }
  it('carte raccourcie entre l’appel et le `idle` : centre et zoom restent finis, le toit reste cadré', () => {
    document.body.innerHTML = `<div class="cal-coque"><div data-testid="cal-barre-projet"></div>
      <div id="rp9-map"></div><div data-testid="cal-barre-outils-carte"></div></div>`
    poser([[0, 0, 390, 600], [0, 0, 390, 250], [0, 320, 390, 600]])
    const auIdle = []
    const cam = { c: [-7.6, 33.5], z: 18 }
    const ppd = () => (512 * 2 ** cam.z) / 360
    const taille = () => { const r = document.getElementById('rp9-map').getBoundingClientRect(); return { clientWidth: r.width, clientHeight: r.height } }
    const carte = {
      resize() {}, easeTo() {}, isMoving: () => false, on() {}, off() {}, getPitch: () => 45, getZoom: () => cam.z,
      once: (type, fn) => { if (type === 'idle') auIdle.push(fn) },
      getContainer: taille,
      project: ([lng, lat]) => ({ x: taille().clientWidth / 2 + (lng - cam.c[0]) * ppd(), y: taille().clientHeight / 2 - (lat - cam.c[1]) * ppd() }),
      unproject: ([x, y]) => {
        const ll = { lng: cam.c[0] + (x - taille().clientWidth / 2) / ppd(), lat: cam.c[1] - (y - taille().clientHeight / 2) / ppd() }
        if (!Number.isFinite(ll.lng) || !Number.isFinite(ll.lat)) throw new Error(`Invalid LngLat object: (${ll.lng}, ${ll.lat})`) // comme MapLibre
        return ll
      },
      jumpTo: ({ center, zoom }) => {
        if (center && !(Number.isFinite(center[0]) && Number.isFinite(center[1]))) throw new Error(`Invalid LngLat object: (${center[0]}, ${center[1]})`)
        if (center) cam.c = center
        if (zoom !== undefined) cam.z = zoom // MapLibre garde un zoom NaN : la projection suivante devient NaN
      },
    }
    const anneau = [[-7.6001, 33.4999], [-7.5999, 33.4999], [-7.5999, 33.5001], [-7.6001, 33.5001]]
    const builder = apiCamera(carte, { anneaux: () => [anneau], azimut: () => 0, trace: () => false, volume: () => anneau.map(([x, y]) => [x, y, 6]) }, true)
    expect(cadrerDansZoneLibre(builder)).toBe(true)
    poser([[0, 0, 390, 400], [0, 0, 390, 150], [0, 260, 390, 400]]) // la carte raccourcit, les pièces aussi
    expect(() => auIdle.forEach((fn) => fn())).not.toThrow()
    expect(Number.isFinite(cam.z) && Number.isFinite(cam.c[0]) && Number.isFinite(cam.c[1])).toBe(true)
    const y = anneau.map((p) => carte.project(p).y)
    expect(Math.min(...y)).toBeGreaterThanOrEqual(150) // sous la barre du projet mesurée au `idle`
    expect(Math.max(...y)).toBeLessThanOrEqual(260) // au-dessus de la barre d'outils
  })
})
describe('TEL-ENTETE — l’en-tête compact au téléphone', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('un message réservé au lecteur d’écran (un pixel) ne fait pas apparaître « En savoir plus »', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function largeur() { return this.classList.contains('sr-only') ? 300 : 100 })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function visible() { return this.classList.contains('sr-only') ? 1 : 100 })
    render(<BandeauAlertes><p className="sr-only">Fond non affiché.</p><p>Phrase entière.</p></BandeauAlertes>)
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'En savoir plus' })).toBeNull()
  })

  it('le bandeau du projet et la bande des alertes sont resserrés, la phrase reste entière', () => {
    const css = FEUILLE_COQUE()
    const bloc = css.slice(css.indexOf('TEL-ENTETE'))
    expect(bloc).toContain('@media (max-width: 639px)')
    expect(bloc).toContain('.cal-coque .cal-barre-projet { gap: 2px 8px; padding: 2px 8px; }')
    expect(bloc).toContain('-webkit-line-clamp: unset')
    expect(bloc).toContain('inset: -28px 0 0')
  })

  it('calepinage modifié : « Enregistrer » reste sur la rangée du titre, l’avertissement de superposition a sa bande', () => {
    const css = FEUILLE_COQUE()
    const bloc = css.slice(css.indexOf('TEL-ENTETE (suite)'))
    expect(bloc).toContain('max-width: 11.5rem')
    expect(bloc).toContain('flex-direction: column; align-items: stretch; justify-content: center;')
  })
})
describe('BandeauAlertes — « En savoir plus » quand la phrase est coupée en hauteur (lot 69, constat 6a)', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('une phrase seule bornée à deux lignes (hauteur coupée, largeur entière) offre « En savoir plus »', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(120)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(40)
    render(<BandeauAlertes><p data-testid="phrase">Site non localisé — carte au niveau Maroc.</p></BandeauAlertes>)
    expect(await screen.findByRole('button', { name: 'En savoir plus' })).toBeTruthy()
  })

  it('une phrase entière ne propose rien à déplier', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(40)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(40)
    render(<BandeauAlertes><p>Phrase courte.</p></BandeauAlertes>)
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'En savoir plus' })).toBeNull()
  })

  it('N4 — le statut lu aux seuls lecteurs d’écran (1 px de large, toujours « coupé ») ne propose rien à déplier', async () => {
    const lu = function () { return this.classList.contains('sr-only') }
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function () { return lu.call(this) ? 300 : 0 })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function () { return lu.call(this) ? 1 : 0 })
    render(<BandeauAlertes><p className="sr-only" aria-live="polite">Statut long</p><p>Phrase courte.</p></BandeauAlertes>)
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'En savoir plus' })).toBeNull()
  })
  it('ACAL2121 : l’annonce `sr-only` (1 px, toujours « coupée ») n’offre rien à déplier', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function large() { return this.classList.contains('sr-only') ? 300 : 0 })
    render(<BandeauAlertes><p className="sr-only">Brouillon trouvé.</p><div><p>Brouillon non enregistré</p></div></BandeauAlertes>)
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'En savoir plus' })).toBeNull()
  })
})

/* Lot 69 (toit-vide) — un calepinage RÉELLEMENT neuf (rien à poser ni dans le document servi, ni dans l'outil) n'ouvre pas les
   étapes après le Toit (rail, bouton du pied, adresse) et le refus dit quoi faire et où. Dans le doute la garde laisse passer :
   un dossier servi avec un dessin (pans, relevé, modèle, champ au sol) n'est jamais retenu ni renvoyé au Toit, même au rendu
   qui suit l'hydratation. Le script du constructeur ne tourne pas : son `serializeLayout()` et son bouton `#rp9-add-area`
   sont posés à la main comme il les écrit ; le document servi est `contexte.geometrie.roof_layout` (design-context). */
describe('Lot 69 (toit-vide) — aucune étape après le Toit sans toit ni surface de pose', () => {
  const ENREGISTREMENT = { libelle: 'Enregistrer le calepinage', modifiee: false, onEnregistrer: () => {} }
  const PAN = { id: 'area-1', vertices: [[0, 0], [10, 0], [10, 6], [0, 6]] }
  const PAN_VIDE = { id: 'area-1', vertices: [] }
  const SOL = { id: 'surface-1', type: 'sol', polygon: [[0, 0], [20, 0], [20, 8]] }
  // Aucune lecture serveur ne revient pendant ces tests (la coque d'un calepinage lit son parcours, son détail…).
  beforeEach(() => {
    window.localStorage.clear() // l'étape mémorisée d'un test (ACAL1731) ne rouvre pas le suivant
    window.sessionStorage.clear()
    for (const espace of [calepinageApi.calepinages, calepinageApi.parametres]) {
      for (const [nom, f] of Object.entries(espace)) {
        if (typeof f === 'function') vi.spyOn(espace, nom).mockImplementation(() => new Promise(() => {}))
      }
    }
  })
  afterEach(() => { document.getElementById('rp9-add-area')?.remove(); vi.restoreAllMocks() })

  const boutonPan = (actif) => {
    let bouton = document.getElementById('rp9-add-area')
    if (!bouton) { bouton = document.createElement('button'); bouton.id = 'rp9-add-area'; document.body.appendChild(bouton) }
    bouton.disabled = !actif
  }
  // Chaque adresse rendue et chaque apparition du refus, même à un rendu intermédiaire.
  const adresses = []
  const refusVus = []
  function Adresse() { adresses.push(useLocation().search); return null }
  const observer = () => {
    const obs = new MutationObserver((lots) => {
      for (const lot of lots) {
        for (const n of lot.addedNodes) {
          if (n.nodeType === 1 && (n.matches('[data-testid="cal-refus-sans-toit"]') || n.querySelector('[data-testid="cal-refus-sans-toit"]'))) refusVus.push(1)
        }
      }
    })
    obs.observe(document.body, { childList: true, subtree: true })
    return obs
  }
  const monter = (recherche, { servi = {}, outil = { zones: [PAN_VIDE] }, hydratee = true, calepinageId = 1, ecran = null, geo = {}, sources = {} } = {}) => {
    adresses.length = 0
    refusVus.length = 0
    const api = { serializeLayout: () => (typeof outil === 'function' ? outil() : outil) }
    const props = (h, s) => ({
      calepinageId, titre: 'Pose', retour: { to: '/calepinage', libelle: 'Calepinages' },
      enregistrement: { ...ENREGISTREMENT, hydratee: h },
      ecranProps: ecran ?? { builderApi: api, contexte: { geometrie: { source: 'calepinage', roof_layout: servi, ...geo } }, ...s },
    })
    const arbre = (h, s = sources) => (
      <MemoryRouter initialEntries={[`/calepinage/1${recherche}`]}>
        <Adresse />
        <CoqueAtelier {...props(h, s)} />
      </MemoryRouter>)
    const r = render(arbre(hydratee))
    // `servir` : les sources de toit changent après le premier rendu (lecture du brouillon serveur finie, brouillon proposé).
    return { ...r, hydrater: () => r.rerender(arbre(true)), servir: (s) => r.rerender(arbre(hydratee, s)) }
  }

  // Lot 69 (onduleur-sol, relecture) — le brouillon SERVEUR se lit après le premier rendu (`useAtelierBoot`).
  it('brouillon serveur en lecture puis proposé : la garde attend, l’étape demandée s’ouvre, aucun refus', async () => {
    const obs = observer()
    const { servir } = monter('?onglet=fiches', { servi: null, hydratee: false, sources: { brouillonEnLecture: true } })
    await act(async () => { await Promise.resolve() })
    servir({ brouillonEnLecture: false, brouillonPropose: true })
    await act(async () => { await Promise.resolve() })
    obs.disconnect()
    expect(refusVus).toEqual([])
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'panneaux')
    expect(adresses.at(-1)).toBe('?onglet=fiches')
  })

  it('le refus tombe parce qu’un toit apparaît : l’adresse revient à l’onglet DEMANDÉ, pas au Toit', async () => {
    const { servir } = monter('?onglet=fiches', { servi: null, hydratee: false })
    expect(await screen.findByTestId('cal-refus-sans-toit')).toHaveTextContent('Tracez d’abord le toit')
    expect(adresses.at(-1)).not.toBe('?onglet=fiches')
    servir({ brouillonPropose: true })
    await waitFor(() => expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'panneaux'))
    expect(adresses.at(-1)).toBe('?onglet=fiches')
    expect(screen.queryByTestId('cal-refus-sans-toit')).toBeNull()
  })

  it('lecture du brouillon finie sans brouillon, aucun toit nulle part : le refus tombe (inchangé)', async () => {
    const { servir } = monter('?onglet=fiches', { servi: null, hydratee: false, sources: { brouillonEnLecture: true } })
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByTestId('cal-refus-sans-toit')).toBeNull()
    servir({ brouillonEnLecture: false })
    expect(await screen.findByTestId('cal-refus-sans-toit')).toHaveTextContent('Tracez d’abord le toit')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'toit')
  })

  it('dossier existant ouvert sur Résultats : l’hydratation ne renvoie pas au Toit, aucun refus à aucun rendu', async () => {
    const obs = observer()
    boutonPan(false) // l'outil n'a pas encore fermé le pan hydraté
    const { hydrater } = monter('?onglet=production', { servi: { zones: [PAN] }, outil: { zones: [PAN_VIDE] }, hydratee: false })
    await act(async () => { boutonPan(true); hydrater(); await Promise.resolve() })
    await act(async () => { await Promise.resolve() })
    obs.disconnect()
    expect(refusVus).toEqual([])
    expect(adresses.every((a) => a === '?onglet=production')).toBe(true)
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'resultats')
  })

  it('pans servis (relevé, modèle), rien tracé dans cette session : passage libre', async () => {
    const obs = observer()
    boutonPan(false) // pan actif vide : `ferme` faux
    monter('?onglet=fiches', { servi: { zones: [PAN, PAN_VIDE] }, outil: { zones: [PAN_VIDE] } })
    await act(async () => { await Promise.resolve() })
    fireEvent.click(screen.getByTestId('cal-etape-electrique'))
    obs.disconnect()
    expect(refusVus).toEqual([])
    expect(adresses[0]).toBe('?onglet=fiches')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'electrique')
  })

  it('surfaces de pose seules (champ au sol, servi ou tracé dans la session) : passage libre', async () => {
    for (const cas of [{ servi: { poseSurfaces: [SOL] }, outil: { poseSurfaces: [SOL] } }, { servi: {}, outil: { zones: [], poseSurfaces: [SOL] } }]) {
      const obs = observer()
      const { unmount } = monter('?onglet=fiches', cas)
      await act(async () => { await Promise.resolve() })
      obs.disconnect()
      expect(refusVus).toEqual([])
      expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'panneaux')
      unmount()
    }
  })

  it('calepinage réellement neuf et vide : l’adresse de Panneaux revient au Toit avec la phrase', async () => {
    monter('?onglet=fiches', { servi: null })
    const refus = await screen.findByTestId('cal-refus-sans-toit')
    expect(refus).toHaveTextContent('Tracez d’abord le toit ou la surface de pose')
    expect(refus).toHaveTextContent('Créer le toit')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'toit')
    expect(adresses.at(-1)).not.toBe('?onglet=fiches') // un onglet de l'étape Toit
  })

  it('calepinage neuf, outil pas encore hydraté : le refus tombe aussitôt, sans attendre l’outil (F1)', async () => {
    monter('?onglet=fiches', { servi: null, hydratee: false })
    expect(await screen.findByTestId('cal-refus-sans-toit')).toHaveTextContent('Tracez d’abord le toit')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'toit')
    expect(adresses.at(-1)).not.toBe('?onglet=fiches')
  })

  it('contour du client servi, layout vide : l’outil hydraté tranche (pan hydraté : passage ; rien : refus) (lot 73 A)', async () => {
    const geo = { outline: [[33.5, -7.6], [33.5001, -7.6], [33.5001, -7.5999]] }
    for (const [outil, refus] of [[{ zones: [PAN] }, false], [{ zones: [PAN_VIDE] }, true]]) {
      const { hydrater, unmount } = monter('?onglet=fiches', { servi: null, hydratee: false, geo, outil })
      await act(async () => { await Promise.resolve() })
      expect(screen.queryByTestId('cal-refus-sans-toit')).toBeNull()
      await act(async () => { hydrater(); await Promise.resolve() })
      if (refus) expect(await screen.findByTestId('cal-refus-sans-toit')).toHaveTextContent('Tracez d’abord le toit')
      else expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'panneaux')
      unmount()
    }
  })

  it('calepinage neuf : le rail refuse Panneaux, puis le toit tracé dans la session fait tomber le refus', async () => {
    let doc = { zones: [PAN_VIDE] }
    monter('?onglet=plan', { outil: () => doc })
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByTestId('cal-refus-sans-toit')).toBeNull()
    fireEvent.click(screen.getByTestId('cal-etape-panneaux'))
    expect(await screen.findByTestId('cal-refus-sans-toit')).toHaveTextContent('Tracez d’abord le toit')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'toit')
    doc = { zones: [PAN] }
    await waitFor(() => expect(screen.queryByTestId('cal-refus-sans-toit')).toBeNull(), { timeout: 10_000 })
    fireEvent.click(screen.getByTestId('cal-etape-panneaux'))
    // L'étape suit l'adresse après le clic : on attend l'état (poste lent), pas la lecture synchrone qui précède le rendu.
    await waitFor(() => expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'panneaux'), { timeout: 10_000 })
  })

  // Le clic qui suit la DISPARITION du refus, avant les effets passifs (machine chargée) : hors `act`, et l'ordonnanceur de
  // React rend la main à chaque tâche (`performance.now` avance de 10 ms par lecture) — la fenêtre s'ouvre à coup sûr.
  it('calepinage neuf : un clic sur Panneaux dès que le refus disparaît de l’écran ouvre Panneaux', async () => {
    let doc = { zones: [PAN_VIDE] }
    monter('?onglet=plan', { outil: () => doc })
    await act(async () => { await Promise.resolve() })
    fireEvent.click(screen.getByTestId('cal-etape-panneaux'))
    expect(await screen.findByTestId('cal-refus-sans-toit')).toBeInTheDocument()
    let horloge = performance.now()
    vi.spyOn(performance, 'now').mockImplementation(() => { horloge += 10; return horloge })
    const enAct = globalThis.IS_REACT_ACT_ENVIRONMENT
    globalThis.IS_REACT_ACT_ENVIRONMENT = false
    try {
      const clique = new Promise((fini) => {
        const obs = new MutationObserver(() => {
          if (document.querySelector('[data-testid="cal-refus-sans-toit"]')) return
          obs.disconnect()
          screen.getByTestId('cal-etape-panneaux').click() // clic natif : aucun `act`, comme un vrai geste
          fini()
        })
        obs.observe(document.body, { childList: true, subtree: true })
      })
      doc = { zones: [PAN] }
      await clique
    } finally {
      globalThis.IS_REACT_ACT_ENVIRONMENT = enAct
    }
    await act(async () => {}) // achève les rendus demandés par le clic : l'état se lit ensuite sans course à l'horloge
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'panneaux')
  })

  it('garde inerte quand la réponse n’est pas sûre : outil absent, sans `serializeLayout`, document servi non lu, pas de calepinage', async () => {
    const VIDE = { geometrie: { source: 'none', roof_layout: null } }
    const CONTOUR = [[33.5, -7.6], [33.5001, -7.6], [33.5001, -7.5999]]
    const cas = [
      { ecran: { contexte: VIDE } },
      { ecran: { builderApi: {}, contexte: VIDE } },
      { ecran: { builderApi: { serializeLayout: () => ({}) }, contexte: null } },
      { calepinageId: null },
      // Lot 73 (A) — outil pas encore hydraté MAIS une source de toit l'attend : ni refus, ni adresse remplacée.
      { hydratee: false, geo: { source: 'lead', outline: CONTOUR } }, // contour du client servi (`roof_outline`)
      { hydratee: false, servi: { version: 1, outline: CONTOUR } }, // ancien format v1 : contour de tête, sans `zones`
      { hydratee: false, servi: { poseSurfaces: [SOL] } }, // surface de pose au sol servie
      { hydratee: false, sources: { brouillonRepris: true } }, // « Reprendre le brouillon » : la scène vient de lui
      { hydratee: false, sources: { brouillonPropose: true } }, // brouillon proposé, pas encore repris
      { hydratee: false, sources: { chargementEchoue: true } }, // carte indisponible : l'hydratation ne viendra jamais
    ]
    for (const options of cas) {
      const obs = observer()
      const { unmount } = monter('?onglet=fiches', { servi: null, ...options })
      await act(async () => { await Promise.resolve() })
      obs.disconnect()
      expect(refusVus).toEqual([])
      expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'panneaux')
      unmount()
    }
  })
})

describe('Lecture seule — l’inspecteur du constructeur est inerte comme les gestes de pose (AtelierCoque)', () => {
  const BLOCS = ['#rp9-results', '#rp9-areas-window', '#rp9-cons-window', '[data-cons-charges]']
  const inertes = (lectureSeule) => {
    render(
      <MemoryRouter initialEntries={['/calepinage/1']}>
        <AtelierCoque calepinageId={null} contexte={null} lectureSeule={lectureSeule}
          proprietesBuilder={{}} ecranProps={{ lectureSeule, outilsFermes: lectureSeule }} />
      </MemoryRouter>)
    return BLOCS.map((bloc) => Boolean(document.querySelector(bloc).closest('[inert]')))
  }

  it('devis figé, compte sans passe-outre : aucun geste de l’inspecteur n’est atteignable', () => {
    expect(inertes(true)).toEqual(BLOCS.map(() => true))
  })

  it('compte qui passe outre (l’écran n’est pas en lecture seule) : l’inspecteur reste actif', () => {
    expect(inertes(false)).toEqual(BLOCS.map(() => false))
  })
})
describe('Lecture seule — la commande de pose fermée dit pourquoi et quoi faire', () => {
  const ACCEPTE = { modifiable: false, permissions: { peut_modifier: true },
    raison_lecture_seule: 'Devis « Accepté » : utilisez « Réviser » pour en créer une nouvelle version.' }

  it('« Paysage », l’alignement, Annuler et les cartes de taille portent le motif du serveur, et ne font rien', async () => {
    vi.spyOn(calepinageApi.calepinages, 'designContext').mockResolvedValue({ data: ACCEPTE })
    render(<MemoryRouter><EtapePanneaux calepinageId={null} lectureSeule contexte={ACCEPTE} /></MemoryRouter>)
    const paysage = screen.getByRole('button', { name: 'Paysage' })
    expect(paysage).toBeDisabled()
    expect(paysage.closest('[title]')).toHaveAttribute('title', ACCEPTE.raison_lecture_seule)
    expect(screen.getByTestId('cal-panneaux-option-max')).toHaveAttribute('title', ACCEPTE.raison_lecture_seule)
    fireEvent.click(screen.getByText(/Personnaliser la disposition|Plus : sens de pose/))
    for (const nom of ['Annuler', 'Rétablir', 'Retirer un panneau', 'Ajouter un panneau']) {
      expect(screen.getByRole('button', { name: nom })).toBeDisabled()
      expect(screen.getByRole('button', { name: nom })).toHaveAttribute('title', ACCEPTE.raison_lecture_seule)
    }
  })
})
describe('Attente de la simulation — plusieurs motifs servis, chacun fini par un point', () => {
  it('la phrase ne porte jamais « . ; »', () => {
    const motifs = ['Choisissez le mode météo.', 'Choisissez la fenêtre d’années.']
    const dite = partSelonLaSimulation(null, {
      simule: false, simulation_automatique: { manquants: motifs.map((motif) => ({ motif })) },
    })
    expect(dite.motif).toBe('Part de la consommation non calculée : la simulation attend ceci — Choisissez le mode météo ; Choisissez la fenêtre d’années.')
  })
})

/* ACAL2166 (reste) — Expert, fenêtre de bureau basse (1 100 × 650) : la carte tombait à 68 px sous l'adresse et les réglages,
   la consigne (12 à 68 px) et « Annuler le dernier point » (44 px au bas) se recouvraient. La carte garde 160 px à l'étape
   Toit et le centre défile. Règle lue (jsdom n'évalue pas @media) ; la géométrie s'est mesurée au navigateur. */
describe('ACAL2166 — feuille 56 : en Expert sur bureau bas, la carte du Toit garde 160 px', () => {
  it('min-width 1024 et max-height 740 : min-height 160 px sur la carte, le centre défile', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    const bloc = css.split('@media all and (min-width: 1024px) and (max-height: 740px) {')[1] ?? ''
    expect(bloc).toMatch(/\[data-etape='toit'\]\[data-expert='1'\] \.cal-coque-centre \{ overflow-y: auto; \}/)
    expect(bloc).toMatch(/\[data-etape='toit'\]\[data-expert='1'\] \.cal-coque-scene \{ flex: 1 0 auto; \}/)
    expect(bloc).toMatch(/\.rp9-map-wrap:not\(\[data-plein-ecran='1'\]\) \{ min-height: 160px; \}/)
  })
})

/* ACAL2166 (L73.2166-TRACE) — au téléphone, l'état « Modifications non enregistrées » ajoutait une rangée de 16 px à l'en-tête et
   la consigne du tracé descendait sous le doigt. La mention se pose DANS les 44 px du bouton. jsdom n'évalue pas `@media` :
   les règles « téléphone » de la vraie feuille sont posées telles quelles ; la hauteur se mesure au navigateur. */
describe('ACAL2166 — téléphone : la mention d’état ne change pas la hauteur de l’en-tête', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()) })
  const poser = (css) => {
    const s = document.createElement('style')
    s.textContent = css
    document.head.appendChild(s)
    return s
  }
  const rendre = (props) => {
    const base = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/50-coque-atelier.css`, 'utf8')
    const telephone = ['56-coque-responsive'].flatMap((nom) => {
      const feuille = poser(readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${nom}.css`, 'utf8'))
      const regles = [...feuille.sheet.cssRules]
        .filter((r) => ['(max-width: 639px)', 'all and (max-width: 639px)'].includes(r.media?.mediaText))
        .flatMap((r) => [...r.cssRules]).map((r) => r.cssText)
      feuille.remove()
      return regles
    }).join('\n')
    poser(base)
    poser(telephone)
    return render(<div className="cal-coque rp9-host"><BarreEnregistrement libelle="Enregistrer le calepinage" hydratee {...props} /></div>)
  }

  it.each([
    ['modifiée', { modifiee: true }],
    ['en cours', { enCours: true, desactive: true }],
    ['refusée', { modifiee: true, refus: 'Non enregistré : modifié ailleurs' }],
  ])('%s : la mention est hors du flux, sur une ligne, et le bouton lui laisse le haut de ses 44 px', (_nom, props) => {
    const { container } = rendre(props)
    const mention = getComputedStyle(screen.getByTestId('cal-etat-enregistrement'))
    expect(mention.position).toBe('absolute')
    expect(mention.whiteSpace).toBe('nowrap')
    expect(mention.pointerEvents).toBe('none')
    const bouton = getComputedStyle(container.querySelector('button.cal-bouton-enregistrer'))
    expect(bouton.height).toBe('44px')
    expect(bouton.paddingTop).toBe('14px')
  })

  it('sans mention (jamais enregistrée) : le bouton garde son libellé centré', () => {
    const { container } = rendre({ modifiee: false })
    expect(getComputedStyle(container.querySelector('button.cal-bouton-enregistrer')).paddingTop).toBe('0px')
  })
})

/* Lot 90 (B69) — pose de 12 panneaux, devis lié de 9 : l'en-tête ne disait que les 12, sans un mot de l'écart. */
describe('Lot 90 (B69) — l’en-tête dit la pose et le devis lié quand leurs nombres de panneaux diffèrent', () => {
  const lie = (statut) => ({ calepinage: { devis_lie: { id: 412, reference: 'DEV-1', statut } }, revision_possible: true })
  const RESULTAT = { pose: { total_modules: 12, kwc: 8.58 }, electrique: { onduleurs: [] } }
  const monterCoque = ({ contexte, resultat = RESULTAT, duDevis = 9, onReviser = null }) => {
    const { calepinages } = calepinageApi
    vi.spyOn(calepinages, 'resultat').mockResolvedValue({ data: resultat })
    vi.spyOn(calepinages, 'ecartsDevis').mockResolvedValue({ data: { devis: { id: 412 },
      ecarts: [{ element: 'panneau', devis: { quantite: duDevis }, calepinage: { quantite: 12 } }] } })
    render(<MemoryRouter><CoqueAtelier calepinageId={7} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }}
      ecranProps={{ contexte }} onReviser={onReviser} /></MemoryRouter>)
  }
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('brouillon : « pose : 12 panneaux · devis : 9 », et le clic ouvre l’étape Documents', async () => {
    monterCoque({ contexte: lie('brouillon') })
    const ligne = await screen.findByRole('button', { name: /pose : 12 panneaux · devis : 9/ })
    expect(ligne).toHaveTextContent('pose : 12 panneaux · devis : 9 · 8,58 kWc')
    expect(ligne).toHaveAccessibleName(/mettre le devis à jour/)
    fireEvent.click(ligne)
    await waitFor(() => expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'documents'))
  })

  it('devis envoyé : le nombre servi par la conception, et le geste est « Réviser »', async () => {
    const onReviser = vi.fn()
    const conception = { devis_envoye: { devis: 412, ecart_devis: [{ valeur: 'nb_panneaux', devis: 9, conception: 12 }] } }
    monterCoque({ contexte: lie('envoye'), resultat: { ...RESULTAT, conception }, onReviser })
    fireEvent.click(await screen.findByRole('button', { name: /devis : 9.*Réviser/ }))
    expect(onReviser).toHaveBeenCalledWith(412, 'DEV-1')
    expect(calepinageApi.calepinages.ecartsDevis).not.toHaveBeenCalled()
  })

  it('même nombre : la ligne d’avant, sans bouton', async () => {
    monterCoque({ contexte: lie('brouillon'), duDevis: 12 })
    await waitFor(() => expect(screen.getByTestId('cal-projet-sous-titre')).toHaveTextContent(/^12 panneaux · 8,58 kWc$/))
    expect(screen.getByTestId('cal-projet-sous-titre').tagName).toBe('SPAN')
  })
})

const FEUILLE_COQUE = () => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
describe('TEL-COUCHE — téléphone couché : la feuille de réglages monte à côté du bandeau d’alertes', () => {
  it('au-dessous de 520 px de haut, le panneau reprend la hauteur des alertes et sa tête se tasse', () => {
    const css = FEUILLE_COQUE()
    const debut = css.indexOf('@media (orientation: landscape) and (max-height: 520px) and (min-width: 640px) and (max-width: 1023px)')
    expect(debut).toBeGreaterThan(-1)
    const bloc = css.slice(debut, css.indexOf('\n}', debut))
    expect(bloc).toContain('margin-top: min(0px, calc(8px - var(--cal-alertes-h, 0px)))')
    expect(bloc).toContain('.cal-progression-etapes { display: none; }')
  })
})

/* TEL-COUCHE (L1 à L4) : jsdom ne met rien en page, les bords se mesurent à l'écran à 844 × 390. */
const BLOC_COUCHE = (repere) => {
  const css = FEUILLE_COQUE()
  const debut = css.indexOf(repere)
  expect(debut).toBeGreaterThan(-1)
  const bloc = css.slice(debut, css.indexOf('\n}', debut))
  expect(bloc).toContain('@media (orientation: landscape) and (max-height: 520px)')
  return bloc
}

describe('M2 — téléphone couché : le champ Adresse reste à gauche des coins du toit', () => {
  it('au zoom d’ouverture, le champ ne dépasse pas 256 px et s’élargit quand on y saisit', () => {
    const bloc = BLOC_COUCHE('L2 — CARTE-COUVERTE')
    expect(bloc).toContain('#rp9-search:not(:focus-within) { right: auto; width: 256px; }')
  })
})

describe('TEL-COUCHE L1 — « Les panneaux » : le toit garde sa hauteur et rien ne sort de l’écran', () => {
  it('chiffres serrés, pièces du bas au ras du bord, panneau replié et calque calés sur les marges de 8 px', () => {
    const bloc = BLOC_COUCHE('L1 — TOIT-INVISIBLE')
    expect(bloc).toContain(".cal-coque .cal-panneau-etape[data-replie='1']:not([hidden]) { margin: 0 -8px 0 0; }")
    expect(bloc).toContain('.cal-coque-sur-carte { inset: -8px; }')
    expect(bloc).toContain('.cal-pan-puce:not(:has(> .cal-pan-puce-phrase, > .cal-pan-puce-ligne)) { flex-wrap: nowrap; }')
    expect(bloc).toContain('.cal-pan-lecteur { left: 122px; right: 8px; bottom: 8px; }')
    expect(bloc).toContain('.cal-pan-legende { left: 122px; bottom: 8px; }')
    expect(bloc).toContain('.cal-pan-lecteur { left: 350px; }')
  })
})
describe('TEL-COUCHE L2 — « Le toit » : la carte reste touchable sous les surcouches', () => {
  it('adresse et outils au ras des bords, soleil compact (absent sans toit), consigne traversable sous l’adresse', () => {
    const bloc = BLOC_COUCHE('L2 — CARTE-COUVERTE')
    expect(bloc).toContain('#rp9-search { top: 4px; }')
    expect(bloc).toContain('.cal-barre-outils-carte { bottom: 8px; }')
    expect(bloc).toContain('.cal-toit-soleil svg { display: none; }')
    expect(bloc).toContain("[data-sans-toit='1'] .cal-coque-sur-carte .cal-toit-soleil { display: none; }")
    expect(bloc).toContain('.cal-coque-sur-carte .cal-toit-bulle { max-width: 16rem; padding: 6px 10px; pointer-events: none; }')
    // Panneau ouvert, la pastille d'état se serre pour ne pas couvrir « Soleil ».
    expect(bloc).toContain('bottom: 64px; right: 64px; left: auto; max-width: min(16rem, calc(100% - 264px));')
    // La pastille ne couvre pas « Surface du toit » : elle passe sous la carte de chiffres.
    expect(bloc).toContain('.cal-sur-carte-resume) #rp9-studio-scene > .cal-coque-statut.cal-coque-statut { top: 82px; }')
    expect(bloc).toContain('#rp9-etat-vide { top: calc(var(--cal-libre-haut) + 56px) !important; pointer-events: none;')
  })
})
describe('TEL-COUCHE L4 — bandeau de brouillon compact au téléphone', () => {
  it('couché : titre puis deux boutons de 44 px ; la phrase de détail est réservée au lecteur d’écran', () => {
    const bloc = BLOC_COUCHE('/* TEL-COUCHE L4 — BROUILLON')
    expect(bloc).toContain('> .cal-brouillon-actions > .cal-brouillon-bouton { min-height: 44px;')
    expect(bloc).toContain("> p[data-testid='cal-brouillon-detail'] { position: absolute; width: 1px; height: 1px;")
    expect(bloc).toContain('.cal-brouillon-bouton-date { display: none; }')
  })

  it('debout : les deux boutons côte à côte dès 360 px de large', () => {
    const css = FEUILLE_COQUE()
    const debut = css.indexOf('/* TEL-COUCHE L4 — debout')
    expect(debut).toBeGreaterThan(-1)
    const bloc = css.slice(debut, css.indexOf('\n}', debut))
    expect(bloc).toContain('@media (min-width: 360px) and (max-width: 479px)')
    expect(bloc).toContain('> .cal-brouillon-bouton:last-child { grid-column: 2 !important; }')
  })
})
describe('TEL-COUCHE L3 bis — paysage court : le champ saisi et son refus restent ensemble à l’écran', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('un refus sorti du corps (dessous ou dessus) est ramené dans la vue avec son champ', async () => {
    const { default: PanneauEtape } = await import('./PanneauEtape')
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.stubGlobal('requestAnimationFrame', (f) => f())
    const { container } = render(<PanneauEtape titre="Le toit" refCorps={() => {}} refPied={() => {}}>
      <input id="champ" aria-label="Dégagement" /><p id="champ-refus">refusé</p>
    </PanneauEtape>)
    const corps = container.querySelector('.cal-panneau-etape-corps')
    const boite = (el, top, bottom) => { el.getBoundingClientRect = () => ({ top, bottom }) }
    const champ = container.querySelector('#champ')
    const refus = container.querySelector('#champ-refus')
    boite(corps, 107, 309)
    boite(champ, 261, 305); boite(refus, 325, 357)
    champ.dispatchEvent(new Event('change', { bubbles: true }))
    expect(corps.scrollTop).toBe(48)
    corps.scrollTop = 100
    boite(champ, 58, 102); boite(refus, 102, 134)
    champ.dispatchEvent(new Event('change', { bubbles: true }))
    expect(corps.scrollTop).toBe(51)
  })
})

describe('M3 — au téléphone, toucher un obstacle sur la carte ouvre le panneau sur sa fiche', () => {
  afterEach(() => { document.body.innerHTML = ''; vi.useRealTimers(); vi.unstubAllGlobals() })
  const geste = (el, type, x) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 100 }))
  const monter = async (props) => {
    const { default: PanneauEtape } = await import('./PanneauEtape')
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.useFakeTimers()
    const carte = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'rp9-map' }))
    const { container } = render(<PanneauEtape titre="Le toit" refCorps={() => {}} refPied={() => {}} {...props}>
      <div id="rp9-obs-edit" hidden><span /></div>
    </PanneauEtape>)
    const fiche = container.querySelector('#rp9-obs-edit')
    const toucher = async (choisit, glisse = 0) => {
      geste(carte, 'pointerdown', 100)
      if (choisit) { fiche.hidden = false; fiche.firstChild.textContent = 'Cheminée' }
      geste(carte, 'pointerup', 100 + glisse)
      await act(async () => { await vi.advanceTimersByTimeAsync(800) })
    }
    return { fiche, toucher, corps: container.querySelector('.cal-panneau-etape-corps') }
  }

  it('tiroir (debout) : ouvert et défilé jusqu’à la fiche ; ni un toucher à côté ni un glissé ne l’ouvrent', async () => {
    const onDeplier = vi.fn()
    const { fiche, toucher, corps } = await monter({ tiroir: true, onDeplier })
    corps.getBoundingClientRect = () => ({ top: 500 })
    fiche.getBoundingClientRect = () => ({ top: 861 })
    await toucher(false)
    await toucher(true, 40)
    expect(onDeplier).not.toHaveBeenCalled()
    await toucher(false) // la fiche reste affichée : un toucher à côté n’ouvre rien
    expect(onDeplier).not.toHaveBeenCalled()
    await toucher(true) // toucher de l’obstacle déjà choisi : l’outil réécrit sa fiche
    expect(onDeplier).toHaveBeenCalledExactlyOnceWith(true)
    expect(corps.scrollTop).toBe(361)
  })

  it('panneau replié (couché) : rouvert', async () => {
    const onReplier = vi.fn()
    const { toucher } = await monter({ replie: true, onReplier })
    await toucher(true)
    expect(onReplier).toHaveBeenCalledExactlyOnceWith(false)
  })
})

describe('TEL-FACTURE — poignée du tiroir : une raison passe à la ligne sous les chiffres', () => {
  it('les chiffres restent sur la première ligne, la phrase a la sienne, la feuille la laisse revenir à la ligne', async () => {
    const { default: PanneauEtape } = await import('./PanneauEtape')
    render(<PanneauEtape titre="Les panneaux" tiroir refCorps={() => {}} refPied={() => {}} resume={[
      { libelle: 'Panneaux', valeur: '2', court: '2 panneaux' },
      { libelle: 'Production', valeur: 'non calculée : renseignez la facture', phrase: true },
    ]} />)
    const resume = screen.getByTestId('cal-tiroir-resume')
    expect(resume.querySelector('span[aria-hidden]').textContent).toBe('2 panneaux')
    expect(resume.querySelector('.cal-tiroir-phrase').textContent).toBe('Production non calculée : renseignez la facture')
    expect(FEUILLE_COQUE()).toContain('.cal-coque .cal-tiroir-phrase { display: block; white-space: normal; }')
  })
})
describe('TEL-44 — au doigt, les liens et le « ? » de l’atelier font 44 px', () => {
  it('la feuille donne aux liens des listes leur ligne de 44 px et ôte au « ? » sa marge qui le faisait recouvrir', () => {
    const css = FEUILLE_COQUE()
    const debut = css.indexOf('TEL-44')
    expect(debut).toBeGreaterThan(-1)
    const bloc = css.slice(debut, css.indexOf('\n}', debut))
    expect(bloc).toContain('@media (pointer: coarse)')
    expect(bloc).toContain('.cal-coque li a.underline,')
    expect(bloc).toContain('min-height: 44px')
    expect(bloc).toContain(".cal-coque li button.size-11[aria-label^='Pourquoi'] { margin-block: 0; }")
  })
})

/* ACAL2164 — la bande « Terminer le tracé » (BuilderCarte, centrée en bas de la carte) laisse 74 px de chaque côté à la
   pile de zoom (46 px à 16 px du bord droit, plus 12 px d'écart). Au repos (bouton inerte), rien n'est borné. */
describe('ACAL2164 — « Terminer le tracé » ne recouvre pas la pile de zoom', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })

  it.each([
    ['tracé en cours : bande bornée hors de la pile', '', 'calc(100% - 148px)'],
    ['bouton inerte : aucune borne', 'disabled', 'none'],
  ])('%s', (_cas, inerte, attendu) => {
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    document.head.appendChild(style)
    document.body.innerHTML = `<div class="cal-coque"><div class="rp9-map-wrap"><div data-testid="bande">
      <button id="rp9-finish" ${inerte}>Terminer le tracé</button><button id="rp9-undo-point" hidden>Annuler le dernier point</button>
    </div></div></div>`
    expect(getComputedStyle(document.querySelector('[data-testid="bande"]')).maxWidth).toBe(attendu)
  })
})

/* P100-01 — grande toiture : la puce des chiffres (`cal-pan-puce`, structure de `primitives.jsx::Indicateur`) sous les vraies
   feuilles ; la largeur peinte se mesure à l'écran, jsdom ne met rien en page. */
describe('P100-01 — des nombres à 6 chiffres passent à la ligne dans la puce, rien n’est tronqué', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  it('la puce grandit avec ses rangées et chaque valeur se replie', () => {
    for (const f of ['49-jetons-v2.css', '50-coque-atelier.css', '52-etape-panneaux.css']) {
      const s = document.createElement('style')
      s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')
      document.head.appendChild(s)
    }
    document.body.innerHTML = `<div class="cal-coque"><div class="cal-coque-sur-carte"><div class="cal-pan-puce">
      <div class="cal-indicateur"><span class="cal-indicateur-libelle">Production</span>
      <span class="cal-indicateur-valeur">180 000 <span class="cal-unite">kWh / an</span></span></div></div></div></div>`
    const vu = (s) => getComputedStyle(document.querySelector(s))
    expect(vu('.cal-pan-puce').flexWrap).toBe('wrap')
    expect(vu('.cal-pan-puce').height).not.toBe('62px')
    expect(vu('.cal-indicateur').minWidth).toBe('0px')
    expect(vu('.cal-indicateur').maxWidth).toBe('100%')
    expect(vu('.cal-indicateur-valeur').whiteSpace).toBe('normal')
    expect(vu('.cal-indicateur-valeur').textOverflow).not.toBe('ellipsis')
  })
})
describe('Dossier archivé — dit dès l’ouverture, avec le geste qui le rend modifiable', () => {
  const ARCHIVE = { archive: true, modifiable: false, permissions: { peut_modifier: true },
    calepinage: { devis_lie: { id: 7, reference: 'DEV-1', statut: 'envoye' } }, geometrie: { source: 'calepinage', roof_layout: {} } }
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    for (const espace of [calepinageApi.calepinages, calepinageApi.parametres]) {
      for (const [nom, f] of Object.entries(espace)) {
        if (typeof f === 'function') vi.spyOn(espace, nom).mockImplementation(() => new Promise(() => {}))
      }
    }
  })
  afterEach(() => { vi.restoreAllMocks() })
  const ouvrir = (contexte, onRecharger = vi.fn()) => {
    render(
      <MemoryRouter initialEntries={['/calepinage/1']}>
        <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} enregistrement={null}
          ecranProps={{ builderApi: { serializeLayout: () => ({ zones: [] }) }, contexte, lectureSeule: true, outilsFermes: true, onRecharger }} />
      </MemoryRouter>)
    return onRecharger
  }

  it('le bandeau s’affiche seul, « Restaurer le dossier » restaure puis relit l’écran', async () => {
    calepinageApi.calepinages.restaurerCorbeille.mockResolvedValue({ data: {} })
    const onRecharger = ouvrir(ARCHIVE)
    expect(screen.getByTestId('cal-dossier-archive')).toHaveTextContent('Dossier archivé')
    expect(screen.queryByTestId('cal-devis-envoye')).toBeNull()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Restaurer le dossier' })) })
    expect(calepinageApi.calepinages.restaurerCorbeille).toHaveBeenCalledWith(1)
    expect(onRecharger).toHaveBeenCalledTimes(1)
  })

  it('un refus du serveur est dit, et l’écran n’est pas relu', async () => {
    calepinageApi.calepinages.restaurerCorbeille.mockRejectedValue({ response: { status: 409, data: { detail: 'Restauration impossible.' } } })
    const onRecharger = ouvrir(ARCHIVE)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Restaurer le dossier' })) })
    expect(screen.getByTestId('cal-dossier-archive-refus')).toHaveTextContent('Restauration impossible.')
    expect(onRecharger).not.toHaveBeenCalled()
  })

  it('sans le droit de modifier : le bandeau, sans le bouton ; dossier actif : aucun bandeau', () => {
    ouvrir({ ...ARCHIVE, permissions: { peut_modifier: false } })
    expect(screen.getByTestId('cal-dossier-archive')).toHaveTextContent('Demandez sa restauration')
    expect(screen.queryByRole('button', { name: 'Restaurer le dossier' })).toBeNull()
    cleanup()
    ouvrir({ ...ARCHIVE, archive: false })
    expect(screen.queryByTestId('cal-dossier-archive')).toBeNull()
  })
})
describe('Feuille « Avancé » — une liste de choix ouverte depuis elle ne la ferme pas (« Dupliquer » vers un lead)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    for (const espace of [calepinageApi.calepinages, calepinageApi.parametres]) {
      for (const [nom, f] of Object.entries(espace)) {
        if (typeof f === 'function') vi.spyOn(espace, nom).mockImplementation(() => new Promise(() => {}))
      }
    }
    vi.useFakeTimers()
  })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
  function Contenu() {
    const [lead, setLead] = useState(null)
    const [dialogue, setDialogue] = useState(false)
    return (<>
      <Combobox aria-label="Lead" options={[{ value: 1, label: 'Lead un' }, { value: 2, label: 'Lead deux' }]} value={lead} onChange={setLead} />
      <button type="button" onClick={() => setDialogue(true)}>Ouvrir un dialogue</button>
      {dialogue && createPortal(<div role="dialog">Autre dialogue</div>, document.body)}
    </>)
  }
  const passer = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const ouvrirFeuille = async () => {
    render(
      <MemoryRouter initialEntries={['/calepinage/1']}>
        <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} enregistrement={null}
          renderAtelierPanneaux={() => <Contenu />}
          ecranProps={{ builderApi: { serializeLayout: () => ({ zones: [] }) }, contexte: { geometrie: { source: 'calepinage', roof_layout: {} } } }} />
      </MemoryRouter>)
    await act(async () => { fireEvent.click(screen.getByTestId('cal-rail-avance')) })
    await passer(100)
  }
  const feuille = () => screen.getByTestId('cal-coque').getAttribute('data-feuille')

  it('ouvrir la liste, chercher, Échap puis choisir : la feuille reste ouverte', async () => {
    await ouvrirFeuille()
    expect(feuille()).toBe('1')
    const champ = screen.getByRole('combobox', { name: 'Lead' })
    await act(async () => { fireEvent.click(champ) })
    await passer(1600)
    expect(feuille()).toBe('1')
    const recherche = screen.getByPlaceholderText('Rechercher…')
    await act(async () => { fireEvent.keyDown(recherche, { key: 'Escape' }) })
    await passer(1600)
    expect(feuille()).toBe('1')
    if (!screen.queryByText('Lead deux')) await act(async () => { fireEvent.click(champ) })
    await act(async () => { fireEvent.click(screen.getByText('Lead deux')) })
    await passer(1600)
    expect(feuille()).toBe('1')
    expect(champ).toHaveTextContent('Lead deux')
  })

  it('un vrai dialogue ouvert depuis elle la referme toujours', async () => {
    await ouvrirFeuille()
    await act(async () => { fireEvent.click(screen.getByText('Ouvrir un dialogue')) })
    await passer(1600)
    expect(feuille()).toBeNull()
  })
})

/* ACAL1807 — au téléphone (tiroir du bas), la puce de Panneaux est EN TÊTE DU TIROIR, jamais sur la carte : chiffres, « Pourquoi ce
   chiffre ? », « De la consommation » et phrases y sont ; réduit, la poignée dit l'avis en quelques mots. */
describe('ACAL1807 — la puce de Panneaux quitte la carte du téléphone sans rien perdre', () => {
  beforeEach(() => {
    const sonde = document.createElement('div')
    sonde.id = 'sonde-1807'
    sonde.innerHTML = '<p id="rp9-reco-panels">12 × 580 W</p><p id="rp9-reco-kwc">6,96 kWc</p><p id="rp9-reco-prod">11 480 kWh/an</p><p id="rp9-reco-cover">82 %</p><input id="rp9-need-input" value="12">'
    document.body.appendChild(sonde)
  })
  afterEach(() => { document.getElementById('sonde-1807')?.remove(); vi.restoreAllMocks(); document.head.querySelectorAll('style').forEach((s) => s.remove()) })

  function Coque({ tiroir, deplie }) {
    const [surCarte, setSurCarte] = useState(null)
    const [panneau, setPanneau] = useState(null)
    const [resume, publierResume] = useState(null)
    const valeur = useMemo(() => ({ noeuds: { surCarte, panneau }, prendrePied: () => () => {}, publierResume, tiroir }), [surCarte, panneau, tiroir])
    return (
      <MemoryRouter><ContexteCoque.Provider value={valeur}><div className="cal-coque">
        <div ref={setSurCarte} data-testid="calque" />
        <PanneauEtape titre="Panneaux" refCorps={setPanneau} tiroir={tiroir} deplie={deplie} resume={resume}><EtapePanneaux calepinageId={1807} /></PanneauEtape>
      </div></ContexteCoque.Provider></MemoryRouter>)
  }
  async function ouvrir({ resultat = { simule: false }, tiroir = true, deplie = false } = {}) {
    for (const nom of ['designContext', 'cibleFactures', 'modulesDisponibles', 'entreeElectrique', 'explications', 'couverture']) {
      vi.spyOn(calepinageApi.calepinages, nom).mockResolvedValue({ data: {} })
    }
    vi.spyOn(calepinageApi.calepinages, 'resultat').mockResolvedValue({ data: resultat })
    const r = render(<Coque tiroir={tiroir} deplie={deplie} />)
    const puce = await screen.findByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('12'))
    return { ...r, puce, calque: screen.getByTestId('calque'), corps: r.container.querySelector('.cal-panneau-etape-corps') }
  }
  const PERIMEE = { simule: false, simulation_perimee: true, production: null, pose: null }

  it('sans phrase : rien sur la carte ; les quatre chiffres et leurs « ? » en tête du tiroir', async () => {
    const t = await ouvrir()
    expect(t.calque.querySelector('.cal-pan-puce')).toBeNull()
    expect(t.corps.firstElementChild.contains(t.puce)).toBe(true)
    expect(t.puce).toHaveTextContent('De la consommation')
    expect(within(t.puce).getAllByRole('button', { name: /Pourquoi ce chiffre/ })).toHaveLength(4)
    expect(screen.getByTestId('cal-tiroir-resume')).toHaveTextContent('12 panneaux')
    expect(t.container.querySelector('.cal-tiroir-avis')).toBeNull()
  })

  it('avec phrase : la carte reste libre, la phrase entière est dans le tiroir, la poignée réduite la nomme', async () => {
    const t = await ouvrir({ resultat: PERIMEE })
    await waitFor(() => expect(t.puce).toHaveTextContent('Simulation à refaire : le toit ou un réglage'))
    expect(t.calque.querySelector('.cal-pan-puce')).toBeNull()
    expect(t.container.querySelector('.cal-tiroir-avis').textContent).toBe('Simulation à refaire · toucher pour lire')
    const poignee = screen.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
    expect(document.getElementById(poignee.getAttribute('aria-describedby').split(' ')[0])).toHaveTextContent('Relancez-la à l’étape Les résultats.')
  })

  it('dossier non simulé : la poignée le dit en trois mots, sur une ligne ; la phrase entière reste dans la carte', async () => {
    const phrase = 'estimation pour une pose plein sud (inclinaison 20°) ; votre pose plein sud 10° n’est pas encore simulée, lancez la simulation (étape Résultats)'
    document.getElementById('rp9-reco-prod').textContent = `production ${phrase}`
    const t = await ouvrir()
    await waitFor(() => expect(t.puce).toHaveTextContent('pas encore simulée'))
    expect(t.container.querySelector('.cal-tiroir-phrase')).toBeNull()
    expect(screen.getByTestId('cal-tiroir-resume')).toHaveTextContent('production non simulée')
  })

  it('tiroir ouvert : la poignée ne répète pas l’avis lu juste dessous', async () => {
    const t = await ouvrir({ resultat: PERIMEE, deplie: true })
    await waitFor(() => expect(t.puce).toHaveTextContent('Simulation à refaire'))
    expect(t.container.querySelector('.cal-tiroir-avis')).toBeNull()
  })

  it('ACAL1807 — au téléphone debout : un avis déjà dit par les valeurs ne fait pas une 2e ligne ; Annuler / Rétablir en colonne', async () => {
    const { default: PanneauEtape } = await import('./PanneauEtape')
    const { container } = render(<PanneauEtape titre="Les panneaux" tiroir refCorps={() => {}} refPied={() => {}} resume={[
      { libelle: 'Panneaux', valeur: '4', court: '4 panneaux' }, { libelle: 'Production', valeur: 'simulation en cours', court: 'simulation en cours' },
      { libelle: 'Avis', valeur: 'La simulation est en cours.', court: 'Simulation en cours', avis: true },
    ]}>corps</PanneauEtape>)
    expect(container.querySelector('.cal-tiroir-avis')).toBeNull()
    expect(screen.getByTestId('cal-tiroir-resume')).toHaveTextContent('La simulation est en cours.')
    const { readFileSync } = await import('node:fs')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    expect(css).toMatch(/@media \(max-width: 639px\) \{\s*\.cal-coque [^{]+\.cal-barre-historique\.cal-barre-historique \{\s*flex-direction: column;/)
  })

  it('bureau et tablette : la puce reste sur la carte', async () => {
    const t = await ouvrir({ resultat: PERIMEE, tiroir: false })
    expect(t.calque.contains(t.puce)).toBe(true)
  })

  it('feuilles : dans le tiroir la puce est dans le flux ; alerte « module hors catalogue » sur une rangée au téléphone', async () => {
    const lire = (f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')
    const s = document.createElement('style')
    // jsdom n'évalue pas les largeurs : le bloc téléphone de la tâche est chargé tel quel, sans sa requête.
    const f56 = lire('56-coque-responsive.css')
    const bloc = f56.slice(f56.indexOf('@media', f56.indexOf('ACAL1807 (390 × 664) — rien ne couvre la carte')))
    s.textContent = `${lire('50-coque-atelier.css')}\n${lire('52-etape-panneaux.css')}\n${bloc.slice(bloc.indexOf('{') + 1, bloc.indexOf('\n}\n'))}`
    document.head.appendChild(s)
    const t = await ouvrir()
    expect(getComputedStyle(t.puce).position).toBe('static')
    cleanup()
    const m = monter('toit')
    await m.ecrire(MOTIF)
    const ligne = screen.getByTestId('cal-a-regler-module')
    expect(getComputedStyle(ligne).flexDirection).toBe('row')
    expect(getComputedStyle(ligne.querySelector('.cal-alerte-courte')).display).toBe('inline')
    expect(getComputedStyle(ligne.querySelector('p + p')).height).toBe('1px') // le motif entier attend « En savoir plus »
    m.container.querySelector('.cal-coque-alertes').setAttribute('data-deplie', '1')
    expect(getComputedStyle(ligne.querySelector('.cal-alerte-courte')).display).toBe('none')
    expect(getComputedStyle(ligne.querySelector('p + p')).height).not.toBe('1px')
  })

  it('étape Toit : la note sur la carte ne redit pas le motif que la bande porte déjà ; un autre message y reste', async () => {
    const { container } = render(
      <div className="cal-coque" data-etape="toit"><BandeauAlertes /><StatutCarte /><p id="rp9-pan-module-erreur" hidden /></div>)
    const note = container.querySelector('.cal-coque-statut')
    const dire = (texte) => act(async () => { container.querySelector('#rp9-status').textContent = texte; await Promise.resolve() })
    await dire(MOTIF)
    expect(note).toHaveAttribute('data-repete', '0') // la bande ne dit encore rien : la note est seule à le dire
    const erreur = container.querySelector('#rp9-pan-module-erreur')
    await act(async () => { erreur.textContent = MOTIF; erreur.dataset.code = 'module-absent'; erreur.hidden = false; await Promise.resolve() })
    expect(note).toHaveAttribute('data-repete', '1')
    await dire('Toit tracé.')
    expect(note).toHaveAttribute('data-repete', '0')
  })
})


describe('M4 — au doigt, les liens et le résumé de la carte reçoivent le toucher sur 44 px', () => {
  it('sous pointer: coarse seulement', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    const debut = css.indexOf('M4 — CIBLES-44')
    expect(debut).toBeGreaterThan(-1)
    const bloc = css.slice(debut)
    expect(bloc).toMatch(/@media \(pointer: coarse\) \{\s*\.cal-coque \.cal-pan-lien \{ display: inline-flex; align-items: center; min-height: 44px; \}/)
    expect(bloc).toContain('.cal-pan-puce-omise summary::after { content: \'\'; position: absolute; inset: -26px 0 -2px; }')
    expect(bloc).toContain('@media (pointer: coarse) and (max-width: 639px)')
    expect(bloc).toContain('> p:not(.sr-only):has(> a) { padding-block: 14px; }')
    expect(bloc).toContain('> p a::after { inset: -14px 0; }')
  })
})

describe('ACAL2181 (L94) — la barre du haut à 1280 px', () => {
  // jsdom ignore les requêtes de média : les règles qu'une requête porte sont posées telles quelles, puis lues sur l'écran rendu.
  const poser = (requete) => {
    const css = FEUILLE_COQUE()
    const debut = css.indexOf(`@media ${requete} {\n`)
    expect(debut).toBeGreaterThan(-1)
    const style = document.createElement('style')
    style.textContent = css.slice(css.indexOf('{', debut) + 1, css.indexOf('\n}', debut))
    document.head.appendChild(style)
    return style
  }
  it('l’état garde la largeur du bouton qu’il remplace ; le motif se lit par son début, la suite reste lue', () => {
    const styles = [poser('(min-width: 1024px) and (pointer: fine)'), poser('(min-width: 1024px) and (max-width: 1359px)')]
    const phrase = 'Aucun panneau posé : posez des panneaux à l’étape « Panneaux », puis générez le devis.'
    render(<MemoryRouter><div className="cal-coque"><BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Villa" onExpert={() => {}} onDevis={() => {}}
      refusDevis={phrase} enregistrement={<BarreEnregistrement enregistreLe="2026-12-28T07:40:00Z" libelle="Enregistrer le calepinage" onEnregistrer={() => {}} />} /></div></MemoryRouter>)
    expect(getComputedStyle(screen.getByTestId('cal-enregistrer-calepinage')).minWidth).toBe('11.75rem')
    // L94 (N5) — un calcul d'un autre jour est plus long que la case : il passe à la ligne, il n'élargit pas la case.
    const etat = screen.getByTestId('cal-etat-enregistrement')
    expect([getComputedStyle(etat.parentElement).maxWidth, getComputedStyle(etat).whiteSpace]).toEqual(['11.75rem', 'normal'])
    const motif = screen.getByTestId('cal-devis-refus-connu-haut')
    expect(motif).toHaveTextContent(phrase)
    expect(motif.firstChild.textContent).toBe('Aucun panneau posé')
    expect(getComputedStyle(motif.querySelector('.cal-barre-motif-suite')).position).toBe('absolute')
    styles.forEach((style) => style.remove())
  })
})

describe('M5 — couché, la bulle d’état laisse les boutons de zoom de la carte libres', () => {
  it('« Les panneaux » et « Le toit » panneau replié : la bulle s’arrête avant la colonne du zoom', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    expect(css).toContain('top: 72px; bottom: auto; right: 108px; left: auto; max-width: min(20rem, calc(100% - 108px));')
    const debut = css.indexOf('M5 — BULLE-SUR-ZOOM')
    expect(debut).toBeGreaterThan(-1)
    expect(css.slice(debut, css.indexOf('\n}', debut))).toContain(".cal-coque-statut.cal-coque-statut { right: 108px; }")
  })
})

describe('BandeauAlertes — un pan posé avec un autre panneau que celui du dossier', () => {
  it('le dit à l’étape Panneaux aussi, et « Reposer » clique le geste du script', async () => {
    const surGeste = vi.fn()
    const r = render(
      <div className="cal-coque" data-etape="panneaux">
        <BandeauAlertes calepinageId={null} />
        <div id="rp9-pan-module-ecart" hidden><span id="rp9-pan-module-ecart-texte" />
          <button type="button" id="rp9-pan-module-reposer" onClick={surGeste} /></div>
      </div>)
    expect(screen.queryByTestId('cal-ecart-module')).toBeNull()
    const noeud = r.container.querySelector('#rp9-pan-module-ecart')
    await act(async () => {
      noeud.querySelector('span').textContent = 'Toit nord est posé en 720 W, le dossier déclare 715 W.'
      noeud.dataset.reposable = '1'
      noeud.hidden = false
      await Promise.resolve()
    })
    expect(screen.getByTestId('cal-ecart-module').textContent).toContain('posé en 720 W, le dossier déclare 715 W')
    fireEvent.click(screen.getByRole('button', { name: 'Reposer avec le panneau du dossier' }))
    expect(surGeste).toHaveBeenCalledTimes(1)
  })
})

describe('ACAL1807 — au téléphone, le brouillon reste entier, les AUTRES alertes tiennent derrière « N alertes »', () => {
  const simuler = (telephone) => vi.stubGlobal('matchMedia', (q) => ({
    matches: telephone && q === '(max-width: 599px)', media: q, addEventListener() {}, removeEventListener() {} }))
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })
  const repliees = (c) => [...c.querySelectorAll('[data-repliee]')].map((e) => e.getAttribute('data-testid'))
  const BROUILLON = <div key="b" className="cal-brouillon-bandeau" data-testid="brouillon"><button type="button">Reprendre le brouillon</button></div>
  const SITE = <p key="s" data-testid="pv-sans-gps" data-alerte-nom="position approximative" role="status">Position approximative.</p>
  const AVERT = <ul key="a" data-testid="avert" data-alerte-nom="avertissement du dossier"><li>Aucune géométrie.</li></ul>
  const repli = (c) => c.querySelector('.cal-coque-alertes').getAttribute('data-repli')
  const monter = async (bandeaux) => {
    const r = render(<BandeauAlertes><p className="sr-only">Prêt</p>{bandeaux}</BandeauAlertes>)
    await act(async () => {})
    return r
  }

  it('brouillon + 2 alertes : le brouillon n’est jamais replié, la ligne nomme les deux autres et se déplie', async () => {
    simuler(true)
    const r = await monter([BROUILLON, SITE, AVERT])
    expect(repliees(r.container)).toEqual(['pv-sans-gps', 'avert'])
    expect(repli(r.container)).toBe('brouillon')
    const ligne = screen.getByRole('button', { name: '+2 alertes : position approximative, avertissement du dossier' })
    expect(ligne.getAttribute('aria-expanded')).toBe('false')
    expect(ligne.parentElement.getAttribute('role')).toBe('status')
    expect(ligne.parentElement.getAttribute('aria-label')).toBe('+2 alertes : position approximative, avertissement du dossier')
    await act(async () => { fireEvent.click(ligne) })
    expect(repliees(r.container)).toEqual([])
    expect(screen.getByRole('button', { name: 'Réduire' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('sans brouillon, « Site non localisé » reste affiché à côté de la ligne ; bloquante et « Conception rapide » aussi', async () => {
    simuler(true)
    const r = await monter([SITE, AVERT])
    expect(repliees(r.container)).toEqual(['avert'])
    expect(repli(r.container)).toBe('cote')
    expect(screen.getByRole('button', { name: '+1 alerte : avertissement du dossier' })).toBeTruthy()
    cleanup()
    const bloque = await monter([<div key="c" data-testid="conflit"><p role="alert">Conflit.</p></div>,
      <div key="q" data-testid="cal-conception-rapide" role="status"><p>Conception rapide</p></div>, BROUILLON, AVERT])
    expect(repliees(bloque.container)).toEqual(['avert'])
    expect(repli(bloque.container)).toBe('1')
  })

  it('deux alertes sans rien à garder : « 2 alertes : … » ; sans nom posé, le début du texte le donne', async () => {
    simuler(true)
    await monter([AVERT, <p key="x" data-testid="autre">Cible estimée d’après la facture.</p>])
    expect(screen.getByRole('button', { name: '2 alertes : avertissement du dossier, Cible estimée d’après la facture.' })).toBeTruthy()
  })

  it('les bandeaux de l’atelier portent leur nom : site non localisé (repli sur la ville) et avertissement', async () => {
    simuler(true)
    const contexte = { calepinage: { lead: 5, site_de_repli: { libelle: 'Casablanca', nature: 'ville' } }, geometrie: { source: 'none' }, avertissements: ['Aucune géométrie.'] }
    render(<MemoryRouter><BandeauAlertes><BandeauxAtelier estCalepinage status="" contexte={contexte} siteLocalise={null}
      brouillonPropose={{ layout: { zones: [{ id: 1 }] }, horodatage: '2026-12-23T10:00:00Z', source: 'serveur' }} /></BandeauAlertes></MemoryRouter>)
    await act(async () => {})
    expect(screen.getByRole('button', { name: '+2 alertes : position approximative, avertissement du dossier' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reprendre le brouillon' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Effacer ce brouillon' })).toBeTruthy()
  })

  it('un seul bandeau, ou au-dessus de 600 px : rien n’est replié', async () => {
    simuler(true)
    const un = await monter([BROUILLON])
    expect(repliees(un.container)).toEqual([])
    cleanup()
    simuler(false)
    const large = await monter([BROUILLON, SITE, AVERT])
    expect(repliees(large.container)).toEqual([])
    expect(screen.queryByRole('button', { name: /alerte/ })).toBeNull()
  })

  it('feuille : repli, brouillon sur deux rangées courtes et ligne de 44 px ne valent que sous 600 px', () => {
    const css = FEUILLE_COQUE()
    const bloc = css.slice(css.indexOf('ACAL1807 — plusieurs alertes'))
    expect(bloc).toContain('@media (max-width: 599px)')
    expect(bloc).toContain('> [data-repliee] { display: none !important; }')
    expect(bloc).toContain('.cal-brouillon-long { position: absolute;')
    expect(bloc).toContain('grid-row: 3 !important')
    expect(bloc).toContain('min-height: 44px')
    expect(bloc).toContain("[data-repli='brouillon']")
    expect(bloc).toContain("[data-repli='cote']")
  })
})

describe('L93 — les gestes du devis lié, dits sans ambiguïté', () => {
  it('devis accepté, directeur : « Réviser » et « Passer outre » sont deux boutons séparés, d’aspects différents', () => {
    const onReviser = vi.fn(); const onPasserOutre = vi.fn()
    const lie = { ...exempleContrat('calepinage', 'calepinage_design_context').calepinage.devis_lie, id: 7, statut: 'accepte', conception_franchissable: true }
    render(<BandeauDevisLie contexte={{ calepinage: { devis_lie: lie }, revision_possible: true, permissions: { peut_modifier: true } }}
      onReviser={onReviser} onPasserOutre={onPasserOutre} />)
    const [sur, risque, ...autres] = screen.getAllByRole('button')
    expect(autres).toEqual([])
    expect([sur.textContent, risque.textContent]).toEqual(['Réviser (nouvelle version)', 'Passer outre : resynchroniser le devis accepté'])
    expect(sur.parentElement).toHaveClass('flex', 'gap-6')
    for (const b of [sur, risque]) expect(b).toHaveClass('border', 'px-3')
    expect(sur).toHaveClass('bg-primary')
    expect(risque).not.toHaveClass('bg-primary')
    fireEvent.click(risque)
    expect([onReviser.mock.calls.length, onPasserOutre.mock.calls.length]).toEqual([0, 1])
  })

  it('bouton de l’étape désactivé (variante à choisir) : celui du bandeau l’est aussi, avec la même raison ; démonté, il redevient actif', () => {
    const detail = { ...exempleContrat('calepinage', 'calepinage_detail'), variantes: { total: 2, retenue_id: null } }
    const page = (avecEtape) => (
      <MemoryRouter initialEntries={[`/calepinage/${detail.id}`]}>
        <Routes><Route path="/calepinage/:id" element={<>
          <BarreProjet retour={{ to: '/calepinage', libelle: 'Calepinages' }} titre="Pose" libelleDevis="Resynchroniser le devis" onDevis={vi.fn()} onExpert={vi.fn()} />
          {avecEtape && <BoutonDevis calepinageId={detail.id} detail={detail} />}
        </>} /></Routes>
      </MemoryRouter>)
    const { rerender } = render(page(true))
    const [haut, bas] = [screen.getByTestId('cal-generer-devis-haut'), screen.getByTestId('cal-resynchroniser-devis')]
    expect([haut.disabled, bas.disabled]).toEqual([true, true])
    expect(haut.title).toBe(bas.dataset.motif)
    expect(within(haut.closest('header')).getByRole('status')).toHaveTextContent('Choisissez d’abord une variante retenue.')
    rerender(page(false))
    expect(haut.disabled).toBe(false)
  })
})

describe('L93 (ACAL1833) — la bande à l’étape Résultats', () => {
  it('panneau absent du catalogue dit par deux alertes : repliée, celle qui porte le geste reste seule, sur une ligne de 40 px ; dépliée, tout se lit', async () => {
    const style = document.createElement('style')
    style.textContent = FEUILLE_BANDE()
    document.head.appendChild(style)
    try {
      render(
        <div className="cal-coque" data-etape="resultats">
          <p id="rp9-pan-module-erreur" data-code="module-absent" data-ton="a-regler">{MOTIF}</p>
          <BandeauAlertes>
            <div role="alert" data-testid="refus"><p>Produit 1273 introuvable dans le catalogue.</p></div>
            <div role="alert" data-testid="onduleur"><p>Onduleur : produit 88 introuvable dans le catalogue.</p></div>
          </BandeauAlertes>
        </div>)
      const module = await screen.findByTestId('cal-a-regler-module')
      await waitFor(() => expect(screen.getByTestId('refus')).toHaveAttribute('data-doublon'))
      expect(getComputedStyle(screen.getByTestId('refus')).display).toBe('none')
      expect(screen.getByTestId('onduleur')).not.toHaveAttribute('data-doublon')
      expect(getComputedStyle(module).minHeight).toBe('40px')
      expect(getComputedStyle(module.querySelectorAll('p')[1]).whiteSpace).toBe('nowrap')
      fireEvent.click(screen.getByRole('button', { name: 'En savoir plus' }))
      await waitFor(() => expect(screen.getByTestId('refus')).not.toHaveAttribute('data-doublon'))
    } finally { style.remove() }
  })
})

describe('ACAL1346 — au téléphone, la carte garde sa place sous le doigt quand une ligne du haut s’en va', () => {
  it.each(['1', '0'])('toucher la carte (data-expert=%s) : 33 px perdus en haut sont rendus en marge ; toucher le rail rend la place', (expert) => {
    const [avantRO, avantMQ] = [globalThis.ResizeObserver, window.matchMedia]
    const rappels = []
    globalThis.ResizeObserver = class { constructor(f) { rappels.push(f) } observe() {} unobserve() {} disconnect() {} }
    window.matchMedia = (q) => ({ matches: q === '(max-width: 639px)', addEventListener() {}, removeEventListener() {} })
    try {
      const { container } = render(
        <div className="cal-coque" data-expert={expert}><BandeauAlertes><p>Calcul en cours</p></BandeauAlertes>
          <div className="cal-coque-corps"><nav /><div id="rp9-studio-scene"><canvas /><button id="rp9-undo-point" hidden /></div></div></div>)
      const corps = container.querySelector('.cal-coque-corps')
      let haut = 308
      corps.getBoundingClientRect = () => ({ top: haut + (parseFloat(corps.style.marginTop) || 0) })
      const bouge = (px) => { haut = px; rappels.forEach((f) => f([])); return corps.style.marginTop }
      expect(bouge(275), 'personne ne touche la carte : rien n’est tenu').toBe('')
      bouge(308)
      fireEvent.pointerDown(container.querySelector('canvas'))
      if (expert === '0') { // Guidé : au premier coin les alertes se taisent exprès, la carte prend leur place, puis ne bouge plus
        expect(bouge(182)).toBe('')
        container.querySelector('#rp9-undo-point').hidden = false
        expect([bouge(182), bouge(149)]).toEqual(['', '33px'])
        bouge(308)
      }
      expect([bouge(275), bouge(222), bouge(308), bouge(320), bouge(308)]).toEqual(['33px', '86px', '', '', '12px'])
      fireEvent.pointerDown(container.querySelector('nav'))
      expect(corps.style.marginTop).toBe('')
    } finally { globalThis.ResizeObserver = avantRO; window.matchMedia = avantMQ }
  })
})

describe('L94 (ACAL2166 c4) — au bureau, la carte garde sa place pendant le tracé quand une alerte s’en va', () => {
  it('68 px rendus en marge entre deux coins ; l’appui sur le rail ne la rend pas, le clic si ; le contour fermé la rend aussi', async () => {
    const [avantRO, avantMQ] = [globalThis.ResizeObserver, window.matchMedia]
    const rappels = []
    globalThis.ResizeObserver = class { constructor(f) { rappels.push(f) } observe() {} unobserve() {} disconnect() {} }
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
    try {
      const { container } = render(
        <div className="cal-coque" data-expert="1"><BandeauAlertes><p>Calcul de la conception du lead en cours.</p></BandeauAlertes>
          <div className="cal-coque-corps"><nav /><div id="rp9-studio-scene"><canvas /><p id="rp9-etat-vide" /></div></div></div>)
      const corps = container.querySelector('.cal-coque-corps')
      let haut = 156
      corps.getBoundingClientRect = () => ({ top: haut + (parseFloat(corps.style.marginTop) || 0) })
      const bouge = (px) => { haut = px; rappels.forEach((f) => f([])); return corps.style.marginTop }
      expect(bouge(88), 'personne ne trace : rien n’est tenu').toBe('')
      bouge(156)
      fireEvent.pointerDown(container.querySelector('canvas'))
      expect(bouge(88)).toBe('68px')
      fireEvent.pointerDown(container.querySelector('nav'))
      expect(corps.style.marginTop).toBe('68px')
      fireEvent.click(container.querySelector('nav'))
      expect(corps.style.marginTop).toBe('')
      bouge(156)
      fireEvent.pointerDown(container.querySelector('canvas'))
      expect(bouge(88)).toBe('68px')
      container.querySelector('#rp9-etat-vide').hidden = true
      await waitFor(() => expect(corps.style.marginTop).toBe(''))
    } finally { globalThis.ResizeObserver = avantRO; window.matchMedia = avantMQ }
  })
})

describe('L94 (V3, ACAL935) — une quantité tapée à la main se corrige dans le devis', () => {
  const refus = (detail) => ({ statut: 'brouillon', changements: [], refus_confirmation: { code: 'quantite_a_corriger', detail, bloquants: [], derogation_possible: false } })
  const rendre = (apercu) => render(<MemoryRouter><ApercuResync apercu={apercu} calepinageId={7} devisId={42} onConfirmer={() => {}} onAnnuler={() => {}} /></MemoryRouter>)
  it('le lien ouvre le devis en modification sur la ligne nommée par le refus, jamais l’étape Électrique', () => {
    rendre(refus("Ce devis chiffre 10 panneaux, le calepinage en pose 23. La quantité de « Panneau d'essai 710 W » a été saisie à la main."))
    const lien = screen.getByTestId('cal-devis-resync-regler')
    expect(lien).toHaveTextContent('Corriger la quantité dans le devis')
    expect(lien).toHaveAttribute('href', `/ventes/devis/nouveau?edit=42&ligne=${encodeURIComponent("Panneau d'essai 710 W")}`)
  })
  it('aucune ligne nommée : le devis seul', () => {
    rendre(refus('Ce devis chiffre 10 panneaux.'))
    expect(screen.getByTestId('cal-devis-resync-regler')).toHaveAttribute('href', '/ventes/devis/nouveau?edit=42')
  })
})

describe('L94 (W4, L93G-24) — en Expert, le toit se cadre entre les boutons des deux bords de la carte', () => {
  // Boîtes relevées à 1440 × 900 : carte 108-1024, boussole 120-168, « Plein écran » 120-164, zoom 962-1008.
  const monter = (expert, largeur = 916) => {
    document.body.innerHTML = `<div class="cal-coque" data-expert="${expert}"><div id="rp9-map"></div><div id="rp9-compass"></div>`
      + '<button class="cal-carte-plein-ecran"></button><div class="maplibregl-ctrl-top-right"></div></div>'
    const poser = (sel, left, top, width, height) => { document.querySelector(sel).getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height }) }
    poser('#rp9-map', 108, 316, largeur, 516)
    poser('#rp9-compass', 120, 329, 48, 48)
    poser('.cal-carte-plein-ecran', 120, 389, 44, 44)
    poser('.maplibregl-ctrl-top-right', 962, 333, 46, 196)
    const { gauche, droite } = margesCouvertes(document)
    return { gauche, droite }
  }
  afterEach(() => { document.body.innerHTML = '' })
  it('marge gauche au-delà de la boussole, marge droite avant le zoom ; en Guidé et au téléphone, rien ne change', () => {
    expect(monter('1')).toEqual({ gauche: 168 - 108 + 8, droite: 1024 - 962 + 8 })
    expect(monter('0')).toEqual({ gauche: 0, droite: 0 })
    expect(monter('1', 390)).toEqual({ gauche: 0, droite: 0 })
    expect(monter('1', 756).gauche, 'carte de 756 px, fenêtre de 1280').toBe(68)
  })
})

describe('L93F-7 (ACAL935) — devis envoyé à quantité tapée : le refus se lit seul, sans annoncer de version', () => {
  it('le refus nomme « Quantité », aucun bouton « Créer la version »', () => {
    const detail = 'Ce devis chiffre 10 panneaux, le calepinage en pose 12 : corrigez le champ « Quantité ».'
    const apercu = { statut: 'envoye', reference: 'DEV-1', version_creee: null, changements: [], refus_confirmation: { code: 'quantite_a_corriger', detail, bloquants: [], derogation_possible: false } }
    render(<MemoryRouter><ApercuResync apercu={apercu} onConfirmer={() => {}} onAnnuler={() => {}} /></MemoryRouter>)
    expect(screen.getByTestId('cal-devis-resync-statut')).toHaveTextContent('Devis DEV-1 — Ce devis a déjà été envoyé : il ne change pas, et aucune version ne sera créée.')
    expect(screen.getByTestId('cal-devis-resync-refus')).toHaveTextContent('« Quantité »')
    expect(screen.queryByTestId('cal-devis-resync-confirmer')).toBeNull()
  })
})
