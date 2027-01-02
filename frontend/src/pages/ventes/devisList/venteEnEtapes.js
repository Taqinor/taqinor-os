// Lot 8 (V-B-10) — la vie d'une vente en une ligne : Devis, Accord, Facture, Payé. La position vient de la piste du
// document (`pisteDocument`, celle de la fiche et du lead), l'argent de l'état de vente SERVI (`d.vente`), les dates
// du devis. Une date ou un montant absent est omis.
import { toNumber } from '../../../lib/format.js'
import { dateCourte, montantListe } from './ouEnEst.js'
import { pisteDocument } from './StatutDevis.jsx'

const positif = (valeur) => (toNumber(valeur) ?? 0) > 0
const leJour = (mot, valeur) => (valeur ? `${mot} le ${dateCourte(valeur)}` : mot)

// Refusé, expiré ou accepté sans date d'envoi : rien ne dit qu'il est parti d'ici.
const envoi = (d) => (d.date_envoi || d.statut === 'envoye' ? leJour('envoyé', d.date_envoi) : '')

function accord(d, accepte) {
  if (accepte) {
    const parEquipe = d.signature_info?.signee_par_client === false
    if (parEquipe) return ['fait', 'accord saisi par l’équipe']
    return ['fait', d.est_signe ? leJour('signé', d.signature_info?.signed_at ?? d.date_acceptation) : leJour('accepté', d.date_acceptation)]
  }
  if (d.statut === 'refuse') return ['refuse', leJour('refusé', d.date_refus)]
  if (d.is_expired || d.statut === 'expire') return ['refuse', leJour('expiré', d.date_expiration)]
  return ['attente', d.statut === 'envoye' ? 'attendu' : 'pas encore']
}

function facture(d, accepte) {
  const v = d.vente
  if (!accepte) return ['attente', 'pas encore']
  if (positif(v?.emis_ttc)) {
    return positif(v.reste_a_facturer_ttc)
      ? ['encours', `${montantListe(v.emis_ttc)} sur ${montantListe(v.prix_convenu_ttc)}`] : ['fait', 'tout facturé']
  }
  if (positif(v?.brouillons_ttc)) return ['attente', 'en brouillon']
  return v ? ['attente', 'à faire'] : ['attente', '']
}

function paye(d, accepte) {
  const v = d.vente
  if (!accepte || !v) return ['attente', accepte ? '' : 'pas encore']
  if (!positif(v.paye_ttc)) return ['attente', 'pas encore']
  return positif(v.reste_a_payer_ttc) ? ['encours', `reste ${montantListe(v.reste_a_payer_ttc)}`] : ['fait', 'soldé']
}

// → quatre { cle, libelle, etat: 'fait' | 'encours' | 'attente' | 'refuse', detail }
export function venteEnEtapes(d) {
  const { courante } = pisteDocument(d)
  const accepte = !['brouillon', 'envoye'].includes(courante)
  const etapes = [
    ['devis', 'Devis', courante === 'brouillon' ? ['attente', 'pas encore envoyé'] : ['fait', envoi(d)]],
    ['accord', 'Accord', accord(d, accepte)],
    ['facture', 'Facture', facture(d, accepte)],
    ['paye', 'Payé', paye(d, accepte)],
  ]
  return etapes.map(([cle, libelle, [etat, detail]]) => ({ cle, libelle, etat, detail }))
}
