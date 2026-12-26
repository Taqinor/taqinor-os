import stockApi from '../../../../api/stockApi'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { adresses } from '../../commun/api'
import { enMots, lignesDuBrouillon, recusSelon, signature, signatureAutres } from './modele'

/* Stock L5 — réception : les échanges à plusieurs temps avec le serveur, sans écran. */
/* La fiche relue : elle seule sert les abîmés et leurs photos. */
const fiche = (servie) => stockApi.getReceptionFournisseur(servie.id).then((r) => ({ ...servie, ...r.data })).catch(() => servie)

/** Les lignes comme une modification les accepte : mêmes nombres et numéros, `abimes` sur chaque ligne. */
const aModifier = (corpsLignes, anciennes) => corpsLignes.map((x) => {
  const note = anciennes.find((a) => a.ligne_commande === x.ligne_commande)?.abimes?.note ?? ''
  return { ligne_commande: x.ligne_commande, quantite: x.quantite, numeros_serie: x.numeros_serie ?? [], abimes: x.abimes ? { ...x.abimes, note } : null }
})

/* Un brouillon se corrige sur place, en une écriture qui remplace tout son contenu : même id, photos gardées.
   `modifiee_le_lu` : le serveur refuse (409) si un collègue l'a modifié depuis cette lecture. */
export async function garder({ bc, brouillon, corpsLignes, autres, bl, ecrire, setBrouillon }) {
  if (!brouillon) {
    const r = await ecrire({
      url: adresses.receptions,
      corps: { bon_commande: bc.id, date_reception: todayLocalIso(), ...(bl ? { numero_bon: bl } : {}), lignes: corpsLignes, ...(autres.length ? { autres } : {}) },
    })
    if (r.etat === 'garde') return { garde: true }
    setBrouillon(await fiche(r.donnees))
    return {}
  }
  const anciennes = lignesDuBrouillon(brouillon)
  if (signature(anciennes) === signature(corpsLignes) && (brouillon.numero_bon || '') === bl
    && signatureAutres(brouillon.autres) === signatureAutres(autres)) return {}
  const r = await ecrire({
    methode: 'patch', url: `${adresses.receptions}${brouillon.id}/`,
    corps: {
      lignes: aModifier(corpsLignes, anciennes), note: brouillon.note ?? '', numero_bon: bl, autres,
      ...(brouillon.modifiee_le ? { modifiee_le_lu: brouillon.modifiee_le } : {}),
    },
  })
  if (r.etat === 'garde') return { garde: true }
  setBrouillon(await fiche({ ...brouillon, numero_bon: bl, autres, ...r.donnees, id: brouillon.id }))
  return {}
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
