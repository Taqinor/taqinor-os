/* L5S-139 — quels gestes la ligne de la file montre, et dans quel ordre. Des codes seulement :
   les libellés viennent de la table du parcours, lus par la ligne. */
import { SEUIL_RETARD_FORT } from '../signes/PastilleRetard'
import { estTache, typeEtape } from './parcours'

const ORDRE_MENU = ['corriger', 'passer', 'sauter', 'noter', 'remarque', 'decision', 'numero', 'paswa', 'confier', null, 'classer', 'arreter']

export function gestesDeLigne(etape, disponible = () => true, type = typeEtape(etape)) {
  let base
  if (estTache(type)) base = ['tache', null, null, 'reporter']
  else if (etape.canal === 'appel') base = ['appeler', 'pasjoint', 'repondu', 'reporter']
  else base = [etape.canal === 'email' ? 'email' : 'whatsapp', 'sansreponse', 'repondu', 'reporter']
  // L5S-189 — numéro à corriger : « Appeler » n'est plus offert, sa colonne porte la correction.
  if (base[0] === 'appeler' && !disponible('appeler') && disponible('corriger')) base[0] = 'corriger'
  const ligne = base.map((code) => (code && disponible(code) ? code : null))
  const remplaces = []
  // Très en retard : « Classer » et « Confier » prennent les deux colonnes du milieu.
  if (etape.overdue && etape.jours_ouvres_retard >= SEUIL_RETARD_FORT) {
    ['classer', 'confier'].forEach((code, i) => {
      if (!disponible(code)) return
      if (ligne[i + 1]) remplaces.push(ligne[i + 1])
      ligne[i + 1] = code
    })
  }
  const suite = ORDRE_MENU.filter((code) => code === null || (!ligne.includes(code) && disponible(code)))
  // Un séparateur ne reste qu'entre deux groupes non vides.
  const propre = suite.filter((code, i) => code !== null || (i > 0 && i < suite.length - 1))
  const menu = remplaces.length ? [...remplaces, ...(propre.length ? [null] : []), ...propre] : propre
  return { ligne, menu, remplaces }
}
