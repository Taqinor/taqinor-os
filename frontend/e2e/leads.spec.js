// E3 lead lifecycle · E5 inline bill editing · E6 reassignment · E7 stage moves.
import { test, expect } from '@playwright/test'
import {
  gotoLeads, setLeadsView, createLead, chercherLead, openLead, closeLeadModal,
  generateAutoDevis, uniq, ADMIN, SECOND_USER,
  assertNoSeriousA11yViolations, boutonNouveauLead,
} from './helpers'

const modalXl = (page) => page.locator('[role="dialog"]').filter({ has: page.locator('.modal-title') })

test('E3: create a lead, see it in list + kanban, open it', async ({ page }) => {
  await gotoLeads(page)
  const name = await createLead(page, { nom: uniq('Lifecycle') })

  await setLeadsView(page, 'kanban')
  const { card } = await chercherLead(page, name)
  await expect(card).toBeVisible()

  await setLeadsView(page, 'liste')
  await expect(page.locator('tr.lv-row', { hasText: name })).toBeVisible()

  await openLead(page, name)
  await expect(modalXl(page).locator('.modal-title')).toContainText(name)
  await closeLeadModal(page)
})

test('E5: the winter bill on a lead autosaves and reflects', async ({ page }) => {
  await gotoLeads(page)
  const name = await createLead(page, { nom: uniq('Bill') }) // no bill yet
  await openLead(page, name)
  const modal = modalXl(page)

  // LW13 — la saisie facture inline a disparu : la facture d'hiver est devenue
  // un champ normal (#lf-facture-hiver, section Énergie), AUTOSAUVÉ par le moteur
  // (plus de bouton de sauvegarde manuelle).
  // L5F-225 — le champ vit dans la ligne « Facture » du bloc « Énergie », toujours visible.
  const bill = modal.locator('#lf-facture-hiver')
  await bill.fill('800')
  await expect(bill).toHaveValue('800')
  // L'autosauvegarde confirme via le chip « ✓ Enregistré ».
  await expect(modal.getByText('✓ Enregistré')).toBeVisible()
  await closeLeadModal(page)

  // Réouverture : la valeur est bien persistée.
  await openLead(page, name)
  const reouvert = modalXl(page)
  // L5F-225 — « Énergie » est toujours visible, sans section à déplier ; la
  // preuve reste la même : la facture a été gardée par le serveur.
  // À la réouverture le champ lit l'écho serveur (décimal sérialisé en chaîne
  // « 800.00 ») — pendant la frappe, le texte tapé « 800 » ne snappe JAMAIS
  // (draftCore SET_FIELD garde le texte tapé, critique Fable #1).
  await expect(reouvert.locator('#lf-facture-hiver')).toHaveValue(/^800([.,]00)?$/)
  await closeLeadModal(page)
})

test('E6: reassign a lead from a kanban card and from the lead view', async ({ page }) => {
  await gotoLeads(page)
  await setLeadsView(page, 'kanban')
  const name = await createLead(page, { nom: uniq('Reassign') })

  // ── from the kanban card (immediate PATCH) ──
  const { card } = await chercherLead(page, name)
  await expect(card).toBeVisible()
  await card.locator('.ap-trigger').click()
  await page.locator('.ap-menu .ap-item', { hasText: SECOND_USER }).click()
  await expect(card.locator('.ap-trigger')).toHaveAttribute('title', new RegExp(SECOND_USER))

  // ── from the lead view (bandeau : picker → autosave) ──
  await openLead(page, name)
  const modal = modalXl(page)
  // VX71 — scan axe DYNAMIQUE : le lead EN ÉDITION (dialog ouvert, picker
  // assignee monté) est un état qu'un scan statique de build ne voit jamais.
  await assertNoSeriousA11yViolations(page, { include: '[role="dialog"]' })
  // L5F-215 — le responsable vit dans le bandeau (« suivie par … ») ; l'édition est AUTOSAUVÉE (aucune sauvegarde manuelle).
  const respField = modal.locator('.lw-bandeau-suivi')
  await respField.locator('.ap-trigger').click()
  await page.locator('.ap-menu .ap-item', { hasText: ADMIN.username }).click()
  await expect(modal.getByText('✓ Enregistré')).toBeVisible()
  await closeLeadModal(page)

  await openLead(page, name)
  await expect(
    modalXl(page).locator('.lw-bandeau-suivi .ap-trigger'),
  ).toContainText(ADMIN.username)
  await closeLeadModal(page)
})

test('E7: move a lead between stages, including into Signé', async ({ page }) => {
  await gotoLeads(page)
  // Needs a devis so the Signé dialog can record the accepted quote.
  const name = await createLead(page, { nom: uniq('Stage'), facture: 950 })
  await openLead(page, name)
  await generateAutoDevis(page)
  await page.locator('.ldp-header .modal-close').click()
  await closeLeadModal(page)

  // Stage moves happen inline in the list (the canonical control besides kanban).
  await setLeadsView(page, 'liste')
  // Un lead signé sort de la vue d'urgence « À traiter » : on ouvre « Tous les
  // leads » avant de le chercher, pour le relire après la signature.
  await page.getByRole('button', { name: /^Autres listes/ }).click()
  await page.getByRole('menuitem', { name: /^Tous les leads/ }).click()
  const { row } = await chercherLead(page, name)

  // NEW → CONTACTED (a plain transition).
  await row.locator('.ie-cell').filter({ hasText: 'Nouveau' }).click()
  await page.locator('select.ie-input').selectOption({ label: 'Contacté' })
  await page.keyboard.press('Tab') // blur → commit
  await expect(row).toContainText('Contacté')

  // → Signé opens the acceptance dialog (A2) instead of moving directly.
  await row.locator('.ie-cell').filter({ hasText: 'Contacté' }).click()
  await page.locator('select.ie-input').selectOption({ label: 'Signé' })
  await page.keyboard.press('Tab')

  // VX182 — SigneDialog est passé à ResponsiveDialog (Radix) : son conteneur
  // n'a plus la classe `.modal`, mais garde son en-tête `<h3 class="modal-title">`.
  // On cible donc LE dialogue par son titre — même preuve (la boîte
  // d'acceptation s'ouvre au lieu d'un passage direct en Signé, puis disparaît
  // une fois confirmée).
  const dialog = page.locator('[role="dialog"]')
    .filter({ has: page.locator('.modal-title', { hasText: 'Passer en « Signé »' }) })
  await expect(dialog).toBeVisible()
  const devisSelect = dialog.locator('#sd-devis')
  // CAD177 : le <select> n'existe qu'APRÈS « Chargement des devis… » (SigneDialog,
  // `!loading && devisList.length > 0`) ; `evaluateAll` ne ré-essaie PAS — lu
  // trop tôt il rendait [] (course, run nocturne 37446060068). On attend donc
  // qu'il soit là ET qu'il porte au moins une option.
  await expect(devisSelect).toBeVisible({ timeout: 30_000 })
  await expect(devisSelect.locator('option[value]:not([value=""])').first()).toBeAttached()
  const values = await devisSelect
    .locator('option')
    .evaluateAll((opts) => opts.map((o) => o.value).filter(Boolean))
  expect(values.length).toBeGreaterThan(0)
  await devisSelect.selectOption(values[0])
  // Two-option devis require an explicit battery choice.
  const optionRadios = dialog.locator('input[name="sd-option"]')
  if (await optionRadios.count()) {
    await optionRadios.first().check()
  }
  // The label uses a typographic apostrophe (l’acceptation) — match either.
  await dialog.getByRole('button', { name: /Confirmer l['’]acceptation/ }).click()
  await expect(dialog).toHaveCount(0)

  // VX155 — la carte de victoire remplace le dialogue ; la liste n'est
  // rechargée (onConfirmed → refetch) qu'À SA FERMETURE. Sans ce clic la
  // ligne restait « Contacté » alors que l'acceptation avait réussi (POST
  // .../accepter/ 200, run nocturne 37573380397).
  const victoire = page.getByTestId('deal-signed-celebration')
  await expect(victoire).toBeVisible()
  await victoire.getByRole('button', { name: 'Continuer' }).click()
  await expect(victoire).toHaveCount(0)

  await expect(page.locator('tr.lv-row', { hasText: name })).toContainText('Signé')
})

// VX71 — a11y DYNAMIQUE : le FORMULAIRE EN ERREUR (soumission avec Nom vide)
// est un état affiché uniquement après interaction — un scan statique ne le
// rend jamais. Le formulaire est `noValidate` (règle générateur de devis) :
// la validation « Nom requis » est gérée côté React (LeadForm.jsx).
test('VX71: lead form validation error state has no serious/critical a11y violation', async ({ page }) => {
  await gotoLeads(page)
  await boutonNouveauLead(page).click()
  // L5F-182 : « Nouveau lead » ouvre d'abord la saisie courte ; le formulaire complet est à un clic.
  await page.getByRole('button', { name: 'Formulaire complet' }).click()
  const modal = page.locator('[role="dialog"]').filter({ has: page.locator('.modal-title') })
  await expect(modal.getByRole('heading', { name: 'Nouveau lead' })).toBeVisible()

  // Nom laissé vide → soumission déclenche l'erreur inline.
  await modal.getByRole('button', { name: 'Créer le lead' }).click()
  await expect(modal.getByText('Nom requis')).toBeVisible()

  await assertNoSeriousA11yViolations(page, { include: '[role="dialog"]' })

  await modal.locator('.modal-close').first().click()
})

// LB34 — passe axe FINALE sur la page LEADS redessinée (blueprint §STRATÉGIE
// E2E, clôture du batch LB). VX71 ci-dessus ne scanne que le FORMULAIRE lead ;
// la refonte a ajouté des surfaces interactives (tuiles KPI `aria-pressed`,
// ViewSwitcher `radiogroup`, colonnes nommées + chevrons de repli labellisés,
// zones de scroll `tabindex=0`+label, menu ••• DropdownMenu, barre bulk
// flottante). On scanne la page réelle en kanban PUIS en liste — scope
// `.lp-page` (la surface REDESSINÉE ; le chrome global sidebar/header a son
// propre garde et n'est pas l'objet de cette tâche) — plus la barre flottante
// et le menu ••• ouvert (états montés au clic, jamais vus par un scan statique
// de build). Le menu Radix est portalé HORS de `.lp-page` → scanné à part.
// Échoue UNIQUEMENT sur serious/critical (même seuil anti-flake que VX71).
test('LB34: la page leads redessinée (KPI + kanban + barre flottante + menu ••• + liste) — 0 violation a11y sérieuse', async ({ page }) => {
  await gotoLeads(page) // vue kanban par défaut
  // LB51 (blueprint cockpit) : les tuiles KPI sont devenues des chips-filtres
  // comptées dans la ligne de contrôle ; le picker de vues porte le titre.
  await expect(page.locator('.lp-quick-chips')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Autres listes/ })).toBeVisible()
  await expect(page.locator('.kb-board')).toBeVisible()
  // Cockpit + board redessinés (KPI, ViewSwitcher, colonnes/chevrons/zones de scroll).
  await assertNoSeriousA11yViolations(page, { include: '.lp-page' })

  // Barre de sélection : révélée en cochant une carte (la case existe dans le
  // DOM en `opacity:0` jusqu'au survol/sélection → `force` sans dépendre du hover).
  await page.locator('.kb-card-check').first().check({ force: true })
  await expect(page.locator('.lp-selection')).toBeVisible()
  await assertNoSeriousA11yViolations(page, { include: '.lp-selection' })
  await page.keyboard.press('Escape') // vide la sélection → referme la barre
  await expect(page.locator('.lp-selection')).toHaveCount(0)

  // Menu ••• ouvert (DropdownMenu Radix, portalé sur <body>).
  await page.getByRole('button', { name: 'Autres actions de la liste' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await assertNoSeriousA11yViolations(page, { include: '[role="menu"]' })
  await page.keyboard.press('Escape') // referme le menu avant de changer de vue

  // Vue liste : table épinglée, cellules d'édition en place, chooser de colonnes.
  await setLeadsView(page, 'liste')
  await expect(page.locator('.lv-wrap')).toBeVisible()
  await assertNoSeriousA11yViolations(page, { include: '.lp-page' })
})

// LWZ — le menu « ⋯ » du rail identité DANS l'enveloppe Dialog (kanban/liste).
// Le contenu du menu est portalé en FRÈRE du DialogContent (--z-modal 1300) :
// à --z-dropdown (1000) il se peignait DERRIÈRE le panneau opaque — menu
// « ouvert » (aria-expanded) mais invisible, clic muet (bug prod du 14/08).
// Aucun autre test n'ouvre ce menu-là : LB34 teste le ••• de la PAGE liste
// (hors dialog), IdentityRail.test.jsx rend le rail sans Dialog en jsdom (aucun
// empilement calculé). Le clic Playwright sur un item recouvert échoue (contrôle
// d'actionnabilité « reçoit les événements pointeur ») → ce test verrouille
// l'ordre de peinture (--z-popover requis sur DropdownMenuContent).
test('LWZ: le menu ⋯ du rail est visible et cliquable dans le Dialog lead', async ({ page }) => {
  await gotoLeads(page)
  const name = await createLead(page, { nom: uniq('MenuRail') })
  await openLead(page, name)

  await modalXl(page).getByRole('button', { name: "Plus d'actions" }).click()
  const menu = page.getByRole('menu')
  await expect(menu).toBeVisible()
  // ACAL904 — « Concevoir la toiture (3D) » a quitté ce menu (porte visible
  // « Dessiner le toit ») : une entrée toujours présente sert de témoin.
  await expect(menu.getByRole('menuitem', { name: 'Envoyer un questionnaire' })).toBeVisible()

  // Clic RÉEL sur un item — un item peint sous la modale le ferait échouer.
  await menu.getByRole('menuitem', { name: 'Convertir en client' }).click()
  const convert = page.locator('[role="dialog"]')
    .filter({ has: page.getByRole('heading', { name: 'Convertir en client' }) })
  await expect(convert).toBeVisible()
  await convert.locator('.modal-close').click()
  await expect(convert).toHaveCount(0)
  await closeLeadModal(page)
})

// L5F-163 — la liste « Sans responsable » vidait l'écran et toutes les vues, et restait retenue.
test('« Autres listes » > « Sans responsable » : ses leads, les vues gardent leurs nombres', async ({ page }) => {
  const erreurs = []
  page.on('response', (r) => { if (r.status() === 400) erreurs.push(r.url()) })
  await page.route(/\/crm\/leads\/\?/, async (route) => {
    const reponse = await route.fetch()
    const corps = await reponse.json()
    const orphelins = corps.results.slice(0, 2).map((l, i) => ({
      ...l, id: 900000 + i, nom: `Orphelin ${i}`, owner: null, owner_nom: null, stage: 'NEW',
      is_archived: false, perdu: false, ne_plus_contacter: false,
    }))
    const results = [...orphelins, ...corps.results]
    await route.fulfill({ response: reponse, json: { ...corps, results, count: results.length, next: null } })
  })
  await page.goto('/crm/leads?view=liste')
  const ligne = page.locator('tr.lv-row', { hasText: 'Orphelin 0' })
  await expect(ligne).toBeVisible()
  const puce = page.getByRole('button', { name: /^À traiter \d/ })
  const avant = await puce.textContent()

  await page.getByRole('button', { name: /^Autres listes/ }).click()
  await page.getByRole('menuitem', { name: /^Sans responsable/ }).click()
  await expect(page).toHaveURL(/owner=__sans__/)
  for (const revenir of [false, true]) {
    if (revenir) await page.goto('/crm/leads')
    await expect(ligne).toBeVisible()
    await expect(page.locator('tr.lv-row .sg-resp-nom')).toHaveCount(0)
    await expect(puce).toHaveText(avant)
  }
  expect(erreurs).toEqual([])
})

// L5F-163 — le serveur refuse (400) un responsable illisible : l'écran restait vide, avec le message brut.
test('un filtre Responsable refusé par le serveur est retiré et dit en clair', async ({ page }) => {
  await page.goto('/crm/leads?view=liste')
  await expect(page.locator('tr.lv-row').first()).toBeVisible()
  const refus = page.waitForResponse((r) => /\/leads\/compteurs\//.test(r.url()) && r.status() === 400)
  await page.goto('/crm/leads?view=liste&owner=99999999999999999999')
  await refus
  await expect(page.getByRole('listitem').filter({ hasText: 'Filtre « Responsable » non reconnu : il a été retiré.' })).toBeVisible()
  await expect(page).not.toHaveURL(/owner=/)
  await expect(page.locator('tr.lv-row').first()).toBeVisible()
  await expect(page.getByText(/nombre entier/i)).toHaveCount(0)
})
