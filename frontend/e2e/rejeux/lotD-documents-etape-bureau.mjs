// Rejeu lot D, script 2 : l'étape « Documents » de l'atelier, un dossier après l'autre.
// Tâches : ACAL1702 (carte du rapport), 1703 (trois « Régler »), 1723 (carte du schéma : aperçu puis
// téléchargement, lus par la réponse HTTP), 1724 (carte de la note de calcul), 1725 (hauteur de « Prêt à envoyer ? »).
// Compte : celui que la ligne ACAL1757 nomme pour les documents (compte « docs » de la copie de revue),
// donné par l'environnement (COMPTE / MOT_DE_PASSE).
// Fenêtre : bureau 1440x900. Durée estimée : 1 minute.
// Dossiers (calepinages de la copie de revue citée par le plan) : 1945, 1952, 1947, 1936.
// Ordre : lectures seules d'abord ; les trois clics « Régler » de 1703 (navigation seule, rien n'est enregistré)
// viennent en dernier. Aucun envoi, aucune acceptation : aucune des actions ne passe par un libellé interdit.
import { rejeu, dossier } from './_commun.mjs'

await rejeu('lotD-documents-etape-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir }) => {
  const idPret = dossier('CALEPINAGE_DOCUMENTS_PRET', 1945)
  const idSansSimulation = dossier('CALEPINAGE_SANS_SIMULATION', 1952)
  const idNote = dossier('CALEPINAGE_NOTE_CALCUL', 1947)
  const idSchema = dossier('CALEPINAGE_SCHEMA', 1936)

  const ecranDocuments = async (id) => {
    await ouvrir(`/calepinage/${id}?onglet=documents`)
    return lire('[data-testid="cal-etape-documents-ecran"]', { delai: 20_000 })
  }
  const carte = (cle) => page.locator(`[data-testid="cal-docs-carte"][data-document="${cle}"]`)

  // ---- ACAL1725 : « Prêt à envoyer ? » sans défilement interne, groupes à 0 point repliés (1945, bureau) ----
  if (await ecranDocuments(idPret) === null) {
    await preuve('ACAL1725', `Documents ${idPret} : « Prêt à envoyer ? » visible`, async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: 'écran Documents introuvable (cal-etape-documents-ecran)' }))
  } else {
    await preuve('ACAL1725', `Documents ${idPret} à 1440x900 : groupes visibles, aucun défilement interne, groupes à 0 point repliés (« Électrique — N bons »)`, async () => {
      const zone = page.locator('[data-testid="cal-pret-a-envoyer"]').first()
      await zone.waitFor({ state: 'visible', timeout: 10_000 })
      const mesure = await zone.evaluate((el) => {
        const defilants = []
        for (let n = el; n && n !== document.body; n = n.parentElement) {
          const style = getComputedStyle(n)
          if (/(auto|scroll)/.test(style.overflowY) && n.scrollHeight > n.clientHeight + 1) defilants.push(`${n.getAttribute('data-testid') || n.tagName}:${n.scrollHeight}>${n.clientHeight}`)
        }
        return { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, defilants }
      })
      const groupes = await lire('[data-testid="cal-pret-groupes"]')
      const replie = groupes ? /[ÉE]lectrique\s*[—-]\s*\d+\s+bons?/i.exec(groupes) : null
      const ok = mesure.scrollHeight <= mesure.clientHeight + 1 && mesure.defilants.length === 0 && Boolean(replie)
      return {
        verdict: groupes === null ? 'NON_PROUVE' : (ok ? 'PASS' : 'FAIL'),
        texte_lu: `hauteur du bloc ${mesure.clientHeight} px, contenu ${mesure.scrollHeight} px, conteneurs défilants au-dessus : ${mesure.defilants.join(', ') || 'aucun'} ; groupe replié lu : ${replie ? replie[0] : 'aucun « Électrique — N bons »'} ; groupes : ${(groupes || '').slice(0, 300)}`,
      }
    })
  }

  // ---- ACAL1702 : la carte du rapport d'étude sans simulation est grisée avec un motif (1952) ----
  if (await ecranDocuments(idSansSimulation) === null) {
    await preuve('ACAL1702', `Documents ${idSansSimulation} : carte du rapport`, async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: 'écran Documents introuvable' }))
  } else {
    await preuve('ACAL1702', `Documents ${idSansSimulation} sans simulation : carte du rapport grisée avec un motif (ou rapport servi, voir le PDF en page 3)`, async () => {
      const c = carte('rapport_etude')
      await c.first().waitFor({ state: 'visible', timeout: 10_000 })
      const dispo = await c.first().getAttribute('data-disponible')
      const motif = await lire('[data-testid="cal-docs-motif-rapport_etude"]', { delai: 2_500 })
      if (motif) return { verdict: 'PASS', texte_lu: `data-disponible=${dispo} ; motif lu : ${motif}`, note: 'carte grisée avec un motif ; le cas « rapport servi » se lit dans lotD-pdf-api-bureau (ACAL1702)' }
      return { verdict: 'NON_PROUVE', texte_lu: `data-disponible=${dispo} ; aucun motif visible : ${(await c.first().innerText()).replace(/\s+/g, ' ').slice(0, 200)}`, note: 'carte non grisée : la preuve est alors dans le PDF (page 3 sans « Production non simulée »)' }
    })
  }

  // ---- ACAL1724 : la note de calcul d'un dossier sans simulation dit « il manque le calcul : lancez la simulation » (1947) ----
  if (await ecranDocuments(idNote) === null) {
    await preuve('ACAL1724', `Documents ${idNote} : carte de la note de calcul`, async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: 'écran Documents introuvable' }))
  } else {
    await preuve('ACAL1724', `Documents ${idNote} : carte de la note de calcul « Conception enregistrée — il manque le calcul : lancez la simulation »`, async () => {
      const texte = await lire('[data-testid="cal-docs-carte"][data-document="note_calcul"]')
      const autres = await lire('[data-testid="cal-docs-carte"][data-document="rapport_etude"]', { delai: 2_000 })
      const verdict = juger(texte, /Conception enregistr[ée]e\s*[—-]\s*il manque le calcul\s*:\s*lancez la simulation/i)
      return { ...verdict, note: `carte du rapport, pour comparer la phrase : ${(autres || '').slice(0, 200)}` }
    })
  }

  // ---- ACAL1723 : aperçu puis téléchargement du schéma (1936) ; la réponse HTTP lue, rien n'est envoyé ----
  if (await ecranDocuments(idSchema) === null) {
    await preuve('ACAL1723', `Documents ${idSchema} : carte du schéma`, async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: 'écran Documents introuvable' }))
  } else {
    const reponses = []
    page.on('response', (r) => { if (/schema-unifilaire\.pdf/.test(r.url())) reponses.push({ statut: r.status(), type: r.headers()['content-type'] || '', url: r.url().replace(/^https?:\/\/[^/]+/, '') }) })
    await preuve('ACAL1723', `Documents ${idSchema} : carte « schéma » : Aperçu puis Télécharger servent le schéma unifilaire PDF ; « Plan de câblage » reste à côté`, async () => {
      const c = carte('schema')
      await c.first().waitFor({ state: 'visible', timeout: 10_000 })
      const texteCarte = (await c.first().innerText()).replace(/\s+/g, ' ')
      const apercu = page.locator('[data-testid="cal-docs-apercu-schema"]')
      if (await apercu.count()) { await cliquer(apercu); await page.waitForTimeout(2_500) }
      const telecharger = page.locator('[data-testid="cal-docs-telecharger-schema"]')
      if (await telecharger.count()) { await cliquer(telecharger); await page.waitForTimeout(2_500) }
      const cablage = await lire('[data-testid="cal-docs-plan-cablage-schema"]', { delai: 2_500 })
      const reponse = reponses.at(-1)
      if (!reponse) return { verdict: 'NON_PROUVE', texte_lu: `carte : ${texteCarte.slice(0, 200)}`, note: 'aucune réponse « schema-unifilaire.pdf » vue (repère incertain : boutons Aperçu / Télécharger)' }
      const ok = reponse.statut === 200 && /pdf/i.test(reponse.type) && Boolean(cablage)
      return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: `réponse ${reponse.statut} ${reponse.type} sur ${reponse.url} ; pièce « plan de câblage » : ${cablage ?? 'absente'} ; carte : ${texteCarte.slice(0, 160)}` }
    })
  }

  // ---- ACAL1703 (dernier : navigation seule) : trois clics « Régler » du dossier 1945 ----
  const lignesRegler = [
    { libelle: /Obstacles dans leur pan/i, nom: 'Obstacles dans leur pan', attendu: (url, etape) => etape === 'toit', but: 'ouvre le Toit (objets du site)' },
    { libelle: /Mat[ée]riel [ée]lectrique d[ée]sign[ée]/i, nom: 'Matériel électrique désigné', attendu: (url) => /onglet=materiel-electrique/.test(url), but: "ouvre l'onglet materiel-electrique" },
    { libelle: /pertes/i, nom: 'ligne des pertes', attendu: (url) => /\/calepinage\/reglages/.test(url), but: 'ouvre les réglages de calepinage à la section' },
  ]
  for (const ligne of lignesRegler) {
    if (await ecranDocuments(idPret) === null) {
      await preuve('ACAL1703', `Documents ${idPret} : « Régler » de ${ligne.nom}`, async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: 'écran Documents introuvable' }))
      continue
    }
    await preuve('ACAL1703', `Documents ${idPret} : « Régler » de « ${ligne.nom} » ${ligne.but}`, async () => {
      const cible = page.locator('[data-testid^="cal-pret-ligne-"]').filter({ hasText: ligne.libelle }).first()
      if (!await cible.count()) return { verdict: 'NON_PROUVE', texte_lu: null, note: `ligne « ${ligne.nom} » absente (point déjà réglé ou groupe replié ?)` }
      const bouton = cible.locator('[data-testid^="cal-pret-regler-"]').first()
      if (!await bouton.count()) return { verdict: 'NON_PROUVE', texte_lu: (await cible.innerText()).replace(/\s+/g, ' ').slice(0, 200), note: 'pas de bouton « Régler » sur cette ligne (repère incertain : ligne repliée)' }
      await cliquer(bouton)
      await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
      await page.waitForTimeout(800)
      const url = page.url().replace(/^https?:\/\/[^/]+/, '')
      const etape = await page.locator('[data-testid="cal-coque"]').first().getAttribute('data-etape').catch(() => null)
      const titre = await lire('[data-testid="cal-panneau-etape-titre"], h1, h2', { delai: 2_500 })
      return { verdict: ligne.attendu(url, etape) ? 'PASS' : 'FAIL', texte_lu: `adresse ${url} ; étape ${etape ?? 'n/a'} ; titre lu : ${titre ?? 'n/a'}` }
    })
  }
})
