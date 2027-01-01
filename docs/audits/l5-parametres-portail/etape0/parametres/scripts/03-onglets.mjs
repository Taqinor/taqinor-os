// Tous les onglets de /parametres : clic, adresse, phrase d'enregistrement, boutons Enregistrer, erreurs, mesures.
import { session, mesurer } from './lib.mjs'
const vue = process.argv[2]; const role = process.argv[3]
const s = await session(role, vue); const p = s.page
await s.aller('/parametres', 1500)
const barre = p.getByPlaceholder(/Rechercher un réglage/).locator('xpath=ancestor::*[contains(@class,"md:w-64")][1]')
const noms = await barre.locator('button').allInnerTexts()
s.log.mesures.noms = noms.map((n) => n.trim())
const T = []
for (let i = 0; i < noms.length; i++) {
  const nom = noms[i].trim()
  const avant = { r: s.log.reseau.length, c: s.log.console.length }
  await barre.locator('button', { hasText: nom }).first().click()
  await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(900)
  const m = await mesurer(p)
  const info = await p.evaluate(() => {
    const vis = (e) => e.getBoundingClientRect().height > 0
    const main = document.querySelector('main') || document.body
    const btns = [...main.querySelectorAll('button')].filter(vis).map((b) => b.textContent.trim()).filter((t) => /enregistr|sauveg|valider|appliquer/i.test(t))
    const phrase = (main.innerText.match(/Cet onglet[^\n]*/) || [null])[0]
    const barreEl = main.querySelector('input[placeholder^="Rechercher un réglage"]')?.closest('[class*="md:w-64"]')
    const contenu = barreEl?.parentElement ? barreEl.parentElement.innerText.replace(barreEl.innerText, '') : main.innerText
    return { btns, phrase, contenu: contenu.slice(0, 2500), yBarreActif: window.scrollY }
  })
  await p.evaluate(() => window.scrollTo(0, 0))
  await s.cap('onglet', true)
  T.push({ nom, url: p.url().slice(21), ...info, champs: m.champs, boutons: m.boutons, hauteur: m.hauteurPage, largeur: m.largeur, tailles: m.taillesTexte.length, sous44: m.ciblesSous44, cibles: m.nbCibles, h: m.h.slice(-12), capture: s.log.captures.at(-1).nom,
    reseau: s.log.reseau.slice(avant.r).map((x) => x.s + ' ' + x.m + ' ' + x.u), console: s.log.console.slice(avant.c).map((x) => x.t) })
}
s.log.mesures.onglets = T
await s.fin(`03-onglets-${vue}-${role}`)
console.log('ok', T.length)
