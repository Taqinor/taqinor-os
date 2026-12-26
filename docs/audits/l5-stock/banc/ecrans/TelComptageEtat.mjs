// ASTK334 — les états du comptage au téléphone : `ETAT=<nom> node capturer.mjs TelComptageEtat`.
import base from './TelComptage.mjs'
import { feuille, jour } from './Inventaire.mjs'

const ETAT = process.env.ETAT || 'neuf'
const toutes = feuille({}, { 56: '08:22' }).lignes
const neuve = (l) => ({ ...l, compte: false, quantite_comptee: null, quantite_theorique: null, ecart: null, compte_par: '', compte_le: null })
const juste = (n) => toutes.map((l) => (l.id === 56 ? { ...l, quantite_comptee: n, ecart: n - 9 } : l))
const LIGNES = {
  neuf: toutes, vide: [], juste: juste(9), deplus: juste(10),
  fin: toutes.map((l) => (l.compte ? l : { ...l, compte: true, quantite_comptee: 3, quantite_theorique: 3, ecart: 0, compte_par: 'Omar', compte_le: jour(28, '08:35') })),
}
const LU = { precedent: 61, sans: 61, inconnu: null, horsreseau: null }
let lignes = LIGNES[ETAT] ?? toutes.map((l) => (l.id === 56 ? neuve(l) : l))

export default {
  ...base,
  url: ETAT === 'neuf' ? '/stock/inventaire?comptage=6&ligne=60' : ETAT === 'fin' || ETAT === 'vide' ? '/stock/inventaire?comptage=6' : '/stock/inventaire?comptage=6&ligne=56',
  planche: 'aucune',
  reponse(p, q, methode, corps) {
    if (p === '/installations/sessions-comptage/6/') return { ...feuille(), lignes }
    if (p === '/installations/comptage-lignes/56/') {
      const c = corps()
      lignes = lignes.map((l) => (l.id === 56 ? { ...l, ...c, quantite_theorique: 9, ecart: c.quantite_comptee - 9, compte_le: jour(28, '08:39') } : l))
      return lignes.find((l) => l.id === 56)
    }
    if (p === '/stock/scanner/resoudre/' || p.includes('resolve') || p.includes('resoudre')) return { type: 'produit', id: lignes.find((l) => l.id === LU[ETAT])?.produit ?? 0 }
    return base.reponse(p, q)
  },
  async prep(page) {
    const panne = (status) => page.route((u) => /resolve|resoudre/.test(u.pathname), (r) => (status ? r.fulfill({ status, contentType: 'application/json', body: '{"detail":"Code inconnu dans cette société."}' }) : r.abort()))
    if (ETAT === 'erreur') {
      await page.route('**/sessions-comptage/6/', (r) => r.fulfill({ status: 500, body: '{}' }))
      await page.reload(); await page.getByRole('button', { name: /Réessayer/ }).waitFor({ timeout: 40000 })
    }
    if (ETAT in LU) {
      // Pas de caméra au banc : un détecteur et un flux factices lisent « CODE-1 » comme le ferait le téléphone.
      await page.addInitScript(() => {
        window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code', 'code_128', 'ean_13'] } async detect() { return [{ rawValue: 'CODE-1', format: 'qr_code' }] } }
        const flux = () => { const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').fillRect(0, 0, 64, 64); return c.captureStream(5) }
        Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => flux(), enumerateDevices: async () => [] } })
      })
      await page.reload()
      await page.getByRole('button', { name: 'Scanner' }).waitFor({ timeout: 40000 })
      if (ETAT === 'inconnu') await panne(404)
      if (ETAT === 'horsreseau') await panne(0)
      if (ETAT === 'precedent') await page.getByRole('textbox', { name: 'Quantité comptée' }).fill('8')
      await page.getByRole('button', { name: 'Scanner' }).click()
      await page.getByRole('dialog', { name: 'Scanner un article' }).waitFor({ state: 'detached', timeout: 20000 })
    }
    await page.evaluate(() => document.activeElement?.blur())
    await page.waitForTimeout(700)
  },
}
