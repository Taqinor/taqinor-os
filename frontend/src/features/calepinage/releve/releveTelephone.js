/* ============================================================================
   « RELEVÉ DE VISITE » AU TÉLÉPHONE — les règles pures de l'écran (maquette Telephone).
   ----------------------------------------------------------------------------
   OÙ VONT LES VALEURS (aucune porte neuve, aucun statut neuf) :
     * Longueur / Largeur → deux CHAÎNES DE COTES du relevé terrain (une cote chacune,
       nommée « Longueur » / « Largeur »), dans le MÊME corps que le panneau de l'atelier
       (`corpsReleve.js`) ; les autres chaînes du relevé courant sont gardées telles quelles.
     * Le toit regarde vers → l'azimut boussole du relevé + sa précision DÉCLARÉE.
     * Pente du toit → la pente du PAN (`zones[i].pitchDeg` + `pitchSource`) par la primitive
       d'écriture par section, exactement comme `SaisiePente.jsx` (provenance `telephone`
       quand elle vient du capteur, rien sinon).
     * Photos → les photos de site (genres de `PhotoSite.Genre` : drone / oblique / sol)
       par `fileEnvoiPhotos.deposerOuMettreEnFile` (la file hors ligne existante).
   ========================================================================== */
import { useEffect, useLayoutEffect, useState } from 'react'
import api from '../../../api/axios'
import calepinageApi from '../../../api/calepinageApi'
import { formatNumber } from '../../../lib/format'
import { identiteCarte, villeDe } from '../CalepinageList.helpers'

import { creerRepere, lngLatVersMetres, ORDRE_LNGLAT } from '../repere'

export const LONGUEUR = 'Longueur'
export const LARGEUR = 'Largeur'

/* Les 3 genres EXACTS de `PhotoSite.Genre` (models.py) : le serveur n'en stocke pas d'autre. */
export const CATEGORIES_PHOTO = [
  { genre: 'drone', libelle: 'Drone' },
  { genre: 'oblique', libelle: 'Oblique (aérienne)' },
  { genre: 'sol', libelle: 'Depuis le sol' },
]

/** « 12,4 » → « 12.4 » (on normalise, on ne refuse jamais une virgule). */
export const versPoint = (texte) => String(texte ?? '').trim().replace(',', '.')
/** 12.4 → « 12,4 » pour l'affichage français. */
export const versVirgule = (v) => (v === '' || v === null || v === undefined ? '' : String(v).replace('.', ','))

/** Une chaîne est vide quand ni son nom, ni son total, ni aucune cote ne porte de saisie. */
const vide = (c) => !c.nom && c.totalMesure === '' && c.cotes.every((k) => !k.nom && (k.valeur === '' || k.valeur === null))

/** Les chaînes RÉELLEMENT saisies (le gabarit vide du panneau de l'atelier est écarté). */
export const chainesSaisies = (chaines) => (chaines ?? []).filter((c) => !vide(c))

/** La valeur de la mesure `nom` (chaîne à une cote du même nom), ou ''. */
export function mesureDesChaines(chaines, nom) {
  const c = (chaines ?? []).find((x) => x.nom === nom && x.cotes.length === 1)
  return c ? String(c.cotes[0].valeur ?? '') : ''
}

/** Les chaînes avec la mesure `nom` posée (ou retirée si vide) — les autres chaînes intactes. */
export function avecMesure(chaines, nom, valeur) {
  const v = versPoint(valeur)
  const autres = (chaines ?? []).filter((x) => !(x.nom === nom && x.cotes.length === 1))
  if (v === '') return autres
  return [...autres, { nom, totalMesure: '', toleranceM: '', cotes: [{ nom, valeur: v }] }]
}

const DIRECTIONS = [
  'Nord', 'Nord-nord-est', 'Nord-est', 'Est-nord-est', 'Est', 'Est-sud-est', 'Sud-est', 'Sud-sud-est',
  'Sud', 'Sud-sud-ouest', 'Sud-ouest', 'Ouest-sud-ouest', 'Ouest', 'Ouest-nord-ouest', 'Nord-ouest', 'Nord-nord-ouest',
]

/** Azimut (0 = nord, sens horaire) → l'une des 16 directions de la rose, ou ''. */
export function nomDirection(azimutDeg) {
  const a = Number(azimutDeg)
  if (azimutDeg === '' || azimutDeg === null || !Number.isFinite(a)) return ''
  return DIRECTIONS[Math.round((((a % 360) + 360) % 360) / 22.5) % 16]
}

/** Le jour local AAAA-MM-JJ : la date du relevé fait SUR PLACE, aujourd'hui. */
export function dateDuJour(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Téléphone posé à plat sur le pan, le haut vers le faîte (convention de `SaisiePente`). */
export function mesureDuCapteur(inclinaison, visee) {
  const c = Math.cos(inclinaison.betaDeg * Math.PI / 180) * Math.cos(inclinaison.gammaDeg * Math.PI / 180)
  return {
    penteDeg: Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI,
    azimutDeg: visee && !visee.indisponible ? (visee.azimutDeg + 180) % 360 : null,
  }
}

const dixieme = (v) => Math.round(v * 10) / 10

/**
 * Décision du fondateur du 15/12/2026 : deux pans séparés par un jour de 10 cm OU MOINS sont traités comme jointifs pour la
 * cote d'ensemble (le jour n'est pas compté) ; au-delà, le jour est compté comme avant. Les pans eux-mêmes ne bougent pas.
 */
export const JOUR_JOINTIF_MAX_M = 0.1
/** 1 mm : l'arrondi des coordonnées (lng/lat → mètres) ne fait pas basculer un jour de 10 cm pile. */
const MARGE_MESURE_M = 0.001

/** L'étendue d'une suite d'intervalles [début, fin] : du premier début à la dernière fin, moins chaque jour de JOUR_JOINTIF_MAX_M ou moins. */
function etendueSansJoursJointifs(intervalles) {
  const tries = [...intervalles].sort((p, q) => p[0] - q[0])
  let fin = tries[0][1]
  let etendue = 0
  let debutBloc = tries[0][0]
  tries.slice(1).forEach(([d, f]) => {
    const jour = d - fin
    if (jour > 0 && jour <= JOUR_JOINTIF_MAX_M + MARGE_MESURE_M) {
      etendue += fin - debutBloc
      debutBloc = d
    }
    fin = Math.max(fin, f)
  })
  return etendue + (fin - debutBloc)
}
const longueurDe = (v) => Math.hypot(v.x, v.y)

/** Les 4 sommets servis d'un pan (contour fermé accepté), ou null. */
function quatreSommets(zone) {
  const brut = Array.isArray(zone?.vertices) ? zone.vertices : []
  const sommets = brut.length === 5 && brut[0][0] === brut[4][0] && brut[0][1] === brut[4][1] ? brut.slice(0, 4) : brut
  if (sommets.length !== 4 || sommets.some((p) => !Array.isArray(p) || !Number.isFinite(Number(p[0])) || !Number.isFinite(Number(p[1])))) return null
  return sommets
}

/** Un pan RECTANGLE (4 coins à angle droit, côtés opposés égaux) dans le repère commun : coins, arêtes, côtés ; sinon null. */
function rectangleDuPan(zone, repere) {
  const sommets = quatreSommets(zone)
  if (!sommets) return null
  const m = sommets.map((p) => lngLatVersMetres(repere, p, ORDRE_LNGLAT))
  const aretes = [0, 1, 2, 3].map((i) => ({ x: m[(i + 1) % 4].x - m[i].x, y: m[(i + 1) % 4].y - m[i].y }))
  const droits = [0, 1, 2, 3].every((i) => {
    const a = aretes[i]
    const b = aretes[(i + 1) % 4]
    return longueurDe(a) > 0 && longueurDe(b) > 0 && Math.abs(a.x * b.x + a.y * b.y) / (longueurDe(a) * longueurDe(b)) < 0.03
  })
  const [a, b, c, d] = aretes.map(longueurDe)
  if (!droits || Math.abs(a - c) > 0.02 * Math.max(a, c) || Math.abs(b - d) > 0.02 * Math.max(b, d)) return null
  return { coins: m, aretes, a, b }
}

/** Les pans rectangles forment-ils UN rectangle (alignés, sans chevauchement, sans trou) ? Ses deux côtés, sinon null. */
function rectangleDEnsemble(rects) {
  const a0 = rects[0].aretes[0]
  const u = { x: a0.x / longueurDe(a0), y: a0.y / longueurDe(a0) }
  const alignes = rects.every((r) => r.aretes.every((e) => {
    const l = longueurDe(e)
    return Math.min(Math.abs(e.x * u.x + e.y * u.y), Math.abs(e.x * u.y - e.y * u.x)) / l < 0.03
  }))
  if (!alignes) return null
  // Chaque pan en boîte [s0, s1] × [t0, t1] sur les axes du premier pan.
  const boites = rects.map((r) => {
    const s = r.coins.map((p) => p.x * u.x + p.y * u.y)
    const t = r.coins.map((p) => -p.x * u.y + p.y * u.x)
    return { s0: Math.min(...s), s1: Math.max(...s), t0: Math.min(...t), t1: Math.max(...t), aire: r.a * r.b }
  })
  const commun = (p, q) => Math.max(0, Math.min(p.s1, q.s1) - Math.max(p.s0, q.s0)) * Math.max(0, Math.min(p.t1, q.t1) - Math.max(p.t0, q.t0))
  for (let i = 0; i < boites.length; i += 1) {
    for (let j = i + 1; j < boites.length; j += 1) {
      if (commun(boites[i], boites[j]) > 0.02 * Math.min(boites[i].aire, boites[j].aire)) return null
    }
  }
  const largeurS = etendueSansJoursJointifs(boites.map((b) => [b.s0, b.s1]))
  const largeurT = etendueSansJoursJointifs(boites.map((b) => [b.t0, b.t1]))
  const aireEnsemble = largeurS * largeurT
  const somme = boites.reduce((tot, b) => tot + b.aire, 0)
  if (!(aireEnsemble > 0) || Math.abs(aireEnsemble - somme) > 0.02 * aireEnsemble) return null
  return { grand: Math.max(largeurS, largeurT), petit: Math.min(largeurS, largeurT) }
}

/**
 * ACAL1836 — les cotes du toit DÉJÀ CRÉÉ, lues sur TOUS ses pans (un pan seul est aussi accepté) :
 *   * `Longueur` / `Largeur` : celles du toit ENTIER, seulement quand ses pans sont des RECTANGLES (4 coins à angle droit,
 *     côtés opposés égaux) qui, ensemble, forment UN rectangle (alignés, sans chevauchement ni trou) ; la longueur est le
 *     grand côté. Sinon `null` : rien n'est repris, rien n'est inventé (un toit en L n'a pas « une » largeur).
 *   * `pans` : chaque pan NOMMÉ (son libellé, sinon « Pan N ») avec ses propres cotes, `null` si son contour n'est pas un
 *     rectangle.
 * Aucun pan rectangle : `null`. Mètres au dixième.
 */
export function cotesDuToit(zones) {
  const liste = (Array.isArray(zones) ? zones : [zones]).filter(Boolean)
  const origine = liste.map(quatreSommets).find(Boolean)
  if (!origine) return null
  const repere = creerRepere({ origine_lnglat: origine[0], ordre: ORDRE_LNGLAT })
  const rects = liste.map((z) => rectangleDuPan(z, repere))
  if (!rects.some(Boolean)) return null
  const pans = liste.map((z, i) => {
    const r = rects[i]
    return {
      nom: (typeof z.label === 'string' && z.label.trim()) || `Pan ${i + 1}`,
      [LONGUEUR]: r ? dixieme(Math.max(r.a, r.b)) : null,
      [LARGEUR]: r ? dixieme(Math.min(r.a, r.b)) : null,
    }
  })
  const ensemble = rects.every(Boolean) ? rectangleDEnsemble(rects) : null
  return {
    [LONGUEUR]: ensemble ? dixieme(ensemble.grand) : null,
    [LARGEUR]: ensemble ? dixieme(ensemble.petit) : null,
    pans,
  }
}

const metresSaisis = (v) => {
  const n = Number(versPoint(v))
  return versPoint(v) !== '' && Number.isFinite(n) && n > 0 ? n : null
}
/** Deux cotes au dixième près : la même. */
const memeCote = (a, b) => a !== null && b !== null && b !== undefined && Math.abs(a - b) < 0.1 - 1e-9

/** ACAL1836 (M2) — à 5 % près, le toit DESSINÉ est encore celui du relevé (12,4 corrigé en 12,5) : son plan reste, avec ses panneaux. */
const TOLERANCE_DESSIN = 0.05
const memeToit = (a, b) => a !== null && b != null && Math.abs(a - b) <= TOLERANCE_DESSIN * b

/**
 * P89-2 — le dessin et ses cotes disent LE MÊME toit. Le plan de l'atelier (10 × 6) portait les cotes du relevé
 * (12,6 × 8,1) : quand le toit dessiné est un rectangle et que le relevé en donne d'autres cotes, le dessin est le
 * rectangle RELEVÉ, à l'échelle, longueur à l'horizontale (là où sa cote est écrite), sans panneau.
 * Ailleurs le plan de l'atelier reste, et une cote qui n'est pas la sienne n'est pas posée dessus (elle reste dans son champ).
 * `debout` : le grand côté du plan est vertical, la cote de longueur se lit donc à droite.
 */
export function dessinDuReleve({ plan, cotesToit, longueur, largeur }) {
  const [l, w] = [metresSaisis(longueur), metresSaisis(largeur)]
  if (!plan) return { plan: null, source: null, debout: false, montrerLongueur: true, montrerLargeur: true }
  const [memeL, memeW] = [memeCote(l, cotesToit?.[LONGUEUR]), memeCote(w, cotesToit?.[LARGEUR])]
  if (memeToit(l, cotesToit?.[LONGUEUR]) && memeToit(w, cotesToit?.[LARGEUR])) {
    return { plan, source: 'atelier', debout: plan.maxY - plan.minY > plan.maxX - plan.minX, montrerLongueur: true, montrerLargeur: true }
  }
  if (l !== null && w !== null && cotesToit?.[LONGUEUR] != null) {
    return {
      plan: {
        pans: [[{ x: 0, y: 0 }, { x: l, y: 0 }, { x: l, y: w }, { x: 0, y: w }]],
        modules: [], motifs: [], sansModules: true, minX: 0, maxX: l, minY: 0, maxY: w,
      },
      source: 'releve', debout: false, montrerLongueur: true, montrerLargeur: true,
    }
  }
  return {
    plan, source: 'atelier', debout: plan.maxY - plan.minY > plan.maxX - plan.minX,
    montrerLongueur: memeL, montrerLargeur: memeW,
  }
}

const cotesRelevees = (chaines) => [LONGUEUR, LARGEUR].map((nom) => metresSaisis(mesureDesChaines(chaines, nom)))
/** Le relevé porte-t-il une longueur ou une largeur de toit ? */
export const aDesCotesDeToit = (chaines) => cotesRelevees(chaines).some((v) => v !== null)
// Une décimale au moins, deux au plus.
const metresFr = (v) => formatNumber(v, { decimals: 2 }).replace(/0$/, '')

/**
 * P89-1 — la phrase qui dit que le relevé et le toit dessiné ne font pas les mêmes cotes, ou null (mêmes cotes, ou rien de
 * comparable : aucune cote relevée, toit qui n'est pas un rectangle). Deux cotes relevées se comparent grand côté à grand
 * côté ; une seule, à la cote du même nom. La pente n'est pas ici : le relevé l'écrit directement sur le pan.
 */
export function ecartReleveToit({ releveLe, chaines, zones }) {
  const [l, w] = cotesRelevees(chaines)
  const toit = cotesDuToit(zones)
  if ((l === null && w === null) || toit?.[LONGUEUR] == null || toit[LARGEUR] == null) return null
  const deux = l !== null && w !== null
  const [grand, petit] = deux ? [Math.max(l, w), Math.min(l, w)] : [l, w]
  const pareil = (v, t) => v === null || memeCote(v, t)
  if (pareil(grand, toit[LONGUEUR]) && pareil(petit, toit[LARGEUR])) return null
  const [, mois, jour] = String(releveLe ?? '').split('-')
  const cotes = deux ? `${metresFr(grand)} × ${metresFr(petit)} m`
    : `${l !== null ? 'longueur' : 'largeur'} ${metresFr(l ?? w)} m`
  return `Relevé${jour ? ` du ${jour}/${mois}` : ''} : ${cotes} — le toit dessiné fait `
    + `${metresFr(toit[LONGUEUR])} × ${metresFr(toit[LARGEUR])} m (vu de dessus)`
}

/** D'où vient la pente enregistrée sur le pan — jamais « mesurée » sans le capteur. */
function provenancePente(zone) {
  const source = zone?.pitchSource
  if (source && typeof source === 'object') {
    if (source.provenance === 'telephone') return 'mesurée'
    if (source.provenance === 'visite') return 'de la visite'
    return 'saisie à la main'
  }
  return null
}

/**
 * La carte « Pente du toit » : la pente DU PAN telle que le document la stocke, lue comme
 * l'atelier la lit (`EtapeToit.penteAffichee`). Un pan `roofType: 'flat'` est un TOIT PLAT :
 * son `pitchDeg` (22 posé par `panVierge`, zones.ts) n'est pas une pente, et l'inclinaison
 * des TABLES (`geometry.tiltDeg`, celle que l'API publie dans `pose`) n'est pas celle du toit.
 * `pente` = la valeur en attente de « Terminer » ({ degres, capteur }), elle prime.
 * Rend { valeur, aide, bouton } ; `valeur` null = rien de stocké.
 */
export function penteDuPan(zone, pente = null) {
  if (pente) {
    const provenance = pente.capteur ? 'mesurée' : 'saisie à la main'
    return { valeur: `${degres(pente.degres)} · ${provenance}`, nombre: degres(pente.degres), provenance, aide: null, bouton: 'Mesurer encore' }
  }
  if (zone?.roofType === 'flat') return { valeur: 'Toit plat', nombre: 'Toit plat', provenance: null, aide: 'Toit plat : ce pan n’a pas de pente à saisir.', bouton: 'Mesurer' }
  const deg = zone?.pitchDeg === null || zone?.pitchDeg === undefined ? NaN : Number(zone.pitchDeg)
  if (!Number.isFinite(deg)) return { valeur: null, nombre: null, provenance: null, aide: null, bouton: 'Mesurer' }
  const provenance = provenancePente(zone)
  if (!provenance) {
    return {
      valeur: `${degres(deg)} · valeur de départ, à confirmer`, nombre: degres(deg), provenance: 'valeur de départ, à confirmer',
      aide: null, bouton: 'Mesurer',
    }
  }
  return {
    valeur: `${degres(deg)} · ${provenance}`, nombre: degres(deg), provenance, aide: null,
    bouton: provenance === 'mesurée' ? 'Mesurer encore' : 'Mesurer',
  }
}

/** La ligne sous « Relevé de visite » : la MÊME règle de titre que la liste (`identiteCarte` : le client rattaché, à défaut le
 *  lead, à défaut le nom propre du calepinage), puis la ville — lus sur le détail servi (`GET /calepinages/<id>/`). */
export function ligneProjet(detail) {
  if (!detail) return ''
  const qui = identiteCarte(detail).titre.trim()
  const ville = String(villeDe(detail) || detail.client?.ville || '').trim()
  return ville && qui && !qui.includes(ville) ? `${qui} — ${ville}` : qui
}

/* Lot 22 (reprise R82 O4) — LA source des phrases « hors ligne » du relevé, lues par la note, par « Terminer » sans
   réseau et par la flèche « Retour » hors ligne : l'écran ne peut plus se contredire. Ce que le téléphone garde
   VRAIMENT : un relevé n'entre dans la file d'envoi (`useReleveEnFile`) que par « Terminer le relevé » ; avant, seules
   les mesures tapées sont au brouillon (`useBrouillonReleve`) et rien ne part au retour du réseau. */
export const PHRASES_HORS_LIGNE = {
  /** « Terminer » sans réseau : le relevé vient d'entrer dans la file. */
  garde: 'Relevé gardé sur cet appareil : il partira au retour du réseau.',
  /** Le relevé terminé attend dans la file (`suffixe` : « (2 mesures) », ou rien). */
  termine: (suffixe = '') => `Le relevé terminé est gardé sur cet appareil${suffixe} : il partira dès le retour du réseau.`,
  /** Rien en file : seul « Terminer » le garde pour l'envoi. */
  aTerminer: '« Terminer le relevé » garde le relevé sur cet appareil jusqu’au retour du réseau.',
}

/** R82 O4 — ce que dit la flèche « Retour » hors ligne (elle garde le technicien sur son relevé), selon l'état RÉEL de
 *  la file : relevé terminé en attente → il partira seul ; sinon → rien n'est envoyé, et seul « Terminer » le garde. */
export function phraseRetourHorsLigne(releveEnFile) {
  return releveEnFile
    ? `Vous êtes hors ligne. ${PHRASES_HORS_LIGNE.termine()}`
    : `Vous êtes hors ligne : le relevé n’est pas encore enregistré, vos saisies restent sur cet écran. ${PHRASES_HORS_LIGNE.aTerminer}`
}

/** La note hors ligne, avec le compte RÉEL de la file (les photos, et le relevé terminé s'il attend le réseau) et
 *  celui des MESURES gardées sur le téléphone (T4-U4-022 : en ligne aussi, une mesure tapée n'est enregistrée
 *  qu'avec « Terminer le relevé » — l'écran le dit au lieu de le taire). */
export function noteHorsLigne(enAttente, enLigne, releveEnFile = false, mesures = 0) {
  const n = Number(enAttente) || 0
  const m = Number(mesures) || 0
  const photos = n === 0 ? ''
    : n === 1 ? '1 photo gardée sur ce téléphone. Elle partira dès le retour du réseau.'
      : `${n} photos gardées sur ce téléphone. Elles partiront dès le retour du réseau.`
  const compte = m === 1 ? '1 mesure' : `${m} mesures`
  // L93 (ACAL1836) — photos ET mesures : la phrase de la maquette, en deux lignes. Une mesure ne part qu'avec le relevé
  // terminé : « Elles partiront » n'est dit qu'une fois ce relevé en file.
  if (n && m) {
    return `${n === 1 ? '1 photo' : `${n} photos`} et ${compte} gardées sur ce téléphone. ${releveEnFile ? 'Elles partiront dès le retour du réseau.'
      : `«\u00a0Terminer le relevé\u00a0» enregistre ${m === 1 ? 'la mesure' : 'les mesures'}.`}`
  }
  let texte = ''
  if (releveEnFile) {
    texte = PHRASES_HORS_LIGNE.termine(m ? ` (${compte})` : '')
  } else if (m) {
    texte = m === 1 ? '1 mesure gardée sur ce téléphone : elle s’enregistre avec « Terminer le relevé ».'
      : `${m} mesures gardées sur ce téléphone : elles s’enregistrent avec « Terminer le relevé ».`
  } else if (!enLigne && !n) { // des photos en attente disent déjà « dès le retour du réseau »
    texte = `Hors ligne : ${PHRASES_HORS_LIGNE.aTerminer}`
  }
  return [photos, texte].filter(Boolean).join(' ')
}

/** Degrés à l'entier pour l'affichage (« 24° ») ; la valeur stockée reste exacte. */
export const degres = (v) => `${Math.round(Number(v))}°`

/* L93 (ACAL1836) — la vue du ciel sous le contour, comme la maquette Telephone : les tuiles satellite du fournisseur de l'étape Toit
   (MapTiler, même clé servie par `ventes/roof-config/`), calées par les coordonnées du toit. Elles couvrent la carte autour du
   plan : quatre tuiles au plus, jamais au-delà du zoom 19. */
const TOUR_DE_TERRE_M = 40075016.686
const ZOOM_MAX = 19
export function tuilesDuCiel(plan, cle) {
  const [lng, lat] = plan?.origine ?? []
  if (!cle || !Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 80) return null
  const cote = 2.2 * (Math.max(plan.maxX - plan.minX, plan.maxY - plan.minY) + 4)
  const parTour = TOUR_DE_TERRE_M * Math.cos((lat * Math.PI) / 180)
  const z = Math.min(ZOOM_MAX, Math.floor(Math.log2(parTour / cote)))
  const n = 2 ** z
  const repere = creerRepere({ origine_lnglat: plan.origine, ordre: ORDRE_LNGLAT })
  const coin = (x, y) => lngLatVersMetres(repere, [(x / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI], ORDRE_LNGLAT)
  const [cx, cy] = [(plan.minX + plan.maxX) / 2, (plan.minY + plan.maxY) / 2]
  const rad = (lat * Math.PI) / 180
  // Le centre du plan en tuiles (décimal) : l'origine, puis les mètres rapportés à la largeur d'une tuile.
  const x0 = ((lng + 180) / 360) * n + (cx * n) / parTour
  const y0 = ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n - (cy * n) / parTour
  const demi = (cote / 2) * (n / parTour)
  const tuiles = []
  for (let x = Math.floor(x0 - demi); x <= Math.floor(x0 + demi); x += 1) {
    for (let y = Math.floor(y0 - demi); y <= Math.floor(y0 + demi); y += 1) {
      const [hg, bd] = [coin(x, y), coin(x + 1, y + 1)]
      tuiles.push({ url: `https://api.maptiler.com/tiles/satellite-v2/${z}/${x}/${y}.jpg?key=${encodeURIComponent(cle)}`, x: hg.x, y: hg.y, largeur: bd.x - hg.x, hauteur: hg.y - bd.y })
    }
  }
  return tuiles
}

/** Les tuiles à poser, ou `null` : sans clé, une tuile en échec, ou une société qui a choisi un autre fournisseur (le schéma reste).
 *  ACAL1836 (M2) — hors ligne, la vue déjà obtenue reste à l'écran ; ouverte sans réseau, la page n'a pas de clé : le schéma. */
export function useVueDuCiel(plan, enLigne) {
  const [cle, setCle] = useState(null)
  const voulue = Boolean(plan?.origine) && enLigne
  useEffect(() => {
    if (!voulue) return undefined
    let vivant = true
    Promise.all([api.get('/ventes/roof-config/'), Promise.resolve().then(() => calepinageApi.parametres.get()).catch(() => null)]).then(([config, reglages]) => {
      const choisi = reglages?.data?.imagerie?.fournisseur_imagerie
      if (vivant && config?.data?.available && (!choisi || choisi === 'maptiler')) setCle(config.data.maptilerKey || null)
    }).catch(() => {}) // sans clé : le schéma reste
    return () => { vivant = false }
  }, [voulue])
  return { tuiles: tuilesDuCiel(plan, cle), perdre: () => setCle(null) }
}

/**
 * L93K-1836-1 — la place des deux cotes d'après le bord RÉEL du toit dessiné (`pans` : les boîtes à l'écran des contours), aux
 * écarts de la maquette : la cote du dessus à cheval sur le bord supérieur (11 px plus haut, jamais sous l'en-tête), celle de
 * droite à 23 px du bord droit, à mi-hauteur. Rien de mesurable : `null`, la feuille de style garde sa place fixe.
 */
export function placesDesCotes(cadre, pans) {
  const vus = pans.filter((p) => p.width > 0 && p.height > 0)
  if (!vus.length || !(cadre?.width > 0)) return null
  const [gauche, haut] = [Math.min(...vus.map((p) => p.left)) - cadre.left, Math.min(...vus.map((p) => p.top)) - cadre.top]
  const [droite, bas] = [Math.max(...vus.map((p) => p.right)) - cadre.left, Math.max(...vus.map((p) => p.bottom)) - cadre.top]
  return {
    longueur: { top: Math.max(74, Math.round(haut - 11)), left: Math.round((gauche + droite) / 2) - 4 },
    largeur: { top: Math.round((haut + bas) / 2 - 11), left: Math.round(Math.min(droite + 23, cadre.width - 72)), right: 'auto' },
  }
}

/** `placesDesCotes`, relu quand le dessin change et quand la carte change de taille (rotation, tablette). */
export function usePlacesDesCotes(carte, dessin, ciel) {
  const [places, setPlaces] = useState(null)
  useLayoutEffect(() => {
    const noeud = carte.current
    if (!noeud) return undefined
    const lire = () => {
      const lues = placesDesCotes(noeud.getBoundingClientRect(), [...noeud.querySelectorAll('.cal-client-pan')].map((n) => n.getBoundingClientRect()))
      setPlaces((avant) => (JSON.stringify(avant) === JSON.stringify(lues) ? avant : lues))
    }
    lire()
    if (typeof ResizeObserver === 'undefined') return undefined
    const guet = new ResizeObserver(lire)
    guet.observe(noeud)
    return () => guet.disconnect()
  }, [carte, dessin, ciel])
  return places
}
