// POI-2 — un lien envoyé au client, ouvert sur l'application CONSTRUITE (`vite preview`) : il reçoit client.html,
// la page s'affiche, rien de l'application interne n'est téléchargé, et on passe d'un monde à l'autre sans impasse.
// Nouveau fichier car : seul un navigateur sur la version construite voit quel HTML et quels morceaux arrivent.
// Réponses de l'API = exemples COMMITTÉS des contrats ; aucune donnée semée lue ni écrite.
import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { ADRESSES_CLIENT } from '../src/features/lien/entree/adresses.js'

const contrat = (app, nom) => JSON.parse(readFileSync(
  new URL(`../../backend/django_core/apps/${app}/contract_samples/${nom}.json`, import.meta.url), 'utf8')).exemple
const DOSSIER = contrat('portail', 'dossier_client')
const SUIVI = contrat('installations', 'chantier_suivi_client')
const LIEN = (adresse) => adresse.replace(':token', 'JETON-ESSAI')
const ENTREE_CLIENT = /\/assets\/client-[^/]+\.js/
const ENTREE_ERP = /\/assets\/index-[^/]+\.js/

async function repondre(page) {
  await page.route('**/public/portail/dossier/JETON-ESSAI/', (r) => r.fulfill({ json: DOSSIER }))
  await page.route('**/public/installations/intervention/JETON-ESSAI/', (r) => r.fulfill({ json: SUIVI }))
}

test.describe('sans séance, comme le client', () => {
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 } })

  test('chaque adresse du client reçoit client.html, avec ou sans paramètres', async ({ request }) => {
    for (const adresse of ADRESSES_CLIENT) {
      for (const suite of ['', '/', '?fbclid=abc&langue=ar', '?token=ancien-format']) {
        const html = await (await request.get(LIEN(adresse) + suite)).text()
        expect(html, adresse + suite).toMatch(ENTREE_CLIENT)
        expect(html, adresse + suite).not.toMatch(ENTREE_ERP)
      }
    }
    for (const bureau of ['/login', '/interventions/12', '/portail/client/devis']) {
      expect(await (await request.get(bureau)).text(), bureau).toMatch(ENTREE_ERP)
    }
  })

  for (const [lien, titre] of [['/dossier/JETON-ESSAI', /Votre dossier/], ['/intervention/JETON-ESSAI', /^Votre in(tervention|stallation)/]]) {
    test(`${lien} s'affiche sans rien charger de l'application`, async ({ page }) => {
      const fichiers = []
      page.on('request', (r) => fichiers.push(new URL(r.url()).pathname))
      await repondre(page)
      await page.goto(lien)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(titre)
      expect(fichiers.filter((f) => ENTREE_ERP.test(f) || /roof-tool|recharts|pdfjs|\/sw\.js/.test(f))).toEqual([])
    })
  }

  test('ancien lien d’invitation (« ?token= ») : la page le vérifie encore', async ({ page }) => {
    const verifie = page.waitForRequest((r) => r.method() === 'POST' && (r.postData() ?? '').includes('ancien-format'))
    await page.goto('/portail/invitation/accepter?token=ancien-format')
    await verifie
  })

  test('invitation déjà servie : « Se connecter » mène à la connexion de l’application', async ({ page }) => {
    await page.route('**/portail/invitation/**/', (r) => (r.request().method() === 'POST'
      ? r.fulfill({ status: 404, json: { detail: 'Lien introuvable.' } }) : r.fallback()))
    await page.goto('/portail/invitation/accepter#token=deja-servi')
    await page.getByRole('link', { name: 'Se connecter' }).click()
    await expect(page).toHaveURL(/\/login/)
    await expect(page.locator('input[type=password]')).toBeVisible()
  })

  test('un lien abîmé le dit, sans se recharger sans fin', async ({ page }) => {
    let pages = 0
    page.on('request', (r) => { if (r.isNavigationRequest()) pages += 1 })
    await page.route('**/dossier/JETON-ESSAI/reste', async (r) => r.fulfill({ response: await r.fetch({ url: new URL('/dossier/JETON-ESSAI', r.request().url()).href }) }))
    await page.goto('/dossier/JETON-ESSAI/reste')
    await expect(page.getByRole('heading', { name: 'Ce lien est incomplet' })).toBeVisible()
    expect(pages).toBe(1)
  })

  test('le client ouvre une adresse du bureau : la connexion, pas une page blanche', async ({ page }) => {
    await page.goto('/ventes/devis')
    await expect(page).toHaveURL(/\/login/)
    await expect(page.locator('input[type=password]')).toBeVisible()
  })
})

test('au bureau, connecté : le lien du client s’ouvre, puis l’application est toujours là', async ({ page }) => {
  await repondre(page)
  await page.goto('/dossier/JETON-ESSAI')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Votre dossier/)
  await page.goto('/crm/clients')
  await expect(page).not.toHaveURL(/\/login/)
  await expect(page.getByRole('navigation').first()).toBeVisible()
})
