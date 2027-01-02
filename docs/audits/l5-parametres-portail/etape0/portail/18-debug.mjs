import { journal, calme, cap, ecrire, BASE, texte } from './outils.mjs'
import { navigateurClient } from './client.mjs'
const j = journal()
const { browser, context, page } = await navigateurClient(j, false)
for (const i of [1, 2]) {
  await page.goto(BASE + '/portail/client'); await calme(page, 1500)
  console.log(i, page.url(), (await texte(page, 600)).replace(/\n/g, ' | '))
  console.log(await page.evaluate(() => [...document.querySelectorAll('nav a, nav button, [role=tab]')].map((a) => a.tagName + ' ' + a.getAttribute('href') + ' ' + a.textContent.trim()).join(' ; ')))
}
await cap(page, 'bureau-client-debug')
console.log(JSON.stringify(j.reseau)); await browser.close()
