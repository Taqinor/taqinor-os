// ENF22 — helpers extraits de ModeTerrain.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.
import { nombre, contourTerrain, documentSurfacePose, KIND_OMBRIERE, KIND_SOL, REPERE_RANGEES } from './surfacePose'
import { PHRASE_CHAMP_A_RECALCULER, versRepereRangees } from '@roofpro/numerotation'

/** Axe des rangées DÉRIVÉ par le serveur (ERR-QAH-CALEPINAGE-SOL-AXE-NORD-SUD). */
export const AXE_AUTO = 'AUTO'

/**
 * ERR-QAH-CALEPINAGE-SOL-AXE-NORD-SUD — un plan du moteur à 0 module n'est pas
 * un « optimum » à afficher en silence : on DIT qu'aucune table ne tient.
 * `null` quand il y a au moins un module (ou pas de plan).
 */
export function motifChampVide(reponse, kind = KIND_SOL) {
  const plan = (reponse?.plans ?? [])[0] ?? null
  if (!plan) return null
  const modules = Number(plan.modules)
  if (!Number.isFinite(modules) || modules > 0) return null
  // T4-U4-019 — une ombrière se dit avec SES mots (travées, emprise), jamais ceux du champ au sol.
  if (kind === KIND_OMBRIERE) {
    return 'Aucune travée ne tient dans cette emprise avec cette saisie : le moteur n’a posé aucun module. '
      + 'Réduisez le nombre de modules par travée ou agrandissez l’emprise.'
  }
  return 'Aucune table ne tient dans ce terrain avec cette saisie : le moteur '
    + 'n’a posé aucun module. Réduisez le nombre de modules par table ou '
    + 'agrandissez le terrain.'
}

const unDecimale = (v) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(v))

/** ACAL609 — « Entraxe calculé contre l'ombre d'hiver : 5,9 m (latitude 30,4°) », ou `null`. */
export function ligneEntraxeCalcule(anti) {
  if (anti?.politique !== 'ANTI_OMBRAGE' || !Number.isFinite(anti.entraxe_calcule_m)) return null
  return `Entraxe calculé contre l’ombre d’hiver : ${unDecimale(anti.entraxe_calcule_m)} m (latitude ${unDecimale(anti.latitude_deg)}°)`
}

/** ACAL609 — l'alerte « Rangées trop serrées » : allée SAISIE dont l'entraxe est inférieur au calculé, sinon `null`. */
export function alerteOmbrageMutuel(anti) {
  if (anti?.politique !== 'ALLEE_SAISIE') return null
  const { entraxe_applique_m: saisi, entraxe_calcule_m: calcule } = anti
  if (!Number.isFinite(saisi) || !Number.isFinite(calcule) || !(saisi < calcule)) return null
  return 'Rangées trop serrées : chaque rangée ombre la suivante à 10 h solaire au solstice d’hiver '
    + `(heure de dimensionnement du pas). Entraxe saisi ${unDecimale(saisi)} m, entraxe calculé ${unDecimale(calcule)} m `
    + `(latitude ${unDecimale(anti.latitude_deg)}°).`
}

/** Motif FRANÇAIS d'un refus du serveur (400 DRF `{champ: [motif]}`), ou `null`. */
export function motifRefus(data) {
  if (!data || typeof data !== 'object') return null
  if (typeof data.detail === 'string') return data.detail
  for (const cle of ['demande', 'calepinage']) {
    const v = data[cle]
    if (Array.isArray(v) && v.length) return String(v[0])
    if (typeof v === 'string' && v) return v
  }
  return null
}

/**
 * J1 (critique lot 25) — l'azimut qui TOURNE un contour tracé (repère est/nord de la carte) vers le repère du moteur,
 * où x court le long des rangées (`SurfacePolygone` ne lit pas `axe_rangee`). `null` = identité : plein sud (180°) ou
 * azimut non saisi (le moteur reçoit alors 180°) — le contour part tel quel, au bit près.
 */
function azimutDeRotation(saisie) {
  const az = nombre(saisie?.rowAzimuthDeg)
  if (az === null) return null
  return ((az % 360) + 360) % 360 === 180 ? null : az
}

/** J1 — un contour tracé (est, nord) dans le repère des rangées : la rotation du constructeur
 *  (`versRepereRangees`, rangées perpendiculaires à la visée), aucune seconde formule. */
export function contourVersRangees(contourM, saisie) {
  const az = azimutDeRotation(saisie)
  return az === null ? contourM : contourM.map(([est, nord]) => versRepereRangees(est, nord, az))
}

/** J1 — l'inverse : un point du repère des rangées ramené en (est, nord) — la même rotation, d'azimut opposé. */
function versCarteDepuisRangees(saisie) {
  const az = azimutDeRotation(saisie)
  return az === null ? null : ([x, y]) => versRepereRangees(x, y, -az)
}

/**
 * Lot 25 — le marqueur que mérite la réponse à la demande `demandeMoteur(saisie, { contourM })` : `REPERE_RANGEES` si,
 * et seulement si, le contour est parti TOURNÉ (contour tracé + azimut saisi ≠ plein sud), sinon `null`.
 */
export function repereDeLaDemande(saisie, contourM) {
  return contourM && azimutDeRotation(saisie) !== null ? REPERE_RANGEES : null
}

/**
 * Lot 25 — « à recalculer » : un champ au sol TRACÉ, azimut saisi ≠ plein sud, dont le plan affiché a des tables mais
 * pas le marqueur — calculé avant que son contour parte tourné : ses tables sont dans le contour tel quel.
 */
export function champARecalculer({ tracee, saisie, reponse }) {
  const tables = (reponse?.plans ?? [])[0]?.tables ?? []
  return Boolean(tracee) && azimutDeRotation(saisie) !== null && tables.length > 0
    && reponse?._repereTables !== REPERE_RANGEES
}

const SUITE_CONTOUR_ILLISIBLE = ' : rien n’est envoyé au moteur. Retracez le champ sur la carte puis enregistrez-le '
  + 'avant de calculer.'
const orientation = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
const dansLaBoite = (a, b, c) => Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0])
  && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1])
function segmentsSeTouchent(a, b, c, d) {
  const [o1, o2, o3, o4] = [orientation(a, b, c), orientation(a, b, d), orientation(c, d, a), orientation(c, d, b)]
  if (o1 !== o2 && o3 !== o4) return true
  return (o1 === 0 && dansLaBoite(a, b, c)) || (o2 === 0 && dansLaBoite(a, b, d))
    || (o3 === 0 && dansLaBoite(c, d, a)) || (o4 === 0 && dansLaBoite(c, d, b))
}
/** Deux côtés NON voisins de l'anneau se croisent ou se touchent : le contour n'est pas un polygone simple. */
function cotesSeCroisent(anneau) {
  const n = anneau.length
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue
      if (segmentsSeTouchent(anneau[i], anneau[i + 1], anneau[j], anneau[(j + 1) % n])) return true
    }
  }
  return false
}

/**
 * ACAL2073 (D-ACAL-264, D-ACAL-292) — le motif, en mots clairs qui NOMMENT le contour, d'un champ au sol tracé
 * (`kind: 'sol'` + `vertices` non vide, le marqueur du traceur) dont le contour est ILLISIBLE : moins de trois sommets
 * lisibles, aire nulle, côtés qui se croisent. `null` pour un contour lisible (jamais refusé) ou un champ non tracé.
 * Un contour illisible ne retombe jamais sur le rectangle largeur × profondeur.
 */
export function motifContourIllisible(surface) {
  if (surface?.kind !== KIND_SOL || !Array.isArray(surface.vertices) || surface.vertices.length === 0) return null
  const points = (Array.isArray(surface.contourM) ? surface.contourM : []).map((p) => [Number(p?.[0]), Number(p?.[1])])
  // Un anneau fermé (dernier sommet = premier) se lit sans son sommet répété.
  const ferme = points.length > 3 && points.at(-1)[0] === points[0][0] && points.at(-1)[1] === points[0][1]
  const anneau = ferme ? points.slice(0, -1) : points
  if (surface.vertices.length < 3 || anneau.length < 3
    || !anneau.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) {
    return `Le contour tracé de ce champ a moins de trois sommets lisibles${SUITE_CONTOUR_ILLISIBLE}`
  }
  // Les côtés d'abord : un nœud papillon a une aire signée nulle, mais c'est son croisement qu'il faut dire.
  if (cotesSeCroisent(anneau)) return `Les côtés du contour tracé de ce champ se croisent${SUITE_CONTOUR_ILLISIBLE}`
  const aire = anneau.reduce((s, [x1, y1], i) => {
    const [x2, y2] = anneau[(i + 1) % anneau.length]
    return s + x1 * y2 - x2 * y1
  }, 0) / 2
  if (!(Math.abs(aire) > 1e-6)) {
    return `Le contour tracé de ce champ n’a aucune surface (sommets alignés ou confondus)${SUITE_CONTOUR_ILLISIBLE}`
  }
  return null
}

/** Lot 25 — la phrase dite à l'écran pour un champ « à recalculer » : celle de l'atelier et du plan PDF, une seule source. */
export const PHRASE_A_RECALCULER = PHRASE_CHAMP_A_RECALCULER

/**
 * CAL89 — la DEMANDE envoyée au moteur (contrat `pose.json`, clé `demande`).
 * Aucune clé inventée : chaque nom est celui du document d'entrée du moteur.
 *
 * « Modules par table » d'un champ au sol = modules CÔTE À CÔTE le long de la rangée (`modules_par_rang` du moteur).
 * La clé `modules_par_table` du moteur compte, elle, les modules empilés DANS LA PENTE : 10 par table y devenait une
 * table de 10 modules de haut. L'ombrière (« Modules par travée ») garde cette lecture par `modulesDansLaPente`.
 *
 * P102-01 — `partiesCommunesM` : ce qu'un pan ou un autre champ occupe déjà (`partageDuChamp`, même repère que `contourM`) ;
 * le moteur n'y pose rien.
 */
export function demandeMoteur(saisie, { alleeParDefautM = null, contourM = null, modulesDansLaPente = false, partiesCommunesM = [] } = {}) {
  // ACAL2073 — un champ TRACÉ est posé DANS son contour (`contourM`, surface `polygone` du moteur) ; largeur ×
  // profondeur ne valent que pour un champ non tracé.
  // J1 — le contour tracé part TOURNÉ dans le repère des rangées ; le rectangle saisi y est déjà.
  const contour = contourM ? contourVersRangees(contourM, saisie) : contourTerrain(saisie.largeurM, saisie.profondeurM)
  if (!contour) return null
  const azimut = nombre(saisie.rowAzimuthDeg)
  const inclinaison = nombre(saisie.tiltDeg)
  const moduleLong = nombre(saisie.moduleLongM)
  const moduleCourt = nombre(saisie.moduleCourtM)
  const puissance = nombre(saisie.puissanceWc)
  const modulesParTable = nombre(saisie.modulesParTable)
  const allee = nombre(saisie.alleeM)
  if (moduleLong === null || moduleCourt === null || puissance === null) return null

  // ERR-QAH-CALEPINAGE-SOL-AXE-NORD-SUD — l'axe des rangées n'est PAS choisi
  // ici : il est IMPOSÉ par le kit et l'azimut (un module par table plein sud
  // ⇒ rangées est-ouest). `AUTO` demande au serveur de le dériver avec la
  // règle du moteur (`orientation.axe_rangee_impose`) — l'ancien `NORD_SUD`
  // codé en dur rendait un 400 « inconstructible » au cas le plus courant.
  const parametres = {
    kits: ['terrain'],
    axe_rangee: AXE_AUTO,
    mode_pose: 'rangees_explicites_dp',
    pas_recherche_m: 0.01,
  }
  // L'allée n'est envoyée QUE si elle est imposée : sinon le moteur applique
  // sa propre politique — on ne lui souffle jamais une valeur inventée ici.
  // ACAL75 — SEULE exception, déclarée par l'appelant : l'ombrière est une
  // couverture CONTINUE (`alleeParDefautM: 0`, pose jointive) ; l'écran le DIT.
  if (allee !== null) parametres.allee_m = allee
  else if (alleeParDefautM !== null) parametres.allee_m = alleeParDefautM

  return {
    schema_version: 1,
    repere: saisie.repere || 'TERRAIN',
    contour,
    surfaces: [{
      // Le genre « sol » n'est pas encore accepté par le contrat d'échange :
      // le terrain voyage comme surface de pose horizontale (cf. en-tête).
      type: 'polygone',
      repere: saisie.repere || 'TERRAIN',
      contour,
      trous: [],
      axe_rangee: AXE_AUTO,
      niveau: 0,
      pente_deg: 0,
      azimut_deg: azimut === null ? 180 : azimut,
      origine: [0, 0],
      coupures: [],
    }],
    kits: [{
      code: 'terrain',
      libelle: 'Table terrain',
      module_long_m: moduleLong,
      module_court_m: moduleCourt,
      puissance_module_wc: puissance,
      inclinaison_deg: inclinaison === null ? 0 : inclinaison,
      orientation: 'PORTRAIT',
      ...(modulesDansLaPente
        ? { modules_par_table: modulesParTable ?? 1 }
        : { modules_par_table: 1, modules_par_rang: modulesParTable ?? 1 }),
      faitage_m: 0,
    }],
    parametres,
    obstacles: [],
    zones: !contourM ? [] : partiesCommunesM.map((morceau, i) => ({
      repere: `PARTIE-COMMUNE-${i + 1}`, nature: 'INTERDITE', sommets: contourVersRangees(morceau, saisie), hauteur_m: null, retrait_m: 0,
    })),
  }
}

/**
 * CAL89 — la surface de pose PERSISTÉE dans le document v2
 * (`poseSurfaces[]`, contrat `roof_layout_v2.schema.json`). ACAL25 : un simple
 * appel du survivant `surfacePose.js::documentSurfacePose` (le même que pour
 * l'ombrière) — module et allée compris.
 */
export function documentTerrain(saisie, reponse) {
  return documentSurfacePose(saisie, reponse, KIND_SOL)
}

/* ============================================================================
   CALX50 — LE CHAMP EST DESSINÉ, PLUS SEULEMENT COMPTÉ.
   ----------------------------------------------------------------------------
   Constat : cet écran postait au moteur et n'affichait que quatre nombres. Le
   placement des tables existait pourtant déjà, PUR et testé, dans le builder
   (`construireChampPose`, `@roofpro/scene3d`) — sans aucun appelant applicatif.
   On le branche : les tables, le compte, le pas, l'emprise et le taux viennent
   de LUI ; cet écran ne fait que les METTRE EN PAGE.

   CHARGEMENT PARESSEUX, comme le builder dans `ToitureDesign.jsx` : le module
   `scene3d` porte aussi la couche WebGL (Three + le lecteur de cartes). Un
   import statique les ferait tomber dans le paquet de CETTE route alors qu'on
   n'a besoin que d'une fonction de placement. Le module ne se charge donc
   qu'une fois l'écran ouvert ; s'il ne se charge pas, on le DIT et on ne
   dessine rien à sa place.

   CE QUI N'EST PAS RÉUTILISÉ, ET POURQUOI — `Vue2DPlan.jsx` projette un toit
   GÉORÉFÉRENCÉ : son résumé nomme des axes E-O / N-S et son compte s'intitule
   « module(s) ». Ici il n'y a AUCUN ancrage géographique (le terrain est saisi
   en mètres, les rangées tournées d'un azimut saisi) et les rectangles posés
   sont des TABLES, pas des modules : afficher ces deux libellés serait
   affirmer deux choses fausses. On garde donc les primitives de plan
   (`formatCote`, `milieu` de `plan2d.js`) et on pose le dessin dessus.

   `nonMesure` EST AFFICHÉ TEL QUEL : pente non renseignée, pas non mesurable,
   taux non calculable — chaque manque est dit avec les mots du service, jamais
   comblé par une valeur de remplacement.
   ========================================================================== */

/** Zone de dessin du champ (unités du `viewBox`, pas des pixels d'écran). */
export const VUE_LARGEUR = 900

export const VUE_HAUTEUR = 520

/**
 * CALX50 — la MISE EN PAGE du champ : mètres du moteur → coordonnées de la
 * zone de dessin. La MÊME échelle sur les deux axes (une longueur lue sur le
 * dessin est la longueur réelle), et l'axe des rangées vers le HAUT.
 *
 * Aucune géométrie n'est décidée ici : le contour vient de la saisie, les
 * tables de `construireChampPose`, les rangées et le pas du moteur. Contour de
 * moins de trois sommets ⇒ `null` : il n'y a rien à dessiner, et on ne dessine
 * pas un champ supposé.
 */
export function planVue2D({
  contourM,
  tables = [],
  rangees = [],
  pasM = null,
  compteModules = null,
  largeurPx = VUE_LARGEUR,
  hauteurPx = VUE_HAUTEUR,
  margePx = 28,
  versCarte = null,
} = {}) {
  const contour = (contourM ?? [])
    .map((p) => [Number(p?.[0]), Number(p?.[1])])
    .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
  if (contour.length < 3) return null
  if (!(largeurPx > 0) || !(hauteurPx > 0)) return null

  // Les tables telles que le service les a PLACÉES (centre + emprise, mètres).
  const rectangles = []
  for (const t of tables ?? []) {
    const cx = Number(t?.cx)
    const cy = Number(t?.cy)
    const l = Number(t?.largeurM)
    const p = Number(t?.profondeurM)
    if (![cx, cy, l, p].every((v) => Number.isFinite(v))) continue
    rectangles.push([
      [cx - l / 2, cy - p / 2],
      [cx + l / 2, cy - p / 2],
      [cx + l / 2, cy + p / 2],
      [cx - l / 2, cy + p / 2],
    ])
  }

  // Les bornes du repère des RANGÉES : les rangées et la cote du pas s'y tracent (x le long des rangées).
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const [x, y] of [...contour, ...rectangles.flat()]) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  const yRangees = Array.from(new Set((rangees ?? [])
    .map((r) => Number(r?.y0))
    .filter((v) => Number.isFinite(v)))).sort((a, b) => a - b)
  const pas = Number.isFinite(pasM) ? pasM : null
  const xCote = minX + Math.max(1e-6, maxX - minX) / 2

  // J1 — un champ TRACÉ se dessine dans le repère de la CARTE : chaque point posé y revient par `versCarte` (la
  // rotation inverse de celle envoyée au moteur). Sans `versCarte`, les deux repères sont le même : rien ne bouge.
  const carte = versCarte ?? ((p) => p)
  const contourCarte = contour.map(carte)
  const tablesCarte = rectangles.map((q) => q.map(carte))
  let pMinX = Infinity
  let pMaxX = -Infinity
  let pMinY = Infinity
  let pMaxY = -Infinity
  for (const [x, y] of [...contourCarte, ...tablesCarte.flat()]) {
    if (x < pMinX) pMinX = x
    if (x > pMaxX) pMaxX = x
    if (y < pMinY) pMinY = y
    if (y > pMaxY) pMaxY = y
  }
  const etendueX = Math.max(1e-6, pMaxX - pMinX)
  const etendueY = Math.max(1e-6, pMaxY - pMinY)
  const marge = Math.max(0, Math.min(Math.min(largeurPx, hauteurPx) / 2 - 1, margePx))
  const pxParM = Math.min((largeurPx - 2 * marge) / etendueX, (hauteurPx - 2 * marge) / etendueY)
  const decX = (largeurPx - etendueX * pxParM) / 2
  const decY = (hauteurPx - etendueY * pxParM) / 2
  // L'axe des rangées (ou le nord, sur un champ tracé) monte vers le HAUT du dessin : y décroît à l'écran.
  const versPx = (p) => {
    const [x, y] = carte(p)
    return [decX + (x - pMinX) * pxParM, decY + (pMaxY - y) * pxParM]
  }

  const cotePas = pas !== null && yRangees.length >= 2
    ? {
      // Le trait de cote mesure EXACTEMENT le pas rendu par le service : on
      // part de la première rangée et on avance de ce pas, plutôt que de
      // joindre deux rangées qui pourraient être plus éloignées que lui.
      lengthM: pas,
      from: versPx([xCote, yRangees[0]]),
      to: versPx([xCote, yRangees[0] + pas]),
    }
    : null

  return {
    largeurPx,
    hauteurPx,
    pxParM,
    contour: contour.map(versPx),
    tables: rectangles.map((q) => q.map(versPx)),
    rangees: yRangees.map((y) => ({
      y0: y,
      from: versPx([minX, y]),
      to: versPx([maxX, y]),
    })),
    cotes: contour.map((a, i) => {
      const b = contour[(i + 1) % contour.length]
      return {
        lengthM: Math.hypot(b[0] - a[0], b[1] - a[1]),
        from: versPx(a),
        to: versPx(b),
      }
    }),
    cotePas,
    // Le compte du MOTEUR, recopié — jamais le nombre de rectangles dessinés.
    compteModules,
  }
}

/**
 * ENF19 — la mise en page 2D du champ PLACÉ par le service (terrain ou
 * ombrière) : le contour vient des dimensions SAISIES, les tables, le pas et le
 * compte du `champ` rendu par le service, les rangées du plan du moteur. Pas de
 * champ posé ⇒ rien à dessiner (`null`), jamais un champ supposé.
 */
export function vueDuChamp(champ, plan, saisie, contourM = null, repereTables = null) {
  if (!champ) return null
  // ACAL2073 — un champ tracé se dessine dans SON contour, celui où le moteur a posé les tables. J1 / lot 25 — si (et
  // seulement si) le plan est MARQUÉ (`repereTables`, calcul neuf tourné ou surface relue marquée), ses tables sont
  // dans le repère des rangées : le contour y est tourné, puis tout le dessin revient dans le repère de la carte
  // (`versCarte`). Sans marqueur (ancien champ, plein sud, rectangle) : rien ne tourne, le dessin d'avant le lot 25.
  const contour = contourM ?? contourTerrain(saisie.largeurM, saisie.profondeurM)
  const versCarte = repereTables === REPERE_RANGEES ? versCarteDepuisRangees(saisie) : null
  return planVue2D({
    contourM: versCarte && contour ? contourVersRangees(contour, saisie) : contour,
    versCarte,
    tables: champ.tables,
    rangees: plan?.rangees ?? [],
    pasM: champ.pasInterRangeeM,
    compteModules: champ.modules,
  })
}
