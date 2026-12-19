// Lot E — trois écrans pleine page à 1440 × 900 : la liste des calepinages, « Démarrage rapide » (réglages) et
// la présentation client. Compte de revue de la société d'essai (celui des calepinages de la revue, ligne 1915 du plan).
//
// Dossiers : CALEPINAGE_COMPLET (défaut 2013 : simulé, résultat complet) pour la planche Presentation,
//            CALEPINAGE_INCOMPLET (défaut 2004 : résultat incomplet, borne haute de P50 à 6 032 kWh) pour ACAL1840.
//            La liste et le démarrage rapide n'ont pas de dossier : la copie de revue en compte plusieurs (≥ 1 carte).
// Rejoue : ACAL1825 (clair puis sombre), ACAL1826, ACAL1840, planches Liste, DemarrageRapide, Presentation de ACAL1841.
// Ordre : tout est lecture ; le thème (préférence locale) est remis à clair à la fin. Aucun enregistrement.
// Rien n'est cliqué sur « Remplir les réglages vides » : la requête serait de toute façon coupée par le socle.
import { rejeu, dossier } from './_commun.mjs'
import { attendreEcran, boite, dire, jugerBoite, planche, poserTheme } from './lotE-outils.mjs'

const COMPLET = dossier('CALEPINAGE_COMPLET', 2013)
const INCOMPLET = dossier('CALEPINAGE_INCOMPLET', 2004)

await rejeu('lotE-liste-reglages-client', { taille: 'bureau' }, async (o) => {
  const { page, preuve, lire } = o

  /** Fond de la page = `--cal-papier` : le premier fond non transparent en remontant depuis `depart`, contre la sonde. */
  async function fondPapier(depart) {
    return page.evaluate((sel) => {
      const sonde = document.createElement('div')
      sonde.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;background:var(--cal-papier)'
      document.body.appendChild(sonde)
      const papier = getComputedStyle(sonde).backgroundColor
      sonde.remove()
      let e = document.querySelector(sel)
      while (e) {
        const f = getComputedStyle(e).backgroundColor
        if (f && f !== 'rgba(0, 0, 0, 0)' && f !== 'transparent') return { fond: f, papier, bon: f === papier }
        e = e.parentElement
      }
      return { fond: null, papier, bon: false }
    }, depart)
  }

  async function mesuresListe(theme) {
    await o.ouvrir('/calepinage')
    await attendreEcran(page, { repere: '.cliste-carte' })
    await preuve('ACAL1825', `${theme} · fond de la page = --cal-papier`, async () => {
      const r = await fondPapier('.cliste-page')
      return r.fond ? { verdict: r.bon ? 'PASS' : 'FAIL', texte_lu: `fond ${r.fond}, --cal-papier ${r.papier}` } : { verdict: 'NON_PROUVE', texte_lu: null }
    })
    await preuve('ACAL1825', `${theme} · carte de calepinage 435×334 rayon 20`, async () =>
      jugerBoite(await boite(page, '.cliste-carte'), { l: 435, h: 334, rayon: 20 }))
    await preuve('ACAL1825', `${theme} · « Nouveau calepinage » 190×46 rayon 13, poids 700`, async () =>
      jugerBoite(await boite(page, '.cliste-action'), { l: 190, h: 46, rayon: 13, poids: 700 }))
    await preuve('ACAL1825', `${theme} · puces de filtre d'état d'au moins 44 px de haut`, async () => {
      const r = await page.evaluate(() => [...document.querySelectorAll('[data-testid="cal-liste-filtres-etat"] button, [data-testid="cal-liste-filtres-etat"] [role="button"]')]
        .map((e) => ({ t: (e.textContent || '').replace(/\s+/g, ' ').trim(), h: Math.round(e.getBoundingClientRect().height) })))
      if (!r.length) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune puce lue' }
      return { verdict: r.every((c) => c.h >= 44) ? 'PASS' : 'FAIL', texte_lu: r.map((c) => `« ${c.t} » ${c.h} px`).join(' ; ') }
    })
    await preuve('ACAL1825', `${theme} · aucune indication « Ctrl K » ; états servis conservés`, async () => {
      const texte = await lire('.cliste-page')
      if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null }
      const ctrl = /Ctrl\s*\+?\s*K|⌘\s*K/i.test(texte)
      const puces = await lire('[data-testid="cal-liste-filtres-etat"]')
      return { verdict: ctrl ? 'FAIL' : 'PASS', texte_lu: `${ctrl ? 'raccourci présent' : 'aucun raccourci « Ctrl K »'} ; puces d'état lues : ${puces}` }
    })
  }

  // ===== Liste, clair =====
  await poserTheme(o, 'clair')
  await mesuresListe('clair')
  await planche(o, 'Liste', { blocs: {} })

  // ===== Démarrage rapide, clair =====
  await o.ouvrir('/calepinage/reglages/demarrage-rapide')
  await attendreEcran(page, { repere: '[data-testid="acal405-demarrage"]' })
  await planche(o, 'DemarrageRapide', { blocs: {} })
  await preuve('ACAL1826', 'carte du tableau 1408×579 rayon 22', async () =>
    jugerBoite(await boite(page, '[data-testid="acal405-demarrage"]'), { l: 1408, h: 579, rayon: 22 }))
  await preuve('ACAL1826', 'barre du pied 1408×76 rayon 20', async () =>
    jugerBoite(await boite(page, '[data-testid="acal405-pied"]'), { l: 1408, h: 76, rayon: 20 }))
  await preuve('ACAL1826', 'bouton « Remplir… » 264×52 rayon 14, poids 700', async () =>
    jugerBoite(await boite(page, '[data-testid="acal405-appliquer"]'), { l: 264, h: 52, rayon: 14, poids: 700 }))
  await preuve('ACAL1826', 'en-tête 1408×56 rayon 16 et fil « Réglages / Calepinage / Démarrage rapide »', async () => {
    const b = await boite(page, 'nav[aria-label="Fil d’Ariane"]')
    const texte = await lire('nav[aria-label="Fil d’Ariane"]')
    const j = jugerBoite(b, { l: 1408, h: 56, rayon: 16 })
    if (!b || texte === null) return j
    const fil = /Réglages\s*\/\s*Calepinage\s*\/\s*Démarrage rapide/.test(texte)
    return { verdict: j.verdict === 'PASS' && fil ? 'PASS' : 'FAIL', texte_lu: `${dire(b)} ; fil « ${texte} »` }
  })
  await preuve('ACAL1826', 'pastille « valeur publiée, non mesurée » à l\'écran', async () => {
    const texte = await page.locator('body').innerText().catch(() => null)
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const m = texte.replace(/\s+/g, ' ').match(/.{0,30}valeur publiée, non mesurée.{0,10}/)
    return m ? { verdict: 'PASS', texte_lu: m[0] } : { verdict: 'FAIL', texte_lu: 'phrase absente' }
  })
  await preuve('ACAL1826', 'pas de barre latérale de l\'ERP (240 px) et fond papier', async () => {
    const r = await page.evaluate(() => {
      const haut = document.elementFromPoint(20, 450)
      const dedans = !!haut?.closest('[data-testid="cal-demarrage-rapide"]')
      const c = document.querySelector('[data-testid="cal-demarrage-rapide"]')?.getBoundingClientRect()
      return { dedans, x: c ? Math.round(c.x) : null, l: c ? Math.round(c.width) : null }
    })
    const papier = await fondPapier('[data-testid="cal-demarrage-rapide"]')
    if (r.l === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: r.dedans && r.x === 0 && r.l === 1440 && papier.bon ? 'PASS' : 'FAIL',
      texte_lu: `page à x ${r.x}, largeur ${r.l} px, l'élément à x=20 appartient à l'écran : ${r.dedans} ; fond ${papier.fond}, --cal-papier ${papier.papier}` }
  })

  // ===== Présentation client, résultat complet (planche) =====
  await o.ouvrir(`/calepinage/${COMPLET}/client`)
  await attendreEcran(page, { repere: '[data-testid="client-projet"]' })
  await planche(o, 'Presentation', { blocs: {} })

  // ===== ACAL1840 : résultat incomplet, jamais deux productions différentes =====
  await o.ouvrir(`/calepinage/${INCOMPLET}/client`)
  await attendreEcran(page, { repere: '[data-testid="client-projet"]' })
  await o.capture('client-incomplet')
  await preuve('ACAL1840', `vue client du calepinage ${INCOMPLET} : jamais deux chiffres de production différents`, async () => {
    const r = await page.evaluate(() => {
      const zone = document.querySelector('[data-testid="cal-vue-client"]') || document.body
      const texte = (zone.innerText || '').replace(/\s+/g, ' ')
      const valeurs = [...texte.matchAll(/(\d[\d\s  .]*\d|\d)\s*kWh(?!\s*\/\s*kWc)/g)].map((m) => m[1].replace(/[\s  .]/g, ''))
      const tuiles = [...document.querySelectorAll('[data-testid^="client-tuile-"]')].map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim())
      return { valeurs, tuiles }
    })
    if (!r.tuiles.length && !r.valeurs.length) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune tuile ni chiffre lu' }
    const distincts = [...new Set(r.valeurs)]
    return { verdict: distincts.length <= 1 ? 'PASS' : 'FAIL', texte_lu: `chiffres en kWh lus : ${r.valeurs.join(' | ') || 'aucun'} ; tuiles : ${r.tuiles.join(' | ')}`, note: 'le libellé de la tuile (nature du chiffre) est à confirmer sur la capture, selon la réponse D-ACAL-88' }
  })
  await preuve('ACAL1840', 'tuile de production nommée par la nature du chiffre (texte lu)', async () => {
    const t = await lire('[data-testid="client-tuile-kwh"]')
    return t === null ? { verdict: 'NON_PROUVE', texte_lu: null, note: 'tuile kWh absente (peut être le comportement voulu : voir la capture)' }
      : { verdict: 'NON_PROUVE', texte_lu: t, note: 'à juger par un relecteur : le libellé doit dire la nature du chiffre (borne haute)' }
  })

  // ===== Liste, sombre =====
  await poserTheme(o, 'sombre')
  await mesuresListe('sombre')
  await o.capture('liste-sombre')
  await poserTheme(o, 'clair')
})
