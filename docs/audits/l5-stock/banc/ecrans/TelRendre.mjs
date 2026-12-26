// « Rendre du matériel », Usine Atlas Plast (table de vérité) : 6 rails et 40 m de câble reviennent.
import { produit } from '../base.mjs'

const installation = { id: 37, reference: 'CHT-202612-0004', nom: 'Usine Atlas Plast', ville: 'Casablanca', date_pose: '2026-12-26' }
const hamza = { id: 2, nom: 'Camionnette Hamza', est_camionnette: true }
const BILAN = [['PAN-JK-710', 20, 20], ['STR-R42', 40, 34], ['CAB-6N', 120, 80]]

export default {
  url: '/stock/rendre?chantier=37',
  qui: 'omar',
  reponse(p) {
    if (p === '/stock/aujourdhui/') return { genere_le: '2026-12-28T08:40:00+01:00', droits: { charger: true, gerer_le_magasin: true }, a_charger: [], a_rendre: [], sections_en_erreur: [] }
    if (p === '/stock/lieux/') return { lieux: [{ ...hamza, est_principal: false, equipe: { id: 5, nom: 'Hamza' } }] }
    if (p === '/stock/gestes/bilan/') {
      return { installation, pose_dite: true, lignes: BILAN.map(([sku, charge, pose]) => ({ produit_id: produit(sku).id, nom: produit(sku).nom, sku, unite: produit(sku).unite_stock, charge, pose, rendu: 0, a_rendre: charge - pose, emplacement: hamza })) }
    }
    return undefined
  },
  async prep(pg) {
    for (const b of await pg.getByRole('button', { name: 'Bon', exact: true }).all()) await b.click()
    await pg.mouse.click(5, 300)
  },
}
