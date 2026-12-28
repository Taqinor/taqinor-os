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
  const place = margesDuPlacement(racine, carte)
  if (place) return place
  const libre = estPaysageCourt() ? margesDuRectangleLibre(racine, carte) : null
  if (libre) return libre
  const barreOutils = boite('[data-testid="cal-barre-outils-carte"]')
  const marges = {
    // ACAL1824 — la bande d'alertes est aussi posée SUR la carte, sous le bandeau du projet (« Cible estimée », 1 180 × 820).
    haut: Math.max(pixels(boite('[data-testid="cal-barre-projet"]')?.bottom - carte.top), pixels(boite('.cal-coque-alertes')?.bottom - carte.top)),
    gauche: rail && rail.height > rail.width ? pixels(rail.right - carte.left) : 0,
    droite: pixels(carte.right - boite('#rp9-studio-inspecteur:not([data-tiroir="1"])')?.left),
    bas: Math.max(pixels(carte.bottom - barreOutils?.top), hauteurCouverteParTiroir(racine)),
  }
  // ACAL1824 / R42-16 — au téléphone (rail en barre du bas) la pastille s'empile sur la barre d'outils (56-coque-responsive.css).
  const pastilleSurBarre = Boolean(rail && rail.width > rail.height && barreOutils?.height > 0)
  if (rail) piecesSurCarte(racine, carte, marges, pastilleSurBarre, rail.height > rail.width)
  marges.droite = Math.max(marges.droite, colonneDeLaPile(racine, carte))
  boutonsDesBords(racine, carte, marges)
  garderUneZoneLibre(marges, 'haut', 'bas', carte.height)
  garderUneZoneLibre(marges, 'gauche', 'droite', carte.width)
  return marges
}

/* Lot 50 (CI 50534152399, ACAL1824 à 820 × 1180) — à la tablette, la pile publiée (`data-pile`, BandeauxCoque.jsx) descend
   sous les pièces et sa boussole couvrait un sommet du toit cadré. Le toit se cadre à GAUCHE de la colonne de la pile (zoom,
   plein écran et, publiée, la boussole) : la colonne ne dépend pas de la hauteur où la pile se pose. 0 sans pile publiée. */
function colonneDeLaPile(racine, carte) {
  const coque = racine.querySelector('.cal-coque[data-pile]')
  if (!coque || coque.getAttribute('data-pile') === 'masquee') return 0
  const pieces = ['.maplibregl-ctrl-top-right']
  if (coque.getAttribute('data-pile-boussole') === '1') pieces.push('#rp9-compass')
  let gauche = Infinity
  for (const sel of pieces) {
    const el = coque.querySelector(sel)
    const r = el && !el.closest('[hidden]') ? el.getBoundingClientRect() : null
    if (r && r.width > 0 && r.height > 0 && r.left < carte.right && r.right > carte.left) gauche = Math.min(gauche, r.left)
  }
  return Number.isFinite(gauche) ? pixels(carte.right - gauche + ECART_PX) : 0
}

/* L94 (W4, L93G-24) — en Expert, au bureau et à la tablette, la boussole et « Plein écran » sont au bord GAUCHE de la carte, le zoom au
   bord droit : un toit large se cadrait jusque sous eux, et le coin couvert ne se prenait plus (le glissé partait du bouton). Chaque
   bouton compte dans la marge du bord qu'il touche. En Guidé la pile est tout entière à droite, à la place de la maquette. */
const BOUTONS_DES_BORDS = '.cal-carte-plein-ecran, #rp9-compass, .maplibregl-ctrl-top-right'
function boutonsDesBords(racine, carte, marges) {
  if (!racine.querySelector('.cal-coque[data-expert="1"]') || carte.width < 600) return // carte de 756 px dans une fenêtre de 1280 : ses coins passaient encore sous les boutons
  margesDesBoutons(racine, carte, marges, carte)
}
/* `bande` {top, bottom} : seuls comptent les boutons qui la croisent. */
function margesDesBoutons(racine, carte, marges, bande) {
  for (const el of racine.querySelectorAll(BOUTONS_DES_BORDS)) {
    const r = el.closest('[hidden]') ? null : el.getBoundingClientRect()
    if (!r || !(r.width > 0 && r.height > 0) || r.bottom <= bande.top || r.top >= bande.bottom) continue
    if ((r.left + r.right) / 2 < (carte.left + carte.right) / 2) marges.gauche = Math.max(marges.gauche, pixels(r.right - carte.left + ECART_PX))
    else marges.droite = Math.max(marges.droite, pixels(carte.right - r.left + ECART_PX))
  }
}

/* Lot 48 (ACAL1982) — SCÈNE COURTE : au téléphone (390 × 664) un bandeau (alerte, « Brouillon d'un autre poste », site non
   localisé) laisse 40 à 128 px de scène utile. Sous SCENE_COURTE_PX de scène, la coque porte `data-scene-courte="1"`
   (BandeauxCoque.jsx::usePlacementTelephone) et la feuille 56 resserre le bandeau d'alertes à une ligne. Lot 49 : les pièces
   posées SUR la carte ne dépendent plus de ce drapeau, mais du placement (placementTelephone, plus bas).
   Hystérésis : une fois courte, la scène l'est jusqu'à SCENE_COURTE_RETOUR_PX. Le resserrement des bandeaux lui rend quelques
   dizaines de pixels : sans écart, le drapeau basculerait à chaque mesure. Mesuré sur la SCÈNE (`#rp9-studio-scene`), non sur
   la carte, que les pièces repliées font grandir. Tout ce que le retour compacté peut gagner (≈ 160 px) tient dans l'écart : SCENE_COURTE_RETOUR_PX − SCENE_COURTE_PX = 160 px.
   Lot 51 (ACAL1807) : 330 → 400 px. À 390 × 664 la scène mesurait 368 px (bandeau du projet, une alerte, la ligne d'état) :
   non courte, elle laissait 228 px de carte visible au-dessus du tiroir réduit, sous les 45 % de la hauteur. À 390 × 844
   la scène dépasse 400 px : rien n'y change.
   ACAL1807 (rejeu 66) : 400 → 440 px. À 390 × 664, étape Panneaux sans alerte, la scène mesure 413 px (bandeau du projet sur
   trois rangées, rail de 64 px) : non courte, la carte visible (413 − 44 de ligne d'état − 96 de tiroir) ne faisait que 273 px,
   sous les 45 % de la hauteur (299 px). Courte, « Enregistrer » et « Générer le devis » partagent leur rangée (~50 px rendus).
   Le seuil de retour suit : 560 → 600 px, pour garder l'écart de 160 px (440 + 160). 390 × 844 (scène ≈ 593 px) reste non courte au
   départ : 593 ≥ 440 ; le retour ne joue que pour une scène déjà courte. */
export const SCENE_COURTE_PX = 440
export const SCENE_COURTE_RETOUR_PX = 600
export function sceneEstCourte(hauteur, deja = false, telephone = true) {
  if (!telephone || !Number.isFinite(hauteur) || !(hauteur > 0)) return false
  return deja ? hauteur < SCENE_COURTE_RETOUR_PX : hauteur < SCENE_COURTE_PX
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
/* Lot 69 (recouvrements, 1 180 × 820) — au bureau et à la tablette la barre de connexion (« Raccorder automatiquement · Modifier une
   chaîne · Placer l'onduleur · Annuler ») est posée SUR le bas de la carte : le toit cadré passait dessous. Elle compte dans la marge
   basse, comme les autres pièces (même mécanisme que la pastille de chaîne). Au téléphone le placement des pièces s'en charge. */
const BARRE_SUR_CARTE = '.cal-coque-sur-carte .cel-barre'
/* ACAL1830 — les pastilles « Chaîne n » (sprites posés au nord du champ) montent sous le bandeau « Chaînes | Onduleur | Câble » : quand la
   légende des chaînes est là, la marge haute garde la place d'une pastille (≈ 43 px + écart) sous le bandeau. */
export const RESERVE_PASTILLE_CHAINE_PX = 56
/* ACAL1824 (rejeu P14, 390 × 664, calepinage 1980) — au téléphone, à l'étape Toit, la pastille est posée SUR la barre d'outils :
   elle appartient au bas (marge basse = tiroir + barre + pastille + écarts), même quand une carte courte (bandeau d'alerte) met
   son milieu dans la moitié haute — comptée en haut, elle laissait le toit se cadrer sous elle et sous la barre (y 455-471). */
function piecesSurCarte(racine, carte, marges, pastilleSurBarre = false, barreCouvre = false) {
  const milieu = (carte.top + carte.bottom) / 2
  for (const el of racine.querySelectorAll(barreCouvre ? `${PIECES_SUR_CARTE}, ${BARRE_SUR_CARTE}` : PIECES_SUR_CARTE)) {
    const r = el.closest('[hidden]') ? null : el.getBoundingClientRect()
    if (!r || !(r.width > 0 && r.height > 0)) continue
    if (r.bottom <= carte.top || r.top >= carte.bottom) continue // ACAL2114 — hors de la carte (bande de la pastille au téléphone) : ne la couvre pas
    // La légende et le lecteur du soleil sont ancrés au BAS de la carte (52-etape-panneaux.css : `bottom`) : jamais comptés en haut,
    // même quand une carte courte met leur milieu dans la moitié haute (ACAL1982).
    const enBas = (pastilleSurBarre && el.classList.contains('cal-coque-statut')) || el.classList.contains('cel-barre') || Boolean(el.closest('.cal-carte-soleil'))
    if (!enBas && (r.top + r.bottom) / 2 < milieu) marges.haut = Math.max(marges.haut, pixels(r.bottom - carte.top + ECART_PIECE_PX + (el.classList.contains('cel-pastille') && racine.querySelector('.cel-legende') ? RESERVE_PASTILLE_CHAINE_PX : 0)))
    else marges.bas = Math.max(marges.bas, pixels(carte.bottom - r.top + ECART_PIECE_PX))
  }
}

/* M1 — paysage court (844 × 390) : les pièces sont posées CÔTE À CÔTE (bulle à gauche, pastille à droite, puce du soleil).
   Les compter chacune sur toute la largeur laissait 64 px de zone et un toit de 46 px. Ici la zone libre est le plus grand
   rectangle de la carte qu'aucune pièce ne touche (le plus grand petit côté, puis la plus grande surface), rendu en marges.
   Chaque marge reste sous la borne du moteur (zoneLibre.ts::borneMarge, 60 % de la carte). */
export const PAYSAGE_COURT = '(orientation: landscape) and (max-height: 520px) and (min-width: 640px) and (max-width: 1023px)'
export const estPaysageCourt = () => typeof window !== 'undefined' && window.matchMedia?.(PAYSAGE_COURT)?.matches === true
const PIECES_AUTOUR = ['[data-testid="cal-barre-projet"]', '.cal-coque-alertes', '[data-testid="cal-rail-etapes"]', '#rp9-studio-inspecteur',
  '.cal-tiroir-poignee', '[data-testid="cal-barre-outils-carte"]', '.cal-barre-historique', '#rp9-search', '#rp9-etat-vide',
  '.maplibregl-ctrl-top-right'].join(', ')
const PART_MAX_MARGE = 0.6

function margesDuRectangleLibre(racine, carte) {
  const L = carte.width
  const H = carte.height
  const prises = []
  for (const el of racine.querySelectorAll(`${PIECES_AUTOUR}, ${PIECES_SUR_CARTE}, ${BARRE_SUR_CARTE}`)) {
    const r = el.closest('[hidden]') ? null : el.getBoundingClientRect()
    if (!r || !(r.width > 0 && r.height > 0)) continue
    const p = { x0: r.left - carte.left - ECART_PIECE_PX, x1: r.right - carte.left + ECART_PIECE_PX, y0: r.top - carte.top - ECART_PIECE_PX, y1: r.bottom - carte.top + ECART_PIECE_PX }
    if (p.x1 > 0 && p.x0 < L && p.y1 > 0 && p.y0 < H) prises.push(p)
  }
  const bords = (min, max, taille) => [...new Set([0, taille, ...prises.flatMap((p) => [p[min], p[max]])].filter((v) => v >= 0 && v <= taille))].sort((a, b) => a - b)
  const xs = bords('x0', 'x1', L)
  let mieux = null
  const garder = (x0, x1, y0, y1) => {
    if (y0 > H * PART_MAX_MARGE || H - y1 > H * PART_MAX_MARGE) return
    const cote = Math.min(x1 - x0, y1 - y0)
    const aire = (x1 - x0) * (y1 - y0)
    if (cote >= ZONE_LIBRE_MIN_PX && (!mieux || cote > mieux.cote || (cote === mieux.cote && aire > mieux.aire))) mieux = { x0, x1, y0, y1, cote, aire }
  }
  for (const x0 of xs.filter((x) => x <= L * PART_MAX_MARGE)) {
    for (const x1 of xs.filter((x) => x > x0 && L - x <= L * PART_MAX_MARGE)) {
      let y = 0
      for (const p of prises.filter((q) => q.x0 < x1 && q.x1 > x0).sort((a, b) => a.y0 - b.y0)) {
        if (p.y0 > y) garder(x0, x1, y, p.y0)
        y = Math.max(y, p.y1)
      }
      if (y < H) garder(x0, x1, y, H)
    }
  }
  return mieux && { haut: pixels(mieux.y0), bas: pixels(H - mieux.y1), gauche: pixels(mieux.x0), droite: pixels(L - mieux.x1) }
}

/** Cadre le toit au-dessus des pièces du bas (`basPx`, lu par le moteur) ; les quatre marges partent aussi en
    `margesPx` pour centrer dans la zone libre (demande croisée au moteur de dessin, `cadrageToit.ts`).
    Rejeu 52 (390 × 664, retour de « Montrer au client », « Invalid LngLat object: (NaN, NaN) ») — le moteur re-pose le cadrage
    au `idle` suivant : avec des marges FIGÉES, mesurées sur une carte plus haute puis bornées à 60 % chacune de la carte
    raccourcie, la zone libre du volume (caméra inclinée) devenait négative et le zoom NaN. `margesPx` est donc LUE (comme
    celle de la vue client, HabillageClient.jsx::cadrageClient) : chaque pose relit les pièces à son instant, et la zone libre
    y est celle de `margesCouvertes` (au moins ZONE_LIBRE_MIN_PX). */
export function cadrerDansZoneLibre(builder) {
  if (typeof builder?.cadrerToit !== 'function') return false
  builder.fournirMesureMarges?.(() => margesCouvertes()) // ACAL2068 — la fermeture du contour re-mesure les pièces posées sur la carte à CET instant
  const marges = margesCouvertes()
  const couvre = marges.haut + marges.gauche + marges.droite + marges.bas > 0
  const options = { zoomMax: ZOOM_MAX_CADRAGE_ATELIER, basPx: marges.bas }
  // Un accesseur, pas une valeur : un `...{ get margesPx() }` le figerait à l'appel (la décomposition lit l'accesseur).
  if (couvre) Object.defineProperty(options, 'margesPx', { get: () => margesCouvertes(), enumerable: true })
  return builder.cadrerToit(options)
}

/* ════════════════════════════════════════════════════════════════════════════
   Lot 49 « téléphone » — UN SEUL placement des pièces posées sur la scène (moins de 640 px de large).
   Avant : une règle par paire de pièces (pastille sur barre d'outils, adresse sur Plan/3D, soleil sur chiffres…) et des
   seuils de scène « courte » / « minuscule » ; chaque correctif déplaçait le recouvrement vers une autre paire (2161, 2163,
   2197) et le toit cadré de 1980 tombait à 18 × 6 px. Désormais une fonction PURE reçoit la hauteur de la boîte (scène
   moins tiroir) et la taille de chaque pièce, et rend la bande, le rang et le décalage de chacune, ou son repli :
   - bande du HAUT, depuis le haut de la scène : pastille d'état (dans le flux, ACAL2114), rangée d'adresse, consigne du
     tracé, bulle de consigne, chiffres (résumé / puce de Panneaux / pastille de l'Électrique), légende des chaînes ;
   - bande du BAS, depuis le bas de la boîte : barre d'outils (Plan/3D), « Raccorder automatiquement », barre du soleil
     (lecteur de l'heure), carte du soleil (légende), puce du soleil ;
   - ECART_PX entre deux pièces et autour de la zone libre. Les bandes ne se recouvrent pas PAR CONSTRUCTION ; la zone
     libre est ce qui reste, le toit s'y cadre (margesCouvertes lit `data-pl-libre`).
   Sans ZONE_TOIT_MIN_PX de zone libre (de quoi cadrer TOIT_MIN_PX de toit), les pièces se replient dans l'ordre ORDRE_DE_REPLI — le geste passe avant
   l'information : d'abord ce qu'on lit (bulle, légende, carte du soleil en puce, pastille resserrée puis masquée, chiffres),
   puis le lecteur de l'heure en puce, la rangée d'adresse en dernier (jamais sans toit : c'est alors le geste de l'étape) ;
   la consigne du tracé ne se replie jamais (CI 50508888148 : c'est l'instruction de l'étape, ACAL1824 la veut lisible) ;
   « Raccorder automatiquement » ne se replie jamais, la barre d'outils seulement sans toit quand l'adresse et elle ne
   tiennent pas ensemble, la puce seulement si la scène déborde encore (boîte de 40 px). Tout replié, c'est seulement alors le toit qui rétrécit (`toitMinimal` faux).
   TOIT_MIN_PX = 96 : deux cibles de toucher de 44 px et leur écart de 8 px (un sommet à saisir, un pan à toucher à côté) ;
   c'est aussi la hauteur du tiroir guidé, la plus petite pièce « lisible » de l'atelier. 1980 avait 18 × 6.
   ZONE_TOIT_MIN_PX — le cadrage (cadrageToit.ts::cadrerToit, marges mesurées) ne donne au toit que PART_VOLUME_ATELIER
   = 0,72 du plus petit côté de la zone libre (CI 50498196658, 390 × 844 : 96 px de zone ⇒ 69 px de toit). La zone exigée
   est donc TOIT_MIN_PX / 0,72 = 134 px. Le zoom maximal du cadrage (ZOOM_MAX_CADRAGE_ATELIER, z 24) n'y est pour rien :
   un toit de 10 m y ferait ≈ 2 500 px. */
export const TOIT_MIN_PX = 96
export const PART_CADRAGE_TELEPHONE = 0.72 // cadrageToit.ts::PART_VOLUME_ATELIER : égalité vérifiée par BandeauxCoque.test.jsx
export const ZONE_TOIT_MIN_PX = Math.ceil(TOIT_MIN_PX / PART_CADRAGE_TELEPHONE)
export const ECART_PX = 8
export const HAUTEUR_PUCE_PX = 44
export const HAUTEUR_STATUT_PX = 44
export const HAUTEUR_STATUT_DOUBLE_PX = 112 // TEL-ENTETE : statut + avertissement de superposition, empilés
export const HAUTEUR_STATUT_COMPACTE_PX = 28
// `consigne` : la consigne du tracé du constructeur (#rp9-etat-vide, « 1 · Localisez le toit… ») — ACAL1824, CI 50498196658 :
// hors du placement, elle passait sous la barre d'outils.
// `trace` : la barre « Terminer le tracé » / « Annuler le dernier point » (Expert, BandeauxCoque.jsx) — B62-G5-F1 (ACAL1272 c4,
// 390 × 664) : remontée au-dessus du tiroir, elle couvrait la consigne. Elle se pose AU-DESSUS de la consigne et ne se replie
// jamais : elle paraît au premier coin ; posée sous la consigne, elle tombait sous le doigt qui trace (2e touche sur « Annuler
// le dernier point », coin 1 effacé, mesure 390 × 844) ; la consigne, elle, laisse passer les touches (etatVide.ts).
export const PIECES_HAUT = ['statut', 'adresse', 'trace', 'consigne', 'bulle', 'resume', 'legende']
// La puce du soleil juste au-dessus des gestes : même place carte ouverte ou fermée, la carte s'empile au-dessus d'elle
// (CI 50498196658 : empilée au-dessus de la carte ouverte, elle sortait de la scène sous le bandeau du brouillon).
export const PIECES_BAS = ['outils', 'raccorder', 'puce', 'lecteur', 'soleil']
export const ORDRE_DE_REPLI = Object.freeze([
  ['bulle', 'masquee'], ['legende', 'masquee'], ['soleil', 'puce'], ['statut', 'compacte'],
  ['resume', 'masquee'], ['statut', 'masquee'], ['lecteur', 'puce'], ['adresse', 'masquee'],
].map((r) => Object.freeze(r)))

const ZONE_LIBRE_MIN_PLACEMENT_PX = 24

function disposer(H, pieces, etats) {
  const hauteurDe = (nom) => (nom === 'statut' && etats.statut === 'compacte' ? HAUTEUR_STATUT_COMPACTE_PX
    : nom === 'puce' ? HAUTEUR_PUCE_PX : Math.max(0, Math.round(pieces[nom]?.hauteur ?? 0)))
  const sortie = {}
  const posee = (nom) => etats[nom] === 'posee' || etats[nom] === 'compacte'
  let haut = 0
  let rang = 0
  for (const nom of PIECES_HAUT) {
    if (!posee(nom)) { sortie[nom] = { etat: etats[nom] }; continue }
    // La pastille est DANS le flux, au ras du haut ; les pièces flottantes gardent ECART_PX entre elles.
    const debut = nom === 'statut' ? 0 : haut + ECART_PX
    sortie[nom] = { etat: etats[nom], bande: 'haut', rang, haut: debut, hauteur: hauteurDe(nom) }
    haut = debut + hauteurDe(nom)
    rang += 1
  }
  let bas = 0
  rang = 0
  for (const nom of PIECES_BAS) {
    if (!posee(nom)) { sortie[nom] = { etat: etats[nom] }; continue }
    sortie[nom] = { etat: etats[nom], bande: 'bas', rang, bas: bas + ECART_PX, hauteur: hauteurDe(nom) }
    bas += ECART_PX + hauteurDe(nom)
    rang += 1
  }
  const libre = { haut: haut + ECART_PX, bas: H - bas - ECART_PX }
  libre.hauteur = libre.bas - libre.haut
  return { pieces: sortie, libre }
}

function placer(H, pieces, toit, verrousDonnes, replieSoleil = false) {
  // Sans toit, la rangée d'adresse EST le geste de l'étape (localiser le site) : elle ne se replie pas (CI 50498196658).
  const verrous = toit ? verrousDonnes : new Set([...verrousDonnes, 'adresse'])
  const etats = {}
  for (const nom of [...PIECES_HAUT, ...PIECES_BAS]) etats[nom] = pieces[nom]?.present ? 'posee' : 'absente'
  const puceUtile = () => etats.soleil === 'puce' || etats.lecteur === 'puce' || verrous.has('puce')
  const majPuce = () => { if (etats.puce !== 'masquee') etats.puce = puceUtile() ? 'posee' : 'absente' }
  const replis = []
  // ACAL1807 — fenêtre courte (≤ 700 px, 390 × 664) : le lecteur et la légende du soleil se replient d'emblée en PUCE, même
  // quand la zone du toit suffirait : posés, ils couvraient ~110 px du bas d'une carte de 307 px (29,5 % de la hauteur visible).
  // Un toucher sur la puce les rouvre (soleilOuvert) ; carte ouverte (verrous), rien ne se replie ici.
  if (replieSoleil) {
    for (const nom of ['soleil', 'lecteur']) {
      if (etats[nom] === 'posee' && !verrousDonnes.has(nom)) { etats[nom] = 'puce'; replis.push(`${nom}:puce`) }
    }
  }
  majPuce()
  const besoin = toit ? ZONE_TOIT_MIN_PX : 0
  let d = disposer(H, pieces, etats)
  for (const [nom, cible] of ORDRE_DE_REPLI) {
    if (d.libre.hauteur >= besoin) break
    if (etats[nom] === 'absente' || etats[nom] === 'masquee' || etats[nom] === cible || verrous.has(nom)) continue
    etats[nom] = cible
    majPuce()
    replis.push(`${nom}:${cible}`)
    d = disposer(H, pieces, etats)
  }
  // Sans toit et sans place pour l'adresse ET la barre d'outils : la barre cède (avec un toit, jamais).
  if (!toit && d.libre.hauteur < 0 && etats.outils === 'posee' && etats.adresse === 'posee') {
    etats.outils = 'masquee'
    replis.push('outils:masquee')
    d = disposer(H, pieces, etats)
  }
  // Tout replié et la scène déborde encore (boîte de 40 px) : la puce cède en tout dernier, plutôt que de sortir de la scène.
  // ACAL2121 — sortir de la scène (ou toucher les pièces du haut), pas seulement ne laisser aucune zone libre (390 × 560 : 63 px).
  const haut = d.libre.haut - ECART_PX
  const occupe = haut + (H - d.libre.bas - ECART_PX) + (haut > 0 ? ECART_PX : 0)
  if (occupe > H && etats.puce === 'posee' && !verrous.has('puce')) {
    etats.puce = 'masquee'
    replis.push('puce:masquee')
    d = disposer(H, pieces, etats)
  }
  // Lot 52 (choix 2) — le placement se DÉCLARE trop petit (CI 50561184133, 390 × 500) : tout replié, il reste moins de
  // ZONE_LIBRE_MIN_PLACEMENT_PX au toit, ou (sans toit) des pièces débordent encore. La coque grandit alors et défile.
  const tropPetit = d.libre.hauteur < (toit ? ZONE_LIBRE_MIN_PLACEMENT_PX : 0)
  return { ...d, replis, toitMinimal: d.libre.hauteur >= besoin, deborde: d.libre.hauteur < 0, tropPetit }
}

/** Lot 49 — le placement des pièces au téléphone (voir l'en-tête). `hauteur` : boîte utile (px) ; `pieces` :
    `{ nom: { present, hauteur } }` ; `toit` : un toit est à cadrer ; `soleilOuvert` : la puce du soleil a été touchée (la
    carte et le lecteur reviennent, la puce reste pour refermer, d'autres pièces cèdent la place ; sans bande pour elle, elle
    se pose par-dessus le toit : `soleilDessus`). Rend `{ pieces: { nom: { etat, bande, rang, haut | bas, hauteur } },
    libre: { haut, bas, hauteur }, replis, toitMinimal, deborde, tropPetit, soleilDessus? }`,
    `etat` ∈ posee | compacte | puce | masquee | absente ; `haut` depuis le haut de la scène, `bas` depuis le bas de la boîte. */
export function placementTelephone({ hauteur, pieces = {}, toit = true, soleilOuvert = false, replieSoleil = false } = {}) {
  const H = Math.max(0, Math.round(Number.isFinite(hauteur) ? hauteur : 0))
  const premier = placer(H, pieces, toit, new Set(), replieSoleil)
  const replie = premier.pieces.soleil.etat === 'puce' || premier.pieces.lecteur.etat === 'puce'
  if (!soleilOuvert || !replie) return premier
  const ouvert = placer(H, pieces, toit, new Set(['soleil', 'lecteur', 'puce']))
  // CI 50508888148 (390 × 844, brouillon) — ouverte dès 24 px de zone libre, la carte couvrait le toit cadré (1 486 px²) :
  // elle ne prend sa BANDE que si le toit garde sa zone (ZONE_TOIT_MIN_PX avec un toit).
  if (ouvert.libre.hauteur >= Math.max(ZONE_LIBRE_MIN_PLACEMENT_PX, toit ? ZONE_TOIT_MIN_PX : 0)) return ouvert
  // Lot 52 (choix 3 de l'orchestrateur, geste voulu par l'utilisateur) — sinon elle s'ouvre quand même, PAR-DESSUS
  // (`soleilDessus`) : empilée au-dessus de la puce, elle-même au-dessus des gestes (jamais sur la barre d'outils ni
  // « Raccorder »), au-dessus du haut du tiroir (jamais sur sa poignée). Elle peut couvrir le toit (et, boîte trop courte,
  // passer au-dessus du haut de la scène) : la zone libre reste celle de la carte fermée, le toit ne bouge pas. Les pièces
  // du haut se replient comme pour une bande.
  // Avant (CI 50498196658) : `masquee`, un toucher sur la puce n'ouvrait rien (ACAL2121, lecteur caché).
  return { ...ouvert, libre: premier.libre, toitMinimal: premier.toitMinimal, tropPetit: premier.tropPetit, soleilDessus: true }
}

/** Lot 52 (choix 2) — la plus petite boîte (px, ≥ `hauteur`) où le placement carte fermée suffit : pas trop petit, rien ne
    déborde, le toit garde ZONE_TOIT_MIN_PX (s'il y en a un) et la barre d'outils reste posée. La coque trop petite grandit
    jusque-là (BandeauxCoque.jsx::usePlacementTelephone, `--cal-pl-corps`) et défile. */
export function hauteurSuffisante({ hauteur, pieces = {}, toit = true } = {}) {
  const depart = Math.max(0, Math.round(Number.isFinite(hauteur) ? hauteur : 0))
  const suffit = (H) => {
    const p = placementTelephone({ hauteur: H, pieces, toit })
    return !p.tropPetit && !p.deborde && (!toit || p.toitMinimal) && p.pieces.outils.etat !== 'masquee'
  }
  for (let H = depart; H < depart + 2000; H += 1) if (suffit(H)) return H
  return depart + 2000
}

/* Rejeu 18 (code 619773feb, Chromium et WebKit) — la pile de zoom (+, −, puis la puce « plein écran » collée dessous) et la
   boussole étaient HORS du placement : au téléphone, posée à 88 px fixes du haut de la carte, elle couvrait la barre d'outils
   (1980, 390 × 664, simulation périmée : 44 × 25 et 44 × 31 px) et le tiroir la coupait (44 × 5 px) ; à la tablette
   (820 × 1180), posée à « libre-haut + 74 px » pour un résumé de 62 px, le résumé de la simulation périmée couvrait + et −
   (44 × 44 chacun) et la boussole (44 × 29), la consigne du Toit mordait la pile (13 × 12). UNE décision pure, pour les deux :
   la pile se pose dans sa colonne au premier endroit libre à partir de `haut` (au téléphone : le haut de la zone libre du
   placement, au-dessus du tiroir ; à la tablette : sous la plus basse des pièces du haut qui croisent sa colonne), sans
   toucher un obstacle de la colonne à ECART_PX près et sans dépasser `bas`. Faute de place, elle se replie — le geste passe
   avant l'information : la boussole d'abord (« Plan » remet le nord), puis la puce plein écran (`compacte` : + et − seuls),
   puis toute la pile (`masquee` : le pincement zoome encore). Coordonnées en px depuis le haut de la carte (`.maplibregl-map`). */
export const PILE_ZOOM_PX = 89 // deux boutons de 44 px et leur filet
export const PILE_PLEIN_ECRAN_PX = 44 // la puce plein écran, collée sous le −
export const PILE_BOUSSOLE_PX = 44 // la boussole, ECART_PX sous la puce
export const PILE_BOUSSOLE_DECALAGE_PX = PILE_ZOOM_PX + PILE_PLEIN_ECRAN_PX + ECART_PX

function croise(a, b) { return !b || (a.gauche < b.droite && a.droite > b.gauche) }

export function placementPile({ haut = 0, bas = Infinity, obstacles = [], colonne = null, boussole = false, milieu } = {}) {
  const dans = obstacles.filter((o) => o && Number.isFinite(o.haut) && Number.isFinite(o.bas) && o.bas > o.haut && croise(o, colonne))
  const moitie = Number.isFinite(milieu) ? milieu : (haut + bas) / 2
  // Jamais AU-DESSUS d'une pièce du haut de la colonne (résumé, consigne, bulle) : sous la plus basse d'entre elles.
  let depart = Math.round(haut)
  for (const o of dans) if ((o.haut + o.bas) / 2 < moitie) depart = Math.max(depart, Math.round(o.bas + ECART_PX))
  const variantes = [
    ...(boussole ? [['posee', true, PILE_BOUSSOLE_DECALAGE_PX + PILE_BOUSSOLE_PX]] : []),
    ['posee', false, PILE_ZOOM_PX + PILE_PLEIN_ECRAN_PX],
    ['compacte', false, PILE_ZOOM_PX],
  ]
  const candidats = [depart, ...dans.map((o) => Math.round(o.bas + ECART_PX)).filter((c) => c > depart)].sort((a, b) => a - b)
  for (const [etat, avecBoussole, h] of variantes) {
    for (const c of candidats) {
      if (c + h > bas) break
      if (dans.some((o) => o.haut - ECART_PX < c + h && o.bas + ECART_PX > c)) continue
      return { etat, boussole: avecBoussole, haut: c, hauteur: h }
    }
  }
  return { etat: 'masquee', boussole: false, haut: null, hauteur: 0 }
}

/* La zone libre publiée par le placement (BandeauxCoque.jsx, `data-pl-libre="haut,bas"` en px depuis le haut de la scène),
   rapportée à la carte : le toit se cadre ENTRE les deux bandes. Rien sans placement (bureau, tablette, plein écran). */
const DEMI_COTE_PX = 28 // la moitié de l'étiquette « 12,4 m », centrée sur le bord du toit
function margesDuPlacement(racine, carte) {
  const coque = racine.querySelector?.('.cal-coque[data-pl="1"][data-pl-libre]')
  const scene = coque?.querySelector?.('#rp9-studio-scene')?.getBoundingClientRect?.()
  if (!scene) return null
  const [haut, bas] = coque.getAttribute('data-pl-libre').split(',').map(Number)
  if (!Number.isFinite(haut) || !Number.isFinite(bas)) return null
  const marges = { haut: pixels(scene.top + haut - carte.top), bas: pixels(carte.bottom - (scene.top + bas)), gauche: 0, droite: 0 }
  // L93G-24 (au téléphone) — à l'étape Toit on prend les coins au doigt : le contour fermé laissait ceux de droite sous « + / − ».
  if (coque.getAttribute('data-etape') === 'toit') {
    margesDesBoutons(racine, carte, marges, { top: scene.top + haut, bottom: scene.top + bas })
    if (marges.droite) marges.gauche = Math.max(marges.gauche, DEMI_COTE_PX) // repoussé à gauche, le toit garde sa cote de bord entière
    garderUneZoneLibre(marges, 'gauche', 'droite', carte.width)
  }
  garderUneZoneLibre(marges, 'haut', 'bas', carte.height, ZONE_LIBRE_MIN_PLACEMENT_PX)
  return marges
}

/* Lot 67 — EXPERT au téléphone : le constructeur est en flux (carte d'adresse, puis la carte). Avec un bandeau (« Brouillon
   d'un autre poste », alerte), la carte commençait SOUS le tiroir à l'entrée d'une étape : le toit, cadré sur elle, restait
   caché sous le tiroir et la barre des étapes. Si moins de TOIT_VISIBLE_MIN_PX de carte se voient entre la barre du projet et
   le tiroir, le contenu défilant remonte jusqu'à poser le haut de la carte sous la barre du projet. Rend true s'il a défilé. */
export const TOIT_VISIBLE_MIN_PX = 96
export function defilerVersLaCarte(racine = typeof document !== 'undefined' ? document : null) {
  const elCarte = racine?.getElementById?.('rp9-map')
  if (!racine?.querySelector?.('.cal-coque[data-expert="1"]') || !elCarte || elCarte.closest('[data-plein-ecran="1"]')) return false
  const tiroir = racine.querySelector('#rp9-studio-inspecteur[data-tiroir="1"]:not([hidden])')?.getBoundingClientRect()
  const barre = racine.querySelector('[data-testid="cal-barre-projet"]')?.getBoundingClientRect()
  const carte = elCarte.getBoundingClientRect()
  if (!tiroir || !barre || !(carte.height > 0)) return false
  if (Math.min(carte.bottom, tiroir.top) - Math.max(carte.top, barre.bottom) >= TOIT_VISIBLE_MIN_PX) return false
  let boite = elCarte.parentElement
  while (boite && !(boite.scrollHeight > boite.clientHeight && /(auto|scroll)/.test(getComputedStyle(boite).overflowY))) boite = boite.parentElement
  if (!boite) return false
  boite.scrollTop += carte.top - barre.bottom
  return true
}
