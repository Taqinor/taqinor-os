// Planche « Reception » : CF-0031 Atlas Solaire, comptée par Omar ; le brouillon gardé par le serveur est repris.
import { readFileSync } from 'node:fs'
import { page, produit } from '../base.mjs'

// Les clés qu'un brouillon servi porte, lues dans le contrat du serveur : le banc s'arrête s'il en oublie une.
const CONTRAT = JSON.parse(readFileSync(new URL('../../../../../backend/django_core/apps/stock/contract_samples/reception_abimes.json', import.meta.url), 'utf8'))
const selonContrat = (servi) => {
  const oubliees = Object.keys(CONTRAT.reception.cles_neuves).filter((cle) => !(cle in servi))
  if (oubliees.length) throw new Error(`Banc hors contrat : ${oubliees.join(', ')}`)
  return servi
}

const ligne = (id, sku, quantite) => {
  const p = produit(sku)
  return { id, produit: p.id, produit_nom: p.nom, produit_sku: sku, designation: p.nom, sans_stock: false, quantite, quantite_recue: 0, quantite_restante: quantite }
}
const bc = (id, reference, fournisseur, nom, prevue, lignes) => ({
  id, reference, fournisseur, fournisseur_nom: nom, statut: 'envoye', date_commande: '2026-12-21', date_livraison_prevue: prevue,
  date_confirmee_fournisseur: null, emplacement_destination: null, lignes,
})
export const COMMANDES = [
  bc(31, 'CF-0031', 1, 'Atlas Solaire', '2026-12-28', [ligne(311, 'PAN-JK-710', 72), ligne(312, 'OND-DY-12K', 2)]),
  bc(28, 'CF-0028', 4, 'Pompes du Sud', '2026-12-24', [ligne(281, 'PMP-OSP-75', 1)]),
  bc(33, 'CF-0033', 3, 'Métal Toiture', '2026-12-30', [ligne(331, 'FIX-TUI', 200)]),
]
// Une image en ligne à la place du fichier servi : le banc ne répond qu'en JSON.
const vue = (id, teinte) => ({ id, url: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="${teinte}"/><path d="M6 36l12-14 9 10 6-6 9 10z" fill="#cbd3e1"/></svg>`)}` })
export const brouillon = (attente) => selonContrat({
  id: 90, reference: 'REC-202612-0009', bon_commande: 31, statut: 'brouillon', date_reception: '2026-12-28', numero_bon: '', note: '', autres: [],
  created_by_username: 'omar', date_creation: '2026-12-28T08:52:00Z', modifiee_le: '2026-12-28T08:54:00Z', // heure affichée par le navigateur du banc (Casablanca = GMT)
  lignes: [{ id: 901, ligne_commande: 311, quantite: 70, numeros_serie: [] }, { id: 902, ligne_commande: 312, quantite: 1, numeros_serie: ['DY12K-2612-0087'] }],
  abimes: [{ id: 5, ligne_reception: 901, quantite: 2, suite: 'garde', attente, numeros_serie: ['JK710-2612-0031'], note: '', photos: [vue(1, '#2b3a67'), vue(2, '#5a6b8c')] }],
  photos_bon: [],
})
export const reponse = (attente) => (chemin) => {
  if (chemin === '/stock/bons-commande-fournisseur/') return page(COMMANDES)
  const m = chemin.match(/^\/stock\/bons-commande-fournisseur\/(\d+)\/$/)
  if (m) return COMMANDES.find((c) => c.id === Number(m[1]))
  if (chemin === '/stock/receptions-fournisseur/') return page([brouillon(attente)])
  if (chemin === '/stock/receptions-fournisseur/90/') return brouillon(attente)
  return undefined
}

export default { url: '/stock/recevoir?commande=31', qui: 'omar', maintenant: '2026-12-28T08:54:00Z', reponse: reponse('remplacement') }
