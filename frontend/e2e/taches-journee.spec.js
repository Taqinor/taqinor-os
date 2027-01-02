// TCH133 (1/2) — Tâches, bout en bout : LA JOURNÉE (Aujourd'hui) sur la vraie pile.
//
// Parcours joués ici (spec-7 « Parcours chiffrés » 3, 4, 7, 15 ; accessibilité (1) et (8)) :
//   Garder ces N → focus sur « Prévu » → ★ (3 au plus) → cocher (annonce « Fait : … », Annuler) → Reporter → Alléger.
// NON joués ici, parce qu'ils demandent l'horloge ou un push : le bilan d'hier (carte avant 12 h), la carte de
// 15 h, le rappel reçu — ils sont rejoués en ACCEPTATION EN DIRECT (TCH137, règle 3-bis), jamais en CI.
//
// Chaque test repart d'un compte effacé (`reinitialiser`) et crée ses propres tâches (titres uniques) : les
// tests sont indépendants de l'ordre et rejouables.
import { test, expect } from '@playwright/test'
import {
  annonce, attendreAujourdhui, boutonGarder, creerProjet, creerTaches, etatJournee, garderParApi, jourServeur, ligne, lireTache, ouvrirActions, ouvrirEcran,
  poserObjectif, reinitialiser, section, titreUnique, toast,
} from './taches-aides'

/** Le bouton de progression (R3-020) : son nom lu = son texte visible « {faites} sur {objectif}{ · essentiel f/p} »,
 *  puis « . Détail de la journée » (axe 4.14 label-content-name-mismatch). */
const progression = (page, { faites, objectif, ouvre }, suite = '') => page.getByRole('button', {
  name: ouvre ? new RegExp(`^${faites} sur ${objectif}${suite.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\. Détail de la journée$`)
    : new RegExp(`^${faites} faites?\\. Détail de la journée$`), // PT-2 : un jour non travaillé n'a pas d'objectif
})

/** Un projet actif de 4 tâches. `gardees` = déjà prévues aujourd'hui (elles sont dans Prévu d'emblée) ; sinon sans
 *  jour : Proposé en montre autant que `objectif − faites` (le compte `demo_admin` a déjà des activités ERP closes
 *  ce jour, que « Tout effacer » ne touche pas : on lit l'état du serveur, on ne le suppose pas). */
async function journeeDeQuatre(page, { gardees = false } = {}) {
  await reinitialiser(page)
  // R3-029 — un objectif DIT : la progression lit « {faites} sur {objectif} » ; à la valeur par défaut d'avant tout
  // usage, elle ne dirait que « {faites} faite(s) » (C-24). Posé par la vraie route de Mon rythme, au palier le plus
  // haut pour que Proposé garde de la place au-dessus des activités ERP déjà closes ce jour (`poserObjectif`).
  await poserObjectif(page)
  const projet = await creerProjet(page, titreUnique('Chantier'))
  const titres = ['Appeler le fournisseur', 'Commander les rails', 'Relire le contrat', 'Envoyer le devis']
    .map((t) => titreUnique(t))
  const taches = await creerTaches(page, titres, { projet_id: projet.id })
  if (gardees) await garderParApi(page, taches)
  return { projet, titres, taches, base: await etatJournee(page) }
}

test.describe('Tâches — la journée au bureau (R2-023)', () => {
  for (const [largeur, hauteur, projets] of [[1280, 720, false], [1440, 900, true], [1920, 1080, true]]) {
    test(`${largeur} × ${hauteur} : la liste du jour garde au moins 480 px, rien ne déborde`, async ({ page }) => {
      await page.setViewportSize({ width: largeur, height: hauteur })
      await journeeDeQuatre(page, { gardees: true })
      await attendreAujourdhui(page)
      await expect(section(page, 'Prévu')).toBeVisible()
      const liste = await page.locator('.tch-bureau-liste').boundingBox()
      expect(liste.width, 'largeur de la liste du jour').toBeGreaterThanOrEqual(480)
      await expect(page.locator('.tch-bureau-agenda')).toBeVisible()
      // « Mes projets » (un projet existe : `journeeDeQuatre` le crée) se replie sous 1360 px, il reste dans le menu de gauche
      if (projets) await expect(page.locator('.tch-bureau-projets')).toBeVisible()
      else await expect(page.locator('.tch-bureau-projets')).toBeHidden()
      const deborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(deborde, 'aucun défilement horizontal').toBeLessThanOrEqual(0)
    })
  }
})

test.describe('Tâches — la journée', () => {
  test('Garder ce qui est proposé : tout passe dans Prévu, le focus y va, la progression ne bouge pas', async ({ page }) => {
    const { taches, base } = await journeeDeQuatre(page)
    await attendreAujourdhui(page)

    // Proposé : autant de lignes que le serveur en rend (objectif − déjà faites), rien de gardé
    expect(base.lignes, `le serveur propose au moins une tâche (faites ${base.faites}, objectif ${base.objectif})`).toBeGreaterThan(0)
    expect(base.lignes, "jamais plus que l'objectif restant").toBeLessThanOrEqual(base.objectif - base.faites)
    await expect(progression(page, base)).toBeVisible()
    const proposees = taches.filter((t) => base.taches.includes(t.id))
    expect(proposees.length, 'les tâches proposées sont celles du projet').toBe(base.taches.length)
    for (const tache of proposees) await expect(ligne(page, tache.id)).toBeVisible()
    await expect(section(page, 'Prévu')).toHaveCount(0)

    if (!base.ouvre) { // PT-2 : la liste seule, sans bouton
      await expect(boutonGarder(page, base.lignes)).toHaveCount(0)
      return
    }
    await boutonGarder(page, base.lignes).click()

    // « Garder » : toast, invite ★, focus sur Prévu (critère 8 de spec-7 « Accessibilité »)
    // R4-07 : « gardées » n'est plus écrit — ce qu'on garde est prévu aujourd'hui
    await expect(toast(page)).toContainText(base.lignes >= 2 ? `${base.lignes} prévues aujourd'hui` : "1 prévue aujourd'hui")
    await expect(section(page, 'Prévu')).toBeVisible()
    await expect(section(page, 'Prévu')).toBeFocused()
    await expect(page.getByText('Touche ★ pour ton essentiel')).toBeVisible()
    for (const tache of proposees) await expect(section(page, 'Prévu').getByText(tache.titre, { exact: true })).toBeVisible()
    await expect(progression(page, base)).toBeVisible()

    // côté serveur : les gardées sont prévues AUJOURD'HUI (le jour du serveur), aucune n'est faite
    const jour = await jourServeur(page)
    for (const tache of proposees) {
      const lue = await lireTache(page, tache.id)
      expect(lue.jour_prevu, `« ${tache.titre} » prévue aujourd'hui`).toBe(jour)
      expect(lue.statut).toBe('a_faire')
    }
  })

  test('★★★ : trois essentielles au plus, la 4e est refusée à l’écran (R2-012)', async ({ page }) => {
    const { titres, base } = await journeeDeQuatre(page, { gardees: true })
    await attendreAujourdhui(page)
    await expect(section(page, 'Prévu')).toBeVisible()

    for (const titre of titres.slice(0, 3)) {
      await section(page, 'Prévu').getByRole('checkbox', { name: `Essentielle : ${titre}` }).click()
      await expect(section(page, 'Essentiel').getByText(titre, { exact: true })).toBeVisible()
    }
    // la progression lit « essentiel 0 sur 3 » (rien de fait par ce test)
    await expect(progression(page, base, ' · essentiel 0/3')).toBeVisible()

    // la 4e ★ : refusée, la ligne reste dans Prévu et un toast le dit (lu aussi par la région `role=status`)
    await section(page, 'Prévu').getByRole('checkbox', { name: `Essentielle : ${titres[3]}` }).click()
    await expect(toast(page)).toContainText("3 essentielles au plus — retire une étoile d'abord")
    await expect(section(page, 'Prévu').getByText(titres[3], { exact: true })).toBeVisible()
    await expect(section(page, 'Essentiel').getByText(titres[3], { exact: true })).toHaveCount(0)
  })

  test('Cocher : « Fait : … » est annoncé, la progression avance, Annuler défait, le serveur suit', async ({ page }) => {
    const { titres, taches, base } = await journeeDeQuatre(page, { gardees: true })
    await attendreAujourdhui(page)
    await expect(section(page, 'Prévu')).toBeVisible()
    await section(page, 'Prévu').getByRole('checkbox', { name: `Essentielle : ${titres[0]}` }).click()
    await section(page, 'Prévu').getByRole('checkbox', { name: `Essentielle : ${titres[1]}` }).click()
    await expect(progression(page, base, ' · essentiel 0/2')).toBeVisible()

    const caseA = ligne(page, taches[0].id).getByRole('checkbox', { name: `Marquer « ${titres[0]} » comme faite` })
    await caseA.click()
    await expect(caseA).toBeChecked()
    // critère (1) : le lecteur d'écran entend « Fait : <titre> » ; la progression gagne 1, essentiel 1 sur 2
    await expect(annonce(page)).toContainText(`Fait : ${titres[0]}`)
    await expect(progression(page, { ...base, faites: base.faites + 1 }, ' · essentiel 1/2')).toBeVisible()
    await expect(toast(page)).toContainText('Faite')
    await expect.poll(async () => (await lireTache(page, taches[0].id)).statut).toBe('fait')

    // Annuler : la case revient, la progression aussi, le serveur rouvre la tâche
    await toast(page).getByRole('button', { name: 'Annuler' }).click()
    await expect(caseA).not.toBeChecked()
    await expect(progression(page, base, ' · essentiel 0/2')).toBeVisible()
    await expect.poll(async () => (await lireTache(page, taches[0].id)).statut).toBe('a_faire')
  })

  test('R2-011 — serveur retenu : cocher, Annuler et reporter répondent au doigt, pas au serveur', async ({ page }) => {
    const { titres, taches, base } = await journeeDeQuatre(page, { gardees: true })
    // PORTE explicite (pas de délai) : le serveur ne reçoit rien tant que le test n'a pas lâché la porte
    let porte = null
    const fermerPorte = () => {
      const p = {}
      p.promesse = new Promise((r) => { p.lacher = r })
      porte = p
    }
    const retenir = async (route) => { const p = porte; await p.promesse; await route.continue() }
    fermerPorte()
    await page.route(/\/taches\/taches\/\d+\/(terminer|planifier)\/$/, retenir)
    await page.route(/\/taches\/gestes\/\d+\/annuler\/$/, retenir)
    await attendreAujourdhui(page)
    await expect(section(page, 'Prévu')).toBeVisible()
    const rapide = {} // l'écran répond pendant que la requête est retenue : aucune réponse du serveur n'est possible

    const caseA = ligne(page, taches[0].id).getByRole('checkbox', { name: `Marquer « ${titres[0]} » comme faite` })
    await caseA.click()
    await expect(caseA).toBeChecked(rapide)
    await expect(progression(page, { ...base, faites: base.faites + 1 })).toBeVisible(rapide)
    await expect(toast(page)).toContainText('Faite', rapide)
    await toast(page).getByRole('button', { name: 'Annuler' }).click()
    await expect(caseA).not.toBeChecked(rapide)
    await expect(progression(page, base)).toBeVisible(rapide)
    porte.lacher() // le serveur reçoit enfin les requêtes
    // le serveur finit par suivre : la tâche est rouverte (terminer puis annuler, dans l'ordre)
    await expect.poll(async () => (await lireTache(page, taches[0].id)).statut, { timeout: 15000 }).toBe('a_faire')

    fermerPorte() // le report est retenu à son tour
    const cible = ligne(page, taches[3].id)
    await ouvrirActions(page, cible, titres[3])
    await page.getByRole('menuitem', { name: /^Reporter à / }).click()
    await expect(cible).toContainText('→', rapide)
    await expect(toast(page)).toContainText('Reportée à', rapide)
    porte.lacher()
    await expect.poll(async () => (await lireTache(page, taches[3].id)).jour_prevu > (await jourServeur(page)), { timeout: 15000 }).toBeTruthy()
  })

  test('Reporter : la ligne dit où elle va, le serveur la prévoit plus tard, Annuler la rend', async ({ page }) => {
    const { titres, taches } = await journeeDeQuatre(page, { gardees: true })
    await attendreAujourdhui(page)
    await expect(section(page, 'Prévu')).toBeVisible()

    const cible = ligne(page, taches[3].id)
    await ouvrirActions(page, cible, titres[3])
    await page.getByRole('menuitem', { name: /^Reporter à / }).click()

    await expect(cible).toContainText('→')
    await expect(toast(page)).toContainText('Reportée à')
    await expect(annonce(page)).toContainText('Reportée à')
    const jour = await jourServeur(page)
    await expect.poll(async () => (await lireTache(page, taches[3].id)).jour_prevu > jour).toBeTruthy()

    await toast(page).getByRole('button', { name: 'Annuler' }).click()
    await expect(cible).not.toContainText('→')
    await expect.poll(async () => (await lireTache(page, taches[3].id)).jour_prevu).toBe(jour)
  })

  test('Alléger ma journée : on coche ce qu\'on GARDE, le reste retourne aux projets sans report', async ({ page }) => {
    const { titres, taches } = await journeeDeQuatre(page, { gardees: true })
    await attendreAujourdhui(page)
    await expect(section(page, 'Prévu')).toBeVisible()

    await page.getByRole('button', { name: "Plus d'actions" }).click()
    await page.getByRole('menuitem', { name: 'Alléger ma journée' }).click()
    const feuille = page.getByRole('dialog', { name: 'Alléger ma journée' })
    await expect(feuille).toBeVisible()
    // rien n'est coché d'avance : rien coché, le bouton renvoie tout (R2-026, jamais un « Garder ces 0 » mort)
    for (const titre of titres) await expect(feuille.getByRole('checkbox', { name: `Sélectionner : ${titre}` })).not.toBeChecked()
    await expect(feuille.getByRole('button', { name: 'Tout renvoyer aux projets' })).toBeVisible()

    await feuille.getByRole('checkbox', { name: `Sélectionner : ${titres[1]}` }).click()
    await feuille.getByRole('button', { name: 'Garder celle-ci' }).click()

    await expect(feuille).toHaveCount(0)
    await expect(toast(page)).toContainText('3 retournées aux projets')
    // la tâche gardée reste dans Prévu, les trois autres ont quitté la journée
    await expect(section(page, 'Prévu').getByText(titres[1], { exact: true })).toBeVisible()
    for (const titre of [titres[0], titres[2], titres[3]]) {
      await expect(section(page, 'Prévu').getByText(titre, { exact: true })).toHaveCount(0)
    }
    // côté serveur : retournées sans jour et SANS compter de report ; la gardée reste prévue aujourd'hui
    const jour = await jourServeur(page)
    for (const rang of [0, 2, 3]) {
      const lue = await lireTache(page, taches[rang].id)
      expect(lue.jour_prevu, `« ${titres[rang]} » retournée à son projet`).toBeNull()
      expect(lue.reports, `« ${titres[rang]} » : aucun report compté`).toBe(0)
    }
    expect((await lireTache(page, taches[1].id)).jour_prevu).toBe(jour)
  })
})

test.describe('Tâches — états extrêmes au téléphone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('un titre de 280 caractères, et un mot de 280 caractères : coupés par « … » dans la liste, ENTIERS dans la fiche, sans débordement', async ({ page }) => {
    await reinitialiser(page)
    const jour = await jourServeur(page)
    const phrase = `${titreUnique('Relancer le client de Settat')} ${'pour la toiture en bac acier '.repeat(10)}`.slice(0, 278).trim()
    const mot = `${titreUnique('x')}${'a'.repeat(280)}`.slice(0, 280)
    const taches = await creerTaches(page, [phrase, mot], { jour_prevu: jour })
    for (const tache of taches) {
      await ouvrirEcran(page, '/taches/aujourdhui', 'aujourdhui')
      await attendreAujourdhui(page)
      const titre = ligne(page, tache.id).locator('.titre').first()
      const mesure = await titre.evaluate((e) => ({ large: e.scrollWidth - e.clientWidth, coupe: e.scrollHeight > e.clientHeight }))
      expect(mesure.large, 'aucune lettre coupée au bord droit').toBeLessThanOrEqual(1)
      expect(mesure.coupe, 'deux lignes au plus, puis « … »').toBe(true)
      await ligne(page, tache.id).locator('.ligne-corps-bouton').click()
      const champ = page.locator(`[data-fiche="${tache.id}"]`).getByRole('textbox', { name: 'Titre' })
      await expect(champ).toHaveValue(tache.titre)
      await expect.poll(() => champ.evaluate((e) => e.scrollHeight - e.clientHeight), { message: 'le titre se lit en entier' }).toBeLessThanOrEqual(1)
      expect((await champ.boundingBox()).height, 'plusieurs lignes').toBeGreaterThan(100)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    }
  })
})
