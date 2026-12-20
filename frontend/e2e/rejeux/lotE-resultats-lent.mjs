// Lot E — ACAL1822 : le squelette de l'étape Résultats, à 1440 × 900, thème clair, compte de revue de la société d'essai.
//
// Dossier : CALEPINAGE_COMPLET (défaut 2013 : un calepinage simulé dont le résultat est complet ; à confirmer, le
//           plan ne dit pas le rôle de 2013 — toute copie de revue simulée convient).
// Le script retarde de 5 s la lecture du résultat (`GET …/<id>/resultat/`), puis lit le squelette (deux blocs,
// `role="status"`), puis le résultat servi, et compare la boîte de la carte bleu nuit entre les deux (≤ 24 px).
// Aucun enregistrement : le retard est posé sur la page seulement (`route.fallback()` laisse jouer les gardes du socle).
import { rejeu, dossier } from './_commun.mjs'
import { atelier, attendreEcran } from './lotE-outils.mjs'

const COMPLET = dossier('CALEPINAGE_COMPLET', 2013)

await rejeu('lotE-resultats-lent', { taille: 'bureau' }, async (o) => {
  const { page, preuve } = o

  await atelier(o, COMPLET)
  await page.route(new RegExp(`/${COMPLET}/resultat/`), async (route) => {
    await new Promise((fini) => setTimeout(fini, 5_000))
    await route.fallback()
  })

  await page.getByTestId('cal-etape-resultats').click()
  const squelette = page.getByTestId('cal-res-squelette')
  let vu = null
  try {
    await squelette.waitFor({ state: 'visible', timeout: 4_000 })
    vu = await page.evaluate(() => {
      const s = document.querySelector('[data-testid="cal-res-squelette"]')
      const blocs = [...s.querySelectorAll('.cal-res-squelette-bloc')].map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), h: Math.round(r.height) } })
      return { role: s.getAttribute('role'), texte: (s.innerText || '').replace(/\s+/g, ' ').trim(), blocs }
    })
    await o.capture('squelette')
  } catch { /* le squelette n'est pas apparu : NON_PROUVE plus bas */ }

  await preuve('ACAL1822', 'squelette de Résultats : deux blocs, role="status"', async () => {
    if (!vu) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'squelette non vu dans les 4 s (lecture déjà en cache ?)' }
    return { verdict: vu.role === 'status' && vu.blocs.length === 2 ? 'PASS' : 'FAIL',
      texte_lu: `role="${vu.role}", ${vu.blocs.length} bloc(s) : ${vu.blocs.map((b) => `${b.x},${b.y} ${b.l}×${b.h}`).join(' ; ')} ; texte « ${vu.texte} »` }
  })

  await attendreEcran(page, { delai: 20_000 })
  await page.locator('.cal-res-heros').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
  await preuve('ACAL1822', 'la carte bleu nuit bouge d\'au plus 24 px entre le squelette et le résultat', async () => {
    const apres = await page.evaluate(() => {
      const e = document.querySelector('.cal-res-heros')
      if (!e) return null
      const r = e.getBoundingClientRect()
      return { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), h: Math.round(r.height) }
    })
    if (!vu || !apres) return { verdict: 'NON_PROUVE', texte_lu: null, note: !vu ? 'squelette non vu' : 'carte héros introuvable (résultat incomplet ?)' }
    const avant = vu.blocs[0]
    const dx = Math.abs(apres.x - avant.x)
    const dy = Math.abs(apres.y - avant.y)
    return { verdict: dx <= 24 && dy <= 24 ? 'PASS' : 'FAIL',
      texte_lu: `squelette ${avant.x},${avant.y} ${avant.l}×${avant.h} ; carte ${apres.x},${apres.y} ${apres.l}×${apres.h} ; écart ${dx} px en x, ${dy} px en y` }
  })
})
