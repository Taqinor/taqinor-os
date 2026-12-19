// Lot A — rejeu ACAL1416 : effacer le tracé d'un calepinage qui porte déjà un module, retracer, bureau 1440 x 900.
// Compte attendu : compte de revue de la société du dossier ; le plan ne nomme pas de compte `rev_*`.
// Dossier : CALEPINAGE_NADOR = le calepinage de la « Villa Nador » (le plan ne donne pas de numéro) : un calepinage ENREGISTRÉ
// qui porte un module Jinko 710 W et 6 panneaux posés sur un toit tracé (la forme demandée).
// Gestes locaux seulement : Effacer puis nouveau tracé ; AUCUN enregistrement, le dossier de revue n'est pas modifié.
import { rejeu, dossier } from './_commun.mjs'
import { sondeCarte, cadrerCarte, poserQuatreCoins, toutesVraies } from './lotA-outils.mjs'

const CALEPINAGE = dossier('CALEPINAGE_NADOR')

await rejeu('lotA-villa-nador-bureau', { taille: 'bureau' }, async ({ page, contexte, preuve, lire, cliquer, ouvrir }) => {
  await contexte.addInitScript(sondeCarte)
  await ouvrir(`/calepinage/${CALEPINAGE}?mode=expert`)

  const kwc = (t) => ((t || '').match(/\d+(?:[,.]\d+)?\s*kWc/g) || []).map((s) => s.replace(/\s/g, ''))
  const etat = async () => {
    const liste = page.locator('#rp9-pan-module-select').first()
    const module = await liste.evaluate((s) => s.options[s.selectedIndex]?.textContent?.trim() || '').catch(() => '')
    const barre = (await lire(page.getByTestId('cal-barre-projet'))) || ''
    const corps = (await lire(page.getByTestId('cal-coque'))) || ''
    return { module, barre, kwcBarre: kwc(barre), kwcPage: kwc(corps) }
  }

  const avant = await etat()
  await cliquer('#rp9-clear')
  const dialogue = page.getByRole('alertdialog').or(page.getByRole('dialog')).first()
  if (await dialogue.isVisible({ timeout: 1_500 }).catch(() => false)) {
    await dialogue.getByRole('button', { name: /Effacer|Confirmer|Oui|Continuer/ }).first().click().catch(() => {})
  }
  await page.waitForTimeout(1_000)
  await cadrerCarte(page)
  await page.waitForTimeout(600)
  await poserQuatreCoins(page, 300, 220)
  await cliquer('#rp9-finish')
  await page.waitForTimeout(1_500)
  const apres = await etat()

  await preuve('ACAL1416', 'Effacer puis nouveau tracé 300 x 220 px : le bloc module reste « Panneau Jinko 710W », la bannière et la carte Recommandation disent le même kWc',
    async () => {
      const lu = `module avant « ${avant.module} », après « ${apres.module} » ; kWc avant ${avant.kwcPage.join('/')}, après ${apres.kwcPage.join('/')} ; kWc de la barre avant ${avant.kwcBarre.join('/')}, après ${apres.kwcBarre.join('/')}`
      if (!avant.module) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'bloc module #rp9-pan-module-select non lu (repère incertain)' }
      const uniques = new Set(apres.kwcPage)
      return {
        ...toutesVraies([/Jinko\s*710/i.test(apres.module), apres.module === avant.module, uniques.size === 1], lu),
        note: 'la carte Recommandation n\'a pas de repère relevé : le kWc est lu sur toute la coque, il doit être unique ; la bannière est à confirmer sur la capture',
      }
    })
})
