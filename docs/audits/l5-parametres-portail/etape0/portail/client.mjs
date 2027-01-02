// Session du compte client d'essai. Le mot de passe est tiré ici, posé par l'écran Utilisateurs sur NOTRE compte
// d'essai, gardé en mémoire seulement ; seul l'état de session (cookies) est écrit, dans le dossier temporaire.
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { ouvrir, brancher, journal, calme, cap, mesure, texte, chromium, BASE, BUREAU, TEL, OPTS_TEL } from './outils.mjs'
export const EMAIL = 'essai-l5-etape0@example.invalid'
export const ETAT = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/client-etat.json'
export const tirer = () => 'E5!' + randomBytes(9).toString('base64url') + 'a7'
export async function poserMotDePasse(mdp) {
  const { browser, page } = await ouvrir('rev_directeur', BUREAU); await calme(page)
  await page.goto(BASE + '/admin/users'); await calme(page)
  const r = page.locator('tr', { hasText: 'essai-l5-etape0' }).first()
  await r.locator('button[aria-label="Modifier"], button[title="Modifier"]').first().click(); await calme(page)
  const champs = page.locator('[role=dialog] input[type=password], main form input[type=password]')
  await champs.nth(0).fill(mdp); await champs.nth(1).fill(mdp)
  await page.getByRole('button', { name: 'Enregistrer' }).click(); await calme(page)
  await browser.close()
}
export async function navigateurClient(j, tel = true) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: tel ? TEL : BUREAU, locale: 'fr-FR', timezoneId: 'Africa/Casablanca', acceptDownloads: true, ...(tel ? OPTS_TEL : {}), ...(existsSync(ETAT) ? { storageState: ETAT } : {}) })
  const page = await context.newPage(); brancher(page, j)
  return { browser, context, page }
}
