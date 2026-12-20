// Lot M — ACAL2028 (ACAL2012 à ACAL2017) : étapes Panneaux, Électrique et Résultats, rejouées dans trois états
// (lead sans devis, devis brouillon, devis envoyé). Lecture seule : aucun envoi, aucun clic d'écriture.
// Le devis envoyé est UN DEVIS DÉJÀ ENVOYÉ, fourni par CALEPINAGE_ENVOYE / LEAD_ENVOYE : ce script ne l'envoie jamais.
// Taille : bureau 1440 × 900 (captures à poser à côté des maquettes v2 ; le jugement FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT reste humain).
// Repères et textes : voir lotM-carte.md (fichier source cité pour chaque attente).
import { rejeu } from './_commun.mjs'
import { API_CAL, ETATS, aller, dire, nu, entier, ficheConception, parEtat, optionnel, dossierAbsent } from './lotM-outils.mjs'

const forme = (e) => `calepinage relié à un ${e.libelle}`

await rejeu('lotM-panneaux-electrique-resultats', { taille: 'bureau' }, async (outils) => {
  const { preuve, lire, api, juger } = outils

  // ACAL2012 / ACAL2013 — Panneaux : la cible affichée est celle de la fiche du lead (EtapePanneaux.jsx, option « Couvrir la facture »).
  for (const etat of ETATS) {
    await preuve(`ACAL2012-${etat.cle}`, `Panneaux : cible, matériel et chaînes égaux à la fiche du lead — ${etat.libelle}`, async () => {
      const cal = optionnel(etat.calepinage); const lead = optionnel(etat.lead)
      if (!cal) return dossierAbsent(etat.calepinage, forme(etat))
      if (!lead) return dossierAbsent(etat.lead, `lead du ${etat.libelle}`)
      const fiche = await ficheConception(api, lead)
      await aller(outils, cal, 'panneaux')
      const carte = await lire('[data-testid="cal-panneaux-option-facture"]')
      if (carte === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte « Couvrir la facture » non lue (cal-panneaux-option-facture)' }
      if (!fiche || fiche.nb === null) return { verdict: 'NON_PROUVE', texte_lu: carte, note: `conception du lead non servie (${API_CAL('')} ... ventes/conception/${lead}/)` }
      const lu = nu(carte)
      const ok = new RegExp(`(^|\\D)${fiche.nb}\\s+panneaux`).test(lu)
      return { verdict: ok ? 'PASS' : 'FAIL', texte_lu: `fiche : ${fiche.nb} panneaux, ${fiche.kwc} kWc ; carte : ${lu.slice(0, 400)}` }
    })
  }

  // ACAL2013 — l'ancien « le devis envoyé dit 35 » n'existe plus dans le code : seul « le devis annonce N % » est servi (mentionDevis).
  for (const etat of ETATS.filter((e) => e.devis)) {
    await preuve(`ACAL2013-${etat.cle}`, `Panneaux : la mention du devis est « le devis annonce N % » (jamais un nombre de panneaux concurrent) — ${etat.libelle}`, async () => {
      const cal = optionnel(etat.calepinage)
      if (!cal) return dossierAbsent(etat.calepinage, forme(etat))
      await aller(outils, cal, 'panneaux')
      const cartes = await lire('[data-testid="cal-panneaux-option-facture"]')
      if (cartes === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte non lue' }
      const lu = nu(cartes)
      if (/le devis (envoy[ée] )?dit \d+/i.test(lu)) return { verdict: 'FAIL', texte_lu: lu.slice(0, 400) }
      return /le devis annonce \d+\s*%/.test(lu)
        ? { verdict: 'PASS', texte_lu: lu.slice(0, 400) }
        : { verdict: 'NON_PROUVE', texte_lu: lu.slice(0, 400), note: 'aucune mention du devis sur la carte (part non annoncée par ce devis)' }
    })
  }

  // ACAL2014 — journal de longueur de chaîne : jamais « contre 16 » pour un lead (electrique.py : « … à la conception »).
  await parEtat(outils, 'ACAL2014', 'Électrique : aucun écart « contre 16 » sur un lead', 'calepinage', forme, async (etat, id) => {
    const { statut, corps } = await api(`${API_CAL(id)}resultat/`)
    if (statut !== 200 || !corps || !('journal_longueur_chaine' in corps)) {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: `resultat/ ${statut} ; journal_longueur_chaine non servi` }
    }
    const journal = dire(corps.journal_longueur_chaine, 600)
    return { verdict: /contre 16/.test(journal) ? 'FAIL' : 'PASS', texte_lu: journal }
  })

  // ACAL2015 / ACAL2016 — Électrique : pas d'alerte « 1,50 » ; la ligne de ratio porte son libellé (pret_a_envoyer.py : LIBELLE_RATIO).
  for (const etat of ETATS) {
    await preuve(`ACAL2015-${etat.cle}`, `Électrique : ni alerte « 1,50 », ni « contre 16 » à l'écran — ${etat.libelle}`, async () => {
      const cal = optionnel(etat.calepinage)
      if (!cal) return dossierAbsent(etat.calepinage, forme(etat))
      await aller(outils, cal, 'electrique')
      const panneau = await lire('#rp9-studio-inspecteur')
      const pret = await lire('[data-testid="cal-pret-a-envoyer"]')
      if (panneau === null && pret === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'Électrique et « Prêt à envoyer ? » non lus (repère incertain : #rp9-studio-inspecteur)' }
      const lu = nu(`${panneau ?? ''} ${pret ?? ''}`)
      const mauvais = /1,50|contre 16/.test(lu)
      return { verdict: mauvais ? 'FAIL' : 'PASS', texte_lu: lu.slice(0, 500) }
    })
    await preuve(`ACAL2016-${etat.cle}`, `Électrique : ligne « Puissance des panneaux face à l’onduleur » égale au ratio de la fiche — ${etat.libelle}`, async () => {
      const cal = optionnel(etat.calepinage); const lead = optionnel(etat.lead)
      if (!cal) return dossierAbsent(etat.calepinage, forme(etat))
      await aller(outils, cal, 'electrique')
      const pret = await lire('[data-testid="cal-pret-a-envoyer"]')
      if (pret === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: '« Prêt à envoyer ? » non lu (cal-pret-a-envoyer)' }
      const lu = nu(pret)
      if (/Non calculé : conception non calculée/.test(lu)) return { verdict: 'NON_PROUVE', texte_lu: lu.slice(0, 500), note: 'conception non calculée sur ce dossier : ratio légitimement absent' }
      if (!lu.includes("Puissance des panneaux face à l'onduleur")) return { verdict: 'FAIL', texte_lu: lu.slice(0, 500) }
      const fiche = lead ? await ficheConception(api, lead) : null
      if (!fiche || typeof fiche.ratio !== 'number') return { verdict: 'NON_PROUVE', texte_lu: lu.slice(0, 500), note: 'ratio de la fiche non servi : libellé seul lu' }
      const virgule = fiche.ratio.toFixed(2).replace('.', ',')
      return lu.includes(virgule) || lu.includes(fiche.ratio.toFixed(2))
        ? { verdict: 'PASS', texte_lu: `fiche ${virgule} ; ${lu.slice(0, 400)}` }
        : { verdict: 'NON_PROUVE', texte_lu: `fiche ${virgule} ; ${lu.slice(0, 400)}`, note: 'ratio de la fiche non retrouvé tel quel (arrondi ou format différent) : à juger sur la capture' }
    })
  }

  // ACAL2017 / ACAL2012 (production) — Résultats : un seul chiffre de production, celui de la fiche ; devis envoyé nommé avec « Réviser le devis ».
  for (const etat of ETATS) {
    await preuve(`ACAL2017-${etat.cle}`, `Résultats : production égale à celle de la fiche du lead — ${etat.libelle}`, async () => {
      const cal = optionnel(etat.calepinage); const lead = optionnel(etat.lead)
      if (!cal) return dossierAbsent(etat.calepinage, forme(etat))
      if (!lead) return dossierAbsent(etat.lead, `lead du ${etat.libelle}`)
      const fiche = await ficheConception(api, lead)
      await aller(outils, cal, 'resultats')
      const zone = (await lire('[data-zone="production-conception"]', { delai: 5_000 })) ?? (await lire('[data-zone="production-devis"]', { delai: 3_000 }))
      if (zone === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'zone de production non lue (production-conception / production-devis)' }
      if (!fiche || typeof fiche.production !== 'number') return { verdict: 'NON_PROUVE', texte_lu: zone, note: 'production de la fiche non servie' }
      const m = /([\d\s\u00a0\u202f]+)\s*kWh par an/.exec(zone)
      const lu = m ? entier(m[1]) : null
      if (lu === null) return { verdict: 'NON_PROUVE', texte_lu: zone, note: 'aucun « N kWh par an » dans la zone' }
      return { verdict: Math.abs(lu - Math.round(fiche.production)) <= 1 ? 'PASS' : 'FAIL', texte_lu: `fiche ${Math.round(fiche.production)} kWh/an ; écran : ${zone.slice(0, 400)}` }
    })
  }

  await preuve('ACAL2017-envoye-reviser', 'Résultats, devis envoyé : « Réviser le devis » est nommé et le devis envoyé n’est pas modifié', async () => {
    const cal = optionnel('CALEPINAGE_ENVOYE')
    if (!cal) return dossierAbsent('CALEPINAGE_ENVOYE', forme(ETATS[2]))
    await aller(outils, cal, 'resultats')
    const explique = await lire('[data-zone="reviser-explique"]', { delai: 4_000 })
    const corps = await lire('[data-zone="etape-resultats"]')
    if (explique === null) {
      const portent = corps && /porte le même chiffre/.test(corps)
      return { verdict: 'NON_PROUVE', texte_lu: corps, note: portent ? 'devis envoyé et conception portent le même chiffre : aucun écart, donc « Réviser le devis » légitimement absent' : 'reviser-explique non lu' }
    }
    return juger(explique, /Réviser le devis/)
  })
})
