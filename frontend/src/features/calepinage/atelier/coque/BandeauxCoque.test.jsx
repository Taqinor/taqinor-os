/* Nouveau fichier car : BandeauxCoque.jsx n'avait aucun module de test voisin (ACAL1980).
   Le script du constructeur ne tourne pas sous vitest : le noeud qu'il écrit (`#rp9-pan-module-erreur`, marqué
   `data-ton="a-regler"` par zones.ts::direRefusModule) est posé à la main, comme il l'écrit ; la bande est jugée sur
   ce qu'elle LIT et CLIQUE. */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'
import { BandeauAlertes, StatutCarte } from './BandeauxCoque'
import { SCENE_COURTE_PX, SCENE_COURTE_RETOUR_PX, hauteurSceneUtile, margesCouvertes, sceneEstCourte, sceneEstMinuscule, SCENE_MINUSCULE_PX, SCENE_MINUSCULE_RETOUR_PX } from './cadrageZoneLibre'
import { CarteSoleil } from './etapes/EtapePanneaux'
import { publierLecturePret } from '../../commun/lecturePretAEnvoyer'
import { readFileSync } from 'node:fs'
import { MemoryRouter } from 'react-router-dom'
import CoqueAtelier from './CoqueAtelier'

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

  it('carte de 200 px, pièces de 266 px : normale, 64 px libres ; courte, la zone libre descend à 24 px (le toit sort de dessous les pièces)', () => {
    poser('0')
    const normale = margesCouvertes(document)
    expect(normale.haut + normale.bas).toBeLessThanOrEqual(200 - 64)
    poser('1')
    const courte = margesCouvertes(document)
    expect(courte.haut + courte.bas).toBeGreaterThan(200 - 64)
    expect(courte.haut + courte.bas).toBeLessThanOrEqual(200 - 24)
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
    render(<div className="cal-coque" data-expert="0" data-scene-courte={courte}>
      <CarteSoleil><p data-testid="legende">Légende</p></CarteSoleil></div>)
    return { puce: screen.getByTestId('cal-carte-soleil').querySelector('.cal-soleil-puce'), legende: screen.getByTestId('legende') }
  }
  const affiche = (el) => getComputedStyle(el).display

  it('scène courte : la puce s’affiche, la légende est repliée ; un toucher la montre, un second la replie', () => {
    const { puce, legende } = monter('1')
    expect(affiche(puce)).not.toBe('none')
    expect(affiche(legende)).toBe('none')
    fireEvent.click(puce)
    expect(affiche(legende)).not.toBe('none')
    fireEvent.click(puce)
    expect(affiche(legende)).toBe('none')
  })

  it('scène normale : pas de puce, la légende reste affichée comme avant', () => {
    const { puce, legende } = monter('0')
    expect(affiche(puce)).toBe('none')
    expect(affiche(legende)).not.toBe('none')
  })
})

/* ACAL2114 — scène MINUSCULE (moins de 110 px) : la pastille d'état cède sa bande, le geste passe avant l'information. */
describe('ACAL2114 — scène minuscule : seuil, drapeau, bande de la pastille', () => {
  const avant = window.matchMedia
  afterEach(() => { window.matchMedia = avant; cleanup() })
  const telephone = (oui) => { window.matchMedia = vi.fn(() => ({ matches: oui, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) }

  it('sous 110 px, minuscule ; entre 110 et 150 px, l’état précédent tient ; hors téléphone ou sans mesure, jamais', () => {
    expect(sceneEstMinuscule(SCENE_MINUSCULE_PX - 1, false, true)).toBe(true)
    expect(sceneEstMinuscule(SCENE_MINUSCULE_PX, false, true)).toBe(false)
    expect(sceneEstMinuscule(SCENE_MINUSCULE_RETOUR_PX - 1, true, true)).toBe(true)
    expect(sceneEstMinuscule(SCENE_MINUSCULE_RETOUR_PX, true, true)).toBe(false)
    expect(sceneEstMinuscule(60, false, false)).toBe(false)
    expect(sceneEstMinuscule(0, true, true)).toBe(false)
  })

  it('la coque porte `data-scene-minuscule` à 80 px, la garde jusqu’à 150 px, la perd au-delà ; `data-scene-courte` reste posé', () => {
    telephone(true)
    const r = render(<div className="cal-coque" data-etape="toit"><BandeauAlertes /><div id="rp9-studio-scene" /></div>)
    const coque = r.container.querySelector('.cal-coque')
    const scene = r.container.querySelector('#rp9-studio-scene')
    const regler = (h) => { boite(scene, [0, 100, 390, 100 + h]); act(() => { window.dispatchEvent(new Event('resize')) }) }
    regler(80)
    expect(coque.getAttribute('data-scene-minuscule')).toBe('1')
    expect(coque.getAttribute('data-scene-courte')).toBe('1')
    regler(130)
    expect(coque.getAttribute('data-scene-minuscule')).toBe('1')
    regler(SCENE_MINUSCULE_RETOUR_PX + 10)
    expect(coque.hasAttribute('data-scene-minuscule')).toBe(false)
    expect(coque.getAttribute('data-scene-courte')).toBe('1')
    r.unmount()
    expect(coque.hasAttribute('data-scene-courte')).toBe(false)
  })

  it('feuille 56 : scène courte, la pastille reste dans sa bande sur une ligne ; minuscule, elle cède sa bande ; normale, rien ne change', () => {
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    document.head.appendChild(style)
    try {
      const monter = (attrs) => {
        document.body.innerHTML = `<div class="cal-coque" data-etape="toit" ${attrs}><div id="rp9-studio-scene">
          <div class="cal-coque-statut" data-masque="0"><span id="rp9-status">Coin 2 placé</span></div>
          <div class="cal-coque-sur-carte"><div class="cal-barre-outils-carte"></div></div></div></div>`
        return { pastille: document.querySelector('.cal-coque-statut'), barre: document.querySelector('.cal-barre-outils-carte') }
      }
      let t = monter('')
      expect(getComputedStyle(t.pastille).display).not.toBe('none')
      t = monter('data-scene-courte="1"')
      expect(getComputedStyle(t.pastille).display).not.toBe('none') // la bande est gardée
      expect(getComputedStyle(t.barre).bottom).toBe('8px')
      t = monter('data-scene-courte="1" data-scene-minuscule="1"')
      expect(getComputedStyle(t.pastille).display).toBe('none')
      t = monter('')
      expect(getComputedStyle(t.barre).bottom).not.toBe('8px')
    } finally {
      style.remove(); document.body.innerHTML = ''
    }
  })
})

/* ACAL2114 / rangée d'adresse — scène courte, étape Toit sans toit tracé, bandeau « Brouillon d'un autre poste » : la rangée
   d'adresse entre dans le flux sous la pastille (elle ne tombe plus sur la barre d'outils) et le bandeau se resserre. La
   feuille 56 est la vraie ; le bandeau est rendu avec les classes de ToitureDesign.jsx (jsdom ne pose aucune boîte). */
describe('Lot 48 — rangée d’adresse et bandeau « Brouillon d’un autre poste » en scène courte', () => {
  const monter = (attrs) => {
    const style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/56-coque-responsive.css`, 'utf8')
    document.head.appendChild(style)
    document.body.innerHTML = `<div class="cal-brouillon-bandeau" data-testid="cal-brouillon-bandeau"><p>Brouillon d’un autre poste</p>
      <p data-testid="cal-brouillon-detail" class="hidden">Détail</p><button data-testid="cal-brouillon-detail-toggle">Voir le détail</button>
      <div class="cal-brouillon-actions"><button>Reprendre</button><button>Effacer</button></div></div>
      <div class="cal-coque" data-etape="toit" data-avance="0" data-sans-toit="1" ${attrs}><div id="rp9-studio-scene" class="cal-coque-scene">
      <div class="cal-coque-statut" data-masque="0"><span id="rp9-status">Localisez le site</span></div>
      <form id="rp9-search"></form><div class="cal-coque-sur-carte"></div></div></div>`
    return { style, recherche: document.getElementById('rp9-search'), couche: document.querySelector('.cal-coque-sur-carte'),
      bandeau: document.querySelector('.cal-brouillon-bandeau'), statut: document.querySelector('.cal-coque-statut') }
  }
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })

  it('scène courte : la rangée d’adresse est dans le flux (plus absolue), sous la pastille ; le bandeau passe en rangées resserrées', () => {
    const t = monter('data-scene-courte="1"')
    expect(getComputedStyle(t.recherche).position).toBe('relative')
    expect(getComputedStyle(t.recherche).order).toBe('-1')
    expect(getComputedStyle(t.statut).order).toBe('-2') // la pastille garde la première place
    expect(getComputedStyle(t.bandeau).display).toBe('flex')
    expect(getComputedStyle(t.bandeau).padding).toBe('6px 12px')
    expect(getComputedStyle(t.bandeau.querySelector('.cal-brouillon-actions button')).minHeight).toBe('44px') // cibles de 44 px gardées
    expect(document.querySelector('[data-testid="cal-brouillon-detail-toggle"]')).toBeTruthy() // rien n'est retiré
  })

  it('scène normale : ni la rangée ni le bandeau ne changent', () => {
    const t = monter('')
    expect(getComputedStyle(t.recherche).position).not.toBe('relative')
    expect(getComputedStyle(t.bandeau).display).not.toBe('flex')
  })
})
