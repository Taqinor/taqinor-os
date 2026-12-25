/* Attentes d'ÉTAT des parcours d'acceptation : aucune durée fixe, on attend ce que l'écran montre. */
import { expect } from '@playwright/test'

/** Deux images rendues et plus aucune animation ou transition finie en cours. */
export async function rendu(page) {
  await expect.poll(() => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(
    document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity).length,
  ))))), { timeout: 30_000, message: 'animations finies' }).toBe(0)
}

/**
 * Attend que `lire()` rende deux fois de suite la même valeur, à `pas` ms d'intervalle, et la rend.
 * Une lecture qui bouge encore au bout du délai est dite au journal, pas jugée : les oracles restent au parcours.
 */
export async function stable(lire, { pas = 1000, timeout = 90_000 } = {}) {
  let avant
  let valeur
  try {
    await expect.poll(async () => {
      valeur = await lire()
      const cle = Buffer.isBuffer(valeur) ? valeur.toString('base64') : JSON.stringify(valeur)
      const meme = cle === avant
      avant = cle
      return meme
    }, { timeout, intervals: [pas] }).toBe(true)
  } catch (erreur) {
    if (avant === undefined) throw erreur
    console.log(`[attente] lecture encore mouvante après ${timeout / 1000} s`)
  }
  return valeur
}

/** L'écran entier (carte et toile comprises) ne change plus entre deux images prises à `pas` ms. */
export const ecranStable = (page, pas = 1000) => stable(() => page.screenshot({ animations: 'disabled', caret: 'hide' }), { pas })
