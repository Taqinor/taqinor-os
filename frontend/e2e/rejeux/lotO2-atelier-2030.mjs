// Lot O2 — calepinage 2030 au bureau, clair puis sombre : ACAL1976 (toast hors du bouton d'étape), ACAL1977 (fond de carte nuit),
// ACAL1978 (« Montrer au client » à 1440 × 900), ACAL1980 (message module absent du catalogue), ACAL1981 (pas de légende non teintée).
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 — 2030 » sans nommer de compte). Taille : bureau 1440 × 900.
// Durée : 4 minutes. Lecture seule. Le thème est celui du NAVIGATEUR de rejeu (stockage local), jamais un réglage de société.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { aller, rect, seRecouvrent, luminance, theme } from './lotO2-outils.mjs'

const CALEPINAGE = dossierFabrique('atelier_2030', { variable: 'CALEPINAGE_2030', defaut: 2030 })
// ACAL1980 : le constat 17 a trouvé le 2030 avec une fiche module complète (aucun message « ne figure plus dans le catalogue »).
// Clé de fabrique `module_hors_catalogue` (forme dans lotO2-carte.md) ; sans clé : NON_PROUVE dit, jamais un FAIL sur un mauvais dossier.
const MODULE_HORS_CATALOGUE = dossierFabrique('module_hors_catalogue', { variable: 'CALEPINAGE_MODULE_HORS_CATALOGUE' })

await rejeu('lotO2-atelier-2030', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, juger, lire, cliquer } = outils

  const toastHorsBouton = (apparence) => preuve('ACAL1976', `un toast ne recouvre pas le bouton d'étape (${apparence})`, async () => {
    const toast = await page.locator('[data-sonner-toast]').first().waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false)
    const zone = await rect(page, '[data-sonner-toaster]')
    const bouton = await rect(page, '[data-testid="cal-action-etape-suivante"]')
    const pied = await rect(page, '.cal-etape-pied')
    if (!zone || !bouton) return { verdict: 'NON_PROUVE', texte_lu: `toaster=${JSON.stringify(zone)} bouton=${JSON.stringify(bouton)}`, note: 'toaster ou bouton non trouvé' }
    const lu = `toast affiché=${toast} ; toaster=${JSON.stringify(zone)} ; bouton=${JSON.stringify(bouton)} ; pied=${JSON.stringify(pied)}`
    if (!toast) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "aucun toast à l'écran : aucun geste de lecture seule n'en provoque un (un toast naît d'un enregistrement ou d'une erreur) ; clause à rejouer à la main (voir lotO2-carte.md)" }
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
    const present = await legende.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true).catch(() => false)
    if (!present) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'légende non trouvée (repère incertain : .cal-pan-legende)' }
    const actif = await legende.getAttribute('data-active')
    const degrades = await page.locator('.cal-pan-degrade').count()
    const lu = `data-active=${actif} ; dégradés affichés=${degrades}`
    if (actif !== 'non') return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'des panneaux sont teintés sur ce cas : pas la forme voulue' }
    return { verdict: degrades === 0 ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  if (MODULE_HORS_CATALOGUE) await aller(outils, MODULE_HORS_CATALOGUE, 'electrique')
  await preuve('ACAL1980', 'panneau Électrique : « le module … ne figure plus dans le catalogue de la société »', async () => {
    if (!MODULE_HORS_CATALOGUE) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'donnée absente : clé module_hors_catalogue non fabriquée (voir lotO2-carte.md)' }
    await page.waitForFunction(() => /module|onduleur/i.test(document.querySelector('#rp9-studio-inspecteur')?.innerText || ''), null, { timeout: 20_000 }).catch(() => {})
    const panneau = await lire('#rp9-studio-inspecteur')
    return juger(panneau, /ne figure plus dans le catalogue de la société/)
  })

  await aller(outils, CALEPINAGE)
  await preuve('ACAL1978', '« Montrer au client » à 1440 × 900 : vue grand écran, « Retour à l’atelier » et « Envoyer le lien » (jamais cliqué)', async () => {
    await page.locator('[data-testid="cal-barre-montrer-client"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    await cliquer('[data-testid="cal-barre-montrer-client"]')
    await page.waitForURL(/\/calepinage\/\d+\/client/, { timeout: 20_000 }).catch(() => {})
    await page.locator('[data-testid="client-retour-atelier"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    const retour = await lire('[data-testid="client-retour-atelier"]', { delai: 3_000 })
    const envoi = await lire('[data-testid="client-envoyer-lien"]', { delai: 3_000 })
    const vue = await rect(page, '[data-testid="cal-vue-client"]')
    const lu = `retour : « ${retour} » ; « ${envoi ?? 'Envoyer le lien absent'} » (lu, jamais cliqué) ; vue client ${vue ? `${vue.w} × ${vue.h} px` : 'non mesurée'}`
    if (retour === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'lien de retour non trouvé après 20 s' }
    // L'apostrophe du produit est typographique (« Retour à l’atelier », partiesClient.jsx) : le script cherchait l'apostrophe droite.
    return { verdict: /Retour à l[’']atelier/.test(retour) && vue && vue.w > 0 ? 'PASS' : 'FAIL', texte_lu: lu, note: "mise en page grand écran (carte flottante, pied en haut à droite) : à juger par un relecteur sur la capture, à côté de Presentation.dc.html" }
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
