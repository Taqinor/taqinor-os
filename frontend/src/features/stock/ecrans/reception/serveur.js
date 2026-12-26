import stockApi from '../../../../api/stockApi'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { adresses } from '../../commun/api'
import { enMots, lignesDuBrouillon, lignesFixes, recusSelon, signature } from './modele'

/* Stock L5 — réception : les échanges à plusieurs temps avec le serveur, sans écran. */
const SANS_RESEAU = 'Sans réseau : ce brouillon ne se corrige pas. Validez : la réception partira au retour du réseau.'

/* La fiche relue : elle seule sert les abîmés et leurs photos. */
const fiche = (servie) => stockApi.getReceptionFournisseur(servie.id).then((r) => ({ ...servie, ...r.data })).catch(() => servie)

/** Les lignes comme une modification les accepte : mêmes nombres et numéros, `abimes` sur chaque ligne. */
const aModifier = (corpsLignes, anciennes) => corpsLignes.map((x) => {
  const note = anciennes.find((a) => a.ligne_commande === x.ligne_commande)?.abimes?.note ?? ''
  return { ligne_commande: x.ligne_commande, quantite: x.quantite, numeros_serie: x.numeros_serie ?? [], abimes: x.abimes ? { ...x.abimes, note } : null }
})

/* Seuls les abîmés et le numéro du bon se modifient. Pour le reste, l'ancien brouillon est annulé PUIS le nouveau créé
   (le serveur retire des brouillons le reste dû) ; un refus remet l'ancien : il en reste un, jamais zéro. */
export async function garder({ bc, brouillon, corpsLignes, bl, horsLigne, ecrire, setBrouillon }) {
  const creer = (corps) => ecrire({ url: adresses.receptions, corps: { bon_commande: bc.id, date_reception: todayLocalIso(), ...corps } })
  const nouveau = { ...(bl ? { numero_bon: bl } : {}), lignes: corpsLignes }
  if (!brouillon) {
    const r = await creer(nouveau)
    if (r.etat === 'garde') return { garde: true }
    setBrouillon(await fiche(r.donnees))
    return {}
  }
  const adresse = `${adresses.receptions}${brouillon.id}/`
  const anciennes = lignesDuBrouillon(brouillon)
  if (lignesFixes(anciennes) === lignesFixes(corpsLignes)) {
    const abimes = signature(anciennes) !== signature(corpsLignes)
    if (!abimes && (brouillon.numero_bon || '') === bl) return {}
    const r = await ecrire({
      methode: 'patch', url: adresse, corps: { numero_bon: bl, ...(abimes ? { lignes: aModifier(corpsLignes, anciennes) } : {}) },
    })
    if (r.etat === 'garde') return { garde: true }
    setBrouillon(await fiche({ ...brouillon, numero_bon: bl }))
    return {}
  }
  if (horsLigne) return { erreur: SANS_RESEAU }
  await ecrire({ url: `${adresse}annuler/`, corps: { statut_vu: 'brouillon' } })
  let r
  try {
    r = await creer(nouveau)
  } catch (refus) {
    const rendu = await creer({ numero_bon: brouillon.numero_bon || '', lignes: aModifier(anciennes, anciennes).map(({ abimes, ...x }) => (abimes ? { ...x, abimes } : x)) })
      .catch(() => null)
    setBrouillon(rendu?.etat === 'envoye' ? await fiche(rendu.donnees) : null)
    throw refus
  }
  if (r.etat === 'garde') return { garde: true }
  setBrouillon(await fiche(r.donnees))
  const photos = [...(brouillon.photos_bon ?? []), ...(brouillon.abimes ?? []).flatMap((a) => a.photos ?? [])]
  return photos.length ? { avis: `Les photos restent avec l'ancien brouillon ${brouillon.reference}, annulé.` } : {}
}

/* Une réception gardée vient de partir : on la retrouve (confirmée, inconnue avant, mêmes lignes) pour dire ce qui est
   entré. Introuvable : rien n'est annoncé. */
export async function bilanEnvoi(commande, { corps, lignes, connues }) {
  const envoyees = corps?.receptions ?? []
  const memes = (servies) => JSON.stringify((servies ?? []).map((x) => [x.ligne_commande, x.quantite]).sort((a, b) => a[0] - b[0]))
    === JSON.stringify(envoyees.map((x) => [x.ligne, x.quantite]).sort((a, b) => a[0] - b[0]))
  const { data } = await stockApi.getReceptionsFournisseur({ bon_commande: commande })
  const trouvee = (data?.results ?? data ?? []).find((r) => r.statut === 'confirme' && !connues.includes(r.id) && memes(r.lignes))
  if (!trouvee) return null
  const trop = (await stockApi.getReceptionFournisseur(trouvee.id)).data.trop_recu ?? []
  const comptes = envoyees.map((e) => [lignes.find((l) => l.id === e.ligne), e.quantite]).filter(([l]) => l)
  return { recus: enMots(recusSelon(comptes, trop)), trop }
}
