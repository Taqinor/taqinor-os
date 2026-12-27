import { documentContrat } from './contractSamples.js'

// État « vente neuve » dérivé de l'aperçu du contrat : l'acompte est encore à faire.
export function apercuNeuf() {
  const a = structuredClone(documentContrat('ventes', 'devis_facturer').apercu_get.reponse_200)
  a.plan[0] = { ...a.plan[0], statut: 'a_faire' }
  a.plan[1] = { ...a.plan[1], statut: 'a_faire' }
  a.prochaine = { cle: 'acompte', libelle: 'Acompte', montant_ttc: a.plan[0].montant_ttc, nature: 'acompte' }
  a.brouillon_a_emettre = null
  a.vente = {
    prix_convenu_ttc: '49000.00', emis_ttc: '0.00', brouillons_ttc: '0.00', paye_ttc: '0.00',
    reste_a_facturer_ttc: '49000.00', reste_a_payer_ttc: '49000.00',
  }
  return a
}
