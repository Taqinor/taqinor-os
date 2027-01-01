// Ventes L5, lot 5 — la GÉOMÉTRIE de l'éditeur de devis (jsdom ne met rien en page) :
//   V-E-11 à 390, 1 024 et 1 440 px, 39 lignes : un seul bouton pour enregistrer, et le
//          total comme le bouton À L'ÉCRAN à toute hauteur de défilement ;
//   V-E-12 la saisie est retrouvée après une session expirée à l'enregistrement, puis une
//          page rechargée — sur ordinateur et sur téléphone ;
//   V-E-15 le champ atteint au clavier n'est jamais caché par une barre collée.
// API ENTIÈREMENT simulée (`page.route`) : aucun devis n'est lu ni écrit sur la base.
import { test, expect } from '@playwright/test'

test.use({ storageState: { cookies: [], origins: [] } })

const PRODUITS = [
  { id: 101, nom: 'Panneau Canadien Solar 715W', prix_vente: '1200', tva: '10', is_archived: false },
  { id: 102, nom: 'Onduleur réseau 5kW Monophasé', prix_vente: '9000', tva: '20', is_archived: false },
]
const DEVIS = {
  id: 42, reference: 'DEV-202610-0042', statut: 'brouillon', modifiable: true, raison_non_modifiable: '',
  revision_possible: false, is_active: true, lead: null, client: 9, client_nom: 'Karim',
  mode_installation: 'residentiel', taux_tva: '20.00', remise_globale: '0', updated_at: '2026-10-09T08:00:00Z',
  etude_params: { scenario: 'Sans batterie' },
  lignes: Array.from({ length: 39 }, (_, i) => ({
    id: i + 1, ordre: i, produit: i === 1 ? 102 : 101, designation: PRODUITS[i === 1 ? 1 : 0].nom,
    quantite: i === 1 ? '1' : '8', prix_unitaire: i === 1 ? '9000.00' : '1200.00',
    taux_tva: i === 1 ? '20.00' : '10.00', type_ligne: 'produit', optionnelle: false,
  })),
}
const TAILLES = [[390, 844], [1024, 768], [1440, 900]]

/** L'API simulée ; `session.expiree` : toute écriture est refusée en 401. */
async function simulerApi(page, session = { expiree: false }) {
  await page.addInitScript(() => localStorage.setItem('taqinor-pwa-install-dismissed', '1'))
  await page.route('**/api/django/**', (route) => {
    const url = new URL(route.request().url()).pathname
    const json = (corps, status = 200) => route.fulfill({ status, json: corps })
    if (session.expiree && route.request().method() !== 'GET') return json({ detail: 'Session expirée' }, 401)
    if (url.endsWith('/auth/me/')) {
      return json({
        id: 1, username: 'essai', role: 'admin', role_nom: 'Directeur', is_superuser: true, permissions: ['ventes_voir', 'devis_creer', 'ventes_creer', 'ventes_modifier', 'devis_modifier', 'stock_voir', 'crm_voir'],
        company: { id: 1, nom: 'TAQINOR' },
      })
    }
    if (url.endsWith('/stock/produits/')) return json({ results: PRODUITS, count: 2, next: null })
    if (url.endsWith('/ventes/devis/42/')) return json(DEVIS)
    // Le reste (cloche, thème, prise en main…) : absent. L'écran s'en passe.
    return json({ detail: 'Pas trouvé' }, 404)
  })
}

const ouvrir = async (page) => {
  await page.goto('/ventes/devis/nouveau?edit=42')
  await expect(page.locator('tr[data-line-key]')).toHaveCount(39)
}
const qte = (page, i) => page.locator('input[data-role="line-qty"]').nth(i)
const dansLEcran = (page, cible) => cible.evaluate((el) => {
  const r = el.getBoundingClientRect()
  const au = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  return r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth
    && (el === au || el.contains(au) || Boolean(au?.contains(el)))
})

for (const [width, height] of TAILLES) {
  test.describe(`éditeur de devis à ${width} px`, () => {
    test.use({ viewport: { width, height }, hasTouch: width < 768 })

    test('V-E-11 — un bouton, et le total à l’écran sur toute la hauteur des 39 lignes', async ({ page }) => {
      await simulerApi(page)
      await ouvrir(page)
      const boutons = page.locator('button[type="submit"]:is([form="gen-form"], #gen-form button)')
      await expect(boutons).toHaveCount(1)
      const total = page.getByTestId('gen-barre-total')
      // L'application défile dans `main`, pas dans la fenêtre.
      for (const part of [0, 0.25, 0.5, 0.75, 1]) {
        const position = await page.locator('main.layout-content').evaluate((el, p) => {
          el.scrollTo(0, (el.scrollHeight - el.clientHeight) * p)
          return el.scrollTop
        }, part)
        if (part) expect(position).toBeGreaterThan(500)
        await expect.poll(() => dansLEcran(page, total), { message: `total visible à ${part * 100} %` }).toBe(true)
        await expect.poll(() => dansLEcran(page, boutons), { message: `bouton visible à ${part * 100} %` }).toBe(true)
        if (width < 768) {
          // La bande repose sur la barre d'onglets : rien ne passe entre les deux.
          const ecart = await page.evaluate(() => document.querySelector('.bottom-tabbar').getBoundingClientRect().top
            - document.querySelector('.gen-barre-droite').getBoundingClientRect().bottom)
          expect(Math.abs(ecart), `bande posée sur la barre d’onglets à ${part * 100} %`).toBeLessThan(2)
        }
      }
      const entete = await page.evaluate(() => {
        const th = document.querySelector('.lines-table thead th')
        document.querySelector('main.layout-content').scrollTo(0, 0)
        return th && th.offsetParent ? th.getBoundingClientRect().bottom - document.querySelector('tr[data-line-key]').getBoundingClientRect().top : 0
      })
      expect(entete, 'l’en-tête du tableau ne barre pas la 1re ligne').toBeLessThan(2)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      const { height: h } = await boutons.boundingBox()
      expect(h).toBeGreaterThanOrEqual(width < 768 ? 48 : 32)
    })

    test('V-E-15 — Entrée de la 1re à la 39e quantité : le champ actif n’est jamais caché', async ({ page }) => {
      await simulerApi(page)
      await ouvrir(page)
      await qte(page, 0).focus()
      for (let i = 1; i < 39; i += 1) {
        await page.keyboard.press('Enter')
        await expect(qte(page, i)).toBeFocused()
        await expect.poll(() => dansLEcran(page, qte(page, i)), { message: `ligne ${i + 1} visible` }).toBe(true)
      }
      // Tab, case après case, en descendant ; puis en remontant.
      await qte(page, 5).focus()
      for (let n = 0; n < 25; n += 1) {
        await page.keyboard.press('Tab')
        await expect.poll(() => dansLEcran(page, page.locator(':focus')), { message: `Tab n° ${n + 1} visible` }).toBe(true)
      }
      for (let i = 37; i >= 30; i -= 1) {
        await qte(page, i).focus()
        await expect.poll(() => dansLEcran(page, qte(page, i)), { message: `remontée, ligne ${i + 1} visible` }).toBe(true)
      }
    })

    test('V-E-12 — session expirée à l’enregistrement, page rechargée : la saisie est remise en place', async ({ page }) => {
      const session = { expiree: false }
      await simulerApi(page, session)
      page.on('dialog', (d) => d.accept())
      await ouvrir(page)
      await qte(page, 38).fill('12.5')
      session.expiree = true
      const refus = page.waitForResponse((r) => r.status() === 401)
      await page.getByTestId('gen-barre-actions').getByRole('button', { name: /Enregistrer/ }).click()
      await refus
      session.expiree = false
      await ouvrir(page)
      await expect(page.getByTestId('draft-repris-banner')).toBeVisible()
      await expect(qte(page, 38)).toHaveValue('12.5')
    })
  })
}
