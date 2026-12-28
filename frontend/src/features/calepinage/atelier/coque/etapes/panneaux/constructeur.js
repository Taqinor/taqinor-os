import { useCallback, useEffect, useState } from 'react'
import { formatNumber } from '../../../../../../lib/format'
import { estPanTrace, totalPose } from '../../../../surfacePose'
import { useGardeReleve } from '../../../../gardeReleve' // lot 53 — LA garde du relevé de l'atelier

/* ============================================================================
   ÉTAPE « PANNEAUX » — LA LECTURE DU CONSTRUCTEUR (22/11).
   ----------------------------------------------------------------------------
   Le script du toit (`roof-tool-pro11.ts`) écrit ses chiffres dans le DOM que
   React lui a rendu (ids `rp9-*`) et n'expose aucun état. L'écran de l'étape
   RE-PRÉSENTE ces contrôles : il les LIT ici (jamais un nombre recalculé, jamais
   une valeur inventée : une valeur absente reste `null`) et leur RENVOIE les
   gestes (clic sur le vrai bouton, valeur + événement sur le vrai champ). Les
   éléments `rp9-*` ne sont jamais démontés ni rendus conditionnellement : ils
   restent la source de vérité, l'écran n'est qu'une autre présentation.
   ========================================================================== */

/** Plafond du besoin accepté par le constructeur (`clampNeeded`, optimizer.ts) : « le plus de panneaux ». */
export const BESOIN_MAX = 400

const $ = (id) => document.getElementById(id)
const texteDe = (id) => ($(id)?.textContent ?? '').replace(/\s+/g, ' ').trim()
const absent = (t) => !t || t === '—'
/** Le premier entier d'un texte (« 12 × 580 W » → 12), `null` s'il n'y en a pas. */
const entierDe = (texte) => {
  const m = /\d[\d\s]*/.exec(texte ?? '')
  return m ? Number(m[0].replace(/\D/g, '')) : null
}
const valeurOuNull = (t) => (absent(t) ? null : t)

/** Les chiffres de la carte « Recommandation » du constructeur (`rp9-reco-*`). */
function lireFigures() {
  const panneaux = texteDe('rp9-reco-panels')
  const apres = /×\s*(\d[\d\s]*)\s*W/.exec(panneaux)
  const prod = valeurOuNull(texteDe('rp9-reco-prod').replace(/^—(?=.)/, '')) // rejeu b — le tiret posé au-dessus d'une phrase sans chiffre
  const couverture = valeurOuNull(texteDe('rp9-reco-cover'))
  return {
    panneaux: absent(panneaux) ? null : entierDe(panneaux),
    watt: apres ? Number(apres[1].replace(/\D/g, '')) : null,
    kwc: valeurOuNull(texteDe('rp9-reco-kwc')),
    production: prod ? prod.replace(/\s*kWh\s*\/\s*an/, ' kWh / an') : null,
    productionKwh: prod && /kWh/i.test(prod) ? entierDe(prod) : null, // M5 — la phrase de raison porte des kWc, pas des kWh
    couverture,
    couverturePct: couverture ? entierDe(couverture) : null,
    // T4-X9-006 — la phrase des deux tailles, dite par le constructeur sous ses cartes (`tailleConception.ts`), ou `null`.
    tailles: valeurOuNull(texteDe('rp9-reco-tailles')),
    // Lot 11 — « N panneaux posés ne sont raccordés à aucune chaîne … », dite par la carte de pose (`chiffresVariante.ts`) ; `null` quand tous sont raccordés.
    nonRaccordes: valeurOuNull(texteDe('rp9-reco-non-raccordes')),
    // ACAL2029 — « valeurs du dernier calcul, hors ligne » (ou « …, recalcul en cours »), dite par le constructeur sous l'économie
    // de sa carte (`optimizer.ts::etiquetteEconomie`), telle quelle ; `null` dès que le recalcul revient (la ligne dit autre chose).
    horsLigne: valeursGardeesAffichees(),
  }
}
const horsLigneDe = (texte) => (/^valeurs du dernier calcul, /.test(texte?.trim() ?? '') ? texte.trim() : null)
/** Lot 55 — la phrase « valeurs du dernier calcul, … » que le constructeur peint sous son économie, ou `null` (calcul à jour). */
export const valeursGardeesAffichees = () => horsLigneDe($('rp9-reco-savings')?.parentElement?.querySelector('[data-economie-etat]')?.textContent)

/** La pose que la carte du constructeur AFFICHE (`{ panneaux, kwc }`), ou `null` tant qu'elle n'affirme rien (« — »). */
function lirePoseVivante() {
  const { panneaux, kwc } = lireFigures()
  return panneaux == null ? null : { panneaux, kwc }
}

/** La pose affichée, SUIVIE : relue à chaque changement du texte de la carte (changement de module, retrait, remplissage).
    `actif` faux ⇒ `null` (l'en-tête garde alors la pose servie). Sert l'en-tête du projet tant que la scène est modifiée. */
/* T4-U4-016 / T4-U4-024 — avec le constructeur, la pose se lit sur SON DOCUMENT (`totalPose` : pans tracés + champs au
   sol + ombrières — la carte « Recommandation » ne compte que les pans), relu toutes les 1,5 s et à chaque changement de
   la carte : la barre suit le document, pas seulement après un rechargement. Sans constructeur : la carte, comme avant.
   Lot 53 — le tic ne relit que si la garde du relevé le permet (`gardeReleve.js`), et rien ne se relit pendant un glissé. */
const PERIODE_DOCUMENT_MS = 1500
/** « 17,75 kWc » (la puissance du site, formatée par `lirePoseDocument`) → 17.75 ; `null` sans nombre (« module à choisir »). */
const kwcDuTexte = (texte) => {
  const n = Number(String(texte ?? '').replace(/[^\d,.-]/g, '').replace(',', '.'))
  return /\d/.test(texte ?? '') && Number.isFinite(n) ? n : null
}

/** GUIDE-PUISSANCE — des panneaux enregistrés sans aucun kWc servi (modèle pas encore choisi). */
export const sansKwcServi = (pose) => pose?.total_modules > 0 && pose.kwc == null

/** La pose DITE par Résultats avant le calcul : la servie, sauf quand l'écran seul la connaît (rien d'enregistré, ou aucun kWc
    servi au MÊME compte) — alors ses chiffres sont ceux de `usePoseVivante`, la source de la bande Panneaux. */
export function donneesALEcran(data, poseEcran) {
  const panneaux = poseEcran?.panneaux
  const nonEnregistree = data?.pose?.total_modules === 0 && panneaux > 0
  if (!nonEnregistree && !(sansKwcServi(data?.pose) && panneaux === data.pose.total_modules)) return data
  const kwc = kwcDuTexte(poseEcran.kwc)
  return { ...data, pose: { ...data.pose, total_modules: panneaux, kwc: kwc > 0 ? kwc : null } }
}

/** R26-5 — la phrase des deux tailles de la bande Panneaux. La carte du constructeur ne compte que le pan actif : sa phrase
    opposait CE pan à la conception du site (« votre pose en compte 4,97 kWc » pour un site de 17,75 kWc), un faux écart.
    Le site compte plus que ce pan (`site`, lu sur le document) : la comparaison se fait TOTAL contre TOTAL, par le prédicat
    unique (`affichageErp.phraseTaillesDuChiffrage`, passé par l'appelant : ce module est lu par la vue client, qui n'évalue
    pas le moteur du toit tant qu'on ne le demande pas — ACAL1353), sinon aucune phrase. Le pan est le site : sa phrase. */
export function phraseTaillesDeLaBande(figures, site, chiffrage, phraseDuChiffrage) {
  const autrePan = site?.panneaux > 0 && site.panneaux !== (figures?.panneaux || 0)
  if (!autrePan) return figures?.tailles ?? null
  return (typeof phraseDuChiffrage === 'function' && phraseDuChiffrage(chiffrage, kwcDuTexte(site.kwc))) || null
}
function lirePoseDocument(builderApi) {
  let layout = null
  try { layout = builderApi.serializeLayout() ?? null } catch { layout = null }
  const total = totalPose(layout)
  if (!total) return null
  return { panneaux: total.panneaux, kwc: total.kwc == null ? null : `${formatNumber(total.kwc, { decimals: 2, locale: 'fr' })} kWc` }
}

export function usePoseVivante(actif, builderApi = null) {
  const parDocument = typeof builderApi?.serializeLayout === 'function'
  const lire = useCallback(() => (parDocument ? lirePoseDocument(builderApi) : lirePoseVivante()), [parDocument, builderApi])
  const [pose, setPose] = useState(() => (actif ? lire() : null))
  const garde = useGardeReleve(actif && parDocument)
  useEffect(() => {
    if (!actif) return undefined
    const relire = () => setPose((avant) => {
      const suivante = lire()
      return JSON.stringify(suivante) === JSON.stringify(avant) ? avant : suivante
    })
    relire()
    const observateur = new MutationObserver(() => { if (!garde.current?.glisseEnCours()) relire() })
    for (const id of ['rp9-reco-panels', 'rp9-reco-kwc']) {
      const element = $(id)
      if (element) observateur.observe(element, { childList: true, characterData: true, subtree: true })
    }
    const minuteur = parDocument ? window.setInterval(() => {
      if (garde.current && !garde.current.aRelever()) return
      garde.current?.noterReleve()
      relire()
    }, PERIODE_DOCUMENT_MS) : null
    return () => {
      observateur.disconnect()
      if (minuteur != null) window.clearInterval(minuteur)
    }
  }, [actif, lire, parDocument, garde])
  return actif ? pose : null
}

const nomDuPan = (zone) => (typeof zone?.label === 'string' ? zone.label.trim() : '')

/**
 * M1 — l'étape Panneaux parle du pan OUVERT (`activeAreaId`), pas du toit entier : à la réouverture il peut être vide alors que
 * la pose est sur un autre pan. Rend `{ nom, designation, autres: [{ nom, panneaux, moduleId }], ailleurs }`, lu dans le document ;
 * `null` quand il n'y a qu'un pan tracé ou que le pan ouvert n'a pas de nom (« ce toit » reste alors juste).
 * `ailleurs` : « 8 panneaux posés sur Zone 1 », vide quand aucun autre pan ne porte de panneau.
 */
export function contextePan(document) {
  const zones = Array.isArray(document?.zones) ? document.zones : []
  const actif = zones.find((z) => z?.id != null && z.id === document.activeAreaId)
  const nom = nomDuPan(actif)
  if (!nom || zones.filter(estPanTrace).length < 2) return null
  const autres = zones.filter((z) => z !== actif)
    .map((z) => ({ nom: nomDuPan(z) || 'un autre pan', panneaux: totalPose({ zones: [z] }).toit.panneaux, moduleId: z?.geometry?.moduleId ?? null }))
    .filter((a) => a.panneaux > 0)
  return {
    nom,
    designation: /^pan\b/i.test(nom) ? nom : `le pan ${nom}`,
    autres,
    ailleurs: autres.map((a) => `${a.panneaux} ${a.panneaux > 1 ? 'panneaux posés' : 'panneau posé'} sur ${a.nom}`).join(' · '),
  }
}

/** Lot 90 (B35) — le pan ouvert est AFFICHÉ rempli par l'outil alors que le document ne porte pas cette pose : un pan enregistré sans
    pose s'ouvre dessiné, et reste hors du total et de l'enregistrement tant que personne ne l'a posée. Faux sans document lisible. */
export function poseHorsDuDocument(document, figures) {
  const actif = (Array.isArray(document?.zones) ? document.zones : []).find((z) => z?.id != null && z.id === document.activeAreaId)
  return Boolean(actif) && figures?.panneaux > 0 && totalPose({ zones: [actif] }).toit.panneaux !== figures.panneaux
}

/**
 * La carte « Le plus de panneaux » n'a pas encore de chiffre, et une source peut encore en servir un : `resultat/` en cours de
 * lecture, ou l'outil de pose, s'il a un pan fermé, dont la carte « Recommandation » n'affiche encore rien (« — »). Alors la carte dit « calcul en
 * cours » ; la phrase de repli ne vaut que quand toutes les sources ont répondu sans chiffre. Rien ne tient (`tiennent === 0`) :
 * c'est une réponse, pas une attente.
 */
export function chiffreMaxEnAttente({ besoin, figures, resultatEnAttente, panFerme }) {
  if (besoin?.tiennent === 0) return false
  if (resultatEnAttente) return true
  // L'outil ne calcule qu'avec un pan FERMÉ (`#rp9-add-area` actif) : sans pan (champ au sol, calepinage neuf), rien ne viendra.
  return !!besoin && panFerme === true && besoin.tiennent == null && figures?.panneaux == null
}

/** Borne de l'attente d'un chiffre que l'outil de pose pourrait ne jamais publier (pan fermé sans capacité servie). */
export const DELAI_ATTENTE_CHIFFRE_MS = 8000

/** `enAttente` borné : vrai tant que l'attente dure ET que la borne n'est pas atteinte. Le minuteur est nettoyé au démontage
    et dès que l'attente cesse (le chiffre est arrivé) ; une nouvelle attente repart d'une borne entière. */
export function useAttenteBornee(enAttente, delai = DELAI_ATTENTE_CHIFFRE_MS) {
  const [expiree, setExpiree] = useState(false)
  useEffect(() => {
    if (!enAttente) return undefined
    const id = window.setTimeout(() => setExpiree(true), delai)
    return () => { window.clearTimeout(id); setExpiree(false) } // l'attente cesse ou change : borne remise à zéro
  }, [enAttente, delai])
  return enAttente && !expiree
}

// Lot 69 — accord au singulier d'une note composée par le script (« 1 panneaux … seuls 1 tiennent » →
// « 1 panneau … seul 1 tient »). La source est dans apps/web ; ici on n'accorde que ce qu'on affiche.
export function accorderNote(note) {
  if (typeof note !== 'string') return note
  return note
    .replace(/(?<![\d.,])\b1(\s+)panneaux\b/g, '1$1panneau')
    .replace(/\bseuls(\s+1)\s+tiennent\b/g, 'seul$1 tient')
    .replace(/(?<![\d.,])\b1(\s+)tiennent\b/g, '1$1tient')
}

function lireBesoin() {
  const champ = $('rp9-need-input')
  if (!champ) return null
  const note = texteDe('rp9-need-note')
  // « … seuls 55 tiennent … » (besoin > ce qui tient) ou « on pose ce qui tient (55) » (aucune cible) — optimizer.ts ;
  // T4-X8-012 — « … le plus de panneaux possible : 9 posés. » (affichageErp.ts::noteLePlus).
  const tiennent = /(\d[\d\s]*)\s+tien(?:nen)?t\b/.exec(note) ?? /ce qui tient \((\d[\d\s]*)\)/.exec(note)
    ?? /possible : (\d[\d\s]*)/.exec(note) // lot 59 — « Le plus de panneaux possible : 7 ; la pose dessinée : 5 posés. » : le 7
  // T4-X8-012 — sur « le plus de panneaux », le champ AFFICHE le besoin de la facture et le script le marque
  // `data-le-plus="1"` (affichageErp.ts::peindreChampBesoin) : le choix reste le plafond, jamais ce nombre affiché.
  const lePlus = champ.dataset?.lePlus === '1'
  return {
    valeur: lePlus ? BESOIN_MAX : entierDe(champ.value),
    editable: !champ.disabled,
    note,
    // ACAL1514 — la capacité du toit dite par le script (`data-tiennent`) d'abord : la phrase n'a pas de nombre quand la cible tient.
    tiennent: entierDe($('rp9-need-note')?.dataset?.tiennent) ?? (tiennent ? Number(tiennent[1].replace(/\D/g, '')) : null),
    // ACAL1331 — la taille posée d'elle-même sur un calepinage vierge, dite par le script (tailleAuto.ts::noteTailleAuto).
    auto: note.startsWith('Posé d’après '),
  }
}

const presse = (el) => el?.getAttribute('aria-pressed') === 'true'

function lireModule() {
  const liste = $('rp9-pan-module-select')
  const erreur = $('rp9-pan-module-erreur')
  return {
    present: !!liste,
    // Lot 69 (ACAL2159) — le sélecteur du script n'est montré qu'avec un pan actif (`zones.ts::syncModulePicker` cache
    // `#rp9-pan-module` sans pan sélectionné) : sans pan, un choix ne s'appliquerait à aucun toit.
    panActif: !!liste && $('rp9-pan-module')?.hidden !== true,
    options: liste ? Array.from(liste.options).map((o) => ({
      valeur: o.value, libelle: (o.textContent ?? '').trim(), grise: o.disabled,
    })) : [],
    valeur: liste?.value ?? '',
    mention: texteDe('rp9-pan-module-mention'),
    erreur: erreur && !erreur.hidden ? (erreur.textContent ?? '').trim() : '',
  }
}

/** L'avis d'ombrage du constructeur (`shadingUi.ts`) : seulement quand il propose de retirer des modules. */
/* ACAL1296 (a) — « Garder » vaut pour la SESSION : la mémoire survit au départ de l'étape et au réglage du seuil ; elle tient
   par dossier et par ENSEMBLE de modules visés (signature) : l'alerte revient seulement quand cet ensemble change.
   Lot 69 (garder-cle) — la signature est la CLÉ publiée par le script (`data-ombre-cle` : pan, modules posés, centres visés),
   jamais les libellés (« nº3, nº5 » se répètent d'un pan à l'autre et après une re-pose repartie à nº1). Sans clé publiée,
   aucune signature : « Garder » ne tient pas (mieux vaut redemander que taire des modules à l'ombre). Un dossier garde
   chaque ensemble accepté (un par pan), pas seulement le dernier. */
const ombresGardees = new Map()
export const signatureOmbre = (ombre) => (ombre?.cle ? `cle:${ombre.cle}` : null)
export const ombreGardee = (calepinageId, ombre) => {
  const signature = signatureOmbre(ombre)
  return signature != null && !!ombresGardees.get(calepinageId ?? '')?.has(signature)
}
export const garderOmbre = (calepinageId, ombre) => {
  const signature = signatureOmbre(ombre)
  if (signature == null) return
  const cle = calepinageId ?? ''
  ombresGardees.set(cle, (ombresGardees.get(cle) ?? new Set()).add(signature))
}
export const oublierOmbresGardees = () => { ombresGardees.clear() }

/** Lot 69 (ACAL1296 b) — la source du seuil d'accès solaire (`seuilEffectifAccesSolaire`), PUBLIÉE par le script
    (`data-ombre-origine`) : 'dossier' ou 'societe' ; sans publication, le texte de la zone. UNE lecture, partagée par
    l'alerte de l'étape Panneaux et la carte « chaîne touchée par l'ombre » de l'Électrique. */
export function lireOrigineSeuil() {
  const publiee = $('rp9-solar-access')?.dataset?.ombreOrigine
  if (publiee === 'dossier' || publiee === 'societe') return publiee
  return texteDe('rp9-solar-access').includes('seuil de ce dossier') ? 'dossier' : 'societe'
}

function lireOmbre() {
  const zone = $('rp9-solar-access')
  // ACAL1532 — l'obstacle (`data-ombre-de`) et, SANS seuil réglé, la perte annuelle (`data-ombre-perte`) sont PUBLIÉS par
  // le script (jamais parsés dans le texte) ; sans seuil il n'y a pas de proposition, mais l'ombre se dit quand même.
  const de = zone?.dataset?.ombreDe || null
  // ACAL2034 — simulation à jour (`data-ombre-source="simulation"`) : le taux SERVI, celui de Résultats (au dixième) ; sinon
  // l'estimation de l'atelier (% entier ≥ 1), dite comme telle par l'écran.
  const simulation = zone?.dataset?.ombreSource === 'simulation'
  const perte = Number(zone?.dataset?.ombrePerte) >= (simulation ? Number.MIN_VALUE : 1) ? Number(zone.dataset.ombrePerte) : null
  const bouton = $('rp9-solar-access-apply')
  const texte = texteDe('rp9-solar-access')
  const retirer = bouton ? /retirer (?:les )?(\d+) module/.exec(texte) : null
  // Rejeu 18 — le seuil de la proposition (% , `data-ombre-seuil`) PUBLIÉ par le script : l'alerte dit « passent sous le seuil de X % ».
  const seuilBrut = zone?.dataset?.ombreSeuil
  const seuil = seuilBrut != null && seuilBrut !== '' && Number(seuilBrut) > 0 && Number(seuilBrut) <= 100 ? Number(seuilBrut) : null
  const origine = lireOrigineSeuil()
  if (retirer) {
    // ACAL2051 — la perte de production DU RETRAIT, sa saison et son heure : PUBLIÉES par le script (`data-ombre-retrait`,
    // `-saison`, `-heure`), jamais parsées ; absentes ⇒ aucune clé, l'alerte garde son texte actuel.
    const retrait = Number(zone?.dataset?.ombreRetrait) >= 1 ? Number(zone.dataset.ombreRetrait) : null
    const saison = retrait && zone.dataset.ombreSaison ? zone.dataset.ombreSaison : null
    const heureBrute = zone?.dataset?.ombreHeure
    const heure = retrait && saison && heureBrute != null && heureBrute !== '' && Number.isInteger(Number(heureBrute)) ? Number(heureBrute) : null
    return {
      n: Number(retirer[1]), origine, de, perte: null,
      // ACAL1296 (a) — l'ENSEMBLE des modules visés (`data-ombre-modules`) : « Garder » vaut tant qu'il ne change pas.
      ...(zone?.dataset?.ombreModules ? { modules: zone.dataset.ombreModules } : {}),
      ...(zone?.dataset?.ombreCle ? { cle: zone.dataset.ombreCle } : {}), // Lot 69 (garder-cle) — la clé que « Garder » compare
      ...(retrait ? { perteRetrait: retrait, ...(saison ? { saison } : {}), ...(heure != null ? { heure } : {}) } : {}),
      ...(seuil != null ? { seuil } : {}),
    }
  }
  // ACAL1296 (d) — TOUS les modules posés sont sous le seuil (`data-ombre-tous`) : aucune proposition (le pan serait vidé), c'est dit.
  const tous = Number(zone?.dataset?.ombreTous) > 0 ? Number(zone.dataset.ombreTous) : null
  if (tous && seuil != null) return { n: 0, tous, origine, de, perte: null, seuil, ...(zone.dataset.ombreCle ? { cle: zone.dataset.ombreCle } : {}) }
  return perte ? { n: 0, origine: null, de, perte, ...(simulation ? { simulation: true } : {}) } : null
}

// ACAL2088 — les bornes (0–1) que `shadingUi.ts` publie pour les panneaux teintés ; absentes, rien n'est ajouté.
function plageTeintee(carte) {
  const { accesMin, accesMax } = carte.dataset
  return accesMin && accesMax ? { plage: { min: Number(accesMin), max: Number(accesMax) } } : {}
}

function lireSoleil() {
  const heure = $('rp9-sun-hour')
  const saisons = Array.from(document.querySelectorAll('[data-sun-season]'))
  const lecture = $('rp9-sun-play-day')
  const carte = $('rp9-heatmap-toggle')
  const borne = (attr, defaut) => {
    const n = Number(heure?.getAttribute(attr))
    return Number.isFinite(n) && heure?.getAttribute(attr) ? n : defaut
  }
  return {
    heure: heure ? entierDe(heure.value) : null,
    min: borne('min', 6),
    max: borne('max', 18),
    date: $('rp9-sun-date')?.value ?? '',
    saison: saisons.find(presse)?.dataset.sunSeason ?? null,
    lecture: lecture ? { active: presse(lecture) } : null,
    // R26-4 — allumée seulement si les modules PORTENT la teinte (`data-teinte-posee`, posé par `shadingUi.ts`)
    carte: carte ? { active: presse(carte) && carte.dataset.teintePosee !== 'non', ...(presse(carte) && carte.dataset.teintePosee === 'non' ? { demandee: true } : {}), ...plageTeintee(carte) } : null,
  }
}

/** Le sens de pose posé : `portrait` | `landscape` | `auto`, ou `null` (pose mixte). */
function lireOrientation() {
  const puces = Array.from(document.querySelectorAll('[data-orient]'))
  return puces.find(presse)?.dataset.orient ?? null
}

/** Lot 20 — le sens que le moteur a retenu quand le choix est « Au mieux » : publié par le script sur la puce « auto »
    (`data-retenu`). `null` tant qu'il n'a rien publié : jamais deviné. */
function lireSensRetenu() {
  const sens = document.querySelector('[data-orient="auto"]')?.dataset.retenu
  return sens === 'portrait' || sens === 'landscape' ? sens : null
}

/** La pose actuelle est-elle « tout ce qui tient » ? Le plafond du besoin, ou la pose égale à ce que
    le script dit tenir, ou aucun besoin à dériver (le script pose alors tout ce qui tient). LU, jamais déduit
    du nombre posé seul. */
export function poseMax(besoin, figures) {
  if (!besoin || !(figures?.panneaux > 0)) return false
  // Rejeu 25 — le plafond ne suffit pas : une pose libre ENREGISTRÉE (5) garde le besoin au plafond quand 7 tiennent.
  if (besoin.valeur >= BESOIN_MAX) return besoin.tiennent == null || figures.panneaux >= besoin.tiennent
  if (besoin.tiennent != null && figures.panneaux === besoin.tiennent) return true
  return !besoin.valeur && !besoin.editable
}

/** Une lecture complète du constructeur, avec la mémoire de « Le plus de panneaux » (ses chiffres ne se
    lisent que le temps où il est posé). */
export function lireConstructeur(avant = null) {
  const besoin = lireBesoin()
  const figures = lireFigures()
  const max = poseMax(besoin, figures)
  const module = lireModule()
  // Lot 24 — la mémoire dit la taille d'UN module : un autre module (ou une autre puissance unitaire) l'invalide.
  // Lot 24 / J2 — elle dit aussi la taille d'UN toit : dès que ce que le constructeur dit tenir change (toit, retraits,
  // orientation, obstacles), le plafond mémorisé n'est plus celui d'aujourd'hui ; `tiennent` inconnu : rien ne le contredit.
  const memoireValable = avant?.module?.valeur === module.valeur && avant?.figures?.watt === figures.watt
    && (besoin?.tiennent == null || avant?.memoire?.max?.panneaux === besoin.tiennent)
  const memoire = { max: max ? figures : (memoireValable ? (avant?.memoire?.max ?? null) : null) }
  return {
    besoin, figures, max, memoire,
    panFerme: Boolean($('rp9-add-area')) && !$('rp9-add-area').disabled,
    module,
    orientation: lireOrientation(),
    sensRetenu: lireSensRetenu(),
    ombre: lireOmbre(),
    soleil: lireSoleil(),
  }
}

/** La lecture + de quoi la rafraîchir tout de suite (après un geste) ; sinon ~2,5 fois par seconde :
    le script écrit des valeurs (`.value`) que le DOM ne signale pas. */
export function useConstructeur(delai = 400) {
  const [etat, setEtat] = useState(() => lireConstructeur())
  const rafraichir = useCallback(() => {
    setEtat((avant) => {
      const suivant = lireConstructeur(avant)
      return JSON.stringify(suivant) === JSON.stringify(avant) ? avant : suivant
    })
  }, [])
  useEffect(() => {
    const id = window.setInterval(rafraichir, delai)
    return () => window.clearInterval(id)
  }, [delai, rafraichir])
  return [etat, rafraichir]
}

const cliquer = (selecteur) => {
  const el = document.querySelector(selecteur)
  if (!el || el.disabled) return false
  el.click()
  return true
}

const poserEtDire = (el, valeur, evenement) => {
  el.value = String(valeur)
  el.dispatchEvent(new Event(evenement, { bubbles: true }))
}

/** Les gestes de l'écran, renvoyés aux VRAIS contrôles du constructeur. */
export const gestes = {
  orientation: (sens) => cliquer(`[data-orient="${sens}"]`),
  saison: (saison) => cliquer(`[data-sun-season="${saison}"]`),
  lecture: () => cliquer('#rp9-sun-play-day'),
  carteSoleil: () => cliquer('#rp9-heatmap-toggle'),
  retirerOmbre: () => cliquer('#rp9-solar-access-apply'),
  besoin: (n) => {
    const champ = $('rp9-need-input')
    if (!champ || champ.disabled) return false
    poserEtDire(champ, n, 'input')
    // « change » VALIDE la saisie : sans lui le script la croit en cours, les appuis suivants se fondent dans le même pas
    // d'Annuler (et, l'historique vidé entre-temps, n'en ont aucun : Annuler reste grisé).
    poserEtDire(champ, n, 'change')
    return true
  },
  /** T4-X7-012 (décision du 25/11 : « Add a button ») — un panneau de moins sur le pan : le besoin ramené à la pose
      AFFICHÉE − 1, par le même `setNeeded` du script que « Un de moins » de l'Expert (`rp9-need-minus`) ; c'est le
      script qui choisit quel panneau part. Depuis la pose (et non depuis le champ) : sur « le plus de panneaux » le
      champ affiche le besoin de la facture (T4-X8-012), « − » y laissait la pose inchangée quand ce besoin dépasse ce
      qui tient. Le script ne descend jamais sous 1 (`clampNeeded`). */
  retirerUnPanneau: (pose) => (Number.isInteger(pose) && pose >= 2 ? gestes.besoin(pose - 1) : false),
  /** P98-07 — un panneau de plus, par le même champ : le script borne à ce qui tient sur le pan. */
  ajouterUnPanneau: (pose) => (Number.isInteger(pose) && pose >= 0 ? gestes.besoin(pose + 1) : false),
  heure: (h) => {
    const champ = $('rp9-sun-hour')
    if (!champ) return false
    poserEtDire(champ, h, 'input')
    return true
  },
  module: (valeur) => {
    const liste = $('rp9-pan-module-select')
    if (!liste) return false
    poserEtDire(liste, valeur, 'change')
    return true
  },
}
