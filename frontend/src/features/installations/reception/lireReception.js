import installationsApi from '../../../api/installationsApi'
import documentsApi from '../../../api/documentsApi'
import { detailErreur } from '../../../pages/installations/contrats/outils'

const lire = (r) => (r.status === 'fulfilled' ? r.value?.data ?? null : null)

/* Ce que l'écran « Réception avec le client » lit. Le chantier d'abord (rejeu lot 2 V6) : s'il n'est pas lisible
   pour ce profil, les lectures qui en dépendent ne partent pas (elles répondaient 403 et empilaient le même toast).
   « Introuvable » ne se dit que sur la réponse du serveur ; délai dépassé, réseau coupé ou panne : `sansReponse`. */
export default async function lireReception(id, peutLireVentes) {
  let chantier
  try { chantier = await installationsApi.getInstallation(id) } catch (err) {
    return { inst: null, sansReponse: !err?.response || err.response.status >= 500 }
  }
  const [reserves, pack, dossier, argent, reception] = await Promise.allSettled([
    installationsApi.getReservesChantier(id),
    installationsApi.getPackRemise(id), documentsApi.dossierContrats(id),
    // Rejeu direct 5 — sans le droit de lire les ventes, l'argent n'est pas demandé (pas de 403 en console).
    peutLireVentes ? installationsApi.getChantierArgent(id) : Promise.resolve({ data: null }),
    // Temps B — date de pose, équipe, signature, photo et mémo des réserves (contrat chantier_reception).
    installationsApi.getChantierReception(id),
  ])
  const inst = chantier?.data ?? null
  const recette = inst ? await (inst.type_installation === 'agricole'
    ? installationsApi.getRecettePompage(id) : installationsApi.getRecette(id)).then((x) => x.data, () => null) : null
  return { inst, recette, reserves: Array.isArray(lire(reserves)) ? lire(reserves) : [], pack: lire(pack),
    dossier: lire(dossier), argent: lire(argent), reception: lire(reception),
    // Rejeu G2 — les DEUX lectures des réserves refusées : l'écran ne sait rien, il n'affirme rien.
    reservesRefusees: reserves.status === 'rejected' && reception.status === 'rejected',
    erreurDossier: dossier.status === 'rejected' ? await detailErreur(dossier.reason) : null }
}
