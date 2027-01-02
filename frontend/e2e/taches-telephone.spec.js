// « Tâches » au téléphone (390 px), la journée d'un technicien puis celle d'un commercial, le réseau coupé au milieu :
// ce qui est fait hors ligne se voit tout de suite, part UNE fois au retour, rien n'est perdu ni envoyé deux fois ;
// ce que l'ordinateur a changé entre-temps est demandé, jamais écrasé. Règles : docs/taches/reference/regles.md §4.11.
import { devices, expect, test } from '@playwright/test'
import { creerTaches, jourServeur, lireTache, ligne, ouvrirEcran, reinitialiser, chercherTaches, toast, titreUnique } from './taches-aides.js'
import { balayer } from './taches-acceptation.js'

test.use({ ...devices['iPhone 13'], defaultBrowserType: undefined, viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Africa/Casablanca' })

const ONGLETS = [['a-trier', 'a-trier'], ['projets', 'projets'], ['agenda', 'agenda'], ['aujourdhui', 'aujourdhui']]
const onglet = (page, nom) => page.locator(`nav a[href$="/taches/${nom}"]`).last()
const horsLigne = (page) => page.locator('.entete-date[role="status"]').filter({ hasText: /Hors ligne · dernière synchro à \d{2}:\d{2}/ })
const caseDe = (page, titre) => page.getByRole('checkbox', { name: `Marquer « ${titre} » comme faite` })

/** Les écritures parties vers Tâches, dans l'ordre (`vu/` et les aperçus mis à part : ils ne changent aucune tâche). */
function suivreEcritures(page) {
  const parties = []
  page.on('request', (r) => {
    const chemin = new URL(r.url()).pathname
    if (r.method() === 'GET' || !chemin.startsWith('/api/django/taches/') || chemin.endsWith('/vu/')) return
    const corps = r.postData() ?? ''
    if (chemin.endsWith('/saisie-rapide/') && !corps.includes('"apercu":false')) return
    parties.push({ geste: chemin.replace('/api/django/taches/', ''), corps, cle: r.headers()['idempotency-key'] ?? null })
  })
  return parties
}

/** Ouvre la journée, puis chaque onglet une fois : leur code est chargé quand le réseau tombe (comme après un matin d'usage). */
async function ouvrirLeMatin(page, tache) {
  await ouvrirEcran(page, '/taches/aujourdhui', 'aujourdhui')
  for (const [nom, ecran] of ONGLETS) {
    await onglet(page, nom).click()
    await expect(page.locator(`.tch[data-ecran="${ecran}"]`)).toBeVisible()
  }
  await expect(ligne(page, tache.id)).toBeVisible()
}

async function ajouter(page, phrase) {
  await page.getByRole('button', { name: 'Ajouter une tâche' }).last().click()
  await page.getByRole('dialog').getByRole('textbox').first().fill(phrase)
  await page.keyboard.press('Enter')
}

test.beforeEach(async ({ page }) => { await reinitialiser(page) })
test.afterEach(async ({ context }) => { await context.setOffline(false) })

test('le technicien : coche, ajoute et reporte sans réseau ; tout part une fois au retour', async ({ page, context }) => {
  const jour = await jourServeur(page)
  const noms = ['Charger le fourgon', 'Serrer les pinces', 'Rendre la visseuse'].map(titreUnique)
  const [fourgon, , visseuse] = await creerTaches(page, noms, { jour_prevu: jour })
  const parties = suivreEcritures(page)
  await ouvrirLeMatin(page, fourgon)

  await context.setOffline(true)
  await expect(horsLigne(page)).toBeVisible()
  await caseDe(page, fourgon.titre).click()
  await expect(caseDe(page, fourgon.titre)).toBeChecked()
  await expect(toast(page)).toContainText('Partira dès le retour du réseau')
  const cable = titreUnique('Racheter du câble')
  await ajouter(page, `${cable} demain à 9h`)
  await expect(page.getByRole('region', { name: 'En attente d’envoi' })).toContainText(cable)
  await page.keyboard.press('Escape')
  await balayer(page, ligne(page, visseuse.id), -1)
  await expect(page.getByText("En attente d'envoi (3)")).toBeVisible()
  expect(parties, 'rien ne part sans réseau').toEqual([])

  // les autres écrans restent calmes : « Hors ligne » le dit une fois, jamais une phrase rouge
  for (const [nom] of ONGLETS) {
    await onglet(page, nom).click()
    await expect(horsLigne(page)).toBeVisible()
    await expect(page.getByText(/Connexion perdue/)).toHaveCount(0)
  }

  await context.setOffline(false)
  await expect(page.getByText(/^En attente d'envoi/)).toHaveCount(0)
  await expect(toast(page)).toHaveCount(0)
  expect(parties.map((p) => p.geste)).toEqual([`taches/${fourgon.id}/terminer/`, 'saisie-rapide/', `taches/${visseuse.id}/planifier/`])
  expect((await lireTache(page, fourgon.id)).statut).toBe('fait')
  expect((await lireTache(page, visseuse.id)).jour_prevu > jour).toBe(true)
  const creees = await chercherTaches(page, cable)
  expect(creees).toHaveLength(1)
  expect(creees[0].heure_debut).toBe('09:00')
  await expect(ligne(page, visseuse.id)).toHaveCount(0)
})

test('le technicien : la réponse se perd en route ; le geste repart avec la même clé, rien en double', async ({ page, context }) => {
  const jour = await jourServeur(page)
  const [rails] = await creerTaches(page, [titreUnique('Poser les rails')], { jour_prevu: jour })
  const parties = suivreEcritures(page)
  await ouvrirLeMatin(page, rails)
  // le serveur a bien écrit, mais la réponse n'arrive jamais
  const perdre = async (motif) => {
    let perdue = false
    await page.route(motif, async (route) => {
      const apercu = route.request().url().endsWith('/saisie-rapide/') && !(route.request().postData() ?? '').includes('"apercu":false')
      if (perdue || apercu) { await route.continue(); return }
      perdue = true
      await route.fetch()
      await route.abort('connectionreset')
    })
  }
  await perdre('**/terminer/')
  await caseDe(page, rails.titre).click()
  await expect(page.getByText("En attente d'envoi (1)")).toBeVisible()
  await expect(caseDe(page, rails.titre)).toBeChecked()
  await context.setOffline(true)
  await context.setOffline(false)
  await expect(page.getByText(/^En attente d'envoi/)).toHaveCount(0)
  expect((await lireTache(page, rails.id)).statut).toBe('fait')

  const mc4 = titreUnique('Commander des connecteurs')
  await perdre('**/saisie-rapide/')
  await ajouter(page, mc4)
  await expect(page.getByText("En attente d'envoi (1)")).toBeVisible()
  await context.setOffline(true)
  await context.setOffline(false)
  await expect(page.getByText(/^En attente d'envoi/)).toHaveCount(0)
  expect(parties.filter((p) => p.geste === 'saisie-rapide/')).toHaveLength(2)
  expect(await chercherTaches(page, mc4), 'envoyée deux fois, créée une fois').toHaveLength(1)
})

test('le commercial : l’ordinateur change la même journée pendant la coupure ; on demande, on n’écrase pas', async ({ page, context }) => {
  const jour = await jourServeur(page)
  const noms = ['Préparer le devis', 'Envoyer la brochure', 'Relancer le client'].map(titreUnique)
  const [devis, brochure, relance] = await creerTaches(page, noms, { jour_prevu: jour })
  await ouvrirLeMatin(page, devis)

  await context.setOffline(true)
  await expect(horsLigne(page)).toBeVisible()
  await balayer(page, ligne(page, devis.id), -1)
  await expect(page.getByText("En attente d'envoi (1)")).toBeVisible()
  await caseDe(page, brochure.titre).click()
  await balayer(page, ligne(page, relance.id), 1)
  await expect(page.getByText("En attente d'envoi (3)")).toBeVisible()

  // pendant ce temps, à l'ordinateur (mêmes cookies, autre appareil) : un titre changé, une tâche supprimée
  const urgent = `${devis.titre} urgent`
  const ecrit = await page.request.patch(`/api/django/taches/taches/${devis.id}/`, { data: { titre: urgent, lock_version: devis.lock_version } })
  expect(ecrit.ok()).toBe(true)
  expect((await page.request.delete(`/api/django/taches/taches/${brochure.id}/`)).ok()).toBe(true)

  await context.setOffline(false)
  await expect(page.getByText(`Non envoyée : « ${brochure.titre} » · `, { exact: false })).toBeVisible()
  const bandeau = page.getByRole('group', { name: 'Conflit entre appareils' })
  await expect(bandeau).toContainText(urgent)
  await expect(ligne(page, devis.id).getByText(urgent), 'la ligne revient telle que le serveur l’a').toBeVisible()
  expect((await lireTache(page, devis.id)).jour_prevu, 'rien d’écrasé avant le choix').toBe(jour)
  expect((await lireTache(page, relance.id)).statut, 'la suite de la file est partie').toBe('fait')

  await bandeau.getByRole('button', { name: 'Garder la mienne' }).click()
  await expect(bandeau).toHaveCount(0)
  await expect.poll(async () => (await lireTache(page, devis.id)).jour_prevu > jour).toBe(true)
  expect((await lireTache(page, devis.id)).titre, 'le titre de l’ordinateur reste').toBe(urgent)
  await page.getByRole('button', { name: 'Abandonner' }).click()
  await expect(page.getByText(/^Non envoyée/)).toHaveCount(0)
})
