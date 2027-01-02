// ADEV73 - date du jour LOCALE (Africa/Casablanca), jamais UTC.
//
// L'idiome `toISOString` + `slice` des 10 premiers caracteres rend la date UTC : entre minuit et 01 h
// (heure du Maroc) elle donne la VEILLE. Une date d'acceptation, de paiement ou de
// relance posee par defaut a « aujourd'hui » etait alors fausse d'un jour. Cette
// fonction est la forme unique ; la garde `scripts/check_date_jour_utc.py` interdit le
// motif UTC dans tout nouveau fichier.

const FUSEAU_MAROC = 'Africa/Casablanca'

// Construire un formateur coûte bien plus que formater : chaque réglage est construit UNE fois. La liste des leads en
// construisait plusieurs par lead et par rendu (les deux tiers du calcul d'une création, mesuré le 02/01/2027).
const formateurs = new Map()
export function formateurDate(locale, options) {
  const cle = locale + JSON.stringify(options)
  if (!formateurs.has(cle)) formateurs.set(cle, new Intl.DateTimeFormat(locale, options))
  return formateurs.get(cle)
}

/* P94-08 — le Maroc est à l'heure GMT toute l'année depuis le 20/09/2026, 01:00 UTC (décret n° 2.26.530, la règle que le
   serveur applique avec tzdata). Un navigateur dont la base de fuseaux est plus ancienne rendrait encore UTC+1. */
const RETOUR_GMT_MAROC = Date.UTC(2026, 8, 20, 1)

/** P94-08 — le fuseau à demander à `Intl` pour lire `instant` à l'heure du Maroc, quelle que soit la base du navigateur. */
export const fuseauMaroc = (instant) => (new Date(instant).getTime() >= RETOUR_GMT_MAROC ? 'UTC' : FUSEAU_MAROC)

/** Le fuseau d'une société pour lire `instant` : celui du Maroc passe par `fuseauMaroc`, tout autre reste tel quel. */
export const fuseauSociete = (instant, timeZone = FUSEAU_MAROC) => (timeZone === FUSEAU_MAROC ? fuseauMaroc(instant) : timeZone)

/** P94-08 — « HH:MM » à l'heure du Maroc (celle des documents), jamais celle du poste ; '' pour un instant illisible. */
export function heureMaroc(instant) {
  const d = new Date(instant)
  if (Number.isNaN(d.getTime())) return ''
  return formateurDate('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: fuseauMaroc(d) }).format(d)
}

/** « 23 déc. » : le jour du Maroc d'un instant, même règle que `heureMaroc` ; '' pour un instant illisible. */
export function jourCourtMaroc(instant) {
  const d = new Date(instant)
  if (Number.isNaN(d.getTime())) return ''
  return formateurDate('fr-FR', { day: 'numeric', month: 'short', timeZone: fuseauMaroc(d) }).format(d)
}

/**
 * Date du jour `AAAA-MM-JJ` a Casablanca.
 * Sans argument, le jour est celui du serveur meme sur un telephone dont la base de fuseaux est en retard
 * (`fuseauMaroc`) : entre 23 h et minuit il se croirait demain. Une date de calendrier donnee en argument
 * (minuit au poste) garde le fuseau nomme, sinon elle reculerait d'un jour sur ce meme telephone.
 * @param {Date} [maintenant] instant de reference (defaut : maintenant) - injectable en test.
 */
export function todayLocalIso(maintenant, timeZone = maintenant ? FUSEAU_MAROC : fuseauMaroc(Date.now())) {
  const parties = formateurDate('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(maintenant ?? new Date())
  const get = (type) => parties.find((p) => p.type === type).value
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Le jour du Maroc en date de calendrier (midi au poste), pour les calculs de semaine et de mois : jamais le jour du poste. */
export function dateDuJourMaroc() {
  const [an, mois, jour] = todayLocalIso().split('-').map(Number)
  return new Date(an, mois - 1, jour, 12)
}

/**
 * R42-7 / ACAL1233 - « JJ/MM/AAAA à HH:MM » d'un instant, dans le fuseau de la SOCIETE (jamais celui du poste) :
 * le meme instant UTC donne le meme texte a Casablanca, a Tokyo ou a New York. '' pour un instant illisible.
 * @param {string|Date} instant
 * @param {string} [timeZone] fuseau IANA de la societe (`useCompanyTimeZone`), defaut Africa/Casablanca.
 */
export function dateHeureSociete(instant, timeZone = FUSEAU_MAROC) {
  const d = new Date(instant)
  if (Number.isNaN(d.getTime())) return ''
  const zone = fuseauSociete(d, timeZone)
  const jour = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: zone })
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: zone })
  return `${jour} à ${heure}`
}

/**
 * R44-6 / ACAL1233 - « JJ/MM/AAAA » d'une echeance de tache, identique sur tous les postes.
 * `dueAt` (instant) est rendu dans le fuseau de la SOCIETE ; une date seule `AAAA-MM-JJ` est un jour
 * calendaire : elle n'est jamais lue en UTC puis rendue en heure locale (a New York, elle reculait d'un jour).
 * @param {string|null} dueDate date seule `AAAA-MM-JJ`
 * @param {string|Date|null} [dueAt] instant ISO, prioritaire quand il existe
 * @param {string} [timeZone] fuseau IANA de la societe, defaut Africa/Casablanca.
 */
export function jourEcheanceSociete(dueDate, dueAt = null, timeZone = FUSEAU_MAROC) {
  if (dueAt) {
    const d = new Date(dueAt)
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone })
    }
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dueDate ?? ''))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'
}
