import { session, go, texte, ECRAN } from './outils.mjs'
const s = await session('tech', 'tel'); const { page, log, shot } = s
log.m.arrivee = await go(page, '/chantiers', 2000)
console.log(page.url().replace(ECRAN,''), (await texte(page, 900, 'body')).replace(/\n/g,' / '))
await shot('chantier-1-liste')
await page.getByText(/CHT-202612-0006/).first().click(); await page.waitForTimeout(3000)
await shot('chantier-2-fiche')
console.log(page.url().replace(ECRAN,''), (await texte(page, 2500, 'body')).replace(/\n/g,' / '))
console.log(await page.locator('input[type=file]').evaluateAll((a) => a.map((i) => [i.accept, i.getAttribute('capture')])))
console.log((await page.getByRole('button').allInnerTexts()).filter((t) => /photo|pièce|document|fichier|joindre/i.test(t)))
console.log((await page.getByRole('tab').allInnerTexts()))
await s.done('42-chantier')
