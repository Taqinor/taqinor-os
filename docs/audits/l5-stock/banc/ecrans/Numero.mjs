// Planche Numero : le numéro HW6K-2611-0410 de la table de vérité (onduleur posé à Villa Tazi).
import fs from 'node:fs'
import { jour, page, produit } from '../base.mjs'

const OND = produit('OND-HW-6K')
const PAN = produit('PAN-JK-710')
const serie = (k) => `HW6K-2611-04${String(k).padStart(2, '0')}`
const POSES = { 9: [31, 'Ferme Sebti', '2026-11-17'], 10: [32, 'Villa Tazi', '2026-11-25'], 11: [33, 'Clinique Anfa', '2026-12-03'] }
const CHANTIERS = {
  32: { id: 32, reference: 'CHT-202611-0002', nom: 'Villa Tazi', ville: 'Rabat', date_pose: '2026-11-25' },
  34: { id: 34, reference: 'CHT-202612-0007', nom: 'Villa Idrissi', ville: 'Temara', date_pose: jour(29).slice(0, 10) },
}
const appareil = (id, numero_serie, p, chantier, client_nom, date_pose) => ({
  id, numero_serie, produit: p.id, produit_nom: p.nom, installation: chantier, client_nom, date_pose, mis_au_rebut: false, statut: 'en_service',
})
export const PARC = [
  ...Object.entries(POSES).map(([k, [c, nom, date]]) => appareil(+k, serie(k), OND, c, nom, date)),
  ...Array.from({ length: 6 }, (_, i) => appareil(50 + i, `JKN-2611-01${i + 1}`, PAN, 32, 'Villa Tazi', '2026-11-25')),
]
export const REGISTRE = [9, 10, 11, 12, 13, 14, 15, 16].map((k) => ({
  id: k, produit: OND.id, produit_nom: OND.nom, numero_serie: serie(k), emplacement: 1, emplacement_nom: 'Dépôt principal', installation_nom: k === 12 ? 'Villa Idrissi' : (POSES[k]?.[1] ?? null), bin: 2, bin_code: 'allée B',
  statut: k <= 11 ? 'sorti' : k === 12 ? 'reserve' : 'en_stock', statut_display: '', installation: k === 12 ? 34 : (POSES[k]?.[0] ?? null),
  reference_reception: 'REC-2611-0004',
}))
// La frise servie : l'échantillon du serveur, rapporté aux articles et chantiers de cette planche.
const FRISE = JSON.parse(fs.readFileSync(new URL('../../../../../backend/django_core/apps/stock/contract_samples/frise_serie.json', import.meta.url))).exemple.appareil
// La réception se dit partout avec la référence que sert la frise.
const RECEPTION = FRISE.frise[0].reception.reference
// Les autres numéros du même article promis à un chantier (`attendus`, servi quand l'appareil est libre).
const ATTENDUS = [{
  chantier: { id: 34, reference: CHANTIERS[34].reference, nom: CHANTIERS[34].nom, ville: CHANTIERS[34].ville, date_prevue: CHANTIERS[34].date_pose },
  numero_serie: serie(12), date_prevue: CHANTIERS[34].date_pose,
}]
function frise(numero) {
  const base = { ...FRISE, numero_serie: numero, produit_id: OND.id }
  const chantier = { ...FRISE.chantier, id: 32 }
  const appareilServi = numero === serie(10)
    ? { ...base, chantier, frise: FRISE.frise.map((e) => ({ ...e, chantier: e.chantier && chantier })) }
    : { ...base, etat: 'libre', lieu: { id: 1, nom: 'Dépôt principal' }, chantier: null, depuis: null, jours_depuis_la_pose: null, garantie_mois: 120, attendus: ATTENDUS, frise: FRISE.frise.slice(0, 1) }
  return { numero, trouves: 1, appareils: [{ numero_serie: numero, produit_id: OND.id, nom: OND.nom, nom_court: FRISE.nom_court, sku: OND.sku }], appareil: appareilServi }
}
const contient = (v, q) => !q || v.toLowerCase().includes(q.toLowerCase())

export function reponse(chemin, q) {
  if (chemin === '/stock/series/frise/') return frise(q.get('numero'))
  if (/^\/stock\/produits\/tracabilite\//.test(chemin)) {
    return {
      lot: '', serie: q.get('serie'), produit: { id: OND.id, nom: OND.nom, sku: OND.sku },
      amont: [{ type: 'reception', reception_reference: RECEPTION, bcf_reference: 'BCF-202611-0002', fournisseur_nom: 'Atlas Solaire', date: '2026-11-12', quantite: 8, produit_id: OND.id }],
      stock: { quantite_restante: 0, emplacement_id: 1, emplacement_nom: 'Dépôt principal', casiers: [] }, aval: [],
    }
  }
  if (chemin === '/sav/equipements/') {
    return page(PARC.filter((e) => (!q.get('produit') || e.produit === +q.get('produit')) && (!q.get('installation') || e.installation === +q.get('installation')) && contient(e.numero_serie, q.get('search'))))
  }
  if (chemin === '/installations/series-entrepot/') {
    return page(REGISTRE.filter((r) => (!q.get('produit') || r.produit === +q.get('produit')) && contient(r.numero_serie, q.get('numero_serie'))))
  }
  if (chemin === '/sav/warranty-claims/') return page([])
  if (chemin === '/stock/gestes/bilan/') {
    const id = +q.get('installation')
    const ligne = (p, pose) => ({ produit_id: p.id, nom: p.nom, sku: p.sku, unite: 'u', charge: pose, pose, rendu: 0, a_rendre: 0 })
    return { installation: CHANTIERS[id], lignes: id === 32 ? [ligne(OND, 1), ligne(PAN, 8)] : [], pose_dite: true }
  }
  if (chemin === '/stock/receptions-fournisseur/') return page([{ id: 3, reference: RECEPTION, bon_commande: 2, recu_par_username: 'omar' }])
  if (chemin === `/stock/produits/${OND.id}/`) return { ...OND, garantie_mois: 120 }
  return undefined
}

export default { url: '/stock/numero?n=HW6K-2611-0410', qui: 'reda', reponse }
