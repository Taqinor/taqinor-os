// SPL48 — LA COMPOSITION DU GÉNÉRATEUR, déplacée telle quelle de
// DevisGenerator.jsx : `buildDimensionnementAvec`,
// `appliquerCompositionServeur`, `handleAutoFill` (jamais d'`await confirm()`
// dedans : invariant gardé par le verbatim), `appliquerTailleDimensionnement`,
// `recalculerDimensionnement` et l'effet de recalcul. Corps verbatim ; `ctx`
// porte, nom par nom, ce que le corps lit du composant.
import { roleLabel, tauxTvaOf, tauxTvaOuDefaut, ttcExactFromHt } from '../../../../features/ventes/solar'
import { lignesDepuisKit } from '../../../../features/ventes/quote/etudeMarcheBloc'
import { tailleAutoRemplirPompage } from '../../../../features/ventes/quote/reouverture'
import { laisserLeServeurChoisirLeWatt, motifRefusComposition, usePanneauParDefautDepart } from '../../../../features/ventes/quote/panneauDefautEcran'
import { phraseReductionOptionAvec } from '../../../../features/ventes/quote/forfaitsPanneau'
import { DIMENSIONNEMENT_PRET, issueRecalculDimensionnement } from '../../../../features/ventes/quote/paireDimensionnement'
import { refusAutoRemplirPompage } from '../../../../features/ventes/etudePompagePreviewPur'
import {
  SCENARIO_AVEC, SCENARIO_LES_DEUX, tailleDemandeeParLead, causeNbPanneauxPourComposition, toucheNbPanneauxPourComposition,
} from '../../../../features/ventes/quote/sizingReducer'
import ventesApi from '../../../../api/ventesApi'
import fieldLabels from '../../../../features/crm/workspace/fieldLabels'
import { formatKwc, formatNumber } from '../../../../lib/format'
import {
  corpsCiDepuisProfil, lignesDepuisCompositionCi, avertissementsCompositionCi,
} from '../../../../features/ventes/quote/profilCi'
import { createElement, Fragment, useEffect, useRef, useState } from 'react'
import { APERCU_INDISPONIBLE } from './useConceptionEcran'
import { Link } from 'react-router-dom'

// ADEV84 — l'avertissement « devis incomplet » : chaque poste est un lien (Stock
// pour un article, Paramètres pour une prestation C&I), puis les postes « à
// chiffrer après visite » (hors total). Un nœud React dans `errors.autofill`
// (la carte l'affiche dans un <span>) ; `null` quand il n'y a rien à dire.
export function avertissementCompositionCi(composition) {
  const { aRenseigner, aChiffrerVisite } = avertissementsCompositionCi(composition)
  const liste = (items) => items.flatMap((it, i) => [
    i > 0 ? ', ' : null,
    createElement(Link, { key: it.nom, to: it.lien, className: 'underline' }, it.nom),
  ])
  const parties = []
  if (aRenseigner.length) {
    parties.push(createElement('span', { key: 'prix' }, 'Prix à renseigner : ',
      ...liste(aRenseigner), ' — devis incomplet.'))
  }
  if (aChiffrerVisite.length) {
    parties.push(createElement('span', { key: 'visite' },
      `${parties.length ? ' ' : ''}À chiffrer après visite : ${aChiffrerVisite.join(', ')}.`))
  }
  return parties.length ? createElement(Fragment, null, ...parties) : null
}

// ACAL1211 — règle maison « une erreur pointe le champ fautif » : le refus du serveur (`{detail, field}`) garde son
// texte et gagne le libellé EXACT du champ de la fiche du lead (`fieldLabels`) avec un lien vers la fiche. Un champ
// inconnu de la fiche (ex. `dimensionnement`) laisse le texte du serveur seul.
export function refusAvecChamp(detail, champ, leadId) {
  const libelle = fieldLabels[champ]?.label
  if (!libelle) return detail
  return createElement(Fragment, null, detail, ' Champ à remplir : « ', libelle, ' »',
    leadId ? createElement(Fragment, null, ' — ',
      createElement(Link, { to: `/crm/leads/${leadId}`, className: 'underline' }, 'ouvrir la fiche du lead')) : null, '.')
}

const MESSAGE_MOTEUR_MUET = 'Le serveur n’a pas rendu le dimensionnement à temps : '
const MESSAGE_ETUDE_EN_COURS = 'Dimensionnement en cours… le remplissage suivra dès qu’il est prêt.'
const MESSAGE_LEAD_EN_COURS = 'Lead en cours de chargement — réessayez dans un instant.'
const MESSAGE_LIGNE_PERIMEE = 'Pas à jour : cette ligne vient d’un ancien calcul, rien n’a été composé. « Réessayer » puis choisissez la taille.'
const MESSAGE_LIGNE_EN_COURS = 'Dimensionnement en cours… rien n’a été composé : choisissez la taille quand il est prêt.'

// On ne compose JAMAIS sur un calcul périmé sans le dire : `attente` retient le clic (calcul en cours), `muette`
// le refuse (panne, refus, ou étude qui ne répond pas aux entrées à l'écran). Une taille saisie ou demandée passe.
function gardeTaille({ modeInstallation, sizing, roi, chargement, kwp, lead }) {
  const residentiel = modeInstallation === 'residentiel'
  const libre = residentiel && !toucheNbPanneauxPourComposition(sizing)
  const perimee = libre && roi?.aJour === false
  return {
    // Sans lead ni `roi`, aucun appel moteur ne part : attendre serait sans fin — le clic dit ce qui manque.
    attente: residentiel && ((!!sizing?.attenteMoteur && (!!roi || !!lead)) || (perimee && !!chargement)),
    muette: perimee || (libre && !!sizing?.motifMoteur && (!!roi?.reessayer || kwp > 0)),
  }
}

// « Appliquer cette taille » sur un tableau qui ne répond pas à l'écran : la phrase qui le dit, sinon `null`.
function refusLigne(roi, chargement) {
  if (roi?.aJour === false && chargement) return MESSAGE_LIGNE_EN_COURS
  return roi?.gardee || roi?.aJour === false ? MESSAGE_LIGNE_PERIMEE : null
}

// La phrase du clic qui n'a rien rempli : la cause du serveur, sinon « pas à temps » ; lien s'il y a à rejouer.
function phraseEchec(message, rejouer) {
  const motif = message && message !== APERCU_INDISPONIBLE ? `${message.replace(/[\s.]+$/, '')} : ` : MESSAGE_MOTEUR_MUET
  return createElement(Fragment, null, `${motif}rien n’a été rempli. `,
    rejouer ? createElement('button', { type: 'button', className: 'underline', onClick: rejouer }, 'Réessayer') : null)
}

export function useCompositionEcran(ctx) {
  const {
    produits, setErrors, dispatchSizing, panelW, scenario, modeInstallation, structureType,
    structureProduitId, recalcDimTick, setPompageAutoFilled, setOnduleursIncomplets,
    setAutoFillLoading, setCompositionErreur, profilCi, horsReseau, kwp, selectedLead,
    etudeHoraireDonnees, etudeHoraireChargement, marcheCi, ctxProfilCi, apercuCi, resolveKwcAvec,
    recomposerLignes, avecQuantitesFigees, apercuPompage, tvaStandard, sizing, lines,
    editId, leadAttendu = null, roi = null, phaseSansLead,
  } = ctx
  // D-ACAL-169 — le panneau par défaut de la société : UNE lecture à l'ouverture d'un devis NEUF
  // (jamais d'un devis rouvert), qui pose la puissance de départ (précédence : `ETAT_INITIAL.panelW`,
  // sizingReducer.js). Ne bloque jamais l'écran ; rendu à l'écran pour l'indication sous le champ.
  const panneauDefaut = usePanneauParDefautDepart({ editId, dispatchSizing })

  // U3COMPOSE — l'optimum AXE BATTERIE envoyé au dry-run serveur : même
  // précédence que `resolveKwcAvec` ci-dessus (le moteur horaire serveur
  // prime), sans jamais inventer un nombre de panneaux hors d'une dérivation
  // réelle (repli sur la conversion kWc→panneaux du wattage saisi).
  const buildDimensionnementAvec = (kwpAvec) => {
    const backendAvec = etudeHoraireDonnees?.dimensionnement?.recommandation_avec
    const panelWNum = parseFloat(panelW) || 710
    // QJR37 — le moteur horaire (recommandation/recommandation_avec) émet la
    // clé `panneaux` (vérifié contre apps/ventes/contract_samples/
    // etude_horaire.json : "recommandation_avec": {"panneaux": 17, …}), jamais
    // `nb_panneaux` — cette dernière n'existe QUE côté REQUÊTE de
    // POST /ventes/devis/composition/ (contract_samples/devis_composition.json,
    // champ d'entrée `dimensionnement_avec: {nb_panneaux?, kwc?, …}`), une
    // forme différente qu'on continue de PRODUIRE ci-dessous inchangée.
    const nbPanneauxAvec = Number(backendAvec?.panneaux) > 0
      ? Math.round(Number(backendAvec.panneaux))
      : Math.round((kwpAvec * 1000) / panelWNum)
    const dims = { nb_panneaux: nbPanneauxAvec, kwc: kwpAvec }
    const battKwh = Number(backendAvec?.batterie_kwh)
    if (battKwh > 0) dims.batterie_kwh = battKwh
    return dims
  }

  // U3COMPOSE — mappe la réponse du dry-run serveur (contract_samples/
  // devis_composition.json) vers les lignes éditables de l'écran. Le HT
  // (`prix_unitaire_ht`) fait foi — c'est le prix RÉEL en base — mais le TTC
  // affiché est RE-DÉRIVÉ ici avec `tauxTvaOf`/`ttcFromHt` (le taux RÉEL par
  // produit — 10 % panneaux, 20 % le reste, DC7) plutôt que le
  // `prix_unitaire_ttc`/`taux_tva` renvoyés par le dry-run, qui appliquent un
  // taux UNIQUE à toute la composition (simplification de prévisualisation
  // côté serveur, `taux_tva` de la requête, 20 % par défaut) : sans ce
  // ré-alignement une ligne panneau afficherait un TTC calculé à 20 % au lieu
  // de 10 % — un écart de PRIX réel, pas un simple arrondi.
  const appliquerCompositionServeur = (data, wattDemande) => {
    const generated = (data.lignes || []).map(li => {
      const produit = produits.find(p => String(p.id) === String(li.produit))
      // ADVS27 — produit sans taux : la TVA standard de la société, comme le serveur.
      const taux = produit ? tauxTvaOf(produit, tvaStandard) : tauxTvaOuDefaut(li.taux_tva, tvaStandard)
      // ATOT28 — TTC au centime et HT servi PORTÉ (renvoyé tel quel).
      const prixTtc = produit
        ? ttcExactFromHt(li.prix_unitaire_ht, taux)
        : (li.prix_unitaire_ttc ?? 0)
      return {
        produit: li.produit ?? '',
        designation: li.designation,
        quantite: li.quantite,
        prix_unit_ttc: prixTtc,
        taux_tva: taux,
        variante: li.variante || '',
        prixHtOrigine: produit && li.prix_unitaire_ht != null
          ? (parseFloat(li.prix_unitaire_ht) || 0).toFixed(2) : null,
      }
    })
    if (!generated.length) {
      setErrors(e => ({ ...e, autofill: 'Aucun produit solaire reconnu dans le stock.' }))
      return
    }
    // Même message que la composition locale (mêmes clés d'erreur, même bandeau).
    const manquants = generated
      .filter(r => !r.produit && parseFloat(r.quantite) > 0)
      .map(r => r.designation || 'ligne sans produit')
    // Lot 53 — la puissance DEMANDÉE au serveur (celle du moteur, quand elle est partie), sinon celle de l'écran.
    const askedW = parseFloat(wattDemande ?? panelW) || 710
    const realW = data.panel_watt
    let mismatch = null
    if (realW && Math.abs(realW - askedW) > 1) {
      // T4-X6-016 — le serveur peut écarter un panneau EN STOCK (compatibilité
      // électrique : il le dit dans `avertissements`) : jamais « le stock ne
      // propose pas » ; la puissance du devis en kWc français (`formatKwc`).
      mismatch = `Attention : un panneau ${formatNumber(realW)} W a été composé au lieu de `
        + `${formatNumber(askedW)} W. La puissance réelle du système est `
        + `${formatKwc(data.kwc_reel)} (et non ${formatKwc(kwp)}). Ajustez le nombre de panneaux ou le `
        + 'wattage pour la cible voulue.'
    }
    const marquesManquantes = data.marques_manquantes || []
    const marquesMsg = marquesManquantes.length
      ? `Marque épinglée introuvable au stock : ${marquesManquantes
          .map(m => `${m.marque} (${roleLabel(m.role)})`).join(', ')}. `
        + 'Ajoutez le produit ou changez la marque dans Paramètres → Gammes.'
      : null
    const manquantsMsg = manquants.length
      ? `Aucun produit du stock ne correspond à : ${[...new Set(manquants)].join(', ')}. `
        + 'Complétez le catalogue ou choisissez ces produits à la main dans les lignes.'
      : null
    // `avertissements` (dry-run serveur) : mêmes messages que ceux que PVOND
    // affichait localement pour un onduleur incomplet, un rôle absent, etc. —
    // rendus tels quels dans le même bandeau, jamais tus.
    const avertissementsMsg = (data.avertissements || []).join(' ') || null
    // R5A-N2 — l'option « avec batterie » qui perd des panneaux À CAUSE d'un compte saisi le dit, les deux comptes nommés.
    const reduction = phraseReductionOptionAvec(lines, generated, produits, causeNbPanneauxPourComposition(sizing))
    setErrors(e => ({
      ...e,
      autofill: [manquantsMsg, avertissementsMsg].filter(Boolean).join(' ') || null,
      // D-ACAL-169 — le panneau par défaut que la composition n'a pas pu retenir : son motif, tel quel.
      autofillKwc: [mismatch, motifRefusComposition(data), reduction].filter(Boolean).join(' ') || null,
      marquesManquantes: marquesMsg,
    }))
    recomposerLignes(generated)
  }

  // T4-X6-016 / R5A-N3 — UN prédicat pour le clic et pour le message : `issueRecalculDimensionnement`. Un message de clic encore
  // affiché est réécrit, à chaque nouvelle donnée, par ce que le clic dirait MAINTENANT — jamais « n'a pas pu chiffrer » à côté
  // d'une taille retenable, et un clic arrivé avant les données dit « Dimensionnement prêt — réessayez » (jamais effacé en silence).
  // Aperçu PÉRIMÉ (hors délai) : les chiffres gardés ne dimensionnent rien ; l'écran dit le délai.
  const perime = modeInstallation === 'residentiel' && !!roi?.perimee
  const issueRecalcul = perime ? { erreur: roi.message } : issueRecalculDimensionnement({
    modeInstallation, scenario, marcheCi, etudeHoraireDonnees: roi?.gardee || roi?.aJour === false ? null : etudeHoraireDonnees, etudeHoraireChargement, apercuCi,
  })
  const [recalcAttente, setRecalcAttente] = useState(false)  // clic retenu jusqu'à une réponse fraîche
  const aPerime = useRef(false)  // les chiffres à l'écran restent anciens tant qu'aucune réponse n'est revenue
  const messageRecalcul = recalcAttente ? MESSAGE_ETUDE_EN_COURS
    : issueRecalcul.retenu ? DIMENSIONNEMENT_PRET : issueRecalcul.erreur
  useEffect(() => {
    queueMicrotask(() => setErrors(e => (e.recalcDim && e.recalcDim !== messageRecalcul ? { ...e, recalcDim: messageRecalcul } : e)))
  }, [messageRecalcul, setErrors])

  // L'étude redevenue à jour, « cette ligne n'a rien composé » ne reste pas affiché.
  const ligneRefusee = !!refusLigne(roi, etudeHoraireChargement)
  useEffect(() => {
    if (ligneRefusee) return
    queueMicrotask(() => setErrors(e => ([MESSAGE_LIGNE_PERIMEE, MESSAGE_LIGNE_EN_COURS].includes(e.autofill) ? { ...e, autofill: null } : e)))
  }, [ligneRefusee, setErrors])

  // ACAL1205 (revue 4) — l'attente ne porte que sur la taille « avec » ABSENTE ; son message est réécrit dès
  // que l'attente cesse : « prêt — réessayez » si la taille est arrivée, effacé sinon (l'erreur d'étude parle).
  const tailleAvecServie = Number(etudeHoraireDonnees?.dimensionnement?.recommandation_avec?.kwc) > 0
  const attendEtudeAvec = modeInstallation === 'residentiel' && !horsReseau && !!etudeHoraireChargement
    && (scenario === SCENARIO_LES_DEUX || scenario === SCENARIO_AVEC) && !tailleAvecServie
  // ACAL1205 — taille d'un lead à factures encore attendue du moteur (`attenteMoteur`). Rejeu 22 : AUSSI quand une
  // ancienne taille reste à l'écran (facture retapée) — composer celle-là donnait 4 panneaux puis « la cible en vise 5 ».
  const { attente: attendTailleMoteur, muette: tailleMuette } = gardeTaille({ modeInstallation, sizing, roi, chargement: etudeHoraireChargement, kwp, lead: selectedLead })
  const tailleServie = kwp > 0 || (tailleAvecServie && !roi?.perimee)  // une étude « pas à jour » ne sert aucune taille
  // Rejeu 20 — UN clic suffit : le clic arrivé pendant le calcul est retenu ici ; quand l'attente cesse, le même geste
  // s'applique tout seul (jamais « réessayez » : rien n'a échoué). Le moteur resté sans taille efface seulement « en cours ».
  const autoFillEnAttente = useRef(false)
  // Rejeu 23 — l'attente close SANS taille parce que le moteur n'a pas répondu (délai, 5xx, réseau) : le clic retenu
  // finit par une phrase claire et « Réessayer », qui relance l'aperçu, rouvre l'attente et garde le clic retenu.
  const echecMoteur = useRef(null)
  useEffect(() => { echecMoteur.current = roi?.reessayer ? { message: roi.message, reessayer: roi.reessayer } : null })
  // La carte a pu relancer (et réussir) entre-temps : sans échec en cours, le lien rejoue le clic tel quel.
  const rejouer = () => {
    const echec = echecMoteur.current
    if (!echec) return relanceAutoFill.current?.()
    autoFillEnAttente.current = true
    dispatchSizing({ type: 'MOTEUR_RELANCE' })
    setErrors(e => ({ ...e, autofill: MESSAGE_ETUDE_EN_COURS }))
    echec.reessayer()
  }
  const refusMuet = () => phraseEchec(echecMoteur.current?.message ?? roi?.message, echecMoteur.current && rejouer)
  const relanceAutoFill = useRef(null)

  // ACAL1212 (revue 4) — la recherche du lead terminée, « en cours de chargement » ne reste jamais affiché :
  // effacé quand le lead est appliqué, sinon il dit qu'aucun lead n'est appliqué (Auto-remplir compose sans lui).
  const attendLead = !!leadAttendu && !selectedLead
  const leadApplique = !!selectedLead
  useEffect(() => {
    if (attendLead) return
    const suite = leadApplique ? null : 'Aucun lead appliqué — Auto-remplir composera sans lead : réessayez.'
    queueMicrotask(() => setErrors(e => (e.autofill === MESSAGE_LEAD_EN_COURS ? { ...e, autofill: suite } : e)))
  }, [attendLead, leadApplique, setErrors])

  const handleAutoFill = async () => {
    // PVOND — le bandeau des onduleurs grisés appartient au DERNIER
    // auto-remplissage : on le vide d'abord, sinon un message du run précédent
    // survivrait à un changement de mode (le pompage n'a pas d'onduleur).
    setOnduleursIncomplets([])
    // Mode agricole : équipement pompage (pompe + variateur + champ PV)
    if (modeInstallation === 'agricole') {
      // AGR130 — Auto-remplir pose les lignes du KIT de la taille choisie,
      // telles que le serveur les a composées (aperçu AGR127) : aucune
      // composition JavaScript. Sans aperçu, rien n'est inventé.
      const kit = apercuPompage?.donnees?.kit
      // Rejeu live AGQ41 (24/10) — jamais un kit sans l'un de ses rôles
      // minimum (variateur…) : refus NOMMÉ, comme le devis automatique.
      const refus = refusAutoRemplirPompage(apercuPompage?.donnees)
      if (refus) {
        setErrors(e => ({ ...e, autofill: refus }))
        return
      }
      const generated = lignesDepuisKit(kit, produits)
      if (!generated.length) {
        setErrors(e => ({ ...e, autofill: 'Le dimensionnement du serveur n\'est pas encore disponible : '
          + 'renseignez le besoin, la hauteur et le cas de pompe, puis patientez un instant.' }))
        return
      }
      setErrors(e => ({ ...e, autofill: null, marquesManquantes: null }))
      recomposerLignes(generated)
      // Succès sur le marché agricole : une erreur de composition
      // résidentielle antérieure ne décrit plus rien (QJR577).
      setCompositionErreur(null)
      // QJR99 — le dimensionnement POSE une taille calculée : la même
      // transition que la réouverture d'un devis (`REOUVERTURE`) la pose SANS
      // marquer le champ « touché » (ce n'est pas une frappe).
      // T4-V2-007 — et le wattage du panneau des LIGNES posées (une seule
      // puissance de champ à l'écran, jamais le défaut 710 W).
      const taille = tailleAutoRemplirPompage(apercuPompage?.donnees?.champ, generated, produits)
      if (taille) dispatchSizing({ type: 'REOUVERTURE', devis: taille })
      setPompageAutoFilled(true)
      return
    }
    // ACAL1212 — `?lead=` attendu mais pas encore appliqué : le marché affiché est celui d'AVANT le lead
    // (résidentiel par défaut) ; jamais une branche résidentielle ni son message. On relit `selectedLead`, jamais un doublon.
    if (attendLead) {
      setErrors(e => ({ ...e, autofill: MESSAGE_LEAD_EN_COURS }))
      return
    }
    // U3COMPOSE (26/08/2026) — RÉSIDENTIEL SEULEMENT : le dry-run serveur
    // (POST /ventes/devis/composition/, U3) devient la source de vérité de
    // l'aperçu écran au lieu de la recomposition locale (deux implémentations
    // divergeaient déjà avant U3, incident du 20/08 — câbles, marques,
    // ordre, arrondi panneaux). Un échec réseau/serveur retombe SANS
    // EXCEPTION sur `composeLocalement` (ex-corps de cette fonction) :
    // l'écran ne doit jamais se retrouver sans Auto-remplir. Agricole
    // (ci-dessus) / industriel / commercial : AUCUN dry-run serveur n'existe
    // pour ces marchés — comportement local strictement inchangé.
    if (modeInstallation === 'residentiel') {
      // ACAL1205 — lead À FACTURES : le moteur serveur n'a pas encore rendu la taille (`attenteMoteur`) ;
      // « Aucune taille : saisissez la facture » serait faux. On dit d'attendre, sans rien composer.
      if (attendTailleMoteur) {
        autoFillEnAttente.current = true
        setErrors(e => ({ ...e, autofill: MESSAGE_ETUDE_EN_COURS }))
        return
      }
      if (tailleMuette) {
        setErrors(e => ({ ...e, autofill: refusMuet() }))
        return
      }
      if (kwp <= 0) {
        // ACAL1206 — le refus nomme les DEUX gestes : la facture du lead (lien vers sa fiche) ou les panneaux.
        const ficheLead = selectedLead?.id
          ? createElement(Link, { to: `/crm/leads/${selectedLead.id}`, className: 'underline' }, 'fiche du lead')
          : 'fiche du lead'
        setErrors(e => ({ ...e, autofill: createElement(Fragment, null,
          'Aucune taille : saisissez la facture hiver/été du lead (', ficheLead, ') ou un nombre de panneaux') }))
        return
      }
      // ACAL1205 — la taille « avec batterie » vient de l'étude horaire : tant qu'elle MANQUE et se charge,
      // `resolveKwcAvec()` rendrait la taille SANS (6 ou 7 panneaux selon l'horloge) ; rien n'est composé.
      // Revue 4 — jamais sur le seul `chargement` : il repasse à vrai à chaque changement des lignes,
      // l'étude déjà servie restant valable (Auto-remplir, « Appliquer cette taille », « Recalculer »).
      if (attendEtudeAvec) {
        autoFillEnAttente.current = true
        setErrors(e => ({ ...e, autofill: MESSAGE_ETUDE_EN_COURS }))
        return
      }
      setAutoFillLoading(true)
      try {
        const body = {
          kwc: kwp,
          // D-ACAL-169 — écran resté sur le panneau par défaut de la société : aucun wattage
          // n'est envoyé, le serveur applique SA règle (wattage ET produit de la même source) ;
          // un wattage tapé / relu d'un devis / du moteur part toujours. Sans défaut : inchangé.
          ...(laisserLeServeurChoisirLeWatt(panneauDefaut, sizing?.panelWFixe)
            ? {} : { panel_watt: parseFloat(panelW) || 710 }),
          // STKCAT1/STKCAT7 — `structure_type` reste envoyé comme ALIAS
          // DÉPRÉCIÉ (compatibilité descendante ET repli quand aucun produit
          // n'est choisi) ; `structure_produit_id`, quand il est là, est
          // PRIORITAIRE côté serveur et les deux ne se combinent jamais.
          structure_type: structureType,
          ...(structureProduitId
            ? { structure_produit_id: Number(structureProduitId) }
            : {}),
        }
        // BARÈME TRANSPORT — QJR604 : l'écran envoie l'ID du lead ; le serveur
        // en résout la ville (lead de la société) et reprice la ligne
        // Transport dans l'étape composer. Sans lead : prix catalogue.
        if (selectedLead?.id) body.lead = selectedLead.id
        // R11-20 — sans lead, les phases du compteur viennent de l'écran.
        else if (phaseSansLead) body.phase = phaseSansLead
        // Le devis modifié : lié à un calepinage, le serveur chiffre son câble à la longueur tracée.
        if (Number(editId) > 0) body.devis = Number(editId)
        // OFFGRID — champ additif optionnel (contrat backend) : absent quand
        // `horsReseau` est faux, le serveur dérive alors de
        // `lead.raccordement == 'aucun'` lui-même. Envoyé explicitement ici
        // pour couvrir le cas où le vendeur bascule le contrôle à la main sans
        // que le lead porte ce raccordement.
        if (horsReseau) body.hors_reseau = true
        // Même déclenchement que la fusion locale ci-dessus (composeLocalement) :
        // seuls « Les deux » et « Avec batterie » servent réellement l'axe
        // batterie, et seulement quand il diverge du champ sans stockage.
        // OFFGRID — jamais cette branche : une composition hors réseau ne
        // connaît qu'une option, le serveur ne reçoit pas `dimensionnement_avec`.
        if (!horsReseau && (scenario === SCENARIO_LES_DEUX || scenario === SCENARIO_AVEC)) {
          const kwpAvec = resolveKwcAvec()
          if (Math.abs(kwpAvec - kwp) > 1e-9) {
            if (scenario === SCENARIO_AVEC) {
              // mono avec : compose l'optimum AVEC seul, aucune fusion —
              // MIROIR EXACT de `composeAvec()` du repli local, qui compose
              // UNE fois à `kwpAvec`. Envoyer `dimensionnement_avec` ici
              // ferait composer au serveur DEUX champs fusionnés (variantes
              // 'sans'/'avec') alors que l'écran n'affiche même pas l'option
              // sans batterie dans ce scénario : le kWc AVEC devient donc la
              // puissance UNIQUE de la requête.
              // Lot 53 — UN seul chiffre : le NOMBRE de panneaux du moteur, à SON watt quand il le
              // dit ; jamais son kWc redivisé par le watt de l'écran (8,25 kWc ÷ 710 W = 12, pas 15).
              const recoAvec = etudeHoraireDonnees?.dimensionnement?.recommandation_avec
              delete body.kwc
              body.nb_panneaux = buildDimensionnementAvec(kwpAvec).nb_panneaux
              if (Number(recoAvec?.panel_watt) > 0) body.panel_watt = Number(recoAvec.panel_watt)
            } else {
              body.dimensionnement_avec = buildDimensionnementAvec(kwpAvec)
            }
          }
        }
        const { data } = await ventesApi.composerDevis(body)
        setCompositionErreur(null)
        appliquerCompositionServeur(data, body.panel_watt)
      } catch (err) {
        // QJR577 (D-QJR5-9) — PLUS de repli JavaScript : les lignes restent
        // celles de l'écran, l'erreur du serveur est rendue telle quelle (ou
        // une cause française générique) avec « Réessayer ».
        const detail = err?.response?.data?.detail
        setCompositionErreur(typeof detail === 'string' && detail
          ? refusAvecChamp(detail, err?.response?.data?.field, selectedLead?.id)
          : "Le serveur n'a pas pu composer ce devis (réseau ou serveur "
            + 'indisponible) — les lignes n\'ont pas changé.')
      } finally {
        setAutoFillLoading(false)
      }
      return
    }
    // CIQ126 — commercial ET industriel : UN appel au moteur serveur C&I
    // (`etude-ci/preview`), puis les lignes de SA composition telles quelles
    // (quantités et produits ; « prix à renseigner » nommé). Aucune
    // composition JavaScript, aucun dimensionnement local.
    if (!marcheCi) return
    const corps = corpsCiDepuisProfil(profilCi, ctxProfilCi)
    if (!corps) {
      setErrors(e => ({ ...e, autofill: 'Renseignez la consommation du site (ou une taille '
        + 'explicite) : le moteur commerce et industrie en a besoin pour composer le devis.' }))
      return
    }
    setAutoFillLoading(true)
    try {
      const { data } = await ventesApi.etudeCiPreview(corps)
      const generated = lignesDepuisCompositionCi(data?.composition, produits, tvaStandard)
      if (!generated.length) {
        setErrors(e => ({ ...e, autofill: 'Le moteur commerce et industrie n\'a retenu aucune taille : '
          + 'voir la raison d\'arrêt sous le profil.' }))
        return
      }
      setErrors(e => ({
        ...e,
        autofill: avertissementCompositionCi(data?.composition),
        autofillKwc: null,
        marquesManquantes: null,
      }))
      setCompositionErreur(null)
      const nb = data?.taille?.nb_panneaux
      if (Number.isFinite(Number(nb)) && Number(nb) > 0) {
        dispatchSizing({ type: 'REOUVERTURE', devis: { panneaux: Number(nb) } })
      }
      recomposerLignes(generated)
    } catch (err) {
      const detail = err?.response?.data?.detail
      setCompositionErreur(typeof detail === 'string' && detail
        ? detail
        : 'Le moteur commerce et industrie n\'a pas pu composer ce devis (réseau ou serveur '
          + 'indisponible) — les lignes n\'ont pas changé.')
    } finally {
      setAutoFillLoading(false)
    }
  }

  // CJ2b — bouton « Appliquer cette taille » d'une ligne du tableau de
  // dimensionnement (moteur horaire serveur) : pose `nbPanneaux`/`panelW`
  // depuis la ligne choisie puis relance EXACTEMENT le même chemin de
  // composition que le bouton « Auto-remplir » (`handleAutoFill`) — jamais
  // une seconde règle de composition.
  //
  // QJR99 — le couple `appliquerTaillePending` (ref) + effet calé sur
  // `[nbPanneaux, panelW]` est SUPPRIMÉ : la transition `TAILLE_APPLIQUEE`
  // incrémente elle-même `compositionSeq`, et l'UNIQUE effet de composition
  // ci-dessous relance l'auto-remplissage. Au passage l'ancien montage ne
  // repartait PAS quand la ligne choisie retombait sur le compte courant (aucun
  // changement de dépendance → drapeau laissé armé pour la frappe suivante) ;
  // un compteur, lui, avance toujours.
  useEffect(() => { relanceAutoFill.current = handleAutoFill })
  useEffect(() => {
    if (attendEtudeAvec || attendTailleMoteur || !autoFillEnAttente.current) return
    autoFillEnAttente.current = false
    const servie = tailleServie && !tailleMuette
    const echec = !servie && (tailleMuette || echecMoteur.current)
    queueMicrotask(() => {
      setErrors(e => (e.autofill === MESSAGE_ETUDE_EN_COURS ? { ...e, autofill: echec ? refusMuet() : null } : e))
      if (servie) relanceAutoFill.current?.()
    })
  }, [attendEtudeAvec, attendTailleMoteur, tailleServie, tailleMuette, setErrors]) // eslint-disable-line react-hooks/exhaustive-deps -- refusMuet : rendue d'après des refs et des setters stables

  const appliquerTailleDimensionnement = (ligne) => {
    if (!ligne || !(ligne.panneaux > 0)) return
    const perime = refusLigne(roi, etudeHoraireChargement)  // tableau d'un autre calcul
    if (perime) { setErrors(e => ({ ...e, autofill: perime })); return }
    // QJR570 — confirmation (quantités figées seulement) AVANT la transition.
    avecQuantitesFigees(() => dispatchSizing({ type: 'TAILLE_APPLIQUEE', ligne }))
  }

  // FOUNDER 26/08 — bouton « Recalculer le dimensionnement ». Causes RÉELLES
  // (revue adversariale 26/08 — corrige la prose initiale, qui affirmait à
  // tort que `nbPanneauxTouched` restait FERMÉ après un chargement d'édition ;
  // en réalité rien dans l'effet d'édition ?edit= ne touche ce ref, il reste
  // à sa valeur `useRef(false)` par défaut — c'est la preuve gardée par les
  // tests ROOT CAUSE 1-3 ci-dessous) :
  //   1. En ÉDITION (?edit=ID), `fHiver`/`fEte` ne sont JAMAIS reposées
  //      depuis le devis serveur (aucune source ne les porte encore côté
  //      serveur) — retaper la facture repart donc d'un champ VIDE, pas de
  //      la facture d'origine.
  //   2. Le bouton « Auto-remplir » existant (`handleAutoFill`) ne fait que
  //      recomposer le catalogue au `nbPanneaux` COURANT — il ne redérive
  //      jamais ce compte depuis la facture (`computeAutoSizing` n'y est
  //      jamais appelé).
  //   3. Dès qu'un nombre de panneaux a été touché À LA MAIN (n'importe où,
  //      n'importe quand dans la session — pas spécifiquement à cause de
  //      l'édition), `touche.nbPanneaux` se ferme et plus AUCUNE frappe sur
  //      la facture ne recalcule quoi que ce soit (N3, comportement voulu).
  // Ce bouton est le déverrouillage EXPLICITE demandé par le fondateur : un
  // clic vaut consentement à remplacer les quantités auto-dérivées (jamais
  // une frappe seule, cf. règle N3/`syncBillEstimator`).
  //
  // Rejoue le MÊME balayage palier/payback que `computeAutoSizing` sur la
  // facture ACTUELLE (fHiver/fEte), pose les DEUX résultats (sans/avec,
  // L-2OPT), puis relance la composition par le chemin EXACT du bouton
  // « Auto-remplir » (`handleAutoFill` — dry-run serveur résidentiel, repli
  // local `composeLocalement` inchangé pour les autres marchés/pannes
  // réseau) : aucune deuxième règle de composition, et donc la même FUSION
  // que l'Auto-remplir (QJR570, D-QJR5-4 : prix tapés, sections, notes,
  // options et produits ajoutés à la main conservés ; quantités figées
  // confirmées AVANT la transition, jamais dans handleAutoFill).
  //
  // QJR99 — F1/F2 (revue adversariale 26/08) exigeaient de DÉVERROUILLER le
  // garde-fou « touché » le temps du calcul synchrone, puis de restaurer
  // EXACTEMENT sa valeur d'avant le clic — une danse à trois instructions
  // (`recalcDimPriorTouched` / `= false` / restauration dans l'effet) entre
  // lesquelles une frappe pouvait s'engouffrer. Les deux refs SONT SUPPRIMÉES :
  // `RECALCUL_DEMANDE` rouvre le drapeau POUR LA COMPOSITION QUI SUIT et le
  // restaure DANS LA MÊME TRANSITION (invariant 3 du reducer) — la fenêtre
  // n'existe plus, et `toucheNbPanneauxPourComposition` est le seul lecteur qui
  // la voit ouverte, sur une seule transition.
  const appliquerRecalcul = () => {
    // U3-MOTEUR (fondateur 29/08/2026) — en RÉSIDENTIEL, ce bouton relit la
    // recommandation du MOTEUR HORAIRE serveur (déjà interrogée par le dry-run
    // d'aperçu — aucun appel réseau supplémentaire), jamais un palier chiffré
    // à l'écran : c'était le dernier endroit où un nombre de panneaux
    // auto-calculé localement pouvait encore écraser celui du moteur.
    // `sizingInfo` reste NUL sur ce chemin : son encart parle de « palier
    // retenu / besoin lu sur la facture », deux notions du balayage local qui
    // ne décrivent pas ce que le moteur a fait (règle chiffres-vérifiés).
    // T4-X6-016 — la décision (taille retenue ou message) est `issueRecalculDimensionnement`, le MÊME prédicat que le message.
    const { retenu, erreur } = issueRecalcul
    if (!retenu) {
      setErrors(e => ({ ...e, recalcDim: erreur }))
      return
    }
    setErrors(e => ({ ...e, recalcDim: null }))
    // Une seule transition : la taille retenue est posée, `sizingInfo` reste
    // NUL en résidentiel (son encart parle de « palier retenu », une notion du
    // balayage local), le garde-fou « touché » est rouvert POUR LA COMPOSITION
    // QUI SUIT et restauré dans le même mouvement, et `compositionSeq` avance —
    // un recalcul qui retombe sur le MÊME compte de panneaux doit quand même
    // relancer la composition (catalogue/marques/scénario ont pu changer).
    // QJR570 — confirmation (quantités figées seulement) AVANT la transition.
    // T4-X6-015 — la MÊME question nomme la taille demandée sur la fiche que le
    // recalcul quitterait (jamais remplacée sans le dire).
    const demandee = modeInstallation === 'residentiel' ? tailleDemandeeParLead(sizing) : null
    const quitte = demandee != null && String(retenu.nbPanneaux) !== String(sizing?.nbPanneaux)
    avecQuantitesFigees(() => dispatchSizing({ type: 'RECALCUL_DEMANDE', retenu }), quitte
      ? { tailleDemandee: { kwc: demandee, panneaux: retenu.nbPanneaux, kwcRetenu: retenu.kwcOptimal } }
      : undefined)
  }
  const recalculerDimensionnement = () => {
    if (recalcAttente) return
    // Périmé (ou nouvelle lecture en vol après un délai dépassé) : relire d'abord, composer ensuite.
    if (perime || (aPerime.current && etudeHoraireChargement)) {
      setRecalcAttente(true)
      setErrors(e => ({ ...e, recalcDim: MESSAGE_ETUDE_EN_COURS }))
      roi?.reessayer?.()
      return
    }
    appliquerRecalcul()
  }
  const relanceRecalcul = useRef(null)
  useEffect(() => { relanceRecalcul.current = appliquerRecalcul })
  // La lecture relancée est terminée : réponse fraîche → le recalcul s'applique ; nouvel échec → dit, lignes intactes.
  useEffect(() => {
    if (perime) aPerime.current = true
    else if (!etudeHoraireChargement) aPerime.current = false
    if (!recalcAttente || etudeHoraireChargement) return
    queueMicrotask(() => {
      setRecalcAttente(false)
      if (perime) setErrors(e => ({ ...e, recalcDim: roi.message }))
      else relanceRecalcul.current?.()
    })
  }, [perime, etudeHoraireChargement]) // eslint-disable-line react-hooks/exhaustive-deps -- conclu à la FIN de la relecture seulement, jamais au rendu du clic
  // QJR99 — L'UNIQUE effet de composition : « Appliquer cette taille » et
  // « Recalculer le dimensionnement » avancent tous deux `compositionSeq`, et
  // relancent donc EXACTEMENT le chemin du bouton « Auto-remplir » (dry-run
  // serveur résidentiel, repli local ailleurs) — jamais une seconde règle de
  // composition. F2 (26/08) reste satisfait sans aucune manœuvre de
  // verrouillage : `handleAutoFill` lit `resolveKwcAvec()` — donc la fenêtre
  // `recalcul` ouverte par CETTE transition — dans son préfixe SYNCHRONE, et
  // toute action ultérieure referme la fenêtre côté reducer.
  useEffect(() => {
    if (!recalcDimTick) return
    // Différé en MICROTÂCHE (règle react-hooks/set-state-in-effect — les
    // setState du préfixe synchrone de `handleAutoFill` cascaderaient dans
    // l'effet). Aucun événement utilisateur ni re-rendu ne peut s'intercaler
    // avant une microtâche, et `handleAutoFill` lit la fenêtre `recalcul` par
    // CLÔTURE du rendu qui l'a ouverte — F2 reste satisfait à l'identique.
    queueMicrotask(() => { Promise.resolve(handleAutoFill()).catch(() => {}) })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ne réagit qu'au compteur de composition du reducer (D-ENF22)
  }, [recalcDimTick])

  return {
    handleAutoFill, appliquerTailleDimensionnement, recalculerDimensionnement, panneauDefaut, attendLead,
  }
}
