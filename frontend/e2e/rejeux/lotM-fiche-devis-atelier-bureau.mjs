// Lot M — ACAL2029 (ALEA71, ACAL2021, ADEV152, AGEN11, ACAL2022, ACAL2023, ADEV153, AGEN12, ACAL2019, ACAL2020) :
// une même production à la fiche du lead, à l'écran devis, dans l'atelier, dans « Montrer au client » et à Résultats,
// dans trois états (lead sans devis, devis brouillon, devis envoyé). Lecture seule : aucun envoi, aucun clic d'écriture.
// Le devis envoyé est un devis DÉJÀ ENVOYÉ (DEVIS_ENVOYE / CALEPINAGE_ENVOYE / LEAD_ENVOYE) ; ce script ne l'envoie jamais.
// Taille : bureau 1440 × 900. Repères et textes : voir lotM-carte.md.
import { rejeu } from './_commun.mjs'
import { ETATS, aller, nu, entier, texteCorps, ficheConception, optionnel, dossierAbsent } from './lotM-outils.mjs'

const lireProduction = (texte) => {
  const m = /([\d\s\u00a0\u202f]+)\s*kWh\s*(?:par an|\/\s*an)/.exec(texte ?? '')
  return m ? entier(m[1]) : null
}

await rejeu('lotM-fiche-devis-atelier', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, lire, api, ouvrir, juger } = outils

  for (const etat of ETATS) {
    const lead = optionnel(etat.lead); const cal = optionnel(etat.calepinage); const devis = etat.devis ? optionnel(etat.devis) : null

    // ALEA71 / ACAL2021 — fiche du lead : carte « conception » (CarteConception.jsx), production et taille égales à la conception.
    await preuve(`ALEA71-${etat.cle}`, `Fiche du lead : « Production : N kWh/an » et taille de la carte conception — ${etat.libelle}`, async () => {
      if (!lead) return dossierAbsent(etat.lead, `lead du ${etat.libelle}`)
      const fiche = await ficheConception(api, lead)
      await ouvrir(`/crm/leads/${lead}`)
      const carte = await lire('[data-testid="carte-conception"]')
      if (carte === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte-conception non lue (fiche du lead)' }
      if (!fiche || typeof fiche.production !== 'number') return { verdict: 'NON_PROUVE', texte_lu: carte, note: 'conception du lead non servie ou non calculée' }
      const lu = lireProduction(carte)
      const taille = fiche.nb === null ? true : new RegExp(`(^|\\D)${fiche.nb}\\s+panneaux`).test(nu(carte))
      if (lu === null) return { verdict: 'NON_PROUVE', texte_lu: carte, note: 'aucune ligne « Production : N kWh/an » dans la carte' }
      return { verdict: Math.abs(lu - Math.round(fiche.production)) <= 1 && taille ? 'PASS' : 'FAIL', texte_lu: `fiche ${Math.round(fiche.production)} kWh/an, ${fiche.nb} panneaux ; carte : ${carte.slice(0, 400)}` }
    })

    // ADEV152 / AGEN11 — écran devis : la production du devis reprend la conception (jamais « N/A » ni « calcul en cours… » figé).
    if (etat.devis) {
      await preuve(`ADEV152-${etat.cle}`, `Écran devis : la production affichée est celle de la conception (ni « N/A », ni « calcul en cours… » figé) — ${etat.libelle}`, async () => {
        if (!devis) return dossierAbsent(etat.devis, `identifiant du ${etat.libelle}`)
        const fiche = lead ? await ficheConception(api, lead) : null
        await ouvrir(`/ventes/devis/${devis}`)
        await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
        await page.waitForTimeout(3_000)
        const corps = await texteCorps(page)
        const lu = lireProduction(corps)
        const figé = /calcul en cours…/.test(corps)
        if (figé) return { verdict: 'FAIL', texte_lu: corps.slice(0, 400), note: '« calcul en cours… » encore affiché après 3 s' }
        if (lu === null || !fiche || typeof fiche.production !== 'number') return { verdict: 'NON_PROUVE', texte_lu: corps.slice(0, 300), note: 'production du devis ou de la fiche non lue : à juger sur la capture' }
        return { verdict: Math.abs(lu - Math.round(fiche.production)) <= 1 ? 'PASS' : 'FAIL', texte_lu: `fiche ${Math.round(fiche.production)} ; devis ${lu}` }
      })

      // AGEN12 — bandeau de conception sur le devis : variante attendue selon l'état ; on ne clique JAMAIS sur le bouton du bandeau.
      await preuve(`AGEN12-${etat.cle}`, `Écran devis : le bandeau de conception dit la bonne variante, sans bouton cliqué — ${etat.libelle}`, async () => {
        if (!devis) return dossierAbsent(etat.devis, `identifiant du ${etat.libelle}`)
        await ouvrir(`/ventes/devis/${devis}`)
        const variantes = ['bandeau-conception-envoye', 'bandeau-conception-suivi', 'bandeau-conception']
        for (const v of variantes) {
          const t = await lire(`[data-testid="${v}"]`, { delai: v === variantes[0] ? 6_000 : 1_000 })
          if (t === null) continue
          const texte = nu(t)
          if (etat.cle === 'envoye' && v !== 'bandeau-conception-envoye') return { verdict: 'FAIL', texte_lu: texte, note: 'un devis envoyé ne doit pas proposer « Mettre à jour » / « Recharger »' }
          if (etat.cle === 'envoye') return juger(texte, /ce devis ne bouge pas/)
          return v === 'bandeau-conception-envoye' ? { verdict: 'FAIL', texte_lu: texte } : { verdict: 'PASS', texte_lu: texte }
        }
        return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucun bandeau : la conception du lead n’a pas changé depuis ce devis (cas légitime) ; il faut un lead dont la conception a changé' }
      })
    }

    // ACAL2023 — « Montrer au client » : la tuile de production reprend la conception (partiesClient.jsx : client-tuile-kwh).
    await preuve(`ACAL2023-${etat.cle}`, `« Montrer au client » : la tuile de production égale la fiche, jamais un chiffre inventé — ${etat.libelle}`, async () => {
      if (!cal) return dossierAbsent(etat.calepinage, `calepinage relié à un ${etat.libelle}`)
      const fiche = lead ? await ficheConception(api, lead) : null
      await ouvrir(`/calepinage/${cal}/client`)
      const tuiles = await lire('[data-testid="client-tuiles"]')
      if (tuiles === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'client-tuiles non lu' }
      if (/calcul en cours/.test(tuiles)) return { verdict: 'NON_PROUVE', texte_lu: tuiles, note: 'conception en cours de calcul : « calcul en cours » est la bonne tuile, rejouer plus tard' }
      const lu = lireProduction(tuiles) ?? entier((await lire('[data-testid="client-tuile-kwh"]')) ?? '')
      if (lu === null || !fiche || typeof fiche.production !== 'number') return { verdict: 'NON_PROUVE', texte_lu: tuiles, note: 'tuile de production ou fiche non lue : à juger sur la capture' }
      return { verdict: Math.abs(lu - Math.round(fiche.production)) <= 1 ? 'PASS' : 'FAIL', texte_lu: `fiche ${Math.round(fiche.production)} ; client ${tuiles.slice(0, 300)}` }
    })

    // ACAL2029 (atelier + Résultats) — la même production à l'atelier, étape Résultats.
    await preuve(`ACAL2022-${etat.cle}`, `Atelier, Résultats : même production que la fiche, sans « hors ligne » — ${etat.libelle}`, async () => {
      if (!cal) return dossierAbsent(etat.calepinage, `calepinage relié à un ${etat.libelle}`)
      const fiche = lead ? await ficheConception(api, lead) : null
      await aller(outils, cal, 'resultats')
      const zone = (await lire('[data-zone="production-conception"]', { delai: 5_000 })) ?? (await lire('[data-zone="production-devis"]', { delai: 3_000 }))
      if (zone === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'zone de production non lue' }
      const corps = await texteCorps(page)
      if (/valeurs du dernier calcul, hors ligne/.test(corps)) return { verdict: 'FAIL', texte_lu: zone, note: 'l’atelier se dit hors ligne alors que la pile répond' }
      const lu = lireProduction(zone)
      if (lu === null || !fiche || typeof fiche.production !== 'number') return { verdict: 'NON_PROUVE', texte_lu: zone, note: 'production non lue' }
      return { verdict: Math.abs(lu - Math.round(fiche.production)) <= 1 ? 'PASS' : 'FAIL', texte_lu: `fiche ${Math.round(fiche.production)} ; atelier ${zone.slice(0, 300)}` }
    })
  }

  // ADEV153 — la phrase « pourquoi » du dernier recalcul (declencheur.raison) est lue sur la carte (carte-conception-historique).
  for (const etat of ETATS) {
    await preuve(`ADEV153-${etat.cle}`, `Fiche du lead : la phrase « pourquoi » du dernier recalcul est dite — ${etat.libelle}`, async () => {
      const lead = optionnel(etat.lead)
      if (!lead) return dossierAbsent(etat.lead, `lead du ${etat.libelle}`)
      await ouvrir(`/crm/leads/${lead}`)
      const histo = await lire('[data-testid="carte-conception-historique"]', { delai: 5_000 })
      if (histo === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'aucune phrase « pourquoi » : aucun recalcul sur ce dossier (changer la facture d’hiver est un geste manuel, voir la carte)' }
      return { verdict: 'PASS', texte_lu: histo.slice(0, 400) }
    })
  }

  // ACAL2019 / ACAL2020 — consommation : l'avis « Consommation lue sur la conception du lead … jamais recalculés ici »
  // (consommation.py : AVIS_CONSO_DU_RELEVE). Repère de l'étape non confirmé : on cherche le texte dans toute la page de l'étape.
  for (const etat of ETATS) {
    await preuve(`ACAL2020-${etat.cle}`, `Consommation : l'avis « Consommation lue sur la conception du lead » est dit — ${etat.libelle}`, async () => {
      const cal = optionnel(etat.calepinage)
      if (!cal) return dossierAbsent(etat.calepinage, `calepinage relié à un ${etat.libelle}`)
      const cle = optionnel('ETAPE_CONSOMMATION') ?? 'consommation'
      await aller(outils, cal, cle)
      const corps = await texteCorps(page)
      const vu = /Consommation lue sur la conception du lead \(version \d+\)/.test(corps)
      return vu
        ? { verdict: 'PASS', texte_lu: (/Consommation lue sur la conception du lead[^.]*\.[^.]*\./.exec(corps) || [''])[0].slice(0, 400) }
        : { verdict: 'NON_PROUVE', texte_lu: corps.slice(0, 200), note: `avis non trouvé : clé d’étape « ${cle} » non confirmée (variable ETAPE_CONSOMMATION) ou relevé absent` }
    })
  }
})
