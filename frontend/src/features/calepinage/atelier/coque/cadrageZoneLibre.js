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
  const marges = {
    haut: pixels(boite('[data-testid="cal-barre-projet"]')?.bottom - carte.top),
    gauche: rail && rail.height > rail.width ? pixels(rail.right - carte.left) : 0,
    droite: pixels(carte.right - boite('#rp9-studio-inspecteur:not([data-tiroir="1"])')?.left),
    bas: Math.max(pixels(carte.bottom - boite('[data-testid="cal-barre-outils-carte"]')?.top),
      hauteurCouverteParTiroir(racine)),
  }
  if (rail && rail.width > rail.height) piecesDuTelephone(racine, carte, marges)
  else if (rail) piecesDuTelephone(racine, carte, marges, PIECES_DU_HAUT_AU_BUREAU)
  garderUneZoneLibre(marges, 'haut', 'bas', carte.height)
  garderUneZoneLibre(marges, 'gauche', 'droite', carte.width)
  return marges
}

/* Carte plus petite que ses pièces (390 × 664 avec un bandeau d'alerte : carte de 309 px, marges de 317) : une zone libre
   négative faisait tomber la carte en erreur. Les deux marges d'un axe sont réduites dans la même proportion pour laisser
   au moins ZONE_LIBRE_MIN_PX : le toit reste cadré, quitte à passer en partie sous une pièce. */
const ZONE_LIBRE_MIN_PX = 64
function garderUneZoneLibre(marges, a, b, taille) {
  const somme = marges[a] + marges[b]
  const permis = Math.max(0, Math.floor(taille) - ZONE_LIBRE_MIN_PX)
  if (somme <= permis) return
  marges[a] = Math.floor((marges[a] * permis) / somme)
  marges[b] = Math.floor((marges[b] * permis) / somme)
}

/* ACAL1982 — au téléphone (le rail est la barre du bas, hors de la carte) les chiffres, la pastille d'état, la légende du
   soleil et son lecteur sont posés SUR la carte, sur toute sa largeur ou presque : chacun compte dans la marge de son bord
   (moitié haute ⇒ haut, moitié basse ⇒ bas), 8 px d'écart, pour que le toit se cadre entre eux. Une pièce masquée (boîte
   vide) ne compte pas. Le bureau et la tablette (rail vertical) ne passent pas ici. */
const PIECES_SUR_CARTE = '.cal-coque-sur-carte .cal-sur-carte-resume, .cal-coque-sur-carte .cal-pan-puce, .cal-coque-statut, '
  + '.cal-carte-soleil .cal-pan-legende, .cal-carte-soleil .cal-pan-lecteur'
/* R41-16 (rejeu du lot 41, 1 180 × 820, étape Toit) — au bureau et à la tablette (rail vertical) la bulle de consigne et la
   bande « Surface du toit » sont posées en haut à gauche de la carte (empilées de 1 024 à 1 279 px, jusqu'à y 264) : le toit,
   cadré sous le seul bandeau, passait dessous (la cote « 12,4 m » du haut était couverte). Elles comptent dans la marge
   du haut ; la puce de Panneaux, la pastille d'état et les pièces du soleil gardent leurs places du bureau. */
const PIECES_DU_HAUT_AU_BUREAU = '.cal-coque-sur-carte .cal-sur-carte-resume, .cal-coque-sur-carte .cal-toit-bulle'
const ECART_PIECE_PX = 8
function piecesDuTelephone(racine, carte, marges, selecteur = PIECES_SUR_CARTE) {
  const milieu = (carte.top + carte.bottom) / 2
  for (const el of racine.querySelectorAll(selecteur)) {
    const r = el.closest('[hidden]') ? null : el.getBoundingClientRect()
    if (!r || !(r.width > 0 && r.height > 0)) continue
    if ((r.top + r.bottom) / 2 < milieu) marges.haut = Math.max(marges.haut, pixels(r.bottom - carte.top + ECART_PIECE_PX))
    else marges.bas = Math.max(marges.bas, pixels(carte.bottom - r.top + ECART_PIECE_PX))
  }
}

/** Cadre le toit au-dessus des pièces du bas (`basPx`, lu par le moteur) ; les quatre marges partent aussi en
    `margesPx` pour centrer dans la zone libre (demande croisée au moteur de dessin, `cadrageToit.ts`). */
export function cadrerDansZoneLibre(builder) {
  if (typeof builder?.cadrerToit !== 'function') return false
  const marges = margesCouvertes()
  const couvre = marges.haut + marges.gauche + marges.droite + marges.bas > 0
  return builder.cadrerToit({ zoomMax: ZOOM_MAX_CADRAGE_ATELIER, basPx: marges.bas, ...(couvre ? { margesPx: marges } : {}) })
}
