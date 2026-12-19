// Lot E — l'atelier en thème clair puis sombre, à 1440 × 900, compte de revue de la société d'essai (celui des
// calepinages 2004, 2013 et 2030 de la ligne 1915 du plan).
//
// Dossier : CALEPINAGE_ATELIER (défaut 2004 : 2 pans, 2 obstacles, 11 panneaux).
// Rejoue : ACAL1823 (champs actifs sur `--cal-surface`, jamais `bg-black/30`, clair puis sombre : onglets Relevé
// terrain, Pertes, Pose réelle, Course du soleil, Horizon lointain, Pente de l'atelier, puis Réglages › Allées),
// ACAL1800 et ACAL1802 en sombre (lectures), planche ToitSombre de ACAL1841 (capture, relecteur).
// Ordre : tout est lecture. Le thème est une préférence locale du navigateur (clé `taqinor-theme`), remise à clair à la fin.
// Aucun enregistrement : rien à retirer ensuite.
import { rejeu, dossier } from './_commun.mjs'
import { atelier, attendreEcran, boite, dire, planche, poserTheme, styleCalcule } from './lotE-outils.mjs'

const ATELIER = dossier('CALEPINAGE_ATELIER', 2004)
// Les onglets de l'atelier qui portent des champs (clés de `atelier/onglets.js`) et la page des réglages « Allées ».
const ONGLETS = [
  ['releve', 'Relevé terrain'], ['pertes', 'Pertes'], ['pose-reelle', 'Pose réelle'],
  ['course-soleil', 'Course du soleil'], ['horizon', 'Horizon lointain'], ['pente', 'Pente'],
]

await rejeu('lotE-atelier-themes', { taille: 'bureau' }, async (o) => {
  const { page, preuve } = o

  /** Les champs actifs de l'écran : fond calculé contre le fond de `--cal-surface` (résolu par une sonde). */
  async function champs() {
    return page.evaluate(() => {
      const sonde = document.createElement('div')
      sonde.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;background:var(--cal-surface)'
      ;(document.querySelector('.cal-coque') || document.body).appendChild(sonde)
      const surface = getComputedStyle(sonde).backgroundColor
      sonde.remove()
      const tous = [...document.querySelectorAll('input, select, textarea')].filter((e) => {
        const r = e.getBoundingClientRect()
        const t = (e.getAttribute('type') || '').toLowerCase()
        return r.width > 8 && r.height > 8 && !e.disabled && !['checkbox', 'radio', 'range', 'hidden', 'file', 'button', 'submit'].includes(t)
      })
      const ecarts = tous.filter((e) => getComputedStyle(e).backgroundColor !== surface)
      const noirs = tous.filter((e) => /(^|\s)bg-black\/30(\s|$)/.test(e.className || ''))
      const nom = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}[${getComputedStyle(e).backgroundColor}]`
      return { surface, n: tous.length, ecarts: ecarts.slice(0, 6).map(nom), noirs: noirs.length }
    })
  }

  async function verifierChamps(theme, cle, libelle, ouvrirEcran) {
    await ouvrirEcran()
    await preuve('ACAL1823', `${theme} · ${libelle} : champs actifs sur --cal-surface, aucun bg-black/30`, async () => {
      const r = await champs()
      if (!r.n) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun champ actif visible sur cet écran (repère incertain : le nom de l\'onglet « Avancé »)' }
      const bon = r.ecarts.length === 0 && r.noirs === 0
      return { verdict: bon ? 'PASS' : 'FAIL',
        texte_lu: `${r.n} champ(s) lu(s), --cal-surface = ${r.surface} ; ${r.ecarts.length ? `fond différent : ${r.ecarts.join(', ')}` : 'tous sur --cal-surface'} ; ${r.noirs} classe(s) bg-black/30` }
    })
  }

  async function parcoursChamps(theme) {
    for (const [cle, libelle] of ONGLETS) {
      await verifierChamps(theme, cle, libelle, async () => { await o.ouvrir(`/calepinage/${ATELIER}?onglet=${cle}`); await attendreEcran(page) })
    }
    await verifierChamps(theme, 'allees', 'Réglages › Allées', async () => { await o.ouvrir('/calepinage/reglages/allees'); await page.waitForTimeout(1500) })
  }

  // ===== Clair =====
  await poserTheme(o, 'clair')
  await parcoursChamps('clair')

  // ===== Sombre =====
  await poserTheme(o, 'sombre')
  await parcoursChamps('sombre')

  await atelier(o, ATELIER, 'toit')
  await planche(o, 'ToitSombre')
  await preuve('ACAL1841', 'planche ToitSombre : thème sombre réellement appliqué', async () => {
    const r = await page.evaluate(() => ({
      theme: localStorage.getItem('taqinor-theme'), sombreOS: matchMedia('(prefers-color-scheme: dark)').matches,
      classe: document.documentElement.className, fond: getComputedStyle(document.querySelector('.cal-coque') || document.body).backgroundColor,
    }))
    return { verdict: r.theme === 'dark' ? 'PASS' : 'NON_PROUVE', texte_lu: `clé taqinor-theme = ${r.theme} ; préférence navigateur sombre = ${r.sombreOS} ; classe racine « ${r.classe} » ; fond de la coque ${r.fond}` }
  })
  await preuve('ACAL1800', 'jetons --cal-* en thème sombre (lecture, à comparer à la table des jetons sombres)', async () => {
    const noms = ['--cal-papier', '--cal-surface', '--cal-actif', '--cal-action', '--cal-filet', '--cal-ombre-posee', '--cal-ombre-flottante']
    const lus = []
    for (const n of noms) lus.push(`${n} = ${await styleCalcule(page, '.cal-coque', n) ?? 'absent'}`)
    return { verdict: 'NON_PROUVE', texte_lu: lus.join(' ; '), note: 'valeurs sombres non écrites dans le plan : à comparer par le relecteur' }
  })
  await preuve('ACAL1802', 'sombre : un seul aplat --cal-action à l\'écran', async () => {
    const r = await page.evaluate(() => {
      const sonde = document.createElement('div')
      sonde.style.cssText = 'position:fixed;left:-9999px;width:1px;height:1px;background:var(--cal-action)'
      ;(document.querySelector('.cal-coque') || document.body).appendChild(sonde)
      const couleur = getComputedStyle(sonde).backgroundColor
      sonde.remove()
      const n = [...document.querySelectorAll('body *')].filter((e) => {
        const b = e.getBoundingClientRect()
        return b.width > 8 && b.height > 8 && getComputedStyle(e).backgroundColor === couleur
      }).length
      return { couleur, n }
    })
    return { verdict: r.n <= 1 ? 'PASS' : 'FAIL', texte_lu: `${r.n} élément(s) peint(s) en ${r.couleur} (--cal-action)` }
  })
  await preuve('ACAL1802', 'sombre : tuile active du rail et « Générer le devis » (mesures lues)', async () => {
    const t = await boite(page, '[data-testid^="cal-etape-"][aria-current="step"]')
    const d = await boite(page, '[data-testid="cal-generer-devis-haut"], [data-testid="cal-bouton-devis"]')
    if (!t || !d) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'élément introuvable' }
    return { verdict: 'NON_PROUVE', texte_lu: `tuile active ${dire(t)} ; devis ${dire(d)}`, note: 'couleurs sombres non écrites dans le plan : à juger sur la capture' }
  })

  await poserTheme(o, 'clair')
})
