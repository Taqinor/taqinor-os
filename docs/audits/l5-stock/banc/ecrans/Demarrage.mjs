// Démarrage guidé, premier jour (lundi 2 novembre, 15:12) : un tableur de 64 lignes, 61 prêtes, 3 à corriger.
const ENTETES = ['nom', 'référence', 'marque', 'quantité', 'prix_achat', 'rayon']
const TETE = [['Panneau Jinko Tiger Neo 710 Wc', 'PAN-JK-710', 'Jinko', '160'], ['Variateur VEICHI 5,5 kW', 'VAR-VE-55', 'VEICHI', '2'],
  ['Onduleur hybride Deye 12 kW', 'OND-DY-12K', 'Deye', '4'], ['Batterie Dyness 5,12 kWh', 'BAT-DN-5K', 'Dyness', '10'], ['Rail aluminium 4,20 m', 'STR-R42', '', '240']]
const BLOQUEES = { 18: ['Câble solaire 6 mm² noir', 'CAB-6N', '', '900 m'], 41: ['Rail aluminium 3,30 m', 'STR-R42', '', '80'], 52: ['', 'FIX-VIS-8', '', '500'] }
const LIGNES = Array.from({ length: 64 }, (_, i) => BLOQUEES[i + 1] || TETE[i] || [`Accessoire de pose ${i + 1}`, `ACC-${i + 1}`, '', '12'])
const CSV = [ENTETES, ...LIGNES.map((l) => [...l, '100', 'B'])].map((l) => l.join(';')).join('\n')
const MAPPING = { nom: 'nom', 'référence': 'sku', marque: 'marque', 'quantité': 'quantite_stock', prix_achat: 'prix_achat' }

export default {
  url: '/stock/demarrage',
  maintenant: '2026-11-02T15:12:00+00:00',
  reponse(p) {
    if (p === '/imports/dry-run/') return { target: 'products', colonnes: ENTETES, mapping: MAPPING, non_mappees: ['rayon'], total_lignes: 64, conflits: [], conflits_tronques: false, resume: { creation: 62, mise_a_jour: 0, ignoree: 1 } }
    if (p === '/stock/demarrage/') return { termine: false, importer: true, avancer: true, comptage: [], imports: [],
      etapes: ['articles', 'lieux', 'comptage', 'seuils'].map((cle, i) => ({ cle, numero: i + 1, titre: cle, etat: i ? 'a_faire' : 'en_cours' })) }
    if (p === '/stock/demarrage/import/') return { fichier: 'stock-depot.csv', lus: 64, import: null, lignes_a_corriger: [] }
    if (p === '/stock/aujourdhui/') return { comptage_initial: { comptes: 0, total: 64, fini: false }, sections_en_erreur: [] }
    if (p === '/stock/lieux/') return { lieux: [{ id: 1, nom: 'Dépôt principal' }] }
    if (p === '/stock/produits/compteurs/') return { total: 0, seuil_a_definir: 0 }
    return undefined
  },
  async prep(pg) {
    await pg.getByTestId('dm-fichier').setInputFiles({ name: 'stock-depot.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV, 'utf-8') })
    await pg.getByTestId('dm-ligne-52').waitFor()
    await pg.waitForTimeout(300)
  },
}
