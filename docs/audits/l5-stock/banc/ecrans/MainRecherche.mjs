// ASTK330 : la recherche dit « 0 en stock ».
import Main, { AUJOURDHUI } from './Main.mjs'

export default {
  ...Main,
  planche: 'Main',
  reponse: (chemin) => {
    if (chemin === '/stock/aujourdhui/') return AUJOURDHUI
    if (chemin === '/stock/produits/') return { count: 2, next: null, results: [
      { id: 1, nom: 'Coffret AC 63 A', sku: 'COF-AC-63', quantite_stock: 0 },
      { id: 2, nom: 'Coffret DC 1000 V', sku: 'COF-DC', quantite_stock: 4 }] }
    return undefined
  },
  prep: async (page) => { await page.getByRole('searchbox').fill('coffret'); await page.getByText('0 en stock').waitFor() },
}
