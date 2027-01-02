import { chromium } from './outils.mjs'
import { mkdirSync } from 'node:fs'
const D = 'C:/Users/kasri/AppData/Local/Temp/claude/s/653987169228/scratchpad/essais'
mkdirSync(D, { recursive: true })
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 400, height: 300 } })
for (const r of ['dir','resp','com','tech']) {
  await p.setContent(`<h1>essai-l5-etape0 ${r}</h1><p>Attestation d essai du client Zorglubex. Fichier de test, a supprimer.</p>`)
  await p.pdf({ path: `${D}/essai-l5-etape0-${r}.pdf`, format: 'A4' })
}
await p.setContent('<body style="background:#f90;font:24px sans-serif"><h2>essai-l5-etape0 PNG</h2></body>')
await p.screenshot({ path: `${D}/essai-l5-etape0-image.png` })
await b.close()
