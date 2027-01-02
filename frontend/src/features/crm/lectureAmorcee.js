// Fiche ouverte par son adresse (`/crm/leads/<id>`) : sa lecture part dès le démarrage de l'appli, en même temps que
// celle du compte, au lieu d'attendre le compte puis le code de la page. La page prend cette lecture si elle est
// encore fraîche ; sinon, ou si elle a échoué (session absente, droit, réseau), elle lit comme avant. Une seule fois.
import crmApi from '../../api/crmApi'

const ADRESSE_FICHE = /^\/crm\/leads\/(\d+)\/?$/
export const FRAICHEUR_MS = 15000

let amorce = null

/** Lance la lecture si `chemin` est l'adresse d'une fiche. Sans effet ailleurs, et la seconde fois. */
export function amorcerFicheAdressee(chemin = globalThis.location?.pathname) {
  const id = ADRESSE_FICHE.exec(chemin || '')?.[1]
  if (!id || amorce) return
  const lecture = crmApi.getLead(id, { silencieuxExpiration: true, suppressErrorToast: true })
  lecture.catch(() => {}) // un échec est traité par la page, qui relit
  amorce = { id, lecture, depuis: Date.now() }
}

/** La lecture amorcée pour `id`, ou `null` (autre fiche, déjà prise, trop ancienne). La rend une seule fois. */
export function prendreLectureAmorcee(id) {
  const prise = amorce
  if (!prise || prise.id !== String(id)) return null
  amorce = { id: null }
  return Date.now() - prise.depuis <= FRAICHEUR_MS ? prise.lecture : null
}

/** Pour les tests. */
export function oublierLectureAmorcee() { amorce = null }
