// ADEV73 - date du jour LOCALE (Africa/Casablanca), jamais UTC.
//
// L'idiome `toISOString` + `slice` des 10 premiers caracteres rend la date UTC : entre minuit et 01 h
// (heure du Maroc) elle donne la VEILLE. Une date d'acceptation, de paiement ou de
// relance posee par defaut a « aujourd'hui » etait alors fausse d'un jour. Cette
// fonction est la forme unique ; la garde `scripts/check_date_jour_utc.py` interdit le
// motif UTC dans tout nouveau fichier.

const FUSEAU_MAROC = 'Africa/Casablanca'

/**
 * Date du jour `AAAA-MM-JJ` a Casablanca.
 * @param {Date} [maintenant] instant de reference (defaut : maintenant) - injectable en test.
 */
export function todayLocalIso(maintenant = new Date(), timeZone = FUSEAU_MAROC) {
  const parties = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(maintenant)
  const get = (type) => parties.find((p) => p.type === type).value
  return `${get('year')}-${get('month')}-${get('day')}`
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
  const jour = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone })
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone })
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
