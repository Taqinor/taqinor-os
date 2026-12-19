// Rejeu lot D, script 7 : les preuves qui ENREGISTRENT quelque chose sur la copie de revue (à lancer en dernier).
// Tâches : ACAL1707 (« 2 pans » puis « Enregistrer le calepinage », rouvrir Panneaux), 1735 (« Confirmer » la pente puis
// « Prêt à envoyer ? »), 1710 (variantes par module : aucun rendement dans le résultat), 1714 (variantes puis rail
// « Documents »), 1715 (mode météo lu, puis lecture de l'onglet Production), 1738 (« Générer le devis » : le cadre
// « Confirmer et générer » dit la phrase une fois ; on NE confirme PAS).
// Garde-fou : sans ECRITURES=oui, chaque preuve reste NON_PROUVE et rien n'est enregistré.
// Comptes : ceux que la ligne ACAL1757 nomme pour le parcours et les couturières de la copie de revue (« parcours », « couture »),
// donnés par l'environnement (COMPTE / MOT_DE_PASSE).
// Fenêtre : bureau 1440x900. Durée estimée : 3 à 4 minutes (la relance de simulation de 1715 peut attendre 90 s).
// Dossiers : 1899 (1707, 1735), 1980 (1710), 1974 (1714), 2026 (1715), 1921 (1738).
// Réglage de société : jamais modifié par ce script. ACAL1715 LIT le mode météo ; l'état attendu vient de ETAT_METEO
// (tmy ou pluriannuel). Le basculement est un geste manuel de l'orchestrateur entre deux passages.
// Tout brouillon créé (devis, variantes) est déclaré par brouillon() et listé à la fin.
import { rejeu, dossier } from './_commun.mjs'

await rejeu('lotD-ecritures-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir, brouillon, capture }) => {
  const ecritures = process.env.ECRITURES === 'oui'
  const etatMeteo = process.env.ETAT_METEO || ''
  const idPans = dossier('CALEPINAGE_DEUX_PANS', 1899)
  const idVariantesModules = dossier('CALEPINAGE_VARIANTES_MODULES', 1980)
  const idVariantesRail = dossier('CALEPINAGE_VARIANTES_RAIL', 1974)
  const idMeteo = dossier('CALEPINAGE_METEO', 2026)
  const idSansFacture = dossier('CALEPINAGE_SANS_FACTURE', 1921)
  const refuse = { verdict: 'NON_PROUVE', texte_lu: null, note: 'ECRITURES=oui non donné : la preuve enregistre quelque chose, elle ne tourne pas par défaut' }
  const aller = async (id, query) => {
    await ouvrir(`/calepinage/${id}${query}`)
    await page.locator('[data-testid="cal-coque"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
  }
  const nombrePanneaux = async () => (await lire('[data-testid="cal-panneau-etape"], [data-testid="cal-coque"]'))?.match(/(\d+)\s+panneaux?/i)?.[0] ?? null

  // ---- ACAL1735 : « Confirmer » la pente puis « Prêt à envoyer ? » ne dit plus « jamais confirmée » ----
  await preuve('ACAL1735', `Toit ${idPans} (deux pans à 22°) : « Confirmer » puis « Prêt à envoyer ? » sans « la pente (22°) n'a jamais été confirmée »`, async () => {
    if (!ecritures) return refuse
    await aller(idPans, '?onglet=pente')
    const confirmer = page.locator('[data-testid="cal-toit-pente-confirmer"]').first()
    const dejaConfirmee = !await confirmer.count()
    if (!dejaConfirmee) { await cliquer(confirmer); await page.waitForTimeout(1_500) }
    await aller(idPans, '?onglet=documents')
    const pret = await lire('[data-testid="cal-pret-a-envoyer"]', { delai: 12_000 })
    if (pret === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bloc « Prêt à envoyer ? » introuvable' }
    const phrase = /la pente \(\s*22\s*°\s*\) n.a jamais [ée]t[ée] confirm[ée]e/i.test(pret)
    return { verdict: phrase ? 'FAIL' : 'PASS', texte_lu: `${dejaConfirmee ? 'pente déjà confirmée avant le rejeu' : 'bouton « Confirmer » cliqué'} ; Prêt à envoyer ? : ${pret.slice(0, 260)}` }
  })

  // ---- ACAL1707 : « 2 pans » + « Enregistrer le calepinage » ne change pas le nombre de panneaux ----
  await preuve('ACAL1707', `Toit ${idPans} : « 2 pans » puis « Enregistrer », Panneaux rouvert garde ses panneaux (jamais 15 % ni 246 %)`, async () => {
    if (!ecritures) return refuse
    await aller(idPans, '?onglet=fiches')
    const avant = await nombrePanneaux()
    await aller(idPans, '?onglet=plan')
    const tuile = page.getByRole('button', { name: /^\s*2 pans\s*$/i }).first()
    if (!await tuile.count()) return { verdict: 'NON_PROUVE', texte_lu: `panneaux avant : ${avant}`, note: 'repère incertain : bouton « 2 pans » introuvable (Toit : forme du toit)' }
    await cliquer(tuile)
    await page.waitForTimeout(800)
    const enregistrer = page.getByRole('button', { name: /Enregistrer le calepinage/i }).first()
    if (!await enregistrer.count()) return { verdict: 'NON_PROUVE', texte_lu: `panneaux avant : ${avant}`, note: 'bouton « Enregistrer le calepinage » absent (rien de modifié ?)' }
    await cliquer(enregistrer)
    await page.waitForTimeout(2_500)
    await aller(idPans, '?onglet=fiches')
    const zone = await lire('[data-testid="cal-panneau-etape"], [data-testid="cal-coque"]')
    const apres = zone?.match(/(\d+)\s+panneaux?/i)?.[0] ?? null
    const pourcents = [...new Set((zone || '').match(/\b\d{1,3}\s?%/g) || [])]
    const aberrant = pourcents.some((p) => ['15 %', '15%', '246 %', '246%'].includes(p))
    return { verdict: avant && apres && avant === apres && !aberrant ? 'PASS' : 'FAIL', texte_lu: `panneaux avant : ${avant} ; après : ${apres} ; pourcentages lus : ${pourcents.join(' ') || 'aucun'}` }
  })

  // ---- ACAL1710 : variantes par module, sans rendement dans `result` ----
  await preuve('ACAL1710', `Expert ${idVariantesModules} : « Créer les variantes et comparer » ne sert aucun rendement (annualKwh, kwh, yield) dans les variantes créées`, async () => {
    if (!ecritures) return refuse
    await aller(idVariantesModules, '?onglet=fiches&mode=expert')
    const ouvrirBoite = page.locator('[data-testid="cal-comparer-modules"]').first()
    if (!await ouvrirBoite.count()) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'repère incertain : cal-comparer-modules introuvable en Expert' }
    await cliquer(ouvrirBoite)
    const cases = page.locator('[data-testid^="cal-comparer-module-"][type="checkbox"]')
    await cases.first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {})
    if (await cases.count() < 2) return { verdict: 'NON_PROUVE', texte_lu: `${await cases.count()} module(s) proposé(s)`, note: 'moins de deux modules comparables' }
    await cases.nth(0).check(); await cases.nth(1).check()
    const reponse = page.waitForResponse((r) => /variantes-par-module/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 })
    await cliquer('[data-testid="cal-comparer-modules-valider"]')
    const r = await reponse
    const corps = await r.json().catch(() => null)
    const liste = Array.isArray(corps) ? corps : (corps?.variantes ?? corps?.results ?? [])
    for (const v of liste) if (v?.id) brouillon('variante', v.id, `créée par « Créer les variantes et comparer » sur le calepinage ${idVariantesModules}`)
    const texte = JSON.stringify(liste.map((v) => v?.result ?? v?.resultat ?? null))
    const rendement = /annualKwh|"kwh"|yield|rendement/i.exec(texte)
    return { verdict: r.status() < 300 && liste.length >= 2 && !rendement ? 'PASS' : (rendement ? 'FAIL' : 'NON_PROUVE'), texte_lu: `statut ${r.status()} ; ${liste.length} variante(s) ; clés de rendement dans result : ${rendement ? rendement[0] : 'aucune'} ; result lu : ${texte.slice(0, 200)}` }
  })

  // ---- ACAL1714 : variantes puis rail « Documents » : le panneau est amené dans la vue ----
  await preuve('ACAL1714', `Expert ${idVariantesRail} : deux modules cochés, variantes créées, rail « Documents » : le panneau Documents est dans la vue`, async () => {
    if (!ecritures) return refuse
    await aller(idVariantesRail, '?onglet=fiches&mode=expert')
    const ouvrirBoite = page.locator('[data-testid="cal-comparer-modules"]').first()
    if (!await ouvrirBoite.count()) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'repère incertain : cal-comparer-modules introuvable en Expert' }
    await cliquer(ouvrirBoite)
    const cases = page.locator('[data-testid^="cal-comparer-module-"][type="checkbox"]')
    await cases.first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {})
    if (await cases.count() < 2) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'moins de deux modules comparables' }
    await cases.nth(0).check(); await cases.nth(1).check()
    const reponse = page.waitForResponse((r) => /variantes-par-module/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 }).catch(() => null)
    await cliquer('[data-testid="cal-comparer-modules-valider"]')
    const r = await reponse
    const corps = r ? await r.json().catch(() => null) : null
    for (const v of (Array.isArray(corps) ? corps : (corps?.variantes ?? []))) if (v?.id) brouillon('variante', v.id, `créée sur le calepinage ${idVariantesRail}`)
    await page.waitForTimeout(1_500)
    await cliquer('[data-testid="cal-etape-documents"]')
    await page.waitForTimeout(1_200)
    const m = await page.locator('[data-testid="cal-etape-documents-ecran"], [data-testid="cal-documents-expert"]').first().evaluate((el) => {
      const b = el.getBoundingClientRect()
      return { haut: Math.round(b.top), bas: Math.round(b.bottom), fenetre: window.innerHeight }
    }).catch(() => null)
    if (!m) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'panneau Documents introuvable après le clic sur le rail' }
    return { verdict: m.haut < m.fenetre && m.bas > 0 ? 'PASS' : 'FAIL', texte_lu: `panneau Documents : haut ${m.haut} px, bas ${m.bas} px, fenêtre ${m.fenetre} px ; adresse ${page.url().replace(/^https?:\/\/[^/]+/, '')}` }
  })

  // ---- ACAL1715 : mode météo lu, puis Production (relance de simulation) ----
  await preuve('ACAL1715', `Société en mode météo ${etatMeteo || '(ETAT_METEO non donné)'}, calepinage ${idMeteo} : Production sans « la chaîne ne peut pas démarrer »`, async () => {
    if (!ecritures) return refuse
    await ouvrir('/calepinage/reglages')
    const reglages = await lire('main, body', { delai: 15_000 })
    const ligneMeteo = (reglages || '').match(/.{0,40}m[ée]t[ée]o.{0,120}/i)?.[0] ?? null
    const lu = /pluri[- ]?annuel/i.test(ligneMeteo || '') ? 'pluriannuel' : (/\b(tmy|ann[ée]e type)\b/i.test(ligneMeteo || '') ? 'tmy' : null)
    if (etatMeteo !== 'tmy' || lu !== 'tmy') return { verdict: 'NON_PROUVE', texte_lu: `mode météo lu sur la page de réglages : ${lu ?? 'illisible'} (« ${ligneMeteo ?? 'aucune ligne météo'} ») ; ETAT_METEO=${etatMeteo || 'vide'}`, note: 'la preuve demande la société en mode TMY : basculer le réglage à la main (orchestrateur), relancer avec ETAT_METEO=tmy ; repère incertain : ligne du mode météo' }
    await aller(idMeteo, '?onglet=production')
    const lancer = page.getByRole('button', { name: /(Lancer|Relancer) la simulation|Relancer/i }).first()
    if (await lancer.count()) { await cliquer(lancer); await page.waitForTimeout(8_000) }
    await page.waitForLoadState('networkidle', { timeout: 90_000 }).catch(() => {})
    const zone = await lire('[data-testid="cal-onglet-panneau"], [data-testid="cal-coque"]', { delai: 15_000 })
    if (zone === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const chaine = /la cha[îi]ne ne peut pas d[ée]marrer/i.test(zone)
    return { verdict: chaine ? 'FAIL' : 'PASS', texte_lu: `mode météo lu : ${lu} ; Production : ${zone.slice(0, 260)}`, note: lancer ? undefined : 'aucun bouton de relance trouvé : la lecture porte sur la simulation déjà servie (repère incertain)' }
  })

  // ---- ACAL1738 (dernier) : « Générer le devis » sans facture : on ouvre le cadre, on ne confirme JAMAIS ----
  await preuve('ACAL1738', `Documents ${idSansFacture} (lead sans facture) : le cadre « Confirmer et générer » dit la phrase une seule fois (ni bannière, ni sous-ligne, ni toast)`, async () => {
    if (!ecritures) return refuse
    await aller(idSansFacture, '?onglet=documents')
    const bouton = page.locator('[data-testid="cal-etape-documents-devis"] [data-testid="cal-generer-devis"], [data-testid="cal-generer-devis"]').first()
    if (!await bouton.count()) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Générer le devis » absent (repère incertain)' }
    await cliquer(bouton)
    const cadre = await lire('[data-testid="cal-devis-confirmation-taille"]', { delai: 12_000 })
    if (cadre === null) {
      const lie = await lire('[data-testid="cal-devis-lie-lien"], [data-testid^="cal-ouvrir-devis"]', { delai: 2_000 })
      if (lie) brouillon('devis', '?', `créé par « Générer le devis » du calepinage ${idSansFacture} (le cadre de confirmation était attendu)`)
      return { verdict: 'NON_PROUVE', texte_lu: lie, note: 'cadre « Confirmer et générer » non affiché (le lead a une facture, ou un devis a été créé : vérifier les brouillons)' }
    }
    await page.waitForTimeout(1_200)
    const page_ = (await lire('body')) || ''
    const phrase = /Aucune facture ni taille souhait[ée]e sur le lead/i
    const occurrences = (page_.match(new RegExp(phrase.source, 'gi')) || []).length
    return { verdict: phrase.test(cadre) && occurrences === 1 ? 'PASS' : 'FAIL', texte_lu: `cadre : ${cadre.slice(0, 240)} ; phrase lue ${occurrences} fois dans la page entière`, note: 'le bouton de confirmation n\'est jamais cliqué' }
  })
  await capture('fin-ecritures')
})
