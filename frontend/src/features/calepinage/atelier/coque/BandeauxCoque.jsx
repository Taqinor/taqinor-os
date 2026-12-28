import { useEffect, useRef, useState } from 'react'
import { BuilderStatut } from '../BuilderPose'
import './tablette.css'
import {
  ECART_PX, HAUTEUR_STATUT_DOUBLE_PX, HAUTEUR_STATUT_PX, PIECES_BAS, PIECES_HAUT, hauteurSceneUtile, hauteurSuffisante, placementPile, placementTelephone, sceneEstCourte,
} from './cadrageZoneLibre'

/* ============================================================================
   COQUE — CE QUI CONCERNE LE CALEPINAGE ENTIER, HORS DU PANNEAU D'ÉTAPE.
   - <BandeauAlertes> : brouillon trouvé, lecture seule, dérive du GPS, conception
     rapide, blocages d'enregistrement / conflit — UNE bande compacte sous le bandeau
     du projet (une ligne de texte, ses boutons à droite) ; « En savoir plus » déplie
     l'explication longue. Les composants (et leurs hooks `data-testid`) sont rendus
     tels quels : seule leur mise en page change. Sans alerte, la bande ne se voit pas.
     Le panneau d'étape commence donc à « Étape N sur 5 », comme la maquette.
   - <StatutCarte> : la ligne d'état du constructeur (`#rp9-status`, écrite par le
     script : « Imagerie satellite indisponible — fond neutre… ») en petite pastille en
     bas à DROITE de la carte (aucun calque des maquettes n'y est), fermable ; un
     nouveau message la rouvre (rien n'est caché pour de bon).
   ========================================================================== */

/* ACAL1907 — au bureau la carte est plein écran SOUS le bandeau d'alertes, et ses contrôles (pile de zoom, plein écran,
   boussole) sont posés à `--cal-libre-haut` : quand une alerte pousse le rail et le panneau vers le bas, ils restaient sous elle
   (le « + » caché). La hauteur occupée par la bande (+ les 16 px d'écart de la coque) est publiée sur la coque,
   `--cal-alertes-h`, que 56-coque-responsive.css ajoute à `--cal-libre-haut`. 0 sans alerte. */
export const ECART_COQUE_PX = 16
function usePublierHauteurAlertes(ref) {
  useEffect(() => {
    const bande = ref.current
    const coque = bande?.closest?.('.cal-coque')
    if (!bande || !coque) return undefined
    const publier = () => {
      const h = bande.offsetHeight
      coque.style.setProperty('--cal-alertes-h', h > 0 ? `${h + ECART_COQUE_PX}px` : '0px')
    }
    publier()
    const obs = typeof ResizeObserver === 'function' ? new ResizeObserver(publier) : null
    obs?.observe(bande)
    return () => { obs?.disconnect(); coque.style.removeProperty('--cal-alertes-h') }
  }, [ref])
}

/* ACAL1346 — au téléphone, la carte ne remonte pas sous le doigt : une ligne du bandeau du haut (motif du devis, alerte de calcul) qui
   part après un toucher la faisait monter de 33 à 53 px, et le toucher suivant tombait sur « Annuler le dernier point ». Dès qu'on
   touche la scène, sa place est TENUE : ce que le haut perd est rendu en marge du corps, avant l'image suivante. Un toucher
   ailleurs (rail, bandeau, alertes, panneau) ou une rotation rend la place. En Guidé, les alertes se taisent exprès au premier coin
   pour agrandir la carte (R45-1, feuille 56) : la place n'est tenue qu'une fois ce coin posé.
   L94 (ACAL2166 c4) — à la tablette et au bureau, pareil pendant le TRACÉ (tant que la consigne est là) : « Calcul de la conception
   du lead en cours. », effacé à la réponse du serveur, faisait monter la carte de 68 px entre deux coins. Le contour fermé rend la
   place (la carte est recadrée au même moment) ; ailleurs elle se rend au CLIC, jamais à l'appui : le rail glisserait sous la souris. */
function useCarteTenue(ref) {
  useEffect(() => {
    const coque = ref.current?.closest?.('.cal-coque')
    const corps = coque?.querySelector('.cal-coque-corps')
    if (!corps || typeof window.matchMedia !== 'function') return undefined
    let tenu = null
    let touchee = false
    let marge = 0
    const poser = (px) => { if (px !== marge) { marge = px; corps.style.marginTop = px > 0 ? `${px}px` : '' } }
    const naturel = () => corps.getBoundingClientRect().top - coque.getBoundingClientRect().top + coque.scrollTop - marge
    const telephone = () => window.matchMedia(TELEPHONE).matches
    const enTrace = () => Boolean(coque.querySelector('#rp9-etat-vide:not([hidden])'))
    const tenir = () => {
      if (!telephone() && !enTrace()) return
      const trace = coque.querySelector('#rp9-undo-point')
      if (!touchee || (tenu == null && telephone() && coque.getAttribute('data-expert') !== '1' && (!trace || trace.hidden))) return
      const haut = naturel()
      tenu = Math.max(tenu ?? haut, haut)
      poser(Math.round(tenu - haut))
    }
    const rendre = () => { tenu = null; touchee = false; poser(0) }
    const toucher = (e) => {
      if (e.target?.closest?.('#rp9-studio-scene')) { touchee = true; tenir() } else if (telephone()) rendre()
    }
    const cliquer = (e) => { if (!telephone() && !e.target?.closest?.('#rp9-studio-scene')) rendre() }
    const fermeture = typeof MutationObserver === 'function' ? new MutationObserver(() => { if (tenu != null && !telephone() && !enTrace()) rendre() }) : null
    const scene = coque.querySelector('#rp9-studio-scene')
    if (scene) fermeture?.observe(scene, { subtree: true, attributes: true, attributeFilter: ['hidden'] })
    coque.addEventListener('click', cliquer)
    const obs = typeof ResizeObserver === 'function' ? new ResizeObserver(tenir) : null
    for (const el of coque.querySelectorAll('.cal-barre-projet, .cal-coque-alertes')) obs?.observe(el)
    coque.addEventListener('pointerdown', toucher, { capture: true, passive: true })
    window.addEventListener('resize', rendre)
    return () => { obs?.disconnect(); fermeture?.disconnect(); coque.removeEventListener('click', cliquer); coque.removeEventListener('pointerdown', toucher, { capture: true }); window.removeEventListener('resize', rendre); rendre() }
  }, [ref])
}

/* Lot 49 « téléphone » — la coque applique LE placement (cadrageZoneLibre.js::placementTelephone) : elle mesure la boîte utile
   (haut de la scène → haut du tiroir) et la hauteur de chaque pièce posée sur la scène, puis publie le résultat :
   `data-pl="1"`, `data-pl-<pièce>="posee|compacte|puce|masquee"` et `data-pl-libre="haut,bas"` sur la coque (la feuille 56
   replie ; margesCouvertes cadre le toit dans la zone libre ; usePlanALEntreeDEtape recadre quand elle change),
   `--cal-pl-<pièce>` (px depuis le haut de la scène, ou depuis le bas de la boîte), `--cal-statut-bande` et
   `--cal-pl-dessous` (hauteur du tiroir sur la scène) sur la scène. Au téléphone seulement, hors plein écran et présentation ;
   rien n'est réécrit qui n'a pas changé. Lot 48 (ACAL1982) : `data-scene-courte` reste, pour le seul bandeau d'alertes. */
const TELEPHONE = '(max-width: 639px)'
const FENETRE_COURTE = '(max-height: 700px)' // ACAL1807 : le soleil se replie en puce (placementTelephone, replieSoleil)
/* Rejeu 18 — la pile de zoom (+, −, puce plein écran) et la boussole suivent la MÊME décision (cadrageZoneLibre.js::placementPile)
   au téléphone (dans la zone libre du placement, au-dessus du tiroir) et à la tablette (sous les pièces du haut qui croisent
   sa colonne) : `data-pile="posee|compacte|masquee"`, `data-pile-boussole` et `--cal-pile-haut` (px depuis le haut du
   haut de la carte `.maplibregl-map`) sur la coque ; la feuille 56 les pose. Rien ailleurs, ni en plein écran. */
const TABLETTE = '(min-width: 640px) and (max-width: 1023px)'
const DECALAGE_PILE_TABLETTE_PX = 74 // feuille 56 : `calc(var(--cal-libre-haut) + 74px)`, la place de la pile sans obstacle
// `--cal-libre-haut` résolu par le navigateur (« 92px » ou « calc(92px + 0px) ») ; null si illisible.
function pxDe(valeur) {
  const v = String(valeur ?? '').trim()
  const m = v.match(/^(?:calc\(\s*)?(-?\d+(?:\.\d+)?)px(?:\s*\+\s*(-?\d+(?:\.\d+)?)px\s*\))?$/)
  return m ? Number(m[1]) + Number(m[2] ?? 0) : null
}
const SELECTEURS_PIECES = {
  statut: '#rp9-studio-scene > .cal-coque-statut',
  adresse: '#rp9-studio-scene > #rp9-search',
  consigne: '#rp9-studio-scene #rp9-etat-vide',
  // B62-G5-F1 (ACAL1272 c4) — Expert seulement (lirePieces) : en guidé, la feuille 56 garde la barre au-dessus du tiroir (ACAL1808).
  trace: ".rp9-map-wrap:not([data-plein-ecran='1']) > div:has(> #rp9-finish)",
  bulle: '.cal-coque-sur-carte .cal-toit-bulle',
  resume: '.cal-coque-sur-carte :is(.cal-sur-carte-resume, .cal-pan-puce, .cel-pastille)',
  legende: '.cal-coque-sur-carte .cel-legende',
  outils: '.cal-coque-sur-carte .cal-barre-outils-carte',
  raccorder: '.cal-coque-sur-carte .cel-barre',
  lecteur: '.cal-carte-soleil > .cal-pan-lecteur',
  soleil: '.cal-carte-soleil > .cal-pan-legende',
}
// Hauteurs de repli (px) d'une pièce que le placement a repliée (display: none) et qu'on n'a pas encore vue posée.
const HAUTEURS_PAR_DEFAUT = { trace: 44, adresse: 56, consigne: 48, bulle: 60, resume: 62, legende: 40, outils: 56, raccorder: 56, lecteur: 56, soleil: 54 }
/* B20 (ACAL2166 c4) — « Terminer le tracé » n'arrive qu'au 3e coin ; sous 474 px les deux boutons (326 px, feuille 56 : largeur
   − 148 px) prennent alors deux rangées et la consigne descendait de 52 px. Leur place à DEUX est tenue dès l'ouverture. */
const TRACE_DEUX_RANGEES_PX = 44 + 8 + 44
const LARGEUR_UNE_RANGEE_PX = 326 + 148
const NOMS_PIECES = [...PIECES_HAUT, ...PIECES_BAS]

function lirePieces(coque, cache) {
  const pieces = {}
  let avantPremierCoin = false
  for (const [nom, sel] of Object.entries(SELECTEURS_PIECES)) {
    if (nom === 'trace' && coque.getAttribute('data-expert') !== '1') continue
    // En Expert le formulaire d'adresse est dans le flux, pas flottant : le masquer laissait un vide à sa place au-dessus de la carte.
    if (nom === 'adresse' && coque.getAttribute('data-expert') === '1') continue
    const el = [...coque.querySelectorAll(sel)].find((e) => !e.closest('[hidden]'))
    if (!el) continue
    if (nom === 'statut') {
      const texte = el.querySelector('#rp9-status')
      const present = el.getAttribute('data-masque') === '0' && Boolean(texte?.textContent?.trim()) && texte.getAttribute('data-contredit') !== '1' && el.getAttribute('data-repete') !== '1'
      // TEL-ENTETE — avec l'avertissement de pans superposés, la pastille porte deux textes empilés : bande haute (CSS 56).
      const deux = el.querySelector('#rp9-superposition:not([hidden]):not(:empty)')
      if (present) pieces.statut = { present, hauteur: deux ? HAUTEUR_STATUT_DOUBLE_PX : HAUTEUR_STATUT_PX }
      continue
    }
    const r = el.getBoundingClientRect()
    const vue = window.getComputedStyle(el).display !== 'none' && r.height > 0
    if (vue) cache[nom] = Math.round(r.height)
    // La carte et le lecteur du soleil repliés (puce, ou masqués faute de place une fois ouverts) sont `display: none` :
    // ils restent présents (la puce les rend).
    const replieeParNous = (nom === 'soleil' || nom === 'lecteur') && ['puce', 'masquee'].includes(coque.getAttribute(`data-pl-${nom}`))
    if (vue || replieeParNous) pieces[nom] = { present: true, hauteur: cache[nom] ?? HAUTEURS_PAR_DEFAUT[nom] }
    else if (nom === 'trace') avantPremierCoin = true
  }
  // ACAL1272 — la barre du tracé n'apparaît qu'au PREMIER coin ; elle s'insère alors AU-DESSUS de la consigne et la fait descendre
  // sur la zone de tracé (le 2e coin tombait à moitié sous elle). Tant que la consigne est là, sa place est donc RÉSERVÉE (la
  // zone libre, et le cadrage du toit, sont ceux d'après le premier coin) : la consigne ne bouge plus quand la barre arrive.
  if (avantPremierCoin && pieces.consigne && !pieces.trace) pieces.trace = { present: true, hauteur: cache.trace ?? HAUTEURS_PAR_DEFAUT.trace }
  if (pieces.consigne && pieces.trace && coque.clientWidth < LARGEUR_UNE_RANGEE_PX) pieces.trace.hauteur = Math.max(pieces.trace.hauteur, TRACE_DEUX_RANGEES_PX)
  return pieces
}

// B57 — « 2 · Touchez la carte pour poser chaque coin… » tient sur trois lignes au téléphone, une de plus que la phrase de l'ouverture.
const CONSIGNE_TROIS_LIGNES_PX = 76

/* B20 — en Expert le formulaire d'adresse est dans le flux : à l'ouverture la carte commençait si bas que le tiroir replié cachait
   la moitié de la consigne. Tant que personne n'a touché ni fait défiler la carte, le centre défile de ce qui manque ; recalculé à
   chaque mesure, donc rendu si la place revient. La place est celle de la consigne la plus haute (B57) : rien ne bouge au premier
   coin. Un défilement posé par l'écran lui-même (entrée d'étape, bandeau parti) n'est pas un geste : on ne fait alors que descendre. */
function montrerLaConsigne(coque, hautTiroir, pose) {
  const centre = coque.querySelector('.cal-coque-centre')
  const consigne = coque.querySelector('#rp9-etat-vide:not([hidden])')?.getBoundingClientRect()
  if (!centre || !(consigne?.height > 0) || coque.getAttribute('data-expert') !== '1') return pose
  const manque = Math.ceil(consigne.top + Math.max(consigne.height, CONSIGNE_TROIS_LIGNES_PX) + ECART_PX - hautTiroir)
  if (manque > 0 || Math.abs(centre.scrollTop - pose) <= 1) centre.scrollTop = Math.max(0, centre.scrollTop + manque)
  return centre.scrollTop
}

/* B43 — tiroir déplié sur un dessin neuf : il couvrait toute la consigne. Rend la place (px, depuis le haut du corps) qu'il lui laisse
   (`--cal-consigne-place`, feuille 56). Elle ne fait que grandir tant que le tiroir reste déplié : la consigne, replacée dans la
   place gagnée, ne la fait pas osciller. En Expert la carte est dans le flux : le centre tient la consigne en haut, jusqu'à ce que
   la personne touche la carte (`suivre`, B57 : un bandeau parti après coup la laissait sous le tiroir). */
function placePourLaConsigne(coque, prise, suivre) {
  const corps = coque.querySelector('.cal-coque-corps')?.getBoundingClientRect()
  const consigne = coque.querySelector('#rp9-etat-vide:not([hidden])')
  if (!corps || !consigne || !(consigne.getBoundingClientRect().height > 0)) return prise
  const expert = coque.getAttribute('data-expert') === '1'
  if (expert && !suivre) return prise
  if (expert) {
    const centre = coque.querySelector('.cal-coque-centre')
    if (centre) centre.scrollTop += Math.round(consigne.getBoundingClientRect().top - centre.getBoundingClientRect().top - ECART_PX)
  }
  const r = consigne.getBoundingClientRect()
  return Math.max(prise, Math.ceil(r.top + (expert ? Math.max(r.height, CONSIGNE_TROIS_LIGNES_PX) : r.height) + ECART_PX - corps.top))
}

/* ACAL1347 — pendant un glissé de panneaux, la carte réécrit à chaque mouvement la cause du refus, la note de la disposition et la bulle de
   survol (souvent `hidden` à l'identique) : l'écran remesurait tout son placement, de force, 6 à 11 ms par image. */
const TEXTES_DU_GESTE = '#rp9-glisse-cause, #rp9-layout-note, .rp11-ombrage-bulle'
const changeLePlacement = ({ type, target, attributeName, oldValue }) => !(target.closest ? target : target.parentElement)?.closest(TEXTES_DU_GESTE)
  && (type !== 'attributes' || target.getAttribute(attributeName) !== oldValue)

function usePlacementTelephone(ref) {
  useEffect(() => {
    const coque = ref.current?.closest?.('.cal-coque')
    if (!coque) return undefined
    let image = 0
    let scene = null
    let defile = 0 // B20 : le défilement posé pour montrer la consigne ; `null` après un geste sur la carte (la vue appartient à la personne)
    let suivre = true // B57 : tiroir déplié, la consigne est tenue en haut jusqu'à un geste sur la carte
    let place = 0 // B43 : la place laissée à la consigne au-dessus du tiroir déplié
    let ajout = 0 // Lot 52 (choix 2) : les px ajoutés au corps quand la boîte se déclare trop petite
    const cache = {}
    const observees = new Set()
    const attribut = (nom, valeur) => {
      if (valeur == null) { if (coque.hasAttribute(nom)) coque.removeAttribute(nom) } else if (coque.getAttribute(nom) !== valeur) coque.setAttribute(nom, valeur)
    }
    const variable = (el, nom, valeur) => {
      if (valeur == null) el?.style.removeProperty(nom)
      else if (el && el.style.getPropertyValue(nom) !== valeur) el.style.setProperty(nom, valeur)
    }
    const effacer = (el) => {
      attribut('data-pl', null); attribut('data-pl-libre', null); attribut('data-pl-toit-min', null)
      attribut('data-pl-trop-petit', null); variable(coque, '--cal-pl-corps', null); ajout = 0
      for (const nom of NOMS_PIECES) { attribut(`data-pl-${nom}`, null); variable(el, `--cal-pl-${nom}`, null) }
      variable(coque, '--cal-consigne-place', null); place = 0
      variable(el, '--cal-statut-bande', null); variable(el, '--cal-pl-dessous', null)
    }
    const poserPile = (p) => {
      attribut('data-pile', p ? p.etat : null)
      attribut('data-pile-boussole', p && p.etat !== 'masquee' ? (p.boussole ? '1' : '0') : null)
      variable(coque, '--cal-pile-haut', p && p.haut != null ? `${p.haut}px` : null)
    }
    // Le repère de la pile : la carte MapLibre elle-même. CI 50525910074 — `.maplibregl-control-container` n'a AUCUNE hauteur
    // (ses coins sont posés en absolu sur `.maplibregl-map`) : mesuré, il ne publiait jamais `data-pile`.
    const commandes = () => {
      const pile = coque.querySelector('.maplibregl-ctrl-top-right')
      const rc = (pile?.closest('.maplibregl-map') ?? coque.querySelector('.maplibregl-map'))?.getBoundingClientRect()
      return pile && rc && rc.height > 0 ? rc : null
    }
    // Tablette : obstacles = les pièces posées sur la carte qui croisent la colonne de la pile (résumé, consigne, bulle…).
    const pileTablette = () => {
      const rc = commandes()
      const pile = coque.querySelector('.maplibregl-ctrl-top-right')?.getBoundingClientRect()
      if (!rc || !pile || !(pile.width > 0)) return null
      const obstacles = []
      for (const el of coque.querySelectorAll(`${Object.values(SELECTEURS_PIECES).join(', ')}, .cal-carte-soleil .cal-soleil-puce`)) {
        if (el.closest('[hidden]') || window.getComputedStyle(el).display === 'none') continue
        const r = el.getBoundingClientRect()
        if (r.width > 0 && r.height > 0) obstacles.push({ haut: r.top - rc.top, bas: r.bottom - rc.top, gauche: r.left, droite: r.right })
      }
      const compas = coque.querySelector('#rp9-compass')
      // Tue par nous (`data-pile-boussole="0"`), elle se juge sur l'étape : les feuilles 51 / 52 la montrent au Toit, à Panneaux et à Électrique.
      const boussole = Boolean(compas) && (coque.getAttribute('data-pile-boussole') === '0'
        ? ['toit', 'panneaux', 'electrique'].includes(coque.getAttribute('data-etape')) : window.getComputedStyle(compas).display !== 'none')
      const libre = pxDe(window.getComputedStyle(coque).getPropertyValue('--cal-libre-haut'))
      return placementPile({
        haut: (libre ?? 0) + DECALAGE_PILE_TABLETTE_PX, bas: rc.height - ECART_PX, milieu: rc.height / 2,
        obstacles, colonne: { gauche: pile.left, droite: pile.right }, boussole,
      })
    }
    const mesurer = () => {
      image = 0
      const telephone = typeof window.matchMedia === 'function' && window.matchMedia(TELEPHONE).matches
      const hauteur = hauteurSceneUtile(coque)
      const courte = sceneEstCourte(hauteur, coque.getAttribute('data-scene-courte') === '1', telephone)
      attribut('data-scene-courte', courte ? '1' : null)
      const hors = !scene || coque.getAttribute('data-presentation') === '1' || coque.querySelector('[data-plein-ecran="1"]')
      const actif = telephone && hauteur > 0 && !hors
      if (!actif) {
        effacer(scene)
        poserPile(!hors && typeof window.matchMedia === 'function' && window.matchMedia(TABLETTE).matches ? pileTablette() : null)
        return
      }
      const rs = scene.getBoundingClientRect()
      const tiroir = [...coque.querySelectorAll('.cal-panneau-etape[data-tiroir="1"]')].find((e) => !e.closest('[hidden]'))?.getBoundingClientRect()
      // CI 50508888148 — un tiroir qui couvre le HAUT de la scène (bandeau du brouillon) était ignoré : la boîte valait la
      // scène entière et la puce du soleil se posait sous le tiroir. Il borne désormais la boîte, jusqu'à 0 px.
      const fin = tiroir && tiroir.height > 0 ? Math.min(rs.bottom, Math.max(rs.top, tiroir.top)) : rs.bottom
      const pieces = lirePieces(coque, cache)
      const toit = coque.getAttribute('data-sans-toit') !== '1'
      // Lot 52 (choix 2) — boîte trop petite (CI 50561184133, 390 × 500 : 40 px au Toit, rangée d'adresse sous le tiroir) :
      // le placement le DÉCLARE (`data-pl-trop-petit`, jugé sur la boîte NATURELLE, sans l'agrandissement déjà posé) et le
      // corps grandit de ce qui manque (`--cal-pl-corps`, feuille 56) : la coque défile, rien ne se recouvre, la consigne
      // et la barre d'outils restent atteignables. Tiroir déplié : rien ne grandit.
      const naturelle = (tiroir && tiroir.height > 0 ? Math.min(rs.bottom, tiroir.top) : rs.bottom) - rs.top
        - (coque.getAttribute('data-pl-trop-petit') === '1' ? ajout : 0)
      const deplie = Boolean(coque.querySelector('.cal-panneau-etape[data-tiroir="1"][data-deplie="1"]'))
      const tropPetit = !deplie && placementTelephone({ hauteur: naturelle, pieces, toit }).tropPetit
      const corps = scene.closest('.cal-coque-corps')?.getBoundingClientRect()
      const corpsNaturel = corps ? corps.height - (coque.getAttribute('data-pl-trop-petit') === '1' ? ajout : 0) : 0
      ajout = tropPetit ? hauteurSuffisante({ hauteur: naturelle, pieces, toit }) - naturelle : 0
      attribut('data-pl-trop-petit', tropPetit ? '1' : null)
      variable(coque, '--cal-pl-corps', tropPetit && corps ? `${Math.round(corpsNaturel + ajout)}px` : null)
      const pl = placementTelephone({
        hauteur: tropPetit ? naturelle + ajout : fin - rs.top,
        pieces,
        toit,
        soleilOuvert: Boolean(coque.querySelector('.cal-carte-soleil[data-ouvert="1"]')),
        replieSoleil: typeof window.matchMedia === 'function' && window.matchMedia(FENETRE_COURTE).matches,
      })
      for (const nom of NOMS_PIECES) {
        const p = pl.pieces[nom]
        attribut(`data-pl-${nom}`, p.etat === 'absente' ? null : p.etat)
        const px = p.bande === 'haut' ? p.haut : p.bande === 'bas' ? p.bas : null
        variable(scene, `--cal-pl-${nom}`, px == null ? null : `${px}px`)
      }
      const statut = pl.pieces.statut
      variable(scene, '--cal-statut-bande', `${statut.bande ? statut.hauteur : 0}px`)
      // PAGE-DEMESUREE — cette valeur devient la marge basse de la carte (feuille 56) : elle ne vaut que la part de la scène
      // CACHÉE par le tiroir. Mesurée jusqu'au bas d'une scène qui défile (Expert), elle l'allongeait à chaque passe, sans fin.
      variable(scene, '--cal-pl-dessous', `${Math.max(0, Math.round(Math.min(rs.bottom, tiroir?.height > 0 ? tiroir.bottom : rs.bottom) - fin))}px`)
      attribut('data-pl-libre', `${pl.libre.haut},${pl.libre.bas}`)
      attribut('data-pl-toit-min', pl.toitMinimal ? '1' : '0')
      attribut('data-pl', '1')
      if (defile != null && !deplie) defile = montrerLaConsigne(coque, tiroir?.height > 0 ? tiroir.top : rs.bottom, defile)
      place = deplie ? placePourLaConsigne(coque, place, suivre) : 0
      if (!deplie) suivre = true
      variable(coque, '--cal-consigne-place', place > 0 ? `${place}px` : null)
      // La pile dans la zone libre : entre la bande du haut et celle du bas, au-dessus du tiroir (sans boussole : la feuille 56
      // la tait au téléphone hors plein écran, R43-6).
      const rc = commandes()
      poserPile(rc ? placementPile({ haut: rs.top + pl.libre.haut - rc.top, bas: rs.top + pl.libre.bas - rc.top }) : null)
    }
    const planifier = () => { if (!image) image = window.requestAnimationFrame(mesurer) }
    const sur = () => { mesurer() } // la fenêtre : mesure immédiate (le rejeu d'image suit les mutations)
    const obs = typeof ResizeObserver === 'function' ? new ResizeObserver(planifier) : null
    const regarder = () => {
      const courante = coque.querySelector('#rp9-studio-scene')
      if (courante !== scene && scene) effacer(scene)
      scene = courante
      const voulues = new Set([scene, ...coque.querySelectorAll(`${Object.values(SELECTEURS_PIECES).join(', ')}, .cal-panneau-etape[data-tiroir="1"]`)].filter(Boolean))
      for (const el of observees) if (!voulues.has(el)) { obs?.unobserve(el); observees.delete(el) }
      for (const el of voulues) if (!observees.has(el)) { obs?.observe(el); observees.add(el) }
    }
    regarder()
    mesurer()
    // Lot 53 — un ÉTAT qui change (étape, carte du soleil ouverte, tiroir déplié…) se place AVANT la prochaine image : mesuré
    // dans l'image suivante, le premier rendu montrait l'ancien placement (WebKit, CI 50581441999 : légende ∩ lecteur 7 840 px²).
    const maintenant = () => { window.cancelAnimationFrame(image); mesurer() }
    const mutation = typeof MutationObserver === 'function'
      ? new MutationObserver((lues) => {
        const vraies = lues.filter(changeLePlacement)
        if (!vraies.length) return
        regarder()
        if (vraies.some((m) => m.type === 'attributes')) maintenant(); else planifier()
      }) : null
    mutation?.observe(coque, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeOldValue: true,
      attributeFilter: ['hidden', 'data-plein-ecran', 'data-etape', 'data-ouvert', 'data-masque', 'data-avance', 'data-sans-toit', 'data-contredit', 'data-presentation', 'data-deplie'],
    })
    window.addEventListener('resize', sur)
    const GESTES = ['pointerdown', 'wheel', 'keydown']
    const surGeste = (e) => { if (e.target?.closest?.('.cal-coque-centre')) { defile = null; suivre = false } }
    for (const g of GESTES) coque.addEventListener(g, surGeste, { capture: true, passive: true })
    return () => {
      window.removeEventListener('resize', sur)
      for (const g of GESTES) coque.removeEventListener(g, surGeste, { capture: true })
      mutation?.disconnect(); obs?.disconnect()
      window.cancelAnimationFrame(image)
      coque.removeAttribute('data-scene-courte')
      effacer(scene)
      poserPile(null)
    }
  }, [ref])
}

/* ACAL1733 — « En savoir plus » n'est offert que s'il y a quelque chose à déplier : une seconde alerte (repliée
   par 50-coque-atelier.css) ou un texte coupé (largeur, ou hauteur : la phrase « Site non localisé » est bornée à deux lignes au téléphone). Avant : un bouton fixe qui ne dépliait rien. */
function useADeplier(ref) {
  const [aDeplier, setADeplier] = useState(true) // comme avant tant que rien n'est mesuré
  const mesure = useRef(null)
  useEffect(() => {
    const contenu = ref.current?.querySelector('.cal-coque-alertes-contenu')
    if (!contenu) return undefined
    const mesurer = () => setADeplier(
      [...contenu.children].filter((e) => !e.classList.contains('sr-only')).length > 1
      // N4 — un paragraphe `sr-only` mesure 1 px : toujours « coupé », il ne cache pourtant rien à l'écran.
      || [...contenu.querySelectorAll('p')].some((p) => !p.closest('.sr-only')
        && (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1)))
    mesure.current = mesurer
    // UN seul observateur par montage (jamais un nouveau à chaque rendu) ; la mutation voit une alerte ajoutée ou retirée.
    const obs = typeof ResizeObserver === 'function' ? new ResizeObserver(mesurer) : null
    obs?.observe(contenu)
    const mutation = typeof MutationObserver === 'function' ? new MutationObserver(mesurer) : null
    mutation?.observe(contenu, { childList: true, subtree: true, characterData: true })
    return () => { mesure.current = null; obs?.disconnect(); mutation?.disconnect() }
  }, [ref])
  // Chaque rendu relit seulement la mesure (aucun observateur créé ici).
  useEffect(() => { mesure.current?.() })
  return aDeplier
}

/* ACAL1807 — au téléphone la carte garde sa place : au-delà d'UN bandeau, les AUTRES alertes se rangent derrière « N alertes »
   (`data-repliee`, masqué par 56-coque-responsive.css). Jamais repliés : ce qui bloque (`role=alert`), le brouillon (ses
   gestes restent à un toucher), « Conception rapide », le GPS du lead corrigé, et « Site non localisé » tant qu'aucun
   brouillon ne prend la place. `data-repli` dit à la feuille où poser la ligne : sous le brouillon (`brouillon`), à côté de
   la seule alerte gardée (`cote`), ou en rangée pleine. Ses noms viennent de `data-alerte-nom`, sinon du texte. */
const PHONE_REPLI = '(max-width: 599px)'
const BROUILLON = '.cal-brouillon-bandeau'
const JAMAIS_REPLIEE = `[role="alert"], [data-testid="cal-conception-rapide"], [data-testid="acal-derive-repere"], ${BROUILLON}`
const nomAlerte = (e) => e.dataset.alerteNom || (e.textContent ?? '').trim().slice(0, 40)
// Le panneau (jamais l'onduleur ni la batterie) absent du catalogue.
const RE_PANNEAU_ABSENT = /^(?!.*(?:onduleur|batterie)).*(?:panneau|module|produit)[^.]*(?:introuvable|ne figure plus|plus au catalogue|pas au catalogue)/is
function useRepliAlertes(ref, deplie) {
  const [repli, setRepli] = useState({ n: 0, gardees: 0, noms: '', forme: undefined })
  const poser = useRef(null)
  useEffect(() => {
    const contenu = ref.current?.querySelector('.cal-coque-alertes-contenu')
    if (!contenu) return undefined
    const media = window.matchMedia?.(PHONE_REPLI)
    poser.current = (ouvert) => {
      const bandeaux = [...contenu.children].filter((e) => !e.classList.contains('sr-only') && !e.hidden)
      const brouillon = bandeaux.some((e) => e.matches(BROUILLON))
      const aRanger = media?.matches && bandeaux.length > 1
        ? bandeaux.filter((e) => !e.matches(JAMAIS_REPLIEE) && !e.querySelector('[role="alert"]')
          && (brouillon || e.dataset.testid !== 'pv-sans-gps')) : []
      for (const e of contenu.children) {
        if (!ouvert && aRanger.includes(e)) e.setAttribute('data-repliee', '1')
        else e.removeAttribute('data-repliee')
      }
      // L93 (ACAL1833) — « Produit 1273 introuvable » et « le module … ne figure plus dans le catalogue » disent la même absence :
      // bande repliée, la ligne du module (qui porte le geste) la dit seule ; « En savoir plus » rend l'autre.
      const module = bandeaux.find((e) => e.dataset.testid === 'cal-a-regler-module')
      for (const e of bandeaux) e.toggleAttribute('data-doublon', !ouvert && Boolean(module) && e !== module && RE_PANNEAU_ABSENT.test(e.textContent ?? ''))
      const gardes = bandeaux.filter((e) => !aRanger.includes(e))
      const forme = !aRanger.length ? undefined : gardes.length !== 1 ? '1' : brouillon ? 'brouillon' : 'cote'
      const suite = { n: aRanger.length, gardees: gardes.length, noms: aRanger.map(nomAlerte).join(', '), forme }
      setRepli((avant) => (Object.keys(suite).every((k) => avant[k] === suite[k]) ? avant : suite))
    }
    const relire = () => poser.current?.(contenu.parentElement.getAttribute('data-deplie') === '1')
    relire()
    const obs = typeof MutationObserver === 'function' ? new MutationObserver(relire) : null
    obs?.observe(contenu, { childList: true, subtree: true })
    media?.addEventListener?.('change', relire)
    return () => { poser.current = null; obs?.disconnect(); media?.removeEventListener?.('change', relire) }
  }, [ref])
  useEffect(() => { poser.current?.(deplie) })
  return repli
}

/* ACAL1980 — « module absent du catalogue » : le script (zones.ts::direRefusModule) écrit le motif dans
   `#rp9-pan-module-erreur` et le marque `data-ton="a-regler"`. Avant, il n'apparaissait que dans la pilule grise du bas de
   carte. La bande le dit au ton « À régler », avec le geste de réparation (choisir un module à l'étape Panneaux, où se
   trouve le sélecteur — qui, lui, porte déjà le motif : la bande ne le répète pas là). */
function useMotifARegler(ref) {
  const [motif, setMotif] = useState(null)
  useEffect(() => {
    const racine = ref.current?.closest?.('.cal-coque') ?? document
    const lire = () => {
      const noeud = racine.querySelector('#rp9-pan-module-erreur[data-code]')
      const etape = racine.getAttribute?.('data-etape')
      const texte = noeud && !noeud.hidden && etape !== 'panneaux' ? (noeud.textContent ?? '').trim() : ''
      // Deux causes, deux gestes : `module-absent` (choisir un module) ≠ `catalogue-illisible` (relire le catalogue).
      const reessayable = Boolean(racine.querySelector?.('[data-testid="cal-reessayer-lecture"]'))
      setMotif(texte ? { texte, code: noeud.dataset.code ?? 'module-absent', reessayable } : null)
    }
    lire()
    if (typeof MutationObserver === 'undefined') return undefined
    const obs = new MutationObserver(lire)
    obs.observe(racine, { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['hidden', 'data-ton', 'data-etape'] })
    return () => obs.disconnect()
  }, [ref])
  return motif
}

/* Un pan déjà posé n'est jamais reposé à l'ouverture : quand son panneau n'est pas celui du dossier (ou que le dossier n'en
   déclare aucun), le script (zones.ts) l'écrit dans `#rp9-pan-module-ecart` ; la bande le dit à toutes les étapes, avec le
   geste — le sien, cliqué pour lui. */
function LigneEcartModule({ bande }) {
  const [lu, setLu] = useState('')
  useEffect(() => {
    const racine = bande.current?.closest?.('.cal-coque') ?? document
    const lire = () => {
      const noeud = racine.querySelector('#rp9-pan-module-ecart')
      const texte = noeud && !noeud.hidden ? (noeud.querySelector('#rp9-pan-module-ecart-texte')?.textContent ?? '').trim() : ''
      setLu(texte ? `${noeud.dataset.reposable === '1' ? '1' : '0'}${texte}` : '')
    }
    lire()
    if (typeof MutationObserver === 'undefined') return undefined
    const obs = new MutationObserver(lire)
    obs.observe(racine, { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['hidden', 'data-reposable'] })
    return () => obs.disconnect()
  }, [bande])
  if (!lu) return null
  const reposer = () => bande.current?.closest?.('.cal-coque')?.querySelector?.('#rp9-pan-module-reposer')?.click()
  return (
    <div className="cal-alerte-entiere" data-testid="cal-ecart-module" data-ton="info" role="alert">
      <p><strong>Panneau du dossier</strong></p>
      <p>{lu.slice(1)}</p>
      {lu[0] === '1' && <div><button type="button" onClick={reposer}>Reposer avec le panneau du dossier</button></div>}
    </div>
  )
}

/* ACAL1980 (rejeu R5b) — un module retiré du catalogue est toujours « À régler » (le pan ne peut pas être calculé), que la
   lecture « Prêt à envoyer ? » le liste déjà ou pas : le ton « info » le rendait muet. La ligne porte `role="alert"` : la
   bande repliée ne garde visible que la première ligne et les `role=alert` (50-coque-atelier.css), sinon elle était
   `display:none` derrière « Site non localisé ». Un catalogue illisible n'est jamais « À régler » : le module n'est pas
   retiré, il n'a pas pu être vérifié. */
function LigneModule({ motif, bande }) {
  if (motif.code === 'catalogue-illisible') {
    const coque = () => bande.current?.closest?.('.cal-coque')
    const reessayer = () => coque()?.querySelector?.('[data-testid="cal-reessayer-lecture"]')?.click()
    return (
      <div className="cal-alerte-entiere" data-testid="cal-catalogue-illisible" data-ton="info">
        <p><strong>Catalogue des modules illisible</strong></p>
        <p>{motif.texte}</p>
        {motif.reessayable && <div><button type="button" onClick={reessayer}>Réessayer</button></div>}
      </div>
    )
  }
  const allerAuxPanneaux = () => bande.current?.closest?.('.cal-coque')?.querySelector?.('[data-testid="cal-etape-panneaux"]')?.click()
  return (
    <div className="cal-alerte-entiere" data-testid="cal-a-regler-module" data-ton="a-regler" role="alert">
      {/* ACAL1807 — au téléphone, bande repliée : la version courte ; « En savoir plus » rend le motif entier (56-coque-responsive.css). */}
      <p><strong>À régler</strong><span className="cal-alerte-courte" aria-hidden="true"> : module hors catalogue</span></p>
      <p>{motif.texte}</p>
      <div>
        <button type="button" onClick={allerAuxPanneaux}>Choisir un module</button>
      </div>
    </div>
  )
}

export function BandeauAlertes({ children, cache = false }) {
  const [deplie, setDeplie] = useState(false)
  const bande = useRef(null)
  usePublierHauteurAlertes(bande)
  useCarteTenue(bande)
  usePlacementTelephone(bande)
  const aDeplier = useADeplier(bande)
  const motifARegler = useMotifARegler(bande)
  const repli = useRepliAlertes(bande, deplie)
  const compte = `${repli.gardees ? '+' : ''}${repli.n} alerte${repli.n > 1 ? 's' : ''}`
  const nomLigne = repli.n ? `${compte} : ${repli.noms}` : undefined
  const bouton = (aDeplier || deplie) && (
    <button type="button" className="cal-coque-alertes-plus" aria-expanded={deplie} aria-label={deplie ? undefined : nomLigne}
      onClick={() => setDeplie((d) => !d)}>
      {deplie ? 'Réduire' : repli.n ? compte : 'En savoir plus'}
    </button>
  )
  return (
    <div ref={bande} className="cal-coque-alertes" data-deplie={deplie ? '1' : '0'} data-repli={repli.forme}
      hidden={cache || undefined}>
      <div className="cal-coque-alertes-contenu">
        {children}
        {motifARegler && (
          <LigneModule motif={motifARegler} bande={bande} />
        )}
        <LigneEcartModule bande={bande} />
      </div>
      {nomLigne ? <div role="status" aria-label={nomLigne} className="cal-coque-alertes-resume">{bouton}</div> : bouton}
    </div>
  )
}

export function StatutCarte() {
  const hote = useRef(null)
  const [masque, setMasque] = useState(false)
  const [texte, setTexte] = useState('')
  // ACAL1807 — le motif « module hors catalogue » est déjà dans la bande d'alertes, juste au-dessus : au téléphone la note ne le
  // redit pas (44 px rendus à la carte, 56-coque-responsive.css).
  const motif = useMotifARegler(hote)
  const repete = Boolean(texte) && texte === motif?.texte
  useEffect(() => {
    const statut = hote.current?.querySelector('#rp9-status')
    if (!statut || typeof MutationObserver === 'undefined') return undefined
    // ACAL1982 — sur téléphone court la note tient sur une ligne tronquée : le texte entier reste lisible en infobulle.
    const dire = () => { setTexte((statut.textContent ?? '').trim()); hote.current.title = [...hote.current.querySelectorAll('p')].map((p) => (p.textContent ?? '').trim()).filter(Boolean).join(' — ') }
    dire()
    const obs = new MutationObserver(() => { setMasque(false); dire() })
    obs.observe(statut, { childList: true, characterData: true, subtree: true })
    return () => obs.disconnect()
  }, [])
  return (
    <div ref={hote} className="cal-coque-statut" data-masque={masque ? '1' : '0'} data-repete={repete ? '1' : '0'}>
      <BuilderStatut />
      <button type="button" className="cal-coque-statut-fermer" aria-label="Masquer ce message"
        onClick={() => setMasque(true)}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  )
}
