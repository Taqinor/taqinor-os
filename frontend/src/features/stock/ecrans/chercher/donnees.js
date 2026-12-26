import api from '../../../../api/axios'
import { lieu, quantite } from '../../commun/mots'

/* Ce que l'écran tire des réponses du serveur. Rien n'est inventé : une donnée absente ne s'écrit pas. */

/** Les numéros encore chez nous (route de l'entrepôt, lecture ouverte à tout rôle du module). */
export const lireNumeros = (produit) => api
  .get('/installations/series-entrepot/', { params: { produit }, suppressErrorToast: true })
  .then((r) => (r.data?.results ?? r.data ?? []).filter((s) => s.statut === 'en_stock' || s.statut === 'reserve'))

/** Les lignes de « Où » : dépôt, ma camionnette (même vide), puis les autres lieux qui en ont. */
export function mesLignes(p, lieux, aujourdhui) {
  const rangs = p.stock_par_emplacement ?? []
  const equipe = aujourdhui?.droits?.gerer_le_magasin ? null : aujourdhui?.a_charger?.find((c) => c.equipe)?.equipe
  const mienne = equipe ? lieux?.find((l) => l.est_camionnette && l.equipe?.nom === equipe) : null
  const ligne = (r) => ({ cle: r.emplacement_id, nom: lieu(r.emplacement_nom), quantite: r.quantite, depot: r.is_principal })
  const depot = rangs.filter((r) => r.is_principal).map(ligne)
  const autres = rangs.filter((r) => !r.is_principal && r.emplacement_id !== mienne?.id && Number(r.quantite) !== 0).map(ligne)
  if (!mienne) return [...depot, ...autres]
  const rang = rangs.find((r) => r.emplacement_id === mienne.id)
  return [...depot, { cle: mienne.id, nom: 'Votre camionnette', quantite: rang?.quantite ?? 0, depot: false }, ...autres]
}

/** La commande la plus proche qui doit encore livrer, sinon `null`. */
export function prochainArrivage(p) {
  const restes = (p.bcf_sources_en_commande ?? []).filter((b) => Number(b.quantite_restante) > 0)
  if (!restes.length) return null
  const [b] = [...restes].sort((a, z) => String(a.date_livraison_prevue ?? '9').localeCompare(String(z.date_livraison_prevue ?? '9')))
  return { date: b.date_livraison_prevue, quantite: b.quantite_restante }
}

/** Une phrase sous les trois nombres. */
export function phrase(p) {
  const dispo = Number(p.quantite_disponible)
  const promis = Number(p.quantite_reservee)
  const seuil = Number(p.seuil_alerte)
  const morceaux = []
  if (seuil > 0 && dispo < seuil) morceaux.push(`Sous le seuil de ${quantite(seuil, p.unite)}.`)
  if (dispo <= 0 && promis > 0) morceaux.push('Tout est promis.')
  else if (promis > 0) morceaux.push(`Les ${quantite(promis, p.unite)} autres sont promis.`)
  return morceaux.join(' ')
}
