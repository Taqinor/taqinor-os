import { formatNumber } from '../../../lib/format'
import { devisRetenu } from '../stages'
import { indiqueRecalcul } from './useConceptionLead'

const CLE_OPTION = { sans_batterie: 'sans', avec_batterie: 'avec' }

/** L'option que le client a ACCEPTÉE sur le devis retenu, en clé de la conception (`'sans'`, `'avec'`), sinon null. */
export const optionAcceptee = (server) => {
  const devis = devisRetenu(server)
  return (devis?.statut === 'accepte' && CLE_OPTION[devis.option_acceptee]) || null
}

/** Lead signé : le devis accepté tel que la pastille le lit (`conception.devis` servi : `{id, reference, statut,
    kwc}`, plus `total_ttc` du même devis dans `devis[]`, la puissance de l'option acceptée), `{}` s'il est signé sans que la fiche le serve encore, sinon null. La
    carte « Conception » ne lit alors que cela : ni la conception recalculée depuis, ni un brouillon plus récent. */
export const devisSigne = (server) => {
  const servi = server?.conception?.devis
  const retenu = devisRetenu(server)
  if (servi?.statut !== 'accepte') return retenu?.statut === 'accepte' ? {} : null
  // Le montant signé : celui du MÊME devis dans `devis[]` (il suit l'option acceptée), jamais celui d'un autre.
  const lui = (server?.devis || []).find((d) => d.id === servi.id)
  return lui?.total_ttc != null ? { ...servi, total_ttc: lui.total_ttc } : servi
}

// L5F-202 — ce que la fiche dit de la conception 3D d'un lead, lu sur la seule
// donnée servie (`server.conception`). Pur : les puces, les faits clés et le
// bouton calepinage du rail le partagent.
export default function lireConception(server) {
  // PV22 — conception 3D DÉJÀ faite pour ce lead : `{kwc, image_url}` servis par
  // la fiche (PV78, RETRIEVE seulement — aucun appel réseau ajouté ici). NULL-SAFE :
  // sans conception le chip DISPARAÎT — jamais un « 0 kWc », jamais une vignette
  // vide (règle « fait vérifié ou rien »).
  const conception = (server.conception && typeof server.conception === 'object')
    ? server.conception : null
  const conceptionKwcBrut = conception?.kwc
  const conceptionKwc = (conceptionKwcBrut != null && conceptionKwcBrut !== '')
    ? Number(conceptionKwcBrut) : null
  const showConception = Number.isFinite(conceptionKwc) && conceptionKwc > 0
  const conceptionImage = (conception?.image_url || '').trim()
  // ACAL273 — « conçus » = kWc du calepinage OUVERT du lead (lead sans devis
  // chiffré) ; « vendus » = kWc des lignes du devis (puissance_kwc_du_devis).
  const conceptionCalepinage = (conception?.calepinage
    && typeof conception.calepinage === 'object'
    && conception.calepinage.id != null) ? conception.calepinage : null
  // R2-11 — « vendus » ne se dit que d'un devis ACCEPTÉ ; un devis en
  // brouillon / envoyé / refusé / expiré donne des kWc « devisés » ; sans devis
  // (clé `conception.devis` nulle ou absente) c'est la puissance « conçue ».
  // L5F-284 — le devis qui compte est celui que le serveur marque `retenu`. Si la conception sert un AUTRE devis
  // (le plus récent : un brouillon fait après la signature), la pastille ne parle pas de lui : elle dit la puissance conçue.
  const retenu = devisRetenu(server)
  const conceptionDevis = (conception?.devis && typeof conception.devis === 'object'
    && conception.devis.id != null && (!retenu || String(retenu.id) === String(conception.devis.id)))
    ? conception.devis : null
  // ACAL2021 (lot 25) — le kWc affiché est celui de la CONCEPTION. Un devis
  // accepté sert SA puissance (`devis.kwc`) : « vendus » seulement si elle est
  // celle de la conception (au centième affiché) ; sinon le kWc reste « conçus »
  // et la puissance vendue est dite à côté (illisible : rien n'est dit).
  const kwcVendu = conceptionDevis?.statut === 'accepte' && 'kwc' in conceptionDevis
    ? (Number.isFinite(Number(conceptionDevis.kwc)) && conceptionDevis.kwc !== null
      ? Number(conceptionDevis.kwc) : null)
    : undefined
  const kwcDevise = conceptionDevis && conceptionDevis.statut !== 'accepte'
    && conceptionDevis.kwc != null && conceptionDevis.kwc !== ''
    && Number.isFinite(Number(conceptionDevis.kwc)) ? Number(conceptionDevis.kwc) : null
  const memePuissance = kwcVendu === undefined
    || (kwcVendu !== null && Math.round(kwcVendu * 100) === Math.round(conceptionKwc * 100))
  const conceptionLibelle = !conceptionDevis
    ? 'conçus'
    : (conceptionDevis.statut === 'accepte'
      ? (memePuissance ? 'vendus'
        : (kwcVendu === null ? 'conçus'
          : `conçus · devis accepté ${formatNumber(kwcVendu, { decimals: 2 })} kWc`))
      : (kwcDevise !== null ? 'devisés' : 'conçus'))
  // Lot 51 — « devisés » dit les kWc des LIGNES du devis (`devis.kwc` servi), jamais ceux de la conception ;
  // devis illisible : la pastille retombe sur « conçus » (la puissance conçue, dite comme telle).
  const kwcAffiche = conceptionLibelle === 'devisés' ? kwcDevise : conceptionKwc
  // Y-3 — `estime` servi : aucun panneau posé, le kWc est un besoin estimé, jamais « conçus ».
  const besoinEstime = conception?.estime === true && conceptionLibelle.startsWith('conçus')
  const kwcTexte = `${formatNumber(kwcAffiche, { decimals: 2 })} kWc`

  return {
    conceptionImage, conceptionCalepinage, showConception,
    conceptionLibelle, besoinEstime, kwcTexte,
    // Recalcul après un changement (facture…) : le chiffre affiché date d'avant ; à dire à côté de la pastille.
    enRecalcul: indiqueRecalcul(conception),
  }
}
