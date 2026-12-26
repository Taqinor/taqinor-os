import { jour } from '../../commun/mots'

/** La date en toutes lettres ; l'année vient du socle quand la date est ancienne. */
export const dateDite = (iso) => (iso ? jour(iso, { relatif: false }) : null)
/** La réception se dit avec son année, comme la planche. */
export const dateComplete = (iso) => (iso ? jour(iso, { relatif: false, auj: '1970-01-01' }) : null)
