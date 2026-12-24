import { useCallback, useEffect, useRef, useState } from 'react'
import { messageRefus } from '../../../commun/refusServeur'
import { lireConflit } from '../../../conflitEcriture'
import { enregistrerSectionOuRelire, MESSAGE_RECHARGER } from '../../../useDocumentCalepinage'
import { estDelaiDepasse } from '../../../delaiReseau'
import { SANS_REPONSE } from '../../../electrique/ecritureElectrique'
import { useGardeReleve } from '../../../gardeReleve'
import { fmtKwc } from './panneaux/sources'
import { formatNumber } from '../../../../../lib/format'

/* ============================================================================
   ÉTAPE TOIT (maquette Main, 22/11) — LECTURE DU DOM DU CONSTRUCTEUR ET RENVOI
   DES GESTES VERS SES CONTRÔLES.
   ----------------------------------------------------------------------------
   Le constructeur (script `@roofbuilder`) écrit ses chiffres et ses états dans
   le DOM qu'il possède (`rp9-*`). L'écran guidé ne recalcule RIEN : il LIT ces
   nœuds (surface, pans, besoin, pente, obstacles, cotes, outils actifs) et, pour
   agir, CLIQUE le vrai contrôle du script (même geste, même effet). Une valeur
   absente du DOM rend `null` : le bloc correspondant n'est pas affiché — jamais
   un chiffre inventé.
   ========================================================================== */

const parId = (racine, id) => racine?.getElementById?.(id) ?? racine?.querySelector?.(`[id="${id}"]`) ?? null
const texte = (n) => (n?.textContent ?? '').replace(/\s+/g, ' ').trim()
const vide = (t) => t === '' || t === '—' || t === '-'
const visible = (n) => Boolean(n) && !n.hidden

const NOMS_FACE = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest']

/** Nom de la face (8 points, minuscules : « face sud ») d'un azimut en degrés (0 = nord, 180 = sud). */
export function nomFace(azimutDeg) {
  const n = Number(azimutDeg)
  if (!Number.isFinite(n)) return null
  return NOMS_FACE[Math.round((((n % 360) + 360) % 360) / 45) % 8]
}

/** Degrés à la française : entier tel quel, sinon une décimale (« 22 », « 22,5 »). */
export function degres(valeur) {
  const n = Number(valeur)
  if (!Number.isFinite(n)) return null
  return formatNumber(n, { maxDecimals: 1 })
}

const nombre = (t) => {
  const m = /-?\d+(?:[.,]\d+)?/.exec(String(t ?? '').replace(/\s/g, ''))
  return m ? Number(m[0].replace(',', '.')) : null
}

/** « Surface du toit » : la somme des surfaces de la table des pans quand il y en a plusieurs (un pan encore
    à tracer, « — », n'y compte pas), sinon la surface du pan tracé (`#rp9-area-value`, sans son « ~ »).
    `null` tant qu'aucun contour n'existe. */
export function lireSurface(racine) {
  const lignes = [...(racine?.querySelectorAll?.('[data-pan-stat]') ?? [])]
  const valeurs = lignes.map((l) => {
    const cellules = l.querySelectorAll('td')
    return nombre(texte(cellules[cellules.length - 2]))
  }).filter((v) => v !== null && v > 0)
  const somme = valeurs.length > 0
    ? `${formatNumber(valeurs.reduce((a, b) => a + b, 0), { decimals: 0 })} m²`
    : null
  if (lignes.length > 1 && somme) return somme
  const t = texte(parId(racine, 'rp9-area-value')).replace(/^~\s*/, '')
  // Le pan actif encore à tracer (ajout d'un pan) : la table garde le toit déjà tracé.
  return vide(t) ? somme : t
}

/** Les zones de la liste du script (`#rp9-areas-list [data-area-row]`) : l'active est celle sans bouton
    « Voir » ; « à tracer » = sans contour (texte écrit par `zones.ts::renderAreasPanel`). */
export function lireZones(racine) {
  return [...(racine?.querySelectorAll?.('#rp9-areas-list [data-area-row]') ?? [])].map((li) => ({
    id: li.dataset.areaRow,
    active: !li.querySelector('[data-area-select]'),
    aTracer: /à tracer/.test(texte(li)),
  }))
}

/** Nombre de pans TRACÉS de la liste des zones (une zone « à tracer » n'est pas encore un pan), `null` sans pan. */
export function lirePans(racine) {
  const n = lireZones(racine).filter((z) => !z.aTracer).length
  return n > 0 ? n : null
}

/** « Besoin d'après la facture » : UNIQUEMENT la taille tirée des factures du lead que sert le design-context
    (`cible_factures.kwc`, accesseur `panneaux/sources.js::cibleFactures`, même chiffre et même format que l'étape
    Panneaux). Jamais un chiffre du constructeur : en mode calepinage, ses `rp9-reco-*` / `rp9-need-*` décrivent la
    pose ou la cible ENREGISTRÉE du pan, pas la facture. `null` (puce à deux parts) sans bloc servi. */
export function texteBesoin(cible) {
  return typeof cible?.kwc === 'number' && cible.kwc > 0 ? `≈ ${fmtKwc(cible.kwc)}` : null
}

/** Vue de la caméra lue sur la boussole de MapLibre (`rotateX(<inclinaison>deg)`) : 'plan' ou '3d', `null` inconnue. */
export function lireVue(racine) {
  const icone = racine?.querySelector?.('.maplibregl-ctrl-compass .maplibregl-ctrl-icon')
  const m = /rotateX\((-?[\d.]+)deg\)/.exec(icone?.style?.transform ?? '')
  if (!m) return null
  return Number(m[1]) > 1 ? '3d' : 'plan'
}

/** Longueur / largeur : avant tout contour, les champs de « Créer le toit » (`#rp9-toit-cotes`) ; contour
    fermé, les cotes du pan actif (`#rp9-pan-longueur` / `#rp9-pan-largeur`, vides et désactivées hors rectangle).
    Réponse n° 8 (06/12) — en mode `pan`, `toit` = les cotes du TOIT ENTIER, seules connues : celles de « Créer le toit »,
    servies par le script (`form.toitEntier()`, `toitParCotes.ts`) tant que les pans dessinés sont ceux qu'il a créés ;
    `null` sinon (toit tracé à la main, pan ajouté, recoté, effacé puis retracé) : jamais le texte des champs, qui reste
    rempli après coup, jamais déduites. */
export function lireCotes(racine) {
  const form = parId(racine, 'rp9-toit-cotes')
  if (visible(form)) {
    const champ = (nom) => form.querySelector(`input[name="${nom}"]`)?.value ?? ''
    // E110-1 — « En L » / « En T » : le script montre et nomme ses deux cotes d'aile ; la feuille cache sa rangée en Guidé.
    const ailes = [...form.querySelectorAll('input[name^="aile"]')].filter((i) => !i.hidden)
      .map((i) => ({ cle: i.name, libelle: (i.getAttribute('aria-label') ?? '').replace(' (m)', ''), valeur: i.value }))
    return { mode: 'creer', longueur: champ('longueur'), largeur: champ('largeur'), desactive: false, ...(ailes.length && { ailes }) }
  }
  const panneau = parId(racine, 'rp9-pan-geometry')
  const L = parId(racine, 'rp9-pan-longueur')
  const W = parId(racine, 'rp9-pan-largeur')
  if (visible(panneau) && L && W) {
    const toit = form?.toitEntier?.() ?? null
    return { mode: 'pan', longueur: L.value, largeur: W.value, desactive: L.disabled || W.disabled, toit }
  }
  return { mode: 'aucun', longueur: '', largeur: '', desactive: true }
}

/** Les obstacles du tableau « Objets du site » du script (`#rp9-objets-site [data-objet]`, texte
    « type · cotes · hauteur H · provenance · pan ») : `{ id, pan, nom, cotes, hauteur }`. */
export function lireObstacles(racine) {
  return [...(racine?.querySelectorAll?.('#rp9-objets-site [data-objet]') ?? [])].map((b) => {
    const [nom = '', cotes = '', hauteur = ''] = texte(b).split(' · ')
    const h = hauteur.replace(/^hauteur\s*/, '')
    return { id: b.dataset.objet, pan: b.dataset.pan, nom, cotes, hauteur: vide(h) ? null : h }
  })
}

/** Pente et face du pan actif telles que le script les affiche (`#rp9-pitch-value`, `#rp9-facing-value`) ;
    « à confirmer » = la mention du script `#rp9-pitch-note` (`hypotheses.ts::etatHypotheses` : pas de `pitchSource`). */
export function lirePente(racine) {
  const plat = Boolean(racine?.querySelector?.('[data-rooftype="flat"][aria-pressed="true"]'))
  const lueFace = texte(parId(racine, 'rp9-facing-value'))
  const face = lueFace.split(' · ')[0].toLowerCase()
  const azimut = /·\s*(-?\d+(?:[.,]\d+)?)\s*°/.exec(lueFace)
  return {
    plat,
    deg: nombre(texte(parId(racine, 'rp9-pitch-value'))),
    face: face || null,
    azimut: azimut ? Number(azimut[1].replace(',', '.')) : null, // ACAL1827 — l'aiguille du cadran
    aConfirmer: !vide(texte(parId(racine, 'rp9-pitch-note'))),
  }
}

/** ACAL1428 — confirme la pente du pan VIVANT par le geste du moteur (le clic d'une puce « ~N° » ou, hors puces, le
    curseur « Pente fine ») : le script écrit lui-même `pitchSource` sur le pan, que « Enregistrer » emporte.
    Rien n'est écrit côté serveur ici. Rend vrai si le geste est parti. */
export function confirmerPenteVivante(racine, deg) {
  const n = Math.round(Number(deg))
  if (!Number.isFinite(n)) return false
  const puce = racine?.querySelector?.(`[data-pitch="${n}"]`)
  if (puce && !puce.disabled) {
    puce.click()
    return true
  }
  const curseur = parId(racine, 'rp9-pitch-range')
  if (!curseur || curseur.disabled) return false
  curseur.value = String(n)
  curseur.dispatchEvent(new Event('input', { bubbles: true }))
  return true
}

/** État des outils de la carte, lu sur les vrais contrôles du script. */
export function lireOutils(racine) {
  const finish = parId(racine, 'rp9-finish')
  const point = parId(racine, 'rp9-undo-point')
  const zone = parId(racine, 'rp9-add-area')
  const actif = (id) => Boolean(parId(racine, id)) && !parId(racine, id).disabled
  const obstacle = parId(racine, 'rp9-obstacle')?.getAttribute('aria-pressed') === 'true'
  const mesure = Boolean(racine?.querySelector?.('[data-mesure-kind][aria-pressed="true"]'))
  return {
    ferme: Boolean(zone) && !zone.disabled,
    traceEnCours: (Boolean(finish) && !finish.disabled) || visible(point),
    obstacle,
    mesure,
    annuler: visible(point) || actif('rp9-layout-undo'),
    retablir: actif('rp9-layout-redo'),
    vue: lireVue(racine),
  }
}

/** ACAL1445 — le soleil du constructeur (`#rp9-sun-date`, `#rp9-sun-hour`) : `{ date, heure, min, max }` ; `null` quand
    ni la date ni l'heure ne sont lues (le bloc « Soleil » de la carte n'affirme alors rien). */
export function lireSoleil(racine) {
  const date = parId(racine, 'rp9-sun-date')?.value ?? ''
  const curseur = parId(racine, 'rp9-sun-hour')
  const heure = curseur ? nombre(curseur.value) : null
  const borne = (attr, defaut) => {
    const n = curseur?.getAttribute(attr) ? Number(curseur.getAttribute(attr)) : NaN
    return Number.isFinite(n) ? n : defaut
  }
  if (!date && heure === null) return null
  return { date, heure, min: borne('min', 6), max: borne('max', 18) }
}

/** T4-X7-018 — un tracé à la mauvaise échelle : le script dit « Surface trop petite pour une rangée » (`#rp9-status`)
    alors que la surface affichée est vaste. Aucun plafond physique n'existe dans le code : le signal est cette
    CONTRADICTION elle-même (une surface sur laquelle aucune rangée ne tient, bien qu'elle dépasse 1 000 m²). Le seuil
    ne REFUSE rien : il ne sert qu'à dire « vérifiez le tracé ». `surface` = le texte de `lireSurface` (« 120 534 m² »). */
export const SURFACE_CONTRADICTOIRE_M2 = 1000
export function traceRefuse(racine, surface) {
  return /^Tracé trop grand/i.test(texte(parId(racine, 'rp9-status'))) || /^refusée/i.test(String(surface ?? '').trim())
}
export function traceHorsEchelle(racine, surface) {
  if (traceRefuse(racine, surface)) return true // lot 69 — plus de 10 hectares : le script REFUSE le tracé, l'écran le dit court
  if (!/trop petite pour une rang/i.test(texte(parId(racine, 'rp9-status')))) return false
  const m2 = nombre(String(surface ?? ''))
  return m2 !== null && m2 > SURFACE_CONTRADICTOIRE_M2
}

/** Tout ce que l'étape Toit affiche, lu d'un coup (objet sérialisable : comparé pour éviter les rendus inutiles). */
export function lireEtatToit(racine) {
  return {
    surface: lireSurface(racine),
    horsEchelle: traceHorsEchelle(racine, lireSurface(racine)),
    traceRefuse: traceRefuse(racine, lireSurface(racine)),
    pans: lirePans(racine),
    // Lot 70 — le script a listé ses zones et AUCUNE n'est tracée (« Plat » choisi sans « Créer le toit ») : aucun toit.
    // Liste vide (script pas encore rendu) : rien n'est affirmé.
    sansToit: lireZones(racine).length > 0 && !lirePans(racine),
    cotes: lireCotes(racine),
    obstacles: lireObstacles(racine),
    pente: lirePente(racine),
    outils: lireOutils(racine),
    soleil: lireSoleil(racine),
  }
}

/** Clique le vrai contrôle du script (`id`) s'il existe et n'est pas désactivé. Rend vrai si le geste est parti. */
export function cliquerControle(racine, id) {
  const b = parId(racine, id)
  if (!b || b.disabled) return false
  b.click()
  return true
}

/** Les gestes de la barre d'outils flottante, chacun RENVOYÉ au contrôle existant du constructeur. */
export const GESTES = {
  // Sélectionner = sortir du mode en cours (obstacle armé, mesure en cours).
  selection: (racine) => {
    const o = lireOutils(racine)
    if (o.obstacle) cliquerControle(racine, 'rp9-obstacle')
    if (o.mesure) cliquerControle(racine, 'rp9-mesure-cancel')
  },
  // Tracer, sans toit : le tracé au clic est déjà le mode actif (rien à cliquer). Avec un toit : `commencerAjoutPan`.
  trace: () => false,
  obstacle: (racine) => cliquerControle(racine, 'rp9-obstacle'),
  mesure: (racine) => cliquerControle(racine, lireOutils(racine).mesure ? 'rp9-mesure-cancel' : 'rp9-mesure-distance'),
  // Annuler : le dernier point pendant un tracé, sinon l'historique de pose.
  annuler: (racine) => cliquerControle(racine, visible(parId(racine, 'rp9-undo-point')) ? 'rp9-undo-point' : 'rp9-layout-undo'),
  retablir: (racine) => cliquerControle(racine, 'rp9-layout-redo'),
}

const ligneZone = (racine, attribut, id) => [...(racine?.querySelectorAll?.(`[${attribut}]`) ?? [])]
  .find((b) => b.getAttribute(attribut) === id) ?? null

/** « Ajouter un pan » (toit déjà tracé) : « + Ajouter une zone » du script (`addArea`), qui ouvre une zone vide et
    la rend active. Rend `{ precedent, nouveau }` (ids de zone) pour pouvoir l'annuler, `null` si rien n'est parti. */
export function commencerAjoutPan(racine) {
  const avant = lireZones(racine)
  if (!cliquerControle(racine, 'rp9-add-area')) return null
  const nouveau = lireZones(racine).find((z) => !avant.some((a) => a.id === z.id))
  if (!nouveau) return null
  return { precedent: avant.find((z) => z.active)?.id ?? null, nouveau: nouveau.id }
}

/** Annule l'ajout : la zone ouverte est supprimée par son « × » (`deleteArea`) et le pan d'avant redevient actif
    par son « Voir » (`selectArea`) — le toit d'avant revient tel quel. Rend vrai si la zone a été retirée. */
export function annulerAjoutPan(racine, ajout) {
  const suppr = ligneZone(racine, 'data-area-del', ajout?.nouveau)
  if (!suppr) return false
  suppr.click()
  ligneZone(racine, 'data-area-select', ajout.precedent)?.click()
  return true
}

/** L'ajout est fini quand sa zone n'existe plus, ou que son contour est fermé : la ligne n'est plus « à tracer »,
    ou « + Ajouter une zone » est réactivé (le script ne l'active que contour fermé — même un pan sans panneau). */
export function ajoutTermine(racine, ajout) {
  const z = lireZones(racine).find((x) => x.id === ajout.nouveau)
  return !z || !z.aTracer || lireOutils(racine).ferme
}

/** Cote maximale d'un toit (m) — même borne que le script (`snap.ts::COTE_TOIT_MAX_M`) et le serveur. */
export const COTE_TOIT_MAX_M = 1000

/** La phrase à écrire sous le champ fautif (`''` sans faute). Rien n'est corrigé ni arrondi. */
export function refusCote(cle, texteSaisi, requis = false) {
  const saisi = String(texteSaisi ?? '').trim()
  const n = Number(saisi.replace(',', '.'))
  const champ = cle === 'longueur' ? 'Longueur' : 'Largeur'
  if (requis && !saisi) return `${champ} : à remplir, en mètres.`
  if (saisi && !(n > 0)) return `${champ} : écrivez un nombre de mètres supérieur à 0.`
  if (n > COTE_TOIT_MAX_M) {
    return `${champ} : ${formatNumber(COTE_TOIT_MAX_M)} m au maximum — vérifiez la valeur et l’unité (des mètres).`
  }
  return ''
}

/** Pose longueur × largeur dans le vrai contrôle : « Créer le toit » (soumet `#rp9-toit-cotes`) ou les cotes du
    pan actif (« Appliquer les cotes », `#rp9-pan-coter`). Le script valide et dit son refus dans `#rp9-status`. */
export function appliquerCotes(racine, longueur, largeur, ailes = {}) {
  const { mode } = lireCotes(racine)
  if (mode === 'creer') {
    const form = parId(racine, 'rp9-toit-cotes')
    form.querySelector('input[name="longueur"]').value = longueur
    form.querySelector('input[name="largeur"]').value = largeur
    for (const [nom, valeur] of Object.entries(ailes)) form.querySelector(`input[name="${nom}"]`).value = valeur
    if (typeof form.requestSubmit === 'function') form.requestSubmit()
    else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    return true
  }
  if (mode === 'pan') {
    parId(racine, 'rp9-pan-longueur').value = longueur
    parId(racine, 'rp9-pan-largeur').value = largeur
    return cliquerControle(racine, 'rp9-pan-coter')
  }
  return false
}

/** E110-1 — la phrase sous une cote d'aile (la même que le refus du script) : elle entame la cote `nom` du toit, saisie
    `cote`, et reste strictement plus petite. */
export function refusAile(libelle, texteSaisi, nom, cote, requis = false) {
  const saisi = String(texteSaisi ?? '').trim()
  if (!saisi && !requis) return ''
  const lire = (t) => Number(String(t ?? '').trim().replace(',', '.'))
  const n = lire(saisi)
  if (n > 0 && !(n >= lire(cote) && lire(cote) > 0)) return ''
  return `${libelle} : saisissez un nombre de mètres supérieur à 0 et plus petit que la ${nom} du toit.`
}

/** Sélectionne un obstacle comme le fait le tableau « Objets du site » (clic sur sa ligne). */
export function selectionnerObstacle(racine, { id, pan }) {
  const ligne = [...(racine?.querySelectorAll?.('#rp9-objets-site [data-objet]') ?? [])]
    .find((b) => b.dataset.objet === id && b.dataset.pan === pan)
  if (!ligne) return false
  ligne.click()
  return true
}

/** L'état de l'étape, relu toutes les `intervalle` ms (le script n'émet aucun événement) et à la demande
    (`relire`, juste après un geste renvoyé). Un état inchangé ne provoque aucun rendu. `contourFerme` change
    (un numéro qui croît) quand un tracé EN COURS vient de se fermer — jamais à l'ouverture d'un toit enregistré. */
export function useEtatToit(intervalle = 500) {
  const [etat, setEtat] = useState(() => ({ ...lireEtatToit(document), contourFerme: 0 }))
  const dernier = useRef({ cle: JSON.stringify(etat), traceEnCours: etat.outils.traceEnCours, contourFerme: 0 })
  const relire = useCallback(() => {
    const lu = lireEtatToit(document)
    const avant = dernier.current
    const ferme = avant.traceEnCours && !lu.outils.traceEnCours && lu.outils.ferme
    const suivant = { ...lu, contourFerme: avant.contourFerme + (ferme ? 1 : 0) }
    const cle = JSON.stringify(suivant)
    dernier.current = { cle, traceEnCours: lu.outils.traceEnCours, contourFerme: suivant.contourFerme }
    if (cle !== avant.cle) setEtat(suivant)
  }, [])
  useEffect(() => {
    const minuterie = window.setInterval(() => { if (!document.hidden) relire() }, intervalle)
    return () => window.clearInterval(minuterie)
  }, [relire, intervalle])
  return [etat, relire]
}

/** Lot 64 (rejeu b) — dit à `signaler` si un toit existe dans l'outil (`lireOutils(…).ferme`, l'état que lit l'étape Toit),
    relu toutes les `intervalle` ms, une fois par changement. Monté par la COQUE : en Expert aucune étape Toit n'est montée,
    et « Créer le toit » doit retirer le bandeau « Aucune géométrie… » sans attendre l'enregistrement. */
export function useToitDansOutil(signaler, intervalle = 500) {
  useEffect(() => {
    if (!signaler) return undefined
    let dernier = null
    const lire = () => {
      const ferme = lireOutils(document).ferme
      if (ferme !== dernier) { dernier = ferme; signaler(ferme) }
    }
    lire()
    const minuterie = window.setInterval(() => { if (!document.hidden) lire() }, intervalle)
    return () => window.clearInterval(minuterie)
  }, [signaler, intervalle])
}

export const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** Lot 69 (toit-vide) — un document de conception a-t-il de quoi poser des panneaux ? Vrai dès qu'un pan (`zones[]` ou
    `areas[]`) a un contour d'au moins 3 sommets, ou qu'une surface de pose (`poseSurfaces[]` : champ au sol, ombrière,
    façade) existe. PURE : lue sur le document servi comme sur celui de l'outil (`serializeLayout()`). */
export function documentADeQuoiPoser(doc) {
  if (!estObjet(doc)) return false
  const liste = (v) => (Array.isArray(v) ? v.filter(estObjet) : [])
  const panTrace = [...liste(doc.zones), ...liste(doc.areas)].some((z) => Array.isArray(z.vertices) && z.vertices.length >= 3)
  return panTrace || liste(doc.poseSurfaces).length > 0
}

/** Lot 69 (toit-vide-2) — le document SERVI est-il sûrement vide ? Plus prudent que `documentADeQuoiPoser` : dans le
    doute il répond non. Vide seulement s'il est absent, ou si aucun pan n'a de contour non vide (un pan sans `vertices`
    lisible compte comme un dessin : forme inconnue = on laisse passer) et qu'aucune surface de pose n'existe. */
export function documentServiVide(doc) {
  if (!estObjet(doc)) return true
  if (documentADeQuoiPoser(doc)) return false
  // Un résultat de pose servi (panneaux ou puissance) prouve qu'un dessin a existé : on laisse passer.
  if (estObjet(doc.result) && (Number(doc.result.panels) > 0 || Number(doc.result.kwc) > 0)) return false
  const liste = (v) => (Array.isArray(v) ? v.filter(estObjet) : [])
  return ![...liste(doc.zones), ...liste(doc.areas)].some((z) => !Array.isArray(z.vertices) || z.vertices.length > 0)
}

/** Lot 69 (toit-vide) — l'outil `api` a-t-il de quoi poser ? `true` / `false`, ou `null` (INCONNU : pas d'outil, pas de
    `serializeLayout`, lecture en échec, ou lecture faite pour une autre `api`). Lu tout de suite à la réception de `api`,
    puis toutes les `intervalle` ms. Un contour fermé (`lireOutils(…).ferme`) suffit, sans sérialiser le document. */
export function useDocumentADeQuoiPoser(api, intervalle = 500) {
  const [lu, setLu] = useState({ api: null, valeur: null })
  if (!api && lu.api !== null) setLu({ api: null, valeur: null }) // l'outil est retiré : l'ancienne lecture ne vaut plus
  useEffect(() => {
    if (!api) return undefined
    const lire = () => {
      let valeur = null
      try {
        if (lireOutils(document).ferme) valeur = true
        else if (typeof api.serializeLayout === 'function') valeur = documentADeQuoiPoser(api.serializeLayout())
      } catch { valeur = null }
      setLu((avant) => (avant.api === api && avant.valeur === valeur ? avant : { api, valeur }))
    }
    lire()
    const minuterie = window.setInterval(() => { if (!document.hidden) lire() }, intervalle)
    return () => window.clearInterval(minuterie)
  }, [api, intervalle])
  return api && lu.api === api ? lu.valeur : null
}

/** P99-02 — le calepinage est-il un champ au sol sans toit ? Le document `servi` répond tant que l'outil n'a pas été lu. L'outil
    `api` n'est lu que si `actif` (scène hydratée, titre à l'écran), par LA garde du relevé (ACAL1347 : `serializeLayout` coûte
    111-150 ms à 500 modules) : ni pendant un glissé, ni quand rien n'a bougé. */
export function useCalepinageAuSol(api, actif, servi = null, intervalle = 1500) {
  const lisible = Boolean(actif) && typeof api?.serializeLayout === 'function'
  const [lu, setLu] = useState({ api: null, valeur: false })
  const garde = useGardeReleve(lisible)
  useEffect(() => {
    if (!lisible) return undefined
    const minuterie = window.setInterval(() => {
      if (document.hidden || !garde.current?.aRelever()) return
      let valeur = false
      try { valeur = estCalepinageAuSol(api.serializeLayout()) } catch { valeur = false }
      garde.current.noterReleve()
      setLu((avant) => (avant.api === api && avant.valeur === valeur ? avant : { api, valeur }))
    }, intervalle)
    return () => window.clearInterval(minuterie)
  }, [api, lisible, intervalle, garde])
  return api && lu.api === api ? lu.valeur : estCalepinageAuSol(servi)
}

/**
 * L'écriture de la pente d'UN pan par la primitive de section (`layout/section/`, clé `zones`) —
 * la MÊME requête pour « Enregistrer la pente » (onglet Pente, `SaisiePente.jsx`) et « Confirmer » (carte « Pente et
 * orientation » de l'étape Toit, maquette Main). Le document lu (`doc`) et l'atelier vivant
 * reprennent les pans rendus. Rend `{ ok, message }` (motif serveur d'abord, ACAL280).
 */
const memePoint = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6
const touchent = (a, b) => (a.vertices ?? []).filter((p) => (b.vertices ?? []).some((q) => memePoint(p, q))).length >= 2

/** ACAL1735 — les pans de la MÊME découpe qu'un pan confirmé : la découpe ne garde aucune appartenance au document, ils se
 *  reconnaissent à ce qu'ils se touchent par une arête (sommets communs), en pente, à la même pente, sans source de pente.
 *  Un pan à l'écart, d'une autre pente ou déjà confirmé n'est jamais touché. */
export function freresDeDecoupe(zones, zone) {
  const candidats = (zones ?? []).filter((z) => String(z.id) !== String(zone.id) && z.roofType === 'pitched'
    && Number(z.pitchDeg) === Number(zone.pitchDeg) && !estObjet(z.pitchSource))
  const trouves = []
  const file = [zone]
  while (file.length) {
    const courant = file.shift()
    for (const c of candidats) {
      if (!trouves.includes(c) && touchent(courant, c)) { trouves.push(c); file.push(c) }
    }
  }
  return trouves
}

export async function enregistrerPentePan({ calepinageId, doc, documentVivant = null, zone, zones, champs: demandes, confirmerPlat = false }) {
  // ACAL1341 — un pan « Toit plat » n'a pas de pente : rien d'autre que 0° ne s'y écrit (la forme passe par les tuiles).
  const plat = zone?.roofType === 'flat'
  // ACAL1429 — « Confirmer » un plat (`confirmerPlat`, carte « Pente et orientation ») écrit `pitchSource {mode: 'plat'}`
  // (ACAL1400) et 0° ; jamais une source en degrés. Sans `confirmerPlat` : 0° seul, comme avant.
  const champs = plat
    ? { ...Object.fromEntries(Object.entries(demandes).filter(([cle]) => cle !== 'pitchSource')), pitchDeg: 0,
      ...(confirmerPlat ? { pitchSource: { mode: 'plat' } } : {}) }
    : demandes
  // ACAL316 — le jeton de l'atelier vivant s'il existe, sinon celui de la lecture : un
  // document changé ailleurs répond 409 plutôt que d'être écrasé.
  const base = documentVivant?.empreinte || doc.empreinte
  try {
    const res = await enregistrerSectionOuRelire(calepinageId, {
      cle: 'zones', zone_id: zone.id, champs, base_empreinte: base,
    }, doc)
    const apres = res?.data?.empreinte_document ?? null
    const rendues = res?.data?.roof_layout?.zones
    const mises = Array.isArray(rendues) ? rendues : zones.map((z) => (
      String(z.id) === String(zone.id) ? { ...z, ...champs } : z))
    // ACAL1922 — le serveur écrit le pan ENTIER (`zone.update`) et rend le document stocké : un pan rendu sans
    // `pitchSource` objet alors qu'on vient de l'écrire = écriture NON retenue. Jamais d'écho « confirmé » : la
    // conception est relue et le refus est dit (la carte garde « À confirmer »).
    if (Array.isArray(rendues) && champs.pitchSource) {
      const rendu = rendues.find((z) => String(z.id) === String(zone.id))
      if (rendu && !estObjet(rendu.pitchSource)) {
        doc.recharger()
        return { ok: false, message: 'La confirmation n’a pas été retenue par le serveur : la conception est relue, recommencez.' }
      }
    }
    // ACAL1735 — la confirmation vaut pour CHAQUE pan de la même découpe : écrite sur chacun, en suivant le jeton rendu.
    let jeton = apres
    let finales = mises
    // Réponse perdue et conception changée ailleurs : l'ancien jeton est gardé, aucun autre pan n'est écrit avec.
    let aRecharger = res?.aRecharger === true
    let ecrits = 0
    const freres = !plat && champs.pitchSource ? freresDeDecoupe(zones, zone) : []
    for (const frere of freres) {
      if (aRecharger) break
      const r = await enregistrerSectionOuRelire(calepinageId, {
        cle: 'zones', zone_id: frere.id, champs, base_empreinte: jeton,
      }, { document: { ...doc.document, zones: finales }, empreinte: base === doc.empreinte ? jeton : null })
      aRecharger = r?.aRecharger === true
      ecrits += 1
      jeton = r?.data?.empreinte_document ?? jeton
      const rendus = r?.data?.roof_layout?.zones
      finales = Array.isArray(rendus) ? rendus : finales.map((z) => (String(z.id) === String(frere.id) ? { ...z, ...champs } : z))
    }
    doc.appliquerSection('zones', finales, jeton)
    documentVivant?.appliquerSection?.('zones', finales, jeton)
    const nom = zone.label || zone.id
    const aussi = ecrits ? ` et sur ${ecrits} pan${ecrits > 1 ? 's' : ''} de la même découpe` : ''
    const dit = plat ? `Toit plat confirmé sur le pan « ${nom} ».` : `Pente enregistrée sur le pan « ${nom} »${aussi}.`
    return { ok: true, message: aRecharger ? `${dit} ${MESSAGE_RECHARGER}` : dit }
  } catch (e) {
    // Lot 2 critique #32 — jeton périmé (relu) ≠ verrou (motif serveur).
    const conflit = lireConflit(e)
    if (conflit?.documentModifie) {
      doc.recharger()
      return { ok: false, message: 'La conception a changé ailleurs : elle est relue, recommencez.' }
    }
    // ACAL280 — le motif serveur (400 : son champ) avant tout repli.
    return { ok: false, message: conflit ? conflit.motif
      : estDelaiDepasse(e) ? SANS_REPONSE : messageRefus(e, 'La pente n’a pas pu être enregistrée.') }
  }
}

/** Lot 73 (sol-guide-2) — le document porte-t-il un champ AU SOL (surface de pose de genre sol) ? Le MÊME signal que la phrase
    « Champ au sol » de l'étape Toit ; `false` sans document lisible (rien n'est supposé). */
export function aUnChampAuSol(doc) {
  return (Array.isArray(doc?.poseSurfaces) ? doc.poseSurfaces : []).some((s) => estObjet(s) && (s.kind ?? 'sol') === 'sol')
}

/** Lot 73 (sol-guide-2) — un calepinage AU SOL : un champ posé et aucun pan de toit (un pan sans sommet à lire compte pour
    un toit, comme `documentServiVide`). L'outil de pose (`serializeLayout`) ou le document servi. */
export function estCalepinageAuSol(doc) {
  if (!aUnChampAuSol(doc)) return false
  return !(Array.isArray(doc.zones) ? doc.zones : []).some((z) => estObjet(z) && (!Array.isArray(z.vertices) || z.vertices.length > 0))
}
