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

  /**
   * Les champs actifs de l'écran : fond peint contre `--cal-surface`, ce jeton étant résolu DANS le parent de chaque champ
   * (un jeton `--cal-*` n'existe que sous `.cal-coque`, `.cliste`, `.cal-tel`, `.cal-client` ou `.cal-reglages` : lu sur
   * `body`, il rend « transparent » et tous les champs paraissent écartés). Un champ transparent est peint par le fond
   * de son premier ancêtre peint.
   */
  async function champs() {
    return page.evaluate(() => {
      const dansParent = (e, jeton) => {
        const sonde = document.createElement('i')
        sonde.style.cssText = `position:absolute;width:0;height:0;visibility:hidden;background-color:var(${jeton}, transparent)`
        e.parentElement.appendChild(sonde)
        const v = getComputedStyle(sonde).backgroundColor
        sonde.remove()
        return v
      }
      const peint = (e) => {
        for (let x = e; x; x = x.parentElement) {
          const c = getComputedStyle(x).backgroundColor
          const m = c.match(/rgba?\(([^)]+)\)/)
          const alpha = m && m[1].split(',').length > 3 ? parseFloat(m[1].split(',')[3]) : 1
          if (m && alpha > 0) return c
        }
        return 'transparent'
      }
      const tous = [...document.querySelectorAll('input, select, textarea')].filter((e) => {
        const r = e.getBoundingClientRect()
        const t = (e.getAttribute('type') || '').toLowerCase()
        return r.width > 8 && r.height > 8 && !e.disabled && !['checkbox', 'radio', 'range', 'hidden', 'file', 'button', 'submit'].includes(t)
      })
      const lus = tous.map((e) => ({ e, surface: dansParent(e, '--cal-surface'), fond: peint(e) }))
      const sansJeton = lus.filter((x) => x.surface === 'rgba(0, 0, 0, 0)' || x.surface === 'transparent')
      const ecarts = lus.filter((x) => x.surface !== 'rgba(0, 0, 0, 0)' && x.fond !== x.surface)
      const noirs = tous.filter((e) => /(^|\s)bg-black\/30(\s|$)/.test(e.className || ''))
      const nom = (x) => `${x.e.tagName.toLowerCase()}${x.e.id ? `#${x.e.id}` : ''}[${x.fond} ≠ ${x.surface}]`
      return { surface: lus[0]?.surface ?? null, n: tous.length, sansJeton: sansJeton.length, ecarts: ecarts.slice(0, 6).map(nom), nEcarts: ecarts.length, noirs: noirs.length }
    })
  }

  async function verifierChamps(theme, cle, libelle, ouvrirEcran) {
    await ouvrirEcran()
    await preuve('ACAL1823', `${theme} · ${libelle} : champs actifs sur --cal-surface, aucun bg-black/30`, async () => {
      const r = await champs()
      if (!r.n) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun champ actif visible sur cet écran (repère incertain : le nom de l\'onglet « Avancé »)' }
      if (r.sansJeton === r.n) return { verdict: 'NON_PROUVE', texte_lu: `${r.n} champ(s) lu(s)`, note: '--cal-surface ne se résout dans aucun parent des champs : aucun porteur de jeton autour' }
      const bon = r.nEcarts === 0 && r.noirs === 0
      return { verdict: bon ? 'PASS' : 'FAIL',
        texte_lu: `${r.n} champ(s) lu(s), --cal-surface = ${r.surface} (lu dans le parent du champ) ; ${r.nEcarts ? `fond différent : ${r.ecarts.join(', ')}` : 'tous sur --cal-surface'} ; ${r.noirs} classe(s) bg-black/30` }
    })
  }

  async function parcoursChamps(theme) {
    for (const [cle, libelle] of ONGLETS) {
      await verifierChamps(theme, cle, libelle, async () => { await o.ouvrir(`/calepinage/${ATELIER}?onglet=${cle}`); await attendreEcran(page) })
    }
    await verifierChamps(theme, 'allees', 'Réglages › Allées', async () => {
      await o.ouvrir('/calepinage/reglages/allees')
      // Page de réglages : prête quand un champ est affiché (aucun délai aveugle).
      await page.locator('.cal-reglages input, .cal-reglages select, .cal-reglages textarea').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
    })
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
    // Aucune valeur sombre de référence n'est écrite dans le plan : le script lit, un relecteur compare à la maquette (capture).
    return { verdict: 'NON_PROUVE', texte_lu: lus.join(' ; '), note: 'valeurs sombres non écrites dans le plan : à comparer par le relecteur' }
  })
  // En sombre les jetons servis donnent la MÊME couleur à l'état actif (`--cal-actif`) et à l'action (`--cal-action`) :
  // la tuile active du rail est donc peinte en or, comme le bouton d'action. « Un seul aplat or » compte les aplats d'action
  // hors états actifs (aria-current, aria-pressed, aria-selected) ; la tuile active est jugée à part, sur `--cal-actif`.
  await preuve('ACAL1802', 'sombre : un seul aplat --cal-action à l\'écran (états actifs exclus)', async () => {
    const r = await page.evaluate(() => {
      const jeton = (e, j) => {
        const sonde = document.createElement('i')
        sonde.style.cssText = `position:absolute;width:0;height:0;visibility:hidden;background-color:var(${j}, transparent)`
        e.appendChild(sonde)
        const v = getComputedStyle(sonde).backgroundColor
        sonde.remove()
        return v
      }
      const coque = document.querySelector('.cal-coque')
      if (!coque) return null
      const action = jeton(coque, '--cal-action')
      const actif = jeton(coque, '--cal-actif')
      const peints = [...document.querySelectorAll('body *')].filter((e) => {
        const b = e.getBoundingClientRect()
        return b.width > 8 && b.height > 8 && getComputedStyle(e).backgroundColor === action
      })
      const etatActif = (e) => !!e.closest('[aria-current], [aria-pressed="true"], [aria-selected="true"]')
      const hors = peints.filter((e) => !etatActif(e))
      return { action, actif, total: peints.length, hors: hors.length, noms: hors.slice(0, 4).map((e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.getAttribute('data-testid') ? `[${e.getAttribute('data-testid')}]` : ''}`) }
    })
    if (!r) return { verdict: 'NON_PROUVE', texte_lu: null, note: '.cal-coque introuvable' }
    return { verdict: r.hors <= 1 ? 'PASS' : 'FAIL',
      texte_lu: `--cal-action ${r.action}, --cal-actif ${r.actif} (${r.action === r.actif ? 'même couleur dans les jetons sombres servis' : 'couleurs distinctes'}) ; ${r.total} élément(s) peint(s) en ${r.action}, dont ${r.hors} hors état actif${r.noms.length ? ` : ${r.noms.join(', ')}` : ''}` }
  })
  await preuve('ACAL1802', 'sombre : la tuile active du rail est peinte en --cal-actif', async () => {
    const r = await page.evaluate(() => {
      const t = document.querySelector('[data-testid^="cal-etape-"][aria-current="step"]')
      if (!t) return null
      const sonde = document.createElement('i')
      sonde.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden;background-color:var(--cal-actif, transparent)'
      t.appendChild(sonde)
      const actif = getComputedStyle(sonde).backgroundColor
      sonde.remove()
      return { fond: getComputedStyle(t).backgroundColor, actif }
    })
    if (!r) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'tuile active introuvable' }
    return { verdict: r.fond === r.actif ? 'PASS' : 'FAIL', texte_lu: `tuile active peinte ${r.fond} ; --cal-actif lu dans la tuile ${r.actif}` }
  })
  await preuve('ACAL1802', 'sombre : « Générer le devis » (mesures lues)', async () => {
    const d = await boite(page, '[data-testid="cal-generer-devis-haut"], [data-testid="cal-bouton-devis"]')
    if (!d) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton devis introuvable' }
    return { verdict: 'NON_PROUVE', texte_lu: `devis ${dire(d)}`, note: 'couleur sombre du bouton devis non écrite dans le plan : à juger sur la capture par un relecteur' }
  })

  await poserTheme(o, 'clair')
})
