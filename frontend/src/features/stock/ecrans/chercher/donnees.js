import api from '../../../../api/axios'
import { libre, lieu, quantite, uniteDe } from '../../commun/mots'
import { toNumber } from '../../../../lib/format'
import { dateAttendue } from '../produits/regles'

/* Ce que l'écran tire des réponses du serveur. Rien n'est inventé : une donnée absente ne s'écrit pas. */

/** Toutes les pages d'un statut : `{ total, lignes }`, le total étant le `count` du serveur. */
async function lireStatut(produit, statut) {
  const lignes = []
  let total = 0
  for (let page = 1; ; page += 1) {
    const { data } = await api.get('/installations/series-entrepot/', {
      params: { produit, statut, page_size: 200, page }, suppressErrorToast: true,
    })
    lignes.push(...(data?.results ?? []))
    total = data?.count ?? lignes.length
    if (!data?.next) return { total, lignes }
  }
}

/** Les numéros encore chez nous (en stock ou réservés). */
export const lireNumeros = (produit) => Promise.all([lireStatut(produit, 'en_stock'), lireStatut(produit, 'reserve')])
  .then(([a, b]) => ({ total: a.total + b.total, lignes: [...a.lignes, ...b.lignes] }))

/** Les lignes de « Où » : dépôt (avec son rangement), ma camionnette (même vide), puis les autres lieux qui en ont.
    `null` quand le serveur ne sert pas les lieux de l'article : la carte ne s'écrit pas. */
export function mesLignes(p, lieux, aujourdhui) {
  const rangs = p.stock_par_emplacement
  if (!rangs) return null
  const equipe = aujourdhui?.droits?.gerer_le_magasin ? null : aujourdhui?.a_charger?.find((c) => c.equipe)?.equipe
  const mienne = equipe ? lieux?.find((l) => l.est_camionnette && l.equipe?.nom === equipe) : null
  const ligne = (r) => ({
    cle: r.emplacement_id, quantite: r.quantite, depot: r.is_principal,
    nom: [lieu(r.emplacement_nom), r.is_principal ? p.rangement : null].filter(Boolean).join(', '),
  })
  const depot = rangs.filter((r) => r.is_principal).map(ligne)
  const autres = rangs.filter((r) => !r.is_principal && r.emplacement_id !== mienne?.id && toNumber(r.quantite) !== 0).map(ligne)
  if (!mienne) return [...depot, ...autres]
  // Le serveur retire les lignes à zéro : ma camionnette absente de la liste est vide.
  const rang = rangs.find((r) => r.emplacement_id === mienne.id)
  return [...depot, { cle: mienne.id, nom: 'Votre camionnette', quantite: rang ? rang.quantite : 0, depot: false }, ...autres]
}

/** La commande la plus proche qui doit encore livrer, sinon `null`. */
export function prochainArrivage(p) {
  const restes = (p.bcf_sources_en_commande ?? []).filter((b) => Number(b.quantite_restante) > 0)
  if (!restes.length) return null
  const [b] = [...restes].sort((a, z) => String(dateAttendue(a) ?? '9').localeCompare(String(dateAttendue(z) ?? '9')))
  return { date: dateAttendue(b), quantite: b.quantite_restante }
}

/** Une phrase sous les trois nombres. */
export function phrase(p) {
  const { disponible, manque } = libre(p.quantite_disponible)
  const promis = toNumber(p.quantite_reservee)
  const seuil = toNumber(p.seuil_alerte)
  const unite = uniteDe(p)
  const morceaux = []
  if (disponible !== null && seuil > 0 && disponible < seuil) morceaux.push(`Sous le seuil de ${quantite(seuil, unite)}.`)
  if (manque > 0) morceaux.push(`Il en manque ${quantite(manque, unite)}.`)
  const cote = toNumber(p.quantite_mise_de_cote) ?? 0
  if (disponible !== null && cote > 0) {
    // Avec du mis de côté, on le nomme : disponible + promis + mis de côté = en stock.
    const dits = (n, mot) => `${quantite(n, unite)} ${n < 2 ? 'est' : 'sont'} ${mot}`
    morceaux.push(promis > 0
      ? `${dits(promis, 'promis')}, ${quantite(cote, unite)} mis de côté.`
      : `${dits(cote, 'mis de côté')}.`)
  } else if (disponible !== null && promis > 0) {
    const texte = quantite(promis, unite)
    if (disponible === 0) morceaux.push('Tout est promis.')
    else if (/[^\d\s.,]/.test(texte)) morceaux.push(`Le reste, ${texte}, est promis.`)
    else morceaux.push(promis === 1 ? "L'autre est promis." : `Les ${texte} autres sont promis.`)
  }
  return morceaux.join(' ')
}
