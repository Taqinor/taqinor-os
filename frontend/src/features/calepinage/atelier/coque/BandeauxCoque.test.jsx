/* Nouveau fichier car : BandeauxCoque.jsx n'avait aucun module de test voisin (ACAL1980).
   Le script du constructeur ne tourne pas sous vitest : le noeud qu'il écrit (`#rp9-pan-module-erreur`, marqué
   `data-ton="a-regler"` par zones.ts::direRefusModule) est posé à la main, comme il l'écrit ; la bande est jugée sur
   ce qu'elle LIT et CLIQUE. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { render, screen, cleanup, act, fireEvent, within, waitFor } from '@testing-library/react'
import { BandeauAlertes, StatutCarte } from './BandeauxCoque'
import { SCENE_COURTE_PX, SCENE_COURTE_RETOUR_PX, hauteurSceneUtile, margesCouvertes, RESERVE_PASTILLE_CHAINE_PX, sceneEstCourte, placementTelephone, TOIT_MIN_PX, ORDRE_DE_REPLI,
  PART_CADRAGE_TELEPHONE, ZONE_TOIT_MIN_PX, HAUTEUR_PUCE_PX, hauteurSuffisante, placementPile, PILE_ZOOM_PX, PILE_PLEIN_ECRAN_PX,
  PILE_BOUSSOLE_PX, PILE_BOUSSOLE_DECALAGE_PX, cadrerDansZoneLibre } from './cadrageZoneLibre'
import { PART_VOLUME_ATELIER, apiCamera } from '@roofpro/cadrageToit'
import EtapePanneaux, { CarteSoleil } from './etapes/EtapePanneaux'
import { publierLecturePret } from '../../commun/lecturePretAEnvoyer'
import { readFileSync } from 'node:fs'
import { MemoryRouter, useLocation } from 'react-router-dom'
import calepinageApi from '../../../../api/calepinageApi'
import { Combobox } from '../../../../ui/Combobox'
import BandeauDevisLie from './BandeauDevisLie'
import CoqueAtelier from './CoqueAtelier'
import AtelierCoque from './AtelierCoque'
import { partSelonLaSimulation } from './etapes/panneaux/sources'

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

/* ACAL2076 (R87 D8) — la VRAIE coque montée (Expert, `?onglet=production`), sous les VRAIES feuilles de style du panneau
   (50-coque-atelier.css : le corps du panneau est une colonne flex ; 54-etape-resultats.css : la règle d'ordre). jsdom ne
   dispose rien : l'ordre visuel est recalculé comme le ferait un conteneur flex (propriété `order`, puis ordre du DOM). */
describe('ACAL2076 — Expert, étape Résultats : les onglets de résultat paraissent avant les groupes Toit et Pose', () => {
  const FEUILLES = ['50-coque-atelier.css', '54-etape-resultats.css']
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

  it('ACAL2076 — jumeau : Expert à l’étape Toit, l’ordre reste Toit, Pose, onglets', () => {
    const { visibles } = monterCoque('?mode=expert&onglet=pente')
    expect(screen.getByTestId('cal-coque')).toHaveAttribute('data-etape', 'toit')
    expect(visibles).toEqual(['toit', 'pose', 'onglets'])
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

  // ACAL1807 — fenêtre courte : la puce de Panneaux qui ne fait que redire la poignée du tiroir quitte la carte.
  it('fenêtre courte : la puce de Panneaux sans phrase, redite par la poignée, se replie ; une phrase ou une poignée vide la gardent', () => {
    telephone(true)
    const t = monterCoque()
    const puce = t.coque.querySelector('.cal-sur-carte-resume')
    const tiroir = t.coque.querySelector('.cal-panneau-etape')
    const remesurer = () => act(() => { window.dispatchEvent(new Event('resize')) })
    puce.classList.add('cal-pan-puce')
    remesurer()
    expect(t.coque.getAttribute('data-pl-resume')).toBe('posee') // poignée sans les valeurs : la puce reste
    tiroir.insertAdjacentHTML('beforeend', '<span class="cal-tiroir-resume">2 panneaux</span>')
    remesurer()
    expect(t.coque.getAttribute('data-pl-resume')).toBe('masquee')
    puce.insertAdjacentHTML('beforeend', '<p class="cal-pan-puce-phrase">Simulation à refaire.</p>')
    remesurer()
    expect(t.coque.getAttribute('data-pl-resume')).toBe('posee') // un avertissement ne se tait jamais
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
        expect(scene.style.getPropertyValue('--cal-pl-consigne')).toBe(`${8 + 44 + 8}px`)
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

/* Lot 69, P90-12 — à 1024 × 768, le lecteur du soleil partait à droite de la légende avec un curseur à largeur fixe : « Été »
   passait sous le volet de l'étape. jsdom n'évalue pas `@media` : on lit la requête dans le CSSOM, puis on pose ses règles
   sur les VRAIES feuilles ; la largeur se revoit à l'écran. */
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
describe('ACAL2166 — feuille 42 : en Expert sur bureau bas, la carte du Toit garde 160 px', () => {
  it('min-width 1024 et max-height 740 : min-height 160 px sur la carte, le centre défile', () => {
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/42-trace-toit.css`, 'utf8')
    const bloc = css.split('@media (min-width: 1024px) and (max-height: 740px) {')[1] ?? ''
    expect(bloc).toMatch(/\[data-etape='toit'\]\[data-expert='1'\] \.cal-coque-centre \{ overflow-y: auto; \}/)
    expect(bloc).toMatch(/\[data-etape='toit'\]\[data-expert='1'\] \.cal-coque-scene \{ flex: 1 0 auto; \}/)
    expect(bloc).toMatch(/\.rp9-map-wrap:not\(\[data-plein-ecran='1'\]\) \{ min-height: 160px; \}/)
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

/* Lot 69, ACAL1807 et N4 — au téléphone, le toit d'abord. jsdom n'évalue pas les requêtes de largeur : on lit la feuille,
   on exige que TOUT y soit sous 600 px, puis on joue ses règles avec les vraies feuilles de la coque ; l'écran mesure. */
describe('Lot 69 — téléphone : carte de chiffres et bandeau de brouillon rendent la carte du toit', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  const poser = (texte) => {
    const s = document.createElement('style')
    s.textContent = texte
    document.head.appendChild(s)
    return s
  }
  const jouer = () => {
    const lire = (f) => readFileSync(`${globalThis.process.cwd()}/src/${f}`, 'utf8')
    poser(lire('styles/calepinage/50-coque-atelier.css'))
    poser(lire('styles/calepinage/56-coque-responsive.css'))
    const feuille = poser(lire('features/calepinage/atelier/coque/telephone.css'))
    const regles = Array.from(feuille.sheet.cssRules)
    expect(regles.map((r) => r.media?.mediaText)).toEqual(['(max-width: 600px)'])
    feuille.textContent = Array.from(regles[0].cssRules).map((r) => r.cssText).join('\n')
  }
  const vu = (s) => getComputedStyle(document.querySelector(s)).display
  const puce = (dedans) => `<div class="cal-coque" data-etape="panneaux" data-expert="0" data-pl="1">
    <aside><span class="cal-tiroir-resume">12 panneaux · 8,58 kWc</span></aside><div class="cal-coque-sur-carte">
    <div class="cal-pan-puce"><div class="cal-indicateur cal-pan-puce-garde" id="chiffre">12</div>${dedans}</div></div></div>`

  it('étape Panneaux : la carte qui ne ferait que répéter la poignée du tiroir n’est pas peinte', () => {
    jouer()
    document.body.innerHTML = puce('')
    expect(vu('.cal-pan-puce')).toBe('none')
  })

  it('une phrase reste lue sur la carte ; seuls les chiffres répétés la quittent', () => {
    jouer()
    document.body.innerHTML = puce('<p class="cal-pan-puce-phrase">Hors ligne.</p>')
    expect(vu('.cal-pan-puce')).not.toBe('none')
    expect(vu('.cal-pan-puce-phrase')).not.toBe('none')
    expect(vu('#chiffre')).toBe('none')
  })

  it('bandeau du brouillon : les deux actions et « Voir le détail » sur une seule rangée', () => {
    jouer()
    document.body.innerHTML = `<div class="cal-coque" data-pl="1"><div class="cal-coque-alertes" data-deplie="0">
      <div class="cal-coque-alertes-contenu"><div class="cal-brouillon-bandeau"><p class="cal-brouillon-titre">Brouillon</p>
      <button data-testid="cal-brouillon-detail-toggle" aria-expanded="false">Voir le détail</button>
      <div class="cal-brouillon-actions"><button class="cal-brouillon-bouton" id="a">Reprendre</button>
      <button class="cal-brouillon-bouton" id="b">Effacer</button></div></div></div></div></div>`
    const rangee = (s) => getComputedStyle(document.querySelector(s))
    for (const s of ['#a', '#b']) expect(rangee(s).gridRow || rangee(s).gridRowStart).toMatch(/^2/)
  })
})
