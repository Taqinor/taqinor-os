import { readFileSync, writeFileSync } from 'node:fs'
import { OUT } from './_t1lib'
export const id161 = () => readFileSync(OUT + '/T6-cal-id.txt', 'utf8').trim()
export function reprise(nom, cle, o) {
  let base = {}; try { base = JSON.parse(readFileSync(`${OUT}/${nom}.json`, 'utf8')) } catch {}
  base[cle] = o; writeFileSync(`${OUT}/${nom}.json`, JSON.stringify(base, null, 2))
}
export const capCadree = async (page, loc, nom) => {
  await loc.scrollIntoViewIfNeeded(); await page.waitForTimeout(400)
  await loc.screenshot({ path: `${OUT}/captures/${nom}_cadree.png` })
  await page.screenshot({ path: `${OUT}/captures/${nom}_ecran.png` })
}
export async function attendreFin(page) {
  await page.waitForTimeout(3000)
  for (let i = 0; i < 50; i++) { if (!(await page.getByText(/Simulation en cours|Calcul en cours/).count())) break; await page.waitForTimeout(3000) }
  await page.waitForTimeout(2500)
}
export async function relancer(page) {
  const b = page.getByRole('button', { name: /Enregistrer et relancer la simulation|^Recalculer|^Relancer la sim/ }).first()
  await b.scrollIntoViewIfNeeded(); await b.click(); await attendreFin(page)
}
export const corps = (page) => page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | '))
