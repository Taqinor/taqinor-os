// Téléphone : géométrie du lien « Régler » dans la ligne, puis tap au même point que p24 (simple tap)
import { session, shot, dump, BELL, panneau } from './lib.mjs'
const out = {}
const s = await session('rev_commercial', true, 1500)
const { page } = s
await page.locator(BELL).first().tap(); await page.waitForTimeout(1200); await panneau(page)
const ligne = page.locator('[data-probe=panel] button.nb-item').first()
out.ligne = await ligne.boundingBox()
out.regler = await ligne.getByText('Régler', { exact: true }).boundingBox()
await shot(page, 'tel-com-p25-cloche')
await page.touchscreen.tap(out.ligne.x + 80, out.ligne.y + out.ligne.height / 2); await page.waitForTimeout(2000)
out.url = page.url()
await shot(page, 'tel-com-p25-apres-tap')
dump('p25', out); console.log(JSON.stringify(out, null, 1))
await s.close()
