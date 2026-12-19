// Lot O2 — calepinage 2030 au bureau, clair puis sombre : ACAL1976 (toast hors du bouton d'étape), ACAL1977 (fond de carte nuit),
// ACAL1978 (« Montrer au client » à 1440 × 900), ACAL1980 (message module absent du catalogue), ACAL1981 (pas de légende non teintée).
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 — 2030 » sans nommer de compte). Taille : bureau 1440 × 900.
// Durée : 4 minutes. Lecture seule. Le thème est celui du NAVIGATEUR de rejeu (stockage local), jamais un réglage de société.
import { rejeu, dossier } from './_commun.mjs'
import { aller, rect, seRecouvrent, luminance, theme } from './lotO2-outils.mjs'

const CALEPINAGE = dossier('CALEPINAGE_2030', 2030)

await rejeu('lotO2-atelier-2030', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, juger, lire, cliquer } = outils

  const toastHorsBouton = (apparence) => preuve('ACAL1976', `un toast ne recouvre pas le bouton d'étape (${apparence})`, async () => {
    const toast = await page.locator('[data-sonner-toast]').first().waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)
    const zone = await rect(page, '[data-sonner-toaster]')
    const bouton = await rect(page, '[data-testid="cal-action-etape-suivante"]')
    const pied = await rect(page, '.cal-etape-pied')
    if (!zone || !bouton) return { verdict: 'NON_PROUVE', texte_lu: `toaster=${JSON.stringify(zone)} bouton=${JSON.stringify(bouton)}`, note: 'toaster ou bouton non trouvé' }
    const lu = `toast affiché=${toast} ; toaster=${JSON.stringify(zone)} ; bouton=${JSON.stringify(bouton)} ; pied=${JSON.stringify(pied)}`
    if (!toast) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "aucun toast à l'écran : en provoquer un (geste manuel) puis relancer" }
    const touche = seRecouvrent(zone, bouton) || (pied && seRecouvrent(zone, pied))
    return { verdict: touche ? 'FAIL' : 'PASS', texte_lu: lu }
  })

  // ── Clair ──
  await theme(page, 'light')
  await aller(outils, CALEPINAGE, 'toit')
  await toastHorsBouton('clair')

  await aller(outils, CALEPINAGE, 'panneaux')
  await preuve('ACAL1981', 'panneaux non teintés : pas de légende bleu → jaune', async () => {
    const legende = page.locator('.cal-pan-legende').first()
    const present = await legende.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false)
    if (!present) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'légende non trouvée (repère incertain : .cal-pan-legende)' }
    const actif = await legende.getAttribute('data-active')
    const degrades = await page.locator('.cal-pan-degrade').count()
    const lu = `data-active=${actif} ; dégradés affichés=${degrades}`
    if (actif !== 'non') return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'des panneaux sont teintés sur ce cas : pas la forme voulue' }
    return { verdict: degrades === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  await aller(outils, CALEPINAGE, 'electrique')
  await preuve('ACAL1980', 'panneau Électrique : « le module … ne figure plus dans le catalogue de la société »', async () => {
    const panneau = await lire('#rp9-studio-inspecteur')
    return juger(panneau, /ne figure plus dans le catalogue de la société/)
  })

  await aller(outils, CALEPINAGE)
  await preuve('ACAL1978', '« Montrer au client » à 1440 × 900 : vue grand écran et « Retour à l\'atelier »', async () => {
    await cliquer('[data-testid="cal-barre-montrer-client"]')
    const retour = await lire('[data-testid="client-retour-atelier"]')
    const vue = await rect(page, '[data-testid="cal-vue-client"]')
    const lu = `retour : « ${retour} » ; vue client ${vue ? `${vue.w} × ${vue.h} px` : 'non mesurée'}`
    if (retour === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'lien de retour non trouvé' }
    return { verdict: /Retour à l'atelier/.test(retour) ? 'PASS' : 'FAIL', texte_lu: lu, note: "mise en page grand écran (carte flottante, pied en haut à droite) : à juger par un relecteur sur la capture, à côté de Presentation.dc.html" }
  })

  // ── Sombre ──
  await theme(page, 'dark')
  await aller(outils, CALEPINAGE, 'toit')
  await toastHorsBouton('sombre')

  await preuve('ACAL1977', 'fond de carte nuit (jeton --cal-carte-fond) sur Toit, Panneaux et Électrique, thème sombre', async () => {
    const lus = []
    for (const cle of ['toit', 'panneaux', 'electrique']) {
      await aller(outils, CALEPINAGE, cle)
      const mesure = await page.locator('#rp9-map').first().evaluate((el) => ({
        fond: getComputedStyle(el).backgroundColor, theme: document.documentElement.dataset.theme,
      }), null, { timeout: 6_000 }).catch(() => null)
      lus.push({ cle, ...(mesure || {}), lum: mesure ? luminance(mesure.fond) : null })
    }
    const lu = lus.map((m) => `${m.cle}: ${m.fond ?? 'absent'} (thème ${m.theme ?? '?'}, luminance ${m.lum == null ? '?' : m.lum.toFixed(3)})`).join(' ; ')
    if (lus.some((m) => m.lum == null)) return { verdict: 'NON_PROUVE', texte_lu: lu, note: '#rp9-map absent ou couleur illisible' }
    if (lus.some((m) => m.theme !== 'dark')) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "le thème sombre n'a pas été appliqué" }
    return { verdict: lus.every((m) => m.lum < 0.1) ? 'PASS' : 'FAIL', texte_lu: lu, note: 'teinte vs ToitSombre.dc.html : à juger par un relecteur sur la capture' }
  })
})
