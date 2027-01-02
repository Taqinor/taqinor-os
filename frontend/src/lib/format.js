/* ============================================================================
   F19 — Utilitaires de formatage centralisés (une seule source de vérité)
   ----------------------------------------------------------------------------
   Monnaie MAD, nombres fr-FR, dates jj/mm/aaaa, téléphone marocain. À utiliser
   partout dans l'app à la place des `toLocaleString`/concaténations ad hoc.
   100 % additif : aucun écran existant n'est modifié par ce fichier ; il est
   adopté progressivement (groupes J/P de la refonte).
   ========================================================================== */

import { fuseauMaroc, fuseauSociete } from './dateLocale.js'

const LOCALE = 'fr-FR'

// NTI18N11 — mappe la locale du cadre i18n léger (fr/en/ar, `useI18n().
// locale`) vers le tag BCP 47 consommé par `Intl`. Chaque fonction de ce
// fichier accepte désormais une option `locale` : OMISE, le comportement
// historique (fr-FR) reste IDENTIQUE caractère pour caractère (verrouillé par
// des tests dédiés) ; fournie ('fr'/'en'/'ar'), le format change
// IMMÉDIATEMENT (Intl est synchrone, aucun rechargement) — critère
// d'acceptation littéral de cette tâche.
const LOCALE_TAGS = { fr: 'fr-FR', en: 'en-US', ar: 'ar-MA' }

function resolveLocaleTag(locale) {
  return (locale && LOCALE_TAGS[locale]) || LOCALE
}

// ar-MA affiche par défaut des chiffres OCCIDENTAUX, jamais arabo-indiens —
// même convention déjà posée par NTI18N6/XSAL13 (« les chiffres restent LTR
// même en contexte RTL »). L'énoncé les qualifie d'« optionnels » : cette
// fonction est le SEUL point de bascule futur (un opt-in explicite pourrait y
// renvoyer 'arab'), jamais le défaut aujourd'hui.
function numberingSystemFor(locale) {
  return locale === 'ar' ? 'latn' : undefined
}

/** Coerce une valeur (number | string fr/en) en nombre fini, sinon null. */
export function toNumber(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  // Accepte "1 234,56", "1234.56", "1.234,56", "12 %" (incl. espaces insécables)
  // et l'apostrophe de milliers ("4'800,50", R1-10).
  const stripped = String(value).replace(/\s|%|MAD|DH|dh|['’]/g, '')
  // ERR106 — Un point n'est un séparateur de milliers QUE dans une notation fr
  // où la virgule joue le rôle de séparateur décimal (ex. "1.234,56"). Sans
  // virgule, un point est un vrai point décimal : "1.234" reste 1,234 (et ne
  // devient pas 1234). On ne retire donc les points de milliers que si une
  // virgule décimale est présente.
  const cleaned = (stripped.includes(',')
    ? stripped.replace(/\.(?=\d{3}(\D|$))/g, '') // points de milliers (fr)
    : stripped)
    .replace(',', '.')
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

/**
 * R1-09 / R1-10 (décision Q1, 22/11/2026) — lecture d'un nombre TAPÉ dans un
 * champ texte à clavier décimal : la même lecture que `toNumber` (virgule
 * décimale, espaces normale / insécable / fine et apostrophe en milliers,
 * point décimal aussi), mais qui DISTINGUE le vide de l'illisible — un champ
 * vide n'est pas 0, une saisie illisible ne devient jamais un autre nombre.
 * Ambigu « 1,234 » : décimal français (1.234), la langue des utilisateurs ;
 * « 1,234.56 » (notation anglaise) : illisible, dit sous le champ.
 * @returns {{etat: 'vide'|'nombre'|'illisible', valeur: number|null, texte: string}}
 *   `texte` = le nombre au point décimal (ce que l'état de l'écran porte).
 */
export function lireSaisieDecimale(brut) {
  if (brut === null || brut === undefined || String(brut).trim() === '') {
    return { etat: 'vide', valeur: null, texte: '' }
  }
  const valeur = toNumber(brut)
  if (valeur === null) return { etat: 'illisible', valeur: null, texte: String(brut) }
  return { etat: 'nombre', valeur, texte: String(valeur) }
}

/**
 * Montant en dirhams marocains. Par défaut 2 décimales, séparateur fr-FR,
 * suffixe « MAD ». `decimals` configurable ; valeur invalide → tiret cadratin.
 */
export function formatMAD(value, { decimals = 2, withSymbol = true, locale } = {}) {
  const n = toNumber(value)
  if (n === null) return '—'
  const body = new Intl.NumberFormat(resolveLocaleTag(locale), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    numberingSystem: numberingSystemFor(locale),
  }).format(n)
  return withSymbol ? `${body} MAD` : body
}

/**
 * NTI18N9 — Montant dans la devise d'AFFICHAGE de la société
 * (`CompanyProfile.devise_tenant`, ISO 4217, défaut MAD), lue depuis le store
 * `parametres` (`profile.devise_tenant`) via `useDeviseTenant`. `devise`
 * omise → MAD : sortie IDENTIQUE à `formatMAD`. Réservé aux dashboards /
 * listes / rapports SANS devise document explicite : un devis ou une facture
 * garde sa propre devise (FG52) — `formatMAD` et les PDF ne changent pas.
 */
export function formatMontant(value, { devise, decimals = 2, withSymbol = true, locale } = {}) {
  const code = /^[A-Z]{3}$/.test(devise || '') ? devise : 'MAD'
  const n = toNumber(value)
  if (n === null) return '—'
  const body = new Intl.NumberFormat(resolveLocaleTag(locale), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    numberingSystem: numberingSystemFor(locale),
  }).format(n)
  return withSymbol ? `${body} ${code}` : body
}

/**
 * Nombre localisé — fr-FR par défaut (espace fine milliers, virgule
 * décimale) ; `locale: 'en'` → virgule milliers + point décimal ; `locale:
 * 'ar'` → mêmes séparateurs qu'ar-MA (chiffres occidentaux, jamais
 * arabo-indiens par défaut — voir `numberingSystemFor`).
 * `maxDecimals` (sans `decimals`) : AU PLUS ce nombre de décimales, sans zéro
 * ajouté (« 22 », « 22,5 ») — omis, la sortie reste identique.
 */
export function formatNumber(value, { decimals, maxDecimals, locale } = {}) {
  const n = toNumber(value)
  if (n === null) return '—'
  const opts = { numberingSystem: numberingSystemFor(locale) }
  if (decimals !== undefined) {
    opts.minimumFractionDigits = decimals
    opts.maximumFractionDigits = decimals
  } else if (maxDecimals !== undefined) {
    opts.maximumFractionDigits = maxDecimals
  }
  return new Intl.NumberFormat(resolveLocaleTag(locale), opts).format(n)
}

/**
 * T4-U1-026 — une puissance crête telle que le devis et son PDF l'impriment :
 * au plus 2 décimales, sans zéro inutile, jamais arrondie à l'entier
 * (`formatKwc(5.5)` → « 5,5 kWc », `formatKwc(3.85)` → « 3,85 kWc »,
 * `formatKwc(6)` → « 6 kWc »).
 */
export function formatKwc(value, { locale } = {}) {
  // L94 (V6) — un total additionné module par module (27,884999…) s'arrondit comme sa valeur vraie, 27,885.
  const n = toNumber(value)
  return `${formatNumber(n === null ? value : Math.round(n * 1e6) / 1e6, { maxDecimals: 2, locale })} kWc`
}

/** Pourcentage : `formatPercent(19)` → « 19 % » ; `formatPercent(0.5,{decimals:1})` → « 0,5 % ». */
export function formatPercent(value, { decimals = 0, locale } = {}) {
  const n = toNumber(value)
  if (n === null) return '—'
  const body = new Intl.NumberFormat(resolveLocaleTag(locale), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    numberingSystem: numberingSystemFor(locale),
  }).format(n)
  return `${body} %`
}

/**
 * R77 (O1) — LE formateur d'un écart en % : signé (« −11,5 % », « +3,2 % »), une décimale, et SANS signe quand l'écart
 * affiché serait zéro (« 0,0 % », jamais « −0,0 % » : −0,013 % arrondi à une décimale n'est pas négatif). Le signe est
 * décidé sur le texte arrondi qu'on affiche, pas sur la valeur brute.
 */
export function formatEcartPct(value, { decimals = 1, locale } = {}) {
  const n = toNumber(value)
  if (n === null) return '—'
  const corps = formatNumber(Math.abs(n), { decimals, locale })
  const nul = !/[1-9]/.test(corps)
  return `${nul ? '' : (n < 0 ? '−' : '+')}${corps} %`
}

/** R77 (O1) — l'écart affiché (à `decimals` décimales) vaut zéro : l'écran dit « identique », jamais un écart signé. */
export function ecartEstNul(value, { decimals = 1 } = {}) {
  const n = toNumber(value)
  return n !== null && !/[1-9]/.test(formatNumber(Math.abs(n), { decimals }))
}

function asDate(value) {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Date jj/mm/aaaa (défaut), ou format long « 18 juin 2026 » si long=true.
 *
 * NTI18N10 — `timeZone` optionnel (fuseau IANA, ex. « Africa/Dakar ») :
 * omis (comportement historique, tous les écrans existants), `Intl.
 * DateTimeFormat` retombe sur le fuseau de l'ENVIRONNEMENT D'EXÉCUTION
 * (navigateur) — inchangé caractère pour caractère. Fourni, la date
 * affichée est celle du fuseau demandé plutôt que celle, potentiellement
 * différente, du poste qui consulte l'écran (`useCompanyTimeZone`,
 * `hooks/useCompanyTimeZone.js`, lit `CompanyProfile.fuseau_horaire`). Le
 * BACKEND continue de stocker en UTC — seule l'interprétation d'affichage
 * change ici.
 *
 * NTI18N11 — `locale` optionnel ('fr'/'en'/'ar', `useI18n().locale`) : omis,
 * comportement historique fr-FR inchangé (jj/mm/aaaa) ; fourni, l'ordre
 * jour/mois s'adapte à la locale ciblée (ex. 'en' → mm/dd/yyyy) et les
 * chiffres restent occidentaux en 'ar' (jamais arabo-indiens par défaut).
 */
export function formatDate(value, { long = false, timeZone, locale } = {}) {
  const d = asDate(value)
  if (!d) return '—'
  const opts = { numberingSystem: numberingSystemFor(locale) }
  if (timeZone) opts.timeZone = fuseauSociete(d, timeZone)
  const tag = resolveLocaleTag(locale)
  if (long) {
    return new Intl.DateTimeFormat(tag, {
      day: 'numeric', month: 'long', year: 'numeric', ...opts,
    }).format(d)
  }
  return new Intl.DateTimeFormat(tag, {
    day: '2-digit', month: '2-digit', year: 'numeric', ...opts,
  }).format(d)
}

/**
 * Date + heure : « 18/06/2026 14:05 » (défaut), ou « 18 juin 2026, 14:05 »
 * si `long=true` (VX75 — variante lisible utilisée pour les rendez-vous/
 * horodatages destinés à un titre/tooltip plutôt qu'une colonne de tableau).
 *
 * NTI18N10 — `timeZone` optionnel, même contrat que `formatDate` ci-dessus :
 * omis, comportement historique inchangé ; fourni, l'heure affichée suit le
 * fuseau de la SOCIÉTÉ plutôt que celui du poste qui consulte l'écran —
 * critère d'acceptation (pointages RH, chatter) d'une société basée à Dakar.
 *
 * NTI18N11 — `locale` optionnel, même contrat que `formatDate` ci-dessus.
 */
export function formatDateTime(value, { long = false, timeZone, locale } = {}) {
  const d = asDate(value)
  if (!d) return '—'
  const opts = { numberingSystem: numberingSystemFor(locale) }
  if (timeZone) opts.timeZone = fuseauSociete(d, timeZone)
  const tag = resolveLocaleTag(locale)
  if (long) {
    return new Intl.DateTimeFormat(tag, {
      day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit', ...opts,
    }).format(d)
  }
  return new Intl.DateTimeFormat(tag, {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', ...opts,
  }).format(d)
}

/** P94-08 — `formatDateTime` à l'heure du Maroc (celle des documents), jamais celle du poste. */
export function dateHeureMaroc(value, options = {}) {
  const d = asDate(value)
  return d ? formatDateTime(d, { ...options, timeZone: fuseauMaroc(d) }) : '—'
}

/**
 * VX30 — « il y a X min/h » relatif, extrait de TicketsPage.jsx en util
 * partagé (bandeau de fraîcheur du mur de flotte + chatter tickets). Sous 1
 * min « à l'instant », sous 60 min en minutes, sous 24 h en heures arrondies,
 * au-delà la date jj/mm/aaaa (`formatDate`, jamais un `toLocaleDateString` brut).
 */
export function timeAgo(value) {
  const d = asDate(value)
  if (!d) return '—'
  const mins = Math.round((Date.now() - d.getTime()) / 60000)
  if (mins < 1) return "à l'instant"
  if (mins < 60) return `il y a ${mins} min`
  const h = Math.round(mins / 60)
  if (h < 24) return `il y a ${h} h`
  return formatDate(d)
}

/**
 * NT-11 — l'heure d'une ligne de la cloche : relative sous une heure, absolue
 * ensuite (« il y a 28 min », « 18 h 05 », « hier 18 h 05 », « sam. 16 h 20 »,
 * puis « 12 janv. »).
 */
export function quandCourt(value, maintenant = new Date()) {
  const d = asDate(value)
  if (!d) return ''
  const mins = Math.round((maintenant - d) / 60000)
  if (mins < 60) return mins < 1 ? "à l'instant" : `il y a ${mins} min`
  const heure = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`
  const minuit = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate())
  const jours = Math.round((minuit(maintenant) - minuit(d)) / 86400000)
  if (jours === 0) return heure
  if (jours === 1) return `hier ${heure}`
  const tag = resolveLocaleTag()
  if (jours < 7) return `${new Intl.DateTimeFormat(tag, { weekday: 'short' }).format(d)} ${heure}`
  return new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short' }).format(d)
}

/** NT-20 — quand une ligne reportée reviendra : « 14 h 00 », « mar. 8 h 30 », « lun. 11 janv. ». */
export function retourCourt(value, maintenant = new Date()) {
  const d = asDate(value)
  if (!d) return ''
  const heure = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`
  if (d.toDateString() === maintenant.toDateString()) return heure
  const jour = (options) => new Intl.DateTimeFormat(resolveLocaleTag(), options).format(d)
  return d - maintenant < 6 * 86400000
    ? `${jour({ weekday: 'short' })} ${heure}`
    : jour({ weekday: 'short', day: 'numeric', month: 'short' })
}

/**
 * Téléphone marocain pour AFFICHAGE.
 * - Local 10 chiffres « 0612345678 » → « 06 12 34 56 78 »
 * - International « +212612345678 » / « 212612345678 » → « +212 6 12 34 56 78 »
 * Chaîne non reconnue renvoyée telle quelle (jamais d'exception).
 */
export function formatPhoneMA(value) {
  if (!value) return ''
  const raw = String(value).trim()
  const digits = raw.replace(/[^\d+]/g, '')
  // International +212 / 00212 / 212
  let intl = null
  if (digits.startsWith('+212')) intl = digits.slice(4)
  else if (digits.startsWith('00212')) intl = digits.slice(5)
  else if (digits.startsWith('212') && digits.length === 12) intl = digits.slice(3)
  if (intl !== null) {
    const d = intl.replace(/\D/g, '').replace(/^0/, '')
    if (d.length === 9) {
      return `+212 ${d[0]} ${d.slice(1, 3)} ${d.slice(3, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)}`
    }
    return raw
  }
  // Local 0XXXXXXXXX (10 chiffres)
  const d = digits.replace(/\D/g, '')
  if (d.length === 10 && d.startsWith('0')) {
    return `${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 6)} ${d.slice(6, 8)} ${d.slice(8, 10)}`
  }
  return raw
}

/**
 * Forme canonique marocaine pour STOCKAGE / dédup : « +2126XXXXXXXX » /
 * « +2125XXXXXXXX » quand reconnaissable, sinon les chiffres bruts.
 */
export function canonicalPhoneMA(value) {
  if (!value) return ''
  const digits = String(value).replace(/[^\d+]/g, '')
  let local = null
  if (digits.startsWith('+212')) local = digits.slice(4)
  else if (digits.startsWith('00212')) local = digits.slice(5)
  else if (digits.startsWith('212') && digits.length === 12) local = digits.slice(3)
  else local = digits
  const d = local.replace(/\D/g, '').replace(/^0/, '')
  if (d.length === 9 && (d[0] === '6' || d[0] === '7' || d[0] === '5')) {
    return `+212${d}`
  }
  return String(value).replace(/[^\d+]/g, '')
}

/**
 * Normalisation E.164 GÉNÉRALE (25/08/2026 — LANE NUMÉROS INTERNATIONAUX,
 * ordre fondateur « accepter les numéros non marocains ») : marocain reconnu
 * → `212XXXXXXXXX` (même forme que `normalizeMaPhone` ci-dessous, qui
 * délègue désormais à cette fonction) ; sinon, si un indicatif international
 * a été tapé EXPLICITEMENT ('+' ou '00' en tête) et que le reste ressemble à
 * un E.164 plausible (`[1-9]\d{6,14}`) → les chiffres tels quels (sans '+',
 * même convention que le reste — prêt pour `buildWaUrl`) ; sinon `null`.
 *
 * Port du contrat backend `apps/ventes/utils/phone.py normalize_phone_e164`,
 * lui-même porté de `apps/web/src/lib/phone.ts` (WJ64, DIASPORA) : un
 * marocain reste le chemin PRINCIPAL, un étranger à indicatif explicite est
 * accepté EN PLUS, un local ambigu (0XXXXXXXXX à 10 chiffres) reste rejeté —
 * jamais pris pour un numéro étranger sans indicatif tapé.
 *
 * NOTE — écart volontaire vs `phone.ts` : là-bas, le chemin étranger relit
 * `d` (déjà tronqué par le chemin marocain juste au-dessus), donc un
 * marocain MALFORMÉ sous « + » (ex. `+2126123456`, indicatif 212 correct
 * mais local à 7 chiffres) ressort comme « étranger » `+6123456` — un
 * indicatif E.164 6123456 n'existe pas. Ici, `digits` (jamais tronqué) sert
 * de base au chemin étranger, donc un tel numéro est correctement rejeté
 * (`null`) plutôt que mal-classé — même garde déjà en place côté backend
 * (`normalize_phone_e164`, apps/ventes/utils/phone.py).
 *
 * 25/08/2026 — finding 10(b) : le nettoyage ne retirait que
 * `[\s.\-()]`, là où le backend (`normalize_ma_phone`) retire TOUT
 * non-chiffre (`re.sub(r'\D', '', ...)`) — un numéro marocain valide saisi
 * avec `/`, « Tel: » ou toute autre ponctuation parasite désarmait donc les
 * boutons WhatsApp de l'ERP alors que le backend l'acceptait déjà. Parité de
 * nettoyage : ne garde que les chiffres, le seul '+' de tête (détecté AVANT
 * nettoyage) servant de signal d'indicatif explicite. Même correctif
 * lstrip('0') post-212 que côté backend (voir la NOTE ci-dessus sur les
 * graphies « +212 (0)6… »/« +212 06… »/« 00212 0… »).
 */
export function normalizePhoneE164(value) {
  if (!value) return null
  const hadPlus = String(value).trim().startsWith('+')
  const digits = String(value).replace(/\D/g, '')
  if (!digits) return null

  let d = digits
  if (d.startsWith('00212')) d = d.slice(5).replace(/^0+/, '')
  else if (d.startsWith('212')) d = d.slice(3).replace(/^0+/, '')
  else if (!hadPlus && d.startsWith('0')) d = d.slice(1)

  // 9 chiffres locaux : fixe (5) ou mobile (6, 7) → chemin marocain.
  if (/^[5-7]\d{8}$/.test(d)) return '212' + d

  // Pas un numéro marocain : E.164 étranger SEULEMENT si un indicatif
  // explicite a été tapé ('+' ou '00' international) — jamais un local
  // ambigu pris pour un étranger.
  let foreign = null
  if (hadPlus) foreign = digits
  else if (digits.startsWith('00')) foreign = digits.slice(2)
  if (foreign && !foreign.startsWith('212') && /^[1-9]\d{6,14}$/.test(foreign)) {
    return foreign
  }
  return null
}

/**
 * Normalise un numéro marocain au format wa.me « 212XXXXXXXXX », ou null si
 * vide/inexploitable/étranger. Miroir exact de `normalize_ma_phone`
 * (apps/ventes/utils/phone.py) : sert à VALIDER côté front avant d'appeler les
 * endpoints WhatsApp marocains, ou à filtrer le chemin marocain de
 * `normalizePhoneE164` ci-dessus (25/08/2026 — délégation, plus de logique
 * dupliquée : un résultat commençant par « 212 » ne peut être qu'un
 * marocain reconnu, l'indicatif 212 étant exclusif au Maroc).
 *
 * LW7 — avant, TOUTE suite de chiffres passait (`normalizeMaPhone('123')`
 * renvoyait « 212123 ») : `leadPhoneOk`/`waPhoneOk` (LeadForm.jsx,
 * RelancesPage.jsx, FactureList.jsx) étaient vrais pour du bruit, le bouton
 * WhatsApp s'armait sur un numéro invalide et l'envoi partait au 400 côté
 * serveur (recon 05 P2#6). La validation est désormais alignée sur
 * `canonicalPhoneMA` ci-dessus : 9 chiffres locaux commençant par 5/6/7 après
 * retrait de l'indicatif, sinon `null`. Pur normalisateur : jamais appelé à
 * chaque frappe, jamais de reformatage en direct — seulement pour
 * valider/préparer un envoi (écho canonisé serveur uniquement).
 */
export function normalizeMaPhone(value) {
  const e164 = normalizePhoneE164(value)
  return e164 && e164.startsWith('212') ? e164 : null
}

/**
 * NTI18N23 — Nom complet localisé (ordre prénom/nom selon la locale
 * d'affichage). Défaut ('fr'/'ar'/`locale` omise) : « Prénom Nom » — IDENTIQUE
 * caractère pour caractère à la concaténation historique déjà utilisée par
 * les en-têtes de documents et fiches contact (aucune régression visuelle).
 * `NAME_ORDER` reste le SEUL point d'extension pour un futur cas « Nom
 * Prénom » (locales hors scope immédiat) : ajouter une entrée y suffira,
 * jamais un nouveau paramètre d'appel.
 */
const NAME_ORDER = { fr: 'prenom-nom', en: 'prenom-nom', ar: 'prenom-nom' }

export function formatPersonName(prenom, nom, { locale } = {}) {
  const p = (prenom || '').trim()
  const n = (nom || '').trim()
  if (!p && !n) return ''
  if (!p) return n
  if (!n) return p
  const ordre = (locale && NAME_ORDER[locale]) || 'prenom-nom'
  return ordre === 'nom-prenom' ? `${n} ${p}` : `${p} ${n}`
}

/**
 * VX122 — Finesse française : pose une espace fine insécable (U+202F) devant
 * `: ; ! ?`, au lieu de l'espace normale (ou de rien) que 116 libellés FR
 * laissent aujourd'hui. Idempotent : une espace normale/insécable/déjà-fine
 * existante devant la ponctuation est remplacée, jamais cumulée.
 * `nbsp('Priorité :').codePointAt(8) === 0x202f`.
 */
export function nbsp(str) {
  if (!str) return str
  return String(str).replace(/[ \t\u00A0\u202F]*([:;!?])/g, '\u202F$1')
}

export default {
  toNumber, formatMAD, formatNumber, formatPercent,
  formatDate, formatDateTime, formatPhoneMA, canonicalPhoneMA,
  normalizeMaPhone, normalizePhoneE164, formatPersonName, nbsp,
}

// ENF15 — date du jour LOCALE (Africa/Casablanca) : forme unique, voir lib/dateLocale.js.
export { todayLocalIso } from './dateLocale.js'
