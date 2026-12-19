// Socle commun des scripts de rejeu du calepinage (frontend/e2e/rejeux/).
//
// Ce ne sont PAS des specs : des scripts node autonomes, lancés un par un par
// l'orchestrateur sur SA pile de revue, pour rejouer en une ouverture de page le
// plus de « Preuve en direct » possible. Voir README.md du dossier.
//
// Tout ce qui dépend de la pile vient de l'environnement, jamais du fichier :
//   BASE_FRONT     adresse de l'écran            (défaut http://localhost)
//   BASE_API       adresse de l'API              (défaut BASE_FRONT)
//   COMPTE         identifiant de connexion      (obligatoire)
//   MOT_DE_PASSE   mot de passe du compte        (obligatoire, jamais écrit)
//   SORTIE         dossier des relevés et captures (défaut ./rejeux-sortie)
//   NAVIGATEUR     chromium | webkit | firefox   (défaut chromium)
//   AVEC_TETE=1    navigateur visible
//   CHEMIN_NAVIGATEUR  exécutable du navigateur, si ce n'est pas celui de Playwright
//
// Règles tenues par le socle (pas par la bonne volonté de chaque script) :
//   - un verdict n'est JAMAIS « PASS » par défaut : élément introuvable ou
//     exception ⇒ « NON_PROUVE » ;
//   - aucun clic sur un envoi au client, une acceptation, une signature, ni un
//     réglage de société : `cliquer()` refuse ces libellés et la page refuse
//     toute écriture vers les routes de réglages ;
//   - tout brouillon créé est déclaré par `brouillon()` et listé à la fin.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, firefox, webkit } from '@playwright/test'

export const BASE_FRONT = (process.env.BASE_FRONT || 'http://localhost').replace(/\/$/, '')
export const BASE_API = (process.env.BASE_API || BASE_FRONT).replace(/\/$/, '')
export const SORTIE = resolve(process.env.SORTIE || 'rejeux-sortie')

export const TAILLES = {
  bureau: { width: 1440, height: 900 },
  portable: { width: 1280, height: 720 },
  tablette: { width: 820, height: 1180 },
  telephone: { width: 390, height: 844 },
}

/** Libellés qu'aucun rejeu ne clique : envoi au client, acceptation, signature. */
export const CLICS_INTERDITS = [
  /envoyer\s+(au|le|la|par|à)/i, /\benvoyer\b.*\b(client|whatsapp|e-?mail|devis)\b/i,
  /^envoyer$/i, /\baccepter\b/i, /\bsigner\b/i, /marquer\s+(comme\s+)?(envoy|accept)/i,
  /copier le lien/i, /whatsapp/i, /\bpublier\b/i, /\bsupprimer\b/i,
]

/** Routes dont aucune écriture ne doit partir (réglages de société). */
const ECRITURES_INTERDITES = [
  /\/parametres\//, /\/calepinage\/reglages/, /\/calepinage\/parametres/,
  /\/envoyer\/?(\?|$)/, /\/accepter\/?(\?|$)/, /\/signer\/?(\?|$)/, /\/marquer[-_]envoye/,
]

function exiger(nom) {
  const valeur = process.env[nom]
  if (!valeur) {
    console.error(`Variable d'environnement ${nom} manquante (voir frontend/e2e/rejeux/README.md).`)
    process.exit(2)
  }
  return valeur
}

/** Numéro de dossier : variable d'environnement, sinon le défaut de la copie de revue. */
export function dossier(nom, defaut) {
  const brut = process.env[nom]
  if (brut) return brut
  if (defaut === undefined || defaut === null) {
    console.error(`Variable d'environnement ${nom} manquante : ce rejeu a besoin d'un dossier précis.`)
    process.exit(2)
  }
  return String(defaut)
}

/**
 * Ouvre un rejeu. `nom` = nom du script (sert au fichier de relevé).
 * Rend `{ page, contexte, preuve, lire, cliquer, capture, brouillon, ouvrir, api, fin }`.
 */
export async function ouvrirRejeu(nom, { taille = 'bureau', tactile = false } = {}) {
  const compte = exiger('COMPTE')
  const motDePasse = exiger('MOT_DE_PASSE')
  mkdirSync(join(SORTIE, 'captures'), { recursive: true })
  const fichier = join(SORTIE, `${nom}.jsonl`)
  writeFileSync(fichier, '')

  const moteur = { chromium, firefox, webkit }[process.env.NAVIGATEUR || 'chromium'] || chromium
  const navigateur = await moteur.launch({
    headless: process.env.AVEC_TETE !== '1',
    ...(process.env.CHEMIN_NAVIGATEUR ? { executablePath: process.env.CHEMIN_NAVIGATEUR } : {}),
  })
  const contexte = await navigateur.newContext({
    baseURL: BASE_FRONT, viewport: TAILLES[taille] || taille, hasTouch: tactile,
    locale: 'fr-FR', timezoneId: 'Africa/Casablanca',
  })
  const page = await contexte.newPage()
  page.setDefaultTimeout(Number(process.env.DELAI_MS || 15_000))

  const incidents = []
  const brouillons = []
  let numero = 0
  let pass = 0
  let total = 0

  await contexte.route('**/*', async (route) => {
    const requete = route.request()
    const methode = requete.method()
    if (methode !== 'GET' && methode !== 'HEAD' && methode !== 'OPTIONS'
        && ECRITURES_INTERDITES.some((motif) => motif.test(new URL(requete.url()).pathname))) {
      incidents.push({ type: 'ecriture_refusee', methode, url: requete.url() })
      return route.abort('blockedbyclient')
    }
    return route.continue()
  })
  page.on('response', (reponse) => {
    if (reponse.status() >= 500) incidents.push({ type: 'http', statut: reponse.status(), url: reponse.url() })
  })
  page.on('pageerror', (erreur) => incidents.push({ type: 'pageerror', texte: String(erreur).slice(0, 300) }))
  page.on('dialog', async (dialogue) => {
    incidents.push({ type: 'dialogue', texte: dialogue.message().slice(0, 200) })
    await dialogue.dismiss().catch(() => {})
  })

  // Connexion par l'écran, comme une personne (même formulaire que auth.setup.js).
  await page.goto('/login')
  await page.getByPlaceholder('Entrez votre identifiant').fill(compte)
  await page.locator('input[type="password"]').fill(motDePasse)
  await page.getByRole('button', { name: 'Se connecter →' }).click()
  await page.waitForURL(/\/(apps|dashboard|calepinage|onboarding)/, { timeout: 60_000 })
  await page.evaluate(() => {
    try { localStorage.setItem('taqinor-pwa-install-dismissed', '1') } catch { /* mode privé */ }
    try { localStorage.setItem('taqinor:welcome:seen:v1', '1') } catch { /* mode privé */ }
  })

  function ecrire(ligne) {
    appendFileSync(fichier, `${JSON.stringify(ligne)}\n`)
    total += 1
    if (ligne.verdict === 'PASS') pass += 1
    console.log(`${ligne.verdict.padEnd(10)} ${ligne.tache} — ${ligne.clause}`)
  }

  /** Capture pleine fenêtre ; rend le chemin relatif à SORTIE. */
  async function capture(etiquette) {
    numero += 1
    const relatif = join('captures', `${nom}-${String(numero).padStart(3, '0')}-${etiquette}.png`
      .replace(/[^\w.\-/]+/g, '_'))
    try {
      await page.screenshot({ path: join(SORTIE, relatif) })
      return relatif
    } catch {
      return null
    }
  }

  /** Texte visible d'un repère, ou `null` s'il n'est pas trouvé dans le délai. */
  async function lire(repere, { delai = 8_000 } = {}) {
    const cible = typeof repere === 'string' ? page.locator(repere) : repere
    try {
      await cible.first().waitFor({ state: 'visible', timeout: delai })
      return (await cible.first().innerText()).replace(/\s+/g, ' ').trim()
    } catch {
      return null
    }
  }

  /**
   * Une preuve = une ligne. `jugement` reçoit l'outillage et rend
   * `{ verdict: 'PASS' | 'FAIL' | 'NON_PROUVE', texte_lu }` (ou lève : NON_PROUVE).
   * Un verdict absent ou inconnu devient NON_PROUVE.
   */
  async function preuve(tache, clause, jugement) {
    let verdict = 'NON_PROUVE'
    let texteLu = null
    let note
    try {
      const rendu = (await jugement()) || {}
      if (['PASS', 'FAIL', 'NON_PROUVE'].includes(rendu.verdict)) verdict = rendu.verdict
      texteLu = rendu.texte_lu ?? null
      note = rendu.note
      if (verdict === 'PASS' && (texteLu === null || texteLu === '')) {
        verdict = 'NON_PROUVE'
        note = 'PASS sans texte lu : refusé par le socle'
      }
    } catch (erreur) {
      note = `exception : ${String(erreur.message || erreur).split('\n')[0].slice(0, 240)}`
    }
    const image = await capture(`${tache}`)
    ecrire({ tache, clause, verdict, texte_lu: texteLu, capture: image, ...(note ? { note } : {}),
      url: page.url().replace(BASE_FRONT, ''), taille: page.viewportSize() })
    return verdict
  }

  /** Verdict d'une attente de texte : PASS si le motif est lu, FAIL si autre chose est lu. */
  function juger(texte, motif, { absent = false } = {}) {
    if (texte === null || texte === undefined) return { verdict: 'NON_PROUVE', texte_lu: null }
    const vu = motif instanceof RegExp ? motif.test(texte) : texte.includes(motif)
    return { verdict: vu !== absent ? 'PASS' : 'FAIL', texte_lu: texte.slice(0, 600) }
  }

  /** Clic gardé : refuse tout libellé d'envoi au client, d'acceptation ou de signature. */
  async function cliquer(repere, options = {}) {
    const cible = (typeof repere === 'string' ? page.locator(repere) : repere).first()
    await cible.waitFor({ state: 'visible', timeout: options.delai || 8_000 })
    const libelle = `${(await cible.innerText().catch(() => '')) || ''} ${(await cible.getAttribute('aria-label').catch(() => '')) || ''}`.trim()
    if (CLICS_INTERDITS.some((motif) => motif.test(libelle))) {
      throw new Error(`clic interdit par le socle des rejeux : « ${libelle} »`)
    }
    await cible.click(options.clic || {})
  }

  /** Déclare un brouillon créé par le rejeu (listé à la fin, jamais supprimé ici). */
  function brouillon(nature, identifiant, detail = '') {
    brouillons.push({ nature, identifiant, detail })
  }

  /** Ouvre une adresse de l'écran et attend le calme réseau (sans échouer s'il ne vient pas). */
  async function ouvrir(chemin) {
    await page.goto(chemin)
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
  }

  /** Lecture seule de l'API avec la session de la page (GET uniquement). */
  async function api(chemin) {
    const reponse = await page.request.get(`${BASE_API}${chemin}`)
    return { statut: reponse.status(), corps: await reponse.json().catch(() => null) }
  }

  async function changerTaille(cle) {
    await page.setViewportSize(TAILLES[cle] || cle)
  }

  async function fin() {
    const resume = { rejeu: nom, preuves: total, pass, autres: total - pass, incidents, brouillons }
    writeFileSync(join(SORTIE, `${nom}.resume.json`), `${JSON.stringify(resume, null, 2)}\n`)
    console.log(`\n${nom} : ${pass} PASS sur ${total} preuves ; ${incidents.length} incident(s).`)
    if (brouillons.length) {
      console.log('Brouillons créés par ce rejeu (à retirer à la main si besoin) :')
      for (const b of brouillons) console.log(`  - ${b.nature} ${b.identifiant} ${b.detail}`)
    } else {
      console.log('Aucun brouillon créé.')
    }
    await navigateur.close()
  }

  return { page, contexte, preuve, juger, lire, cliquer, capture, brouillon, ouvrir, api, changerTaille, fin }
}

/** Enveloppe d'un script : ouvre, joue, ferme toujours, code de sortie 0 (les verdicts sont dans le relevé). */
export async function rejeu(nom, options, corps) {
  const outils = await ouvrirRejeu(nom, options)
  try {
    await corps(outils)
  } catch (erreur) {
    console.error(`Rejeu ${nom} interrompu : ${String(erreur.message || erreur).split('\n')[0]}`)
    process.exitCode = 1
  } finally {
    await outils.fin()
  }
}
