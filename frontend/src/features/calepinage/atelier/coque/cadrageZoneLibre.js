import { ZOOM_MAX_CADRAGE_ATELIER, hauteurCouverteParTiroir } from '../useAtelierBoot'

/* Le cadrage du toit dans la zone LIBRE de la carte (déplacé tel quel de CoqueAtelier.jsx, ACAL1801), partagé par la coque
   (entrée d'une étape à carte) et par la bascule plein écran (useAtelierVues.js, T4-X5-017). */

const pixels = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : 0)

/** ACAL1801 — la carte est le décor (maquettes v2) : les pixels de `#rp9-map` COUVERTS par les pièces qui flottent
    dessus — bandeau (haut), rail vertical (gauche), panneau d'étape (droite), barre d'outils ou tiroir (bas). Le toit se
    cadre dans la zone LIBRE. Tout à 0 sans DOM, carte masquée, ou quand une pièce n'est pas posée SUR la carte.
    T4-X5-017 — carte en PLEIN ÉCRAN : aucune pièce ne la couvre (elles restent dans la page, sous l'élément plein
    écran) ⇒ tout à 0 : le toit se cadre sur tout l'écran, y compris aux re-cadrages tardifs de l'entrée d'étape. */
export function margesCouvertes(racine = typeof document !== 'undefined' ? document : null) {
  const zero = { haut: 0, bas: 0, gauche: 0, droite: 0 }
  const elCarte = racine?.getElementById?.('rp9-map')
  if (elCarte?.closest?.('[data-plein-ecran="1"]')) return zero
  const carte = elCarte?.getBoundingClientRect?.()
  if (!carte || !(carte.width > 0 && carte.height > 0)) return zero
  const boite = (sel) => {
    const el = racine.querySelector(sel)
    return el && !el.closest('[hidden]') ? el.getBoundingClientRect() : null
  }
  const rail = boite('[data-testid="cal-rail-etapes"]')
  const barreOutils = boite('[data-testid="cal-barre-outils-carte"]')
  const marges = {
    haut: pixels(boite('[data-testid="cal-barre-projet"]')?.bottom - carte.top),
    gauche: rail && rail.height > rail.width ? pixels(rail.right - carte.left) : 0,
    droite: pixels(carte.right - boite('#rp9-studio-inspecteur:not([data-tiroir="1"])')?.left),
    bas: Math.max(pixels(carte.bottom - barreOutils?.top), hauteurCouverteParTiroir(racine)),
  }
  // ACAL1824 / R42-16 — au téléphone (rail en barre du bas) la pastille s'empile sur la barre d'outils (56-coque-responsive.css).
  const pastilleSurBarre = Boolean(rail && rail.width > rail.height && barreOutils?.height > 0)
  if (rail) piecesSurCarte(racine, carte, marges, pastilleSurBarre)
  const courte = racine.querySelector?.('.cal-coque[data-scene-courte="1"]') != null
  garderUneZoneLibre(marges, 'haut', 'bas', carte.height, courte ? ZONE_LIBRE_MIN_COURTE_PX : ZONE_LIBRE_MIN_PX)
  garderUneZoneLibre(marges, 'gauche', 'droite', carte.width)
  return marges
}

/* Lot 48 (ACAL1982 / ACAL2114 / ACAL2121) — SCÈNE COURTE : au téléphone (390 × 664) un bandeau (alerte, « Brouillon d'un autre
   poste », site non localisé) laisse 40 à 128 px de scène utile, et tout ce qui flotte dessus se la dispute. Sous
   SCENE_COURTE_PX de scène, la coque porte `data-scene-courte="1"` (BandeauxCoque.jsx::usePublierSceneCourte) et les feuilles
   (56-coque-responsive.css) replient les pièces en puces, resserrent les bandeaux à une ligne et rendent la bande d'état
   plus basse ; le toit se cadre alors dans ce qui reste (marge libre minimale ZONE_LIBRE_MIN_COURTE_PX).
   Hystérésis : une fois courte, la scène l'est jusqu'à SCENE_COURTE_RETOUR_PX. Le resserrement des bandeaux lui rend quelques
   dizaines de pixels : sans écart, le drapeau basculerait à chaque mesure. Mesuré sur la SCÈNE (`#rp9-studio-scene`), non sur
   la carte, que les pièces repliées font grandir. Tout ce que le retour compacté peut gagner (≈ 160 px) tient dans l'écart. */
export const SCENE_COURTE_PX = 330
export const SCENE_COURTE_RETOUR_PX = 490
export function sceneEstCourte(hauteur, deja = false, telephone = true) {
  if (!telephone || !Number.isFinite(hauteur) || !(hauteur > 0)) return false
  return deja ? hauteur < SCENE_COURTE_RETOUR_PX : hauteur < SCENE_COURTE_PX
}
/* ACAL2114 — scène MINUSCULE (moins de ~110 px : la barre d'outils de 56 px, la pastille et leurs écarts ne tiennent plus
   ensemble) : la pastille d'état cède sa bande ; le geste (barre d'outils, barre du soleil, « Raccorder automatiquement »)
   passe avant l'information. Même hystérésis que la scène courte : la bande rendue (28 à 44 px) ne fait pas rebasculer. */
export const SCENE_MINUSCULE_PX = 110
export const SCENE_MINUSCULE_RETOUR_PX = 150
export function sceneEstMinuscule(hauteur, deja = false, telephone = true) {
  if (!telephone || !Number.isFinite(hauteur) || !(hauteur > 0)) return false
  return deja ? hauteur < SCENE_MINUSCULE_RETOUR_PX : hauteur < SCENE_MINUSCULE_PX
}
/** Hauteur (px entiers) de la scène de la coque ; 0 sans scène, scène masquée ou carte en plein écran. */
export function hauteurSceneUtile(coque) {
  const scene = coque?.querySelector?.('#rp9-studio-scene')
  if (!scene || scene.closest('[hidden], [data-plein-ecran="1"]')) return 0
  return pixels(scene.getBoundingClientRect?.().height)
}

/* Carte plus petite que ses pièces (390 × 664 avec un bandeau d'alerte : carte de 309 px, marges de 317) : une zone libre
   négative faisait tomber la carte en erreur. Les deux marges d'un axe perdent le même nombre de pixels pour laisser au moins
   ZONE_LIBRE_MIN_PX : la bande restante reste CENTRÉE sur l'espace vraiment libre entre les deux piles de pièces (ACAL1982 :
   une réduction proportionnelle la décalait sous la pile la plus haute ; 64 px entièrement couverts, le toit et la cote d'un
   petit obstacle y étaient cachés). Le toit reste cadré, quitte à passer en partie sous une pièce. */
const ZONE_LIBRE_MIN_PX = 64
const ZONE_LIBRE_MIN_COURTE_PX = 24
function garderUneZoneLibre(marges, a, b, taille, minimum = ZONE_LIBRE_MIN_PX) {
  const exces = marges[a] + marges[b] - Math.max(0, Math.floor(taille) - minimum)
  if (exces <= 0) return
  const retraitA = Math.min(marges[a], Math.max(Math.ceil(exces / 2), exces - marges[b]))
  marges[a] -= retraitA
  marges[b] -= exces - retraitA
}

/* ACAL1982 — au téléphone (le rail est la barre du bas, hors de la carte) les chiffres, la pastille d'état, la légende du
   soleil et son lecteur sont posés SUR la carte, sur toute sa largeur ou presque : chacun compte dans la marge de son bord
   (moitié haute ⇒ haut, moitié basse ⇒ bas), 8 px d'écart, pour que le toit se cadre entre eux. Une pièce masquée (boîte
   vide) ne compte pas.
   R41-16 (rejeu du lot 41, 1 180 × 820, étape Toit) — au bureau et à la tablette la bulle de consigne et la bande « Surface
   du toit », posées en haut à gauche de la carte, couvraient la cote « 12,4 m » du toit cadré sous le seul bandeau.
   ACAL1824 (garde K-COUCHE-FIXE, lot 42) — au bureau et à la tablette aussi, la puce de Panneaux (1 440 × 900 : y 156-218),
   la pastille d'état et sa mention « Jeu de réglages » (y 716-796, au centre du bas) et les pièces du soleil (y 816-872)
   sont posées SUR la carte : le toit cadré passait dessous (sommets en y 188 et 784). Toutes ces pièces comptent donc à
   toutes les tailles, la bulle de consigne du Toit comprise, et la pastille de l'étape Électrique (`.cel-pastille`, même
   rôle `cal-sur-carte-resume`) : sans elle, le toit cadré à l'Électrique passait sous la puce le temps du recadrage de Panneaux. */
const PIECES_SUR_CARTE = '.cal-coque-sur-carte :is(.cal-sur-carte-resume, .cal-pan-puce, .cel-pastille), .cal-coque-statut, '
  + '.cal-carte-soleil .cal-pan-legende, .cal-carte-soleil .cal-pan-lecteur, .cal-carte-soleil .cal-soleil-puce, .cal-coque-sur-carte .cal-toit-bulle'
const ECART_PIECE_PX = 8
/* ACAL1824 (rejeu P14, 390 × 664, calepinage 1980) — au téléphone, à l'étape Toit, la pastille est posée SUR la barre d'outils :
   elle appartient au bas (marge basse = tiroir + barre + pastille + écarts), même quand une carte courte (bandeau d'alerte) met
   son milieu dans la moitié haute — comptée en haut, elle laissait le toit se cadrer sous elle et sous la barre (y 455-471). */
function piecesSurCarte(racine, carte, marges, pastilleSurBarre = false) {
  const milieu = (carte.top + carte.bottom) / 2
  for (const el of racine.querySelectorAll(PIECES_SUR_CARTE)) {
    const r = el.closest('[hidden]') ? null : el.getBoundingClientRect()
    if (!r || !(r.width > 0 && r.height > 0)) continue
    if (r.bottom <= carte.top || r.top >= carte.bottom) continue // ACAL2114 — hors de la carte (bande de la pastille au téléphone) : ne la couvre pas
    // La légende et le lecteur du soleil sont ancrés au BAS de la carte (52-etape-panneaux.css : `bottom`) : jamais comptés en haut,
    // même quand une carte courte met leur milieu dans la moitié haute (ACAL1982).
    const enBas = (pastilleSurBarre && el.classList.contains('cal-coque-statut')) || Boolean(el.closest('.cal-carte-soleil'))
    if (!enBas && (r.top + r.bottom) / 2 < milieu) marges.haut = Math.max(marges.haut, pixels(r.bottom - carte.top + ECART_PIECE_PX))
    else marges.bas = Math.max(marges.bas, pixels(carte.bottom - r.top + ECART_PIECE_PX))
  }
}

/** Cadre le toit au-dessus des pièces du bas (`basPx`, lu par le moteur) ; les quatre marges partent aussi en
    `margesPx` pour centrer dans la zone libre (demande croisée au moteur de dessin, `cadrageToit.ts`). */
export function cadrerDansZoneLibre(builder) {
  if (typeof builder?.cadrerToit !== 'function') return false
  builder.fournirMesureMarges?.(() => margesCouvertes()) // ACAL2068 — la fermeture du contour re-mesure les pièces posées sur la carte à CET instant
  const marges = margesCouvertes()
  const couvre = marges.haut + marges.gauche + marges.droite + marges.bas > 0
  return builder.cadrerToit({ zoomMax: ZOOM_MAX_CADRAGE_ATELIER, basPx: marges.bas, ...(couvre ? { margesPx: marges } : {}) })
}
