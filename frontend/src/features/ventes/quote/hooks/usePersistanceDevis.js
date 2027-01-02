// SPL44 — LA PERSISTANCE ET LA VALIDATION DU GÉNÉRATEUR (déplacées telles
// quelles de DevisGenerator.jsx : `usableLines` … `ouvrirConception3D`, corps
// verbatim). `ctx` porte, nom par nom, ce que ces fonctions lisent du
// composant ; seules exceptions au verbatim : les refs écrites passent sous
// les noms `facturesEcartConfirmeRef` / `forcerSansJetonRef` (règle
// react-hooks/immutability).
import { erreursConditions, erreurEcheancier } from '../../echeancierEdition'
import { gelFranchissable } from '../../devisStatuts'
import { isPompe, texteClassement } from '../../calc/classification.js'
import { equipementSolaireDesLignes } from '../gardeComposition.js'
import { controlerFacturesSaisies, controlerKwhDeclare, MESSAGE_KWH_INCOHERENT } from '../../calc/tarifs.js'
import { CATEGORIE_NON_PRECISEE } from '../../../../pages/ventes/generator/PanneauCommercial'
import { choixDeEtat, etatVersEcritures, etudeDeCreation, facturesHiverEte, serieMixte } from '../etatDevis'
import ventesApi from '../../../../api/ventesApi'
import { creerUneSeuleFois } from '../creationUnique'
import { SESSION_RESTORED_EVENT } from '../../../../providers/session-bridge'
import { erreursTarifDeclare } from '../etudeMarcheBloc'
import { avecPasseOutre, estRefusFranchissable } from '../../../../lib/passeOutre'
import { toast } from '../../../../ui/confirm'
import { formatNumber } from '../../../../lib/format'
import { ecartsAuRegistre } from '../overrides'
import { getApiError } from '../../../../lib/apiError'
import { erreursBaseLegaleServeur, lignesServeurVersEcran, lignesEnvoyees, lignesNonEnvoyees } from '../lignesEcran'
import { useEffect, useRef, useState } from 'react'
import { todayLocalIso } from '../../../../lib/dateLocale.js'
import { withKeys } from '../ligneFabrique.js'
import { titreAjustementsEnregistrement } from '../../autoQuote'
import calepinageApi from '../../../../api/calepinageApi'

// AGNR33 — les champs d'en-tête dont un refus 400 se lit sous le champ.
// ERR-AGNR40-IDEMPOTENCE-EN-VOL — reprise d'une création encore en vol côté
// serveur : toutes les 2 s, pendant ~4 min (une création chargée a pris 100 s).
const DELAI_REPRISE_EN_COURS_MS = 2000
const REPRISES_EN_COURS = 120
// Lot 92 (P5) — au 3e refus, l'attente est dite : un premier envoi coupé (502) laisse la clé réservée plusieurs minutes.
const REPRISES_AVANT_DE_LE_DIRE = 2
const ID_ATTENTE_EN_COURS = 'devis-enregistrement-en-cours'

// T4-X4-013 — la même phrase que le refus du serveur (une seule voix).
const MESSAGE_DATE_PASSEE = "Cette date est déjà passée : choisissez aujourd'hui ou une date à venir."

const LIBELLES_CHAMPS_ENTETE = {
  remise_globale: 'Réduction',
  taux_tva: 'TVA',
  date_validite: 'Date de validité',
  prix_cible_kwc: 'Prix cible / kWc',
  statut: 'Statut',
  etude_params: 'Étude',
  echeancier: 'Échéancier de paiement',
}
const champsEntete = (err) => {
  const { fieldErrors } = getApiError(err)
  if (!fieldErrors) return null
  const out = {}
  for (const champ of Object.keys(LIBELLES_CHAMPS_ENTETE)) {
    if (fieldErrors[champ]) out[champ] = fieldErrors[champ]
  }
  return Object.keys(out).length ? out : null
}

// AGNR58 / AGNR73 — les lignes sans produit (hors « prix à renseigner », qui
// bloque) que `lignesEnvoyees` écartera : annoncées par `validate`,
// confirmées par un second clic dans `handleSubmit`.
const lignesEcartees = (lines) => lignesNonEnvoyees(lines).sansProduit
  .filter(l => (l.designation || '').trim() && !/prix à renseigner/i.test(l.designation || ''))

// D-AGR-16 — le devis agricole créé depuis l'atelier est LIÉ au calepinage
// qui l'a produit, comme les autres marchés. La liaison est celle du serveur
// (`depuis-modele` : le calepinage de l'atelier, même si le lead en a plusieurs).
/* L'arrivée depuis l'atelier : `?lead=&calepinage=`, sinon `null`. */
export function arriveeAtelier(parametres) {
  const calepinage = parametres.get('calepinage')
  const lead = parametres.get('lead')
  return calepinage && lead ? { calepinage, lead } : null
}

/* Lie le devis qui vient d'être créé. Rend `''` (lié, ou rien à lier) ou la
   phrase à montrer : le devis, lui, est déjà enregistré. */
export async function lierDevisALAtelier({ atelier, mode, leadId, devisId }) {
  if (!atelier || mode !== 'agricole' || devisId == null) return ''
  if (String(atelier.lead) !== String(leadId)) return '' // le vendeur a changé de lead
  try {
    const { data } = await calepinageApi.calepinages.depuisModele(
      { devis_id: devisId, calepinage_id: Number(atelier.calepinage) },
      { idempotencyKey: `lien-devis-${devisId}` })
    return String(data?.id) === String(atelier.calepinage) ? ''
      : 'Devis enregistré, mais rattaché à un autre calepinage que celui de l’atelier.'
  } catch (err) {
    const detail = err?.response?.data?.detail
    return typeof detail === 'string'
      ? `Devis enregistré, mais non rattaché à son calepinage : ${detail}`
      : 'Devis enregistré, mais il n’a pas pu être rattaché à son calepinage.'
  }
}

const SESSION_EXPIREE = 'Votre session a expiré : rien n’est enregistré. Reconnectez-vous, votre saisie est gardée.'
const SESSION_ROUVERTE = 'Vous êtes reconnecté. Rien n’est encore enregistré : cliquez à nouveau sur le bouton d’enregistrement.'

export function usePersistanceDevis(ctx) {
  const {
    navigate, confirm, setClients, setLeads, setSaving, setErrors, setWarnings,
    facturesEcartConfirmeRef, creation = null, finish, editId, editDevis, dirty, retoucheAbsorbeeRef = null, jetonRef, forcerSansJetonRef,
    setConflitVerrou, armerJeton, setRechargeEdit, recommendedChoice, overridesReg, produits,
    setOverridesReg, setOverridesErreur, messageErreurOverrides, leadId, setLeadId, clientId,
    setClientId, dateValidite, note, echeancierSaisie, echeancierAEnvoyer, conditions,
    conditionsServies, monthly, distributeur, realBillMode, realBillSaisi, distributeurChoisi,
    consoStockee, nbPanneaux, sansLead, scenario, modeInstallation, pompeAlim, lines, setLines, tauxTva,
    discountPct, setDiscountPct, multiMode, nombreProprietes, profilCi, tarifSaisie, ecoCi,
    setMultiMode, setNombreProprietes,
    categorieCommerciale, commercialAnswers, prixCible, accessoiresOnly, pompeCv, pompeType,
    pompeHmt, pompeDebit, pompeProfondeur, pompeDistance, farmRegion, farmCrop, farmSurfaceHa,
    farmIrrigation, attestationAgricole, farmHmtStatic, farmHmtDrawdown, pompageSaisie, clear,
    marquerEnregistre, recommended, consoAnnuelleReelle, facturesSaisies, selectedLead, marcheCi,
    ctxProfilCi, consoCiConnue, aujourdhuiIso, ecoAvecCalendrier,
    setEditDevis, setReserveEnregistrement, setErreursChamps, baremeSociete, kpiTotal = null,
    provenanceMois = [], fHiver = '', fEte = '',
    // EDC7 (contrat EDC) — rester dans l'éditeur après l'enregistrement.
    embedded = false, onEnregistre = null,
    atelier = null, // D-AGR-16 — l'atelier d'où vient ce devis (`?lead=&calepinage=`)
  } = ctx

  // ── Sauvegarde ──
  // Une ligne est enregistrée si elle a un produit et une quantité > 0 ;
  // les lignes placeholder (sans produit, prix 0) sont ignorées silencieusement.
  const usableLines = () => lignesEnvoyees(lines).filter(l => l.produit)

  const validate = () => {
    const e = {}
    // QJR580 — en édition, le devis a déjà son client (lecture seule).
    if (!editId && !clientId && !leadId) e.client = 'Sélectionnez un lead ou un client'
    // CIQ226 — pénalités = taux ET plafond ; retenue = son taux (sous le champ).
    if (editId && Object.keys(erreursConditions(conditions)).length) {
      e.conditions = 'Conditions du client incomplètes : voir sous les champs.'
    }
    // AGNR37 — un échéancier ENVOYÉ dont les tranches ne totalisent pas le
    // devis bloque AVANT toute écriture : raison sous la carte, bandeau nommé.
    const refusEcheancier = editId && echeancierAEnvoyer.current
      && erreurEcheancier(echeancierSaisie, kpiTotal)
    if (refusEcheancier) e.submit = `${LIBELLES_CHAMPS_ENTETE.echeancier} : ${refusEcheancier}`
    // CIQ125 — commercial ET industriel : sans consommation (saisie, ou
    // reprise de la fiche lead par le serveur) ni taille explicite,
    // l'enregistrement est refusé SOUS le champ.
    if (marcheCi && !consoCiConnue) {
      e.conso = 'Renseignez la consommation du site (12 mois, total annuel ou '
        + 'factures) ou une taille explicite — l\'étude en dépend.'
    }
    // ERR-QAC-KWH-SAISI-INCOHERENT-FACTURES (décision fondateur 30/09/2026) —
    // le kWh mensuel DÉCLARÉ sur la fiche du lead (celui que le serveur chiffre
    // en priorité, Q14) contredit ses factures (barème ÷ facture hors
    // [0,5 ; 2]) ⇒ enregistrement REFUSÉ, jamais un chiffrage silencieux. Le
    // serveur (`/atomic`, `replace-lines`) applique la même garde.
    if (!e.conso && selectedLead) {
      const ctlKwh = controlerKwhDeclare(selectedLead.conso_mensuelle_kwh, {
        factureHiver: selectedLead.facture_hiver,
        factureEte: selectedLead.facture_ete,
        eteDifferente: selectedLead.ete_differente,
      }, baremeSociete?.tranches, baremeSociete?.chargesFixes)
      if (ctlKwh && !ctlKwh.coherent) e.conso = MESSAGE_KWH_INCOHERENT
    }
    const orphan = lines.find(l =>
      !l.produit && parseFloat(l.quantite) > 0 && parseFloat(l.prix_unit_ttc) > 0)
    // AGNR31 — `validate()` DIT ce que `lignesEnvoyees` (quote/lignesEcran.js)
    // ne gardera pas : une ligne « prix à renseigner » (sans produit) ne part
    // jamais — elle bloque, nommée, au lieu de disparaître en silence.
    // AGNR58 — « ne partira pas » = `lignesNonEnvoyees` (lignesEcran.js), seule définition.
    const { sansProduit } = lignesNonEnvoyees(lines)
    const sansPrix = sansProduit.filter(l => /prix à renseigner/i.test(l.designation || ''))
    const nomLigne = (l) => (l.designation || '—').replace(/\s*—\s*prix à renseigner\s*$/i, '').trim()
    if (orphan) {
      e.lines = `Sélectionnez un produit du stock pour la ligne « ${orphan.designation || '—'} »`
    } else if (sansPrix.length) {
      // R5-01 (recette 22/11/2026) — c'est un REFUS : il se dit comme tel, avec
      // le geste qui débloque (« ne sera pas enregistrée » se lisait comme un
      // avertissement, le vendeur recliquait sans rien voir partir).
      e.lines = sansPrix.length === 1
        ? `Enregistrement bloqué : 1 ligne « prix à renseigner » (${nomLigne(sansPrix[0])}) — `
          + 'saisissez son prix dans Stock ou supprimez la ligne.'
        : `Enregistrement bloqué : ${sansPrix.length} lignes « prix à renseigner » `
          + `(${sansPrix.map(nomLigne).join(', ')}) — saisissez leur prix dans Stock ou supprimez ces lignes.`
    } else if (!usableLines().length) {
      e.lines = 'Au moins une ligne avec un produit et une quantité > 0'
    } else if (!accessoiresOnly) {
      // QX20 — un devis solaire DOIT contenir de l'équipement solaire cohérent
      // avec le marché. Résidentiel/industriel : ≥ 1 panneau ET ≥ 1 onduleur ;
      // agricole : ≥ 1 pompe. Échappatoire DOCUMENTÉE : cocher « Composition
      // libre » (accessoiresOnly, relabellée — incident fondateur 01/09 round
      // 2) désactive la garde pour un devis composé à la main (accessoires/
      // main-d'œuvre seuls, ou toute composition hors calculateur), MÊME sur
      // un devis « Hors réseau » — cette garde ne dépend jamais de `horsReseau`.
      const usable = usableLines()
      // AGNR36 — la garde classe chaque ligne sur désignation + produit lié.
      const has = (pred) => usable.some(l => pred(texteClassement(l, produits)))
      if (modeInstallation === 'agricole') {
        // AGR130 — une pompe EXISTANTE n'a pas de ligne pompe (le kit n'en
        // pose pas) ; une pompe NEUVE exige une pompe ENREGISTRABLE — AGNR31 :
        // son placeholder « prix à renseigner » ne compte plus (il ne part pas).
        const existante = pompageSaisie.mode_pompe === 'existante'
        if (!existante && !has(isPompe)) {
          e.lines = 'Un devis de pompage doit contenir au moins une pompe. '
            + 'Utilisez « Auto-remplir » ou ajoutez une pompe, ou cochez '
            + '« Composition libre ».'
        }
      } else {
        // Lot 11 — rôle déclaré d'abord (comme le résumé et le PDF), nom en repli ;
        // devis déjà enregistré avant la coupure : les mots-clés d'hier.
        // OFFGRID — un onduleur hors réseau compte comme onduleur : un devis
        // hors réseau qui ne porte QUE cette ligne doit pouvoir s'enregistrer.
        const { hasPanel, hasInverter } = equipementSolaireDesLignes(
          usable, produits, { parRole: !editId || editDevis?.classe_par_role === true })
        if (!hasPanel || !hasInverter) {
          const manque = [
            !hasPanel ? 'un panneau' : null,
            !hasInverter ? 'un onduleur' : null,
          ].filter(Boolean).join(' et ')
          e.lines = `Un devis solaire doit contenir au moins ${manque}. `
            + 'Utilisez « Auto-remplir » ou ajoutez ces lignes, ou cochez '
            + '« Composition libre ».'
        }
      }
    }
    // ERR-QAC-FACTURES-ECRAN-INVRAISEMBLABLES — les 12 factures partent comme
    // « réelles » (`entreesDeEtat`) : une facture sous les lignes fixes
    // du compteur est REFUSÉE (le serveur la refuserait aussi, après
    // l'enregistrement des lignes) ; un écart avec la facture d'hiver du lead
    // se fait CONFIRMER une fois (second clic), jamais corrigé en silence.
    // AGNR67 — série dérivée puis corrigée : jamais une conso que l'aperçu ne montre pas.
    const mixte = serieMixte(provenanceMois)
    if (mixte.length) {
      const nom = (l, s) => `${l.map(m => m.mois).join(', ')} ${s}${l.length > 1 ? 's' : ''}`
      const tapes = mixte.filter(m => !m.vide)
      const vides = mixte.filter(m => m.vide)
      e.factures = [tapes.length && nom(tapes, 'tapé'), vides.length && nom(vides, 'vide')]
        .filter(Boolean).join(', ') + ' : tapez les 12 mois ou effacez la correction'
    } else if (modeInstallation === 'residentiel' && parseFloat(fEte) > 0 && !facturesHiverEte(fHiver, fEte)
      && !(provenanceMois.length === 12 && provenanceMois.every(p => p === 'tapee'))) {
      e.factures = 'Facture d\'hiver manquante : saisissez-la (l\'été seul n\'est pas enregistré).' // AGNR68
    } else if (facturesSaisies) {
      const ctl = controlerFacturesSaisies(monthly, {
        factureHiverLead: selectedLead?.facture_hiver,
        chargesFixes: baremeSociete?.chargesFixes,
      })
      if (ctl.sousPlancher.length) {
        e.factures = `Facture(s) mensuelle(s) inférieure(s) aux lignes fixes du `
          + `compteur (${ctl.plancher.toFixed(2)} MAD TTC/mois) — mois `
          + `${ctl.sousPlancher.join(', ')}. Une facture réelle ne peut pas être `
          + 'aussi basse : corrigez la saisie (hiver/été ou détail mensuel).'
      } else if (ctl.ecartLead) {
        const signature = monthly.map(v => Number(v) || 0).join('|')
          + `#${ctl.ecartLead.lead}`
        if (facturesEcartConfirmeRef.current !== signature) {
          facturesEcartConfirmeRef.current = signature
          e.factures = `La facture d'hiver enregistrée (${formatNumber(parseFloat(fHiver) > 0 ? fHiver : ctl.ecartLead.serie, { maxDecimals: 2 })} MAD) `
            + `s'écarte de celle du lead (${formatNumber(ctl.ecartLead.lead, { maxDecimals: 2 })} MAD). `
            + 'Vérifiez la saisie, puis cliquez à nouveau pour confirmer.'
        }
      }
    }
    // Avertissement NON bloquant : le lead choisi est perdu et/ou archivé.
    // On le signale avant l'enregistrement sans jamais l'empêcher.
    const w = {}
    if (selectedLead && (selectedLead.perdu || selectedLead.is_archived)) {
      const flags = [
        selectedLead.perdu ? 'perdu' : null,
        selectedLead.is_archived ? 'archivé' : null,
      ].filter(Boolean).join(' et ')
      const nom = `${selectedLead.nom}${selectedLead.prenom ? ` ${selectedLead.prenom}` : ''}`.trim()
      w.lead = `Attention : le lead « ${nom} » est ${flags}. `
        + 'Vous pouvez tout de même créer ce devis.'
    }

    // T4-X4-013 — un devis ne naît pas expiré : une date de validité déjà passée est
    // refusée SUR le champ (le serveur applique la même règle). Un devis existant dont
    // la date est déjà passée reste enregistrable tant qu'on ne la change pas.
    const datePassee = Boolean(dateValidite)
      && dateValidite < todayLocalIso()
      && dateValidite !== (editDevis?.date_validite || null)
    if (datePassee) {
      setErreursChamps({ date_validite: MESSAGE_DATE_PASSEE })
      if (!e.submit) e.submit = `${LIBELLES_CHAMPS_ENTETE.date_validite} : ${MESSAGE_DATE_PASSEE}`
    }

    // AGNR58 — une ligne sans produit (hors « prix à renseigner », qui bloque)
    // ne disparaît plus en silence : annoncée, nommée.
    // T4-U3-008 — le bandeau dit le geste qui suit : il porte son propre
    // bouton de confirmation (CarteCreation, `data-testid="lignes-ecartees"`).
    const ecartees = e.lines ? [] : lignesEcartees(lines)
    if (ecartees.length) {
      const noms = ecartees.map(l => l.designation.trim()).join(', ')
      w.lignes = ecartees.length === 1
        ? `1 ligne sans produit ne sera pas enregistrée : ${noms}. `
          + 'Pour la garder, donnez-lui un produit ; sinon confirmez ci-dessous.'
        : `${ecartees.length} lignes sans produit ne seront pas enregistrées : ${noms}. `
          + 'Pour les garder, donnez-leur un produit ; sinon confirmez ci-dessous.'
      w.lignesNombre = ecartees.length
    }
    setWarnings(w)
    setErrors(e)
    return Object.keys(e).length === 0
  }

  // QJR66 (audit L3 du 29/08/2026) — LA SOUS-CLÉ D'ÉTUDE DU MARCHÉ COURANT,
  // et RIEN D'AUTRE.
  //
  // CE QUI SE PASSAIT. `persisterDevis` reconstruisait `etude_params` DE ZÉRO
  // et le posait en bloc dans le corps du devis : toute clé que l'écran ne
  // recompose pas lui-même — `factures_mensuelles_reelles`, `gamme`, et les
  // quatre blocs écrits par les rafraîchisseurs serveur (`etude_horaire`,
  // `dimensionnement`, `profils_comparatifs`, `simulation`) — DISPARAISSAIT à
  // la sauvegarde suivante du vendeur.
  //
  // CE QUI SE PASSE MAINTENANT. Le corps du devis ne porte plus d'étude du
  // tout ; l'écran écrit UNIQUEMENT la sous-clé de SON marché, par l'endpoint
  // de FUSION `PATCH /ventes/devis/<id>/etude-params/` (QJR62) — seules les
  // clés envoyées bougent, les autres restent intouchées bit à bit.
  //   • TOUS LES MARCHÉS — les ENTRÉES RÉELLES tapées par le vendeur sur CET
  //     écran, et elles seules : les 12 factures du client, la consommation
  //     annuelle et le distributeur (voir `entreesDeEtat`, etatDevis.js).
  //     ARBITRAGE ORCHESTRATEUR (QJR66, 29/08/2026) : « zéro perte ». Une
  //     première version de cette tâche n'écrivait RIEN en résidentiel, ce qui
  //     re-rouvrait le trou N1 — un devis créé À LA MAIN (hors devis auto d'un
  //     lead) n'avait plus AUCUN moyen d'alimenter
  //     `factures_mensuelles_reelles`, la donnée la plus précieuse du dossier,
  //     et le moteur PDF retombait sur une facture « avant » reconstruite
  //     depuis l'économie SUPPOSÉE (proxy circulaire). Ces trois clés sont des
  //     ENTRÉES déclarées `ECRAN` dans le schéma : c'est leur chemin.
  //     Le RESTE des entrées résidentielles (scénario, option recommandée)
  //     passe, lui, par le REGISTRE DE SURCHARGES D12 — pas par ici.
  //   • industriel / commercial — les cinq dérivées de leur étude
  //     d'autoconsommation (+ la catégorie commerciale, qui EST l'entrée de
  //     cette étude : elle choisit l'archétype de part diurne).
  //   • agricole — le bloc pompage (pompe, HMT, débit à la HMT, m³/jour,
  //     champ kWc, méthode d'irrigation).
  //   • résidentiel — RIEN DE PLUS que les entrées réelles ci-dessus : le
  //     serveur est propriétaire de son étude (dimensionnement, bloc horaire,
  //     profils, calepinage).
  // Le schéma serveur (`apps/ventes/domain/etude_schema.py`) est la SEULE
  // porte : une clé hors schéma ou une clé DÉRIVÉE dont l'écran n'est pas
  // propriétaire (`puissance_kwc`, `production_annuelle`,
  // `economies_annuelles`, `etude_horaire`…) est refusée en 400 français.
  // C'est voulu : ces chiffres-là appartiennent à l'étape qui les CALCULE.
  //
  // `null` RETIRE la clé (règle Z2) : une étude qui n'est plus calculable est
  // retirée, jamais laissée périmée — on envoie donc le bloc du marché même
  // quand l'étude est indisponible, pour effacer un chiffre devenu faux.
  //
  // LES ENTRÉES RÉELLES DE L'ÉCRAN — tous marchés (arbitrage « zéro perte »).
  // Reprend MOT POUR MOT les deux règles d'avant, sans en inventer une
  // troisième : le seed N1 (`facturesSaisies` — jamais les valeurs D'EXEMPLE
  // de `DEFAULT_MONTHLY_BILLS`) et la règle QF4 de `buildEtudeParamsChoice`
  // (une conso annuelle déjà connue ⇒ on n'envoie que le distributeur ; une
  // facture réelle saisie ⇒ les deux ; sinon le distributeur seulement s'il
  // n'est pas le défaut ONEE).
  //
  // AUCUNE CLÉ N'EST ENVOYÉE À `null` ICI : `null` SUPPRIME (règle Z2), et
  // supprimer les factures semées par le devis auto parce que CE vendeur n'a
  // rien retapé serait exactement la perte que cette tâche referme. Une clé
  // que l'écran ne connaît pas est simplement ABSENTE du corps — la fusion la
  // laisse alors intacte, bit à bit.
  // QF7 / QJR66 — LES CHOIX DU COMMERCIAL, tous marchés. L'ancien
  // `buildEtudeParamsChoice`, à la sémantique près : le scénario et l'option
  // recommandée AFFICHÉS À L'ÉCRAN sont persistés pour TOUS les modes
  // (résidentiel / industriel / commercial / agricole), pas seulement quand
  // une étude existe.
  //
  // POURQUOI C'EST BLOQUANT. `etude_params['scenario']` est LU par
  // `quote_engine/builder.py` (`_stored_choice`) et par `utils/options.py`
  // pour décider quelles lignes composent l'option vendue. Absent, le moteur
  // prend la branche « artefact » et TOTALISE TOUTES les lignes — les deux
  // onduleurs ET la batterie d'un devis « Les deux » — pendant que le total
  // d'affichage montre, lui, l'option choisie : DEUX chiffres contradictoires
  // sous les yeux du client. Le retirer du corps du devis (QJR66) sans le
  // remettre sur le canal de fusion ouvrait exactement ce trou.
  //
  // MAJEUR1e — l'option recommandée ne part que CHOISIE par le vendeur ; sur
  // « Auto », `null` : le conseil affiché n'est pas un choix, le serveur garde la
  // main (règle unique `choixDeEtat`, qui protège aussi un devis déjà parti).
  //
  // QJ31 (mode A) — ×N VILLAS IDENTIQUES. `selectors.py` multiplie le total du
  // devis par `etude_params['nombre_proprietes']` (défaut 1) : sans écrivain,
  // un devis ×4 rendait le total d'UNE villa. Il s'envoie à `null`
  // hors ×N — et c'est VOULU : le sélecteur multi-villa est
  // toujours dans un état défini, donc « pas de ×N à l'écran » signifie
  // vraiment « ce devis est mono-système », et `null` RETIRE la clé (règle Z2)
  // au lieu de laisser traîner le ×4 d'hier. Contraste avec les factures
  // réelles, où « rien de retapé » ne veut PAS dire « pas de factures » — d'où
  // l'absence de clé là-bas. Le mappeur `?edit=` repose le mode depuis cette
  // même clé (plus bas), sans quoi rouvrir un devis ×4 l'aurait remis à 1.
  const choixEcran = () => {
    const choix = choixDeEtat(
      { scenario, recommendedChoice, multiMode, nombreProprietes }, { recommended, devisServi: editDevis })
    // R11-20 — sans lead, la ville et les phases saisies restent avec le devis.
    if (!leadId && (sansLead.ville || sansLead.villeVidee)) {
      choix.site = sansLead.ville ? { ville: sansLead.ville } : null
    }
    if (!leadId && modeInstallation === 'residentiel' && (sansLead.phase || sansLead.phaseVidee)) {
      choix.phases = sansLead.phase || null
    }
    return choix
  }

  // QJR542 — la projection « étude du marché → clés etude_params légales »
  // vit dans UNE fonction pure partagée avec le devis automatique
  // (`features/ventes/quote/etudeMarcheBloc.js`) ; ici on ne fait que lui
  // passer l'état de l'écran. Résidentiel ⇒ `null` si rien à écrire (aucun
  // appel, voir `persisterDevis`).
  // QJR658 — l'état d'écran à enregistrer, dans la forme de `etatDevis.js`.
  const etatEcran = () => ({
    bareme: baremeSociete,
    mode: modeInstallation, dateValidite, tauxTva, discountPct, note, prixCible,
    echeancier: echeancierSaisie, echeancierAEnvoyer: echeancierAEnvoyer.current,
    conditions, conditionsServies: conditionsServies.current,
    lignes: lines, multiMode, nombreProprietes, scenario, recommendedChoice,
    // AGNR57 — de quoi construire les entrées réelles (`entreesDeEtat`).
    monthly, provenanceMois, facturesSaisies, fHiver, fEte, realBillSaisi, realBillMode,
    consoAnnuelleReelle, distributeur, distributeurChoisi, consoStockee: consoStockee.current,
    profilCi, ctxCi: ctxProfilCi, tarifSaisie, aujourdhui: aujourdhuiIso,
    ecoCi: { ...ecoCi, revente_demandee: profilCi.tension === 'mt' && Boolean(profilCi.revente) },
    // QJR575 — la sentinelle « Non précisée » se persiste null.
    categorieCommerciale: categorieCommerciale === CATEGORIE_NON_PRECISEE ? null : categorieCommerciale,
    commercialAnswers,
    pompe: {
      cv: pompeCv, hmt: pompeHmt, debit: pompeDebit, type: pompeType,
      alim: pompeAlim, profondeur: pompeProfondeur, distance: pompeDistance,
    },
    pompageSaisie,
    farm: {
      irrigation: farmIrrigation, region: farmRegion, crop: farmCrop,
      surfaceHa: farmSurfaceHa,
      hmtStatic: farmHmtStatic, hmtDrawdown: farmHmtDrawdown,
      attestation: attestationAgricole,
    },
    saisiesEco: ecoAvecCalendrier,
  })
  // Cœur de persistance extrait de `handleSubmit` (aucun changement de
  // comportement) : construit le payload + les lignes, écrit le devis (édition
  // atomique ou création atomique), attache l'étude du marché par l'endpoint de
  // fusion (QJR66 ci-dessus), et RENVOIE {devisId, devisCree} en cas de succès
  // — null sinon (le message HUMAIN est déjà posé dans `errors.submit`).
  // PV23bis (fondateur 20/08) — `ouvrirConception3D` ci-dessous réutilise
  // EXACTEMENT ce même chemin d'écriture pour le bouton « Concevoir en 3D » :
  // un seul endroit qui sait enregistrer un devis, jamais une seconde logique
  // dupliquée.
  // QJR553 — `surcharge` (optionnelle, « Revenir à cette version ») :
  // `{ lignes, entete, etude_params }` d'un instantané rejoués par CE MÊME
  // chemin d'écriture (replace-lines + jeton) — jamais un second chemin.
  // AGNR21 — une écriture refusée par le serveur (réponse HTTP) ou perdue en
  // route (réseau) ; jamais une erreur de programmation côté écran.
  const refusDistant = (err) => Boolean(err?.response) || err?.code === 'ERR_NETWORK'

  // AGNR40 — UNE `Idempotency-Key` par session de création : posée au premier
  // essai, renvoyée telle quelle à chaque nouvel essai (le serveur rejoue le
  // premier devis si la coupure est survenue APRÈS son commit), oubliée dès
  // qu'une création a réussi (la session de création est finie). Gardée avec le
  // brouillon (`creation`) : une page rechargée renvoie la même demande.
  const lignesEcarteesConfirmeRef = useRef(null) // AGNR73 — signature confirmée par le 2e clic
  const nouvelleCle = () => globalThis.crypto?.randomUUID?.()
    || `devis-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
  // AGNR40 — issue INCONNUE : la requête a pu être enregistrée sans que la
  // réponse arrive (coupure, délai, 5xx sans corps) ou la clé a déjà servi.
  const issueInconnue = (err) => {
    if (err?.response?.data?.code === 'idempotency_conflict') return true
    if (!err?.response) return ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(err?.code)
    return err.response.status >= 500 && !err.response.data?.detail
  }

  // ERR-AGNR40-IDEMPOTENCE-EN-VOL — 409 « idempotency_en_cours » : la MÊME
  // création tourne encore côté serveur (clé réservée). On réessaie avec la
  // MÊME clé jusqu'à recevoir le devis rejoué — jamais un second devis, jamais
  // une erreur affichée tant que le serveur travaille.
  // ERR-AGNR-VERROU-DEVIS-NEUF — même reprise pour `replace-lines` : un
  // re-clic après une réponse perdue renvoie le MÊME corps (même jeton), que
  // le serveur reconnaît (clé dérivée) et rejoue dès que le 1er a fini.
  const creerAtomiqueAvecReprise = (corps, idempotencyKey) => avecRepriseEnCours(
    () => ventesApi.createDevisAtomic(corps, { idempotencyKey }))
  const avecRepriseEnCours = async (appel) => {
    let dite = false
    try {
      for (let essai = 0; ; essai += 1) {
        try {
          return await appel()
        } catch (err) {
          const enCours = err?.response?.status === 409
            && err.response.data?.code === 'idempotency_en_cours'
          if (!enCours || essai >= REPRISES_EN_COURS) throw err
          if (!dite && essai >= REPRISES_AVANT_DE_LE_DIRE) {
            dite = true
            toast.info('Le serveur est encore en train de traiter votre enregistrement précédent : l’écran réessaie tout seul. '
              + 'Gardez cette page ouverte, vos saisies y sont toujours.', { id: ID_ATTENTE_EN_COURS, duration: Infinity })
          }
          await new Promise((r) => { setTimeout(r, DELAI_REPRISE_EN_COURS_MS) })
        }
      }
    } finally {
      if (dite) toast.dismiss(ID_ATTENTE_EN_COURS)
    }
  }

  // APOD70 — refus décliné : rien à dire. QJR549 — 409 `devis_modifie` :
  // quelqu'un (ou le catalogue) a écrit ce devis depuis l'ouverture ; bannière
  // NON bloquante, rien d'autre écrit.
  // Reconnexion SUR PLACE : l'erreur d'authentification ne reste pas affichée, l'écran dit ce qu'il reste à faire.
  useEffect(() => {
    const rouverte = () => setErrors((e) => (e.submit === SESSION_EXPIREE ? { ...e, submit: SESSION_ROUVERTE } : e))
    window.addEventListener(SESSION_RESTORED_EVENT, rouverte)
    return () => window.removeEventListener(SESSION_RESTORED_EVENT, rouverte)
  }, [setErrors])

  const refusDejaDit = (err) => {
    if (estRefusFranchissable(err)) return true
    const { status, data } = err?.response ?? {}
    if (status !== 409 || data?.code !== 'devis_modifie') return false
    setConflitVerrou({ par: data.updated_by_nom || '', parVous: Boolean(data.par_vous) })
    return true
  }

  const persisterDevis = async (surcharge = null) => {
    setSaving(true)
    // AGNR21 — trois issues : ok, PARTIEL (lignes écrites, étude ou registre
    // refusés : `reserve` porte le message), échec (null).
    let reserve = null
    try {
      // QJR515 — `statut` n'est JAMAIS dans l'en-tête d'édition (un envoyé ne
      // repasse jamais en brouillon) : posé seulement à la création ci-dessous.
      // QJR658 — en-tête et lignes construits par le module pur
      // (`etatVersEcritures`), le même que l'aller-retour testé.
      const ecritures = etatVersEcritures(etatEcran(), { recommended, devisServi: editDevis })
      const payload = { ...ecritures.entete }
      setErreursChamps({})
      // QX21 — lignes construites UNE fois (mêmes champs qu'avant : HT dérivé du
      // TTC saisi au taux DE LA LIGNE, groupe villa en mode « villas »).
      // XSAL14 — lignes retenues : produits utilisables + lignes de section/note
      // (intitulé non vide). L'ordre visuel est conservé (ordre = index) pour
      // intercaler les intertitres au bon endroit. Une ligne section/note ne
      // porte ni produit ni prix.
      // QJR523 — payload construit par le mappeur UNIQUE (lignesEcran.js) :
      // prix HT dérivé du TTC au taux DE LA LIGNE, groupe villa en mode
      // « villas », option / type / ordre / variante / verrous manuels
      // (QJR65 / D12, QJR218) et rôle stocké.
      const lignesPayload = ecritures.lignes

      let devisId
      let devisCree = null
      // APOD70 — le « oui » du Directeur vaut pour tout CET enregistrement.
      const suite = []
      if (editDevis) {
        // QJR544 — ÉDITION ATOMIQUE : en-tête + lignes + choix d'écran en UN
        // appel, UNE transaction serveur (replace-lines). Un échec ne change
        // RIEN (ni en-tête, ni lignes) ; plus de PATCH d'en-tête séparé.
        // QJR624 — l'échéancier part dans `entete` (contrat QJR504) : posé
        // par `etatVersEcritures` quand il est propre au devis ou touché.
        const extra = {
          entete: surcharge?.entete ? { ...payload, ...surcharge.entete } : payload,
          // AGNR22 — une version restaurée rejoue SON étude, telle que servie
          // (clés écran absentes à null, AGNR9) ; jamais `choixEcran()` de
          // l'écran d'avant (le ×4 posé depuis survivait à la restauration).
          etude_params: surcharge ? surcharge.etude_params : choixEcran(),
        }
        // QJR549 — le jeton part avec l'édition ; « Enregistrer quand même »
        // (après un 409) renvoie UNE fois sans jeton.
        if (jetonRef.current && !forcerSansJetonRef.current) {
          extra.expected_updated_at = jetonRef.current
        }
        forcerSansJetonRef.current = false
        const reponse = await avecRepriseEnCours(() => ventesApi.replaceLignesDevis(
          editDevis.id, surcharge?.lignes ?? lignesPayload, extra))
        if (reponse?.config?._passeOutre) suite.push(avecPasseOutre())
        armerJeton(reponse?.data?.updated_at)
        setConflitVerrou(null)
        devisId = editDevis.id
        // T4-X6-008 — ce que le serveur a ajusté en enregistrant (quantités
        // réécrites, saisies gardées) : dit tout de suite, jamais en silence.
        const alertes = Array.isArray(reponse?.data?.alertes) ? reponse.data.alertes : []
        devisCree = { reference: editDevis.reference, alertes,
                      titreAlertes: titreAjustementsEnregistrement(alertes) }
      } else {
        // QX21 — CRÉATION ATOMIQUE : devis + lignes en UN commit serveur → plus
        // de brouillon orphelin/partiel si la connexion est coupée en cours de
        // sauvegarde. Lead prioritaire : le client est résolu côté serveur.
        payload.statut = 'brouillon'
        if (leadId) payload.lead = parseInt(leadId)
        else payload.client = parseInt(clientId)
        // ERR-QAH-VENTES-TOTAL-DIVERGENCE-CREATION — les CHOIX de l'écran
        // (scénario, option recommandée, ×N) partent AVEC la création : ils
        // décident de l'option que suit l'argent, donc du total que renvoie le
        // serveur. Envoyés seulement après (PATCH `etude-params` ci-dessous),
        // la réponse de création totalisait TOUTES les lignes — les deux
        // onduleurs compris — et l'écran « Devis enregistré » affichait un prix
        // qu'aucun document ne porte. Le PATCH qui suit reste inchangé (il
        // repose les mêmes choix + les entrées réelles, sans bouger le total).
        // ERR-AGNR-CI-ETUDE-AJOUTEE-AU-REENREGISTREMENT — C&I : les ENTRÉES
        // de l'étude partent aussi AVEC la création (`etudeDeCreation`).
        const { data, aReporter } = await creerUneSeuleFois({
          corps: {
            ...payload,
            etude_params: etudeDeCreation(modeInstallation, choixEcran(), ecritures.etude),
            lignes: lignesPayload,
          },
          enCours: creation.enCours(), noter: creation.noter, nouvelleCle,
          envoyer: creerAtomiqueAvecReprise,
          incertain: (err) => issueInconnue(err) || err?.response?.data?.code === 'idempotency_en_cours',
        })
        devisId = data.id
        devisCree = data
        // AGNR21 — le devis EXISTE désormais : un nouvel essai (après une
        // réserve) l'édite, il n'en crée jamais un second.
        if (data?.id) {
          creation.faite(data)
          setEditDevis((d) => d || data)
          armerJeton(data?.updated_at)
        }
        // Le premier envoi avait abouti sans réponse : ce qui a changé depuis va à CE devis.
        if (aReporter) {
          const reponse = await avecRepriseEnCours(() => ventesApi.replaceLignesDevis(data.id, lignesPayload, {
            entete: ecritures.entete, etude_params: choixEcran(), expected_updated_at: data.updated_at,
          }))
          armerJeton(reponse?.data?.updated_at)
          devisCree = { ...data, ...reponse?.data }
        }
      }

      // QJR66 — l'étude du marché courant part par l'endpoint de FUSION, APRÈS
      // les lignes : le serveur vient d'y recalculer ses propres blocs
      // (`rafraichir_etudes_du_devis`), et cette fusion ne touche QUE les clés
      // qu'elle envoie. Résidentiel ⇒ aucun appel.
      // QJR553 — une version restaurée porte SA propre étude (déjà rejouée
      // ci-dessus) : l'étude de l'écran courant ne la recouvre pas.
      const etudeMarche = surcharge ? null : ecritures.etude
      if (etudeMarche) {
        try {
          const reponseEtude = await ventesApi.patchEtudeParams(devisId, etudeMarche, ...suite) // parametres-requete: (aucun — en-tête seul)
          // QJR549 — cette écriture avance aussi le jeton : ré-armé.
          armerJeton(reponseEtude?.data?.updated_at)
        } catch (errEtude) {
          // Le devis EST enregistré : une étude refusée ne doit jamais faire
          // croire à un échec d'enregistrement (ni pousser à un second POST
          // qui créerait un doublon). On le DIT, en français, et on continue.
          const detail = errEtude?.response?.data?.detail
          // CIQ222 — un 400 qui nomme un champ du tarif déclaré s'affiche SOUS ce champ.
          const erreursTarif = erreursTarifDeclare(detail)
          if (Object.keys(erreursTarif).length) setErrors((e) => ({ ...e, tarifDeclare: erreursTarif }))
          // AGNR21 — un refus qui vise les factures s'affiche aussi sous elles.
          else if (typeof detail === 'string' && /factur/i.test(detail)) setErrors((e) => ({ ...e, factures: detail }))
          const message = typeof detail === 'string'
            ? `Devis enregistré, étude non attachée : ${detail}`
            : "Devis enregistré, mais l'étude n'a pas pu être attachée."
          // AGNR21 — un refus du SERVEUR (ou une coupure réseau) laisse le
          // devis à moitié enregistré : c'est une réserve, l'écran reste.
          if (refusDistant(errEtude)) reserve = message
          toast.error(message)
        }
      }

      // QJR572 — le registre suit l'écran : APRÈS l'enregistrement réussi
      // (lignes + choix d'écran), un chemin DÉJÀ surchargé dont la valeur
      // affichée a changé est reposé (ou rendu à l'automatique sur « Auto »).
      // Rien à la création, rien sans surcharge. `etude_params` reste écrit
      // (repli du moteur). Une erreur est DITE, l'enregistrement reste fait.
      if (editDevis && !surcharge) {
        const { patch, regenerer } = ecartsAuRegistre({
          scenario,
          recommended_option: recommendedChoice,
          'taille.nb_panneaux': nbPanneaux,
        }, overridesReg)
        try {
          if (Object.keys(patch).length) {
            const { data } = await ventesApi.poserOverrides(devisId, patch, ...suite) // parametres-requete: (aucun — en-tête seul)
            setOverridesReg(data)
            armerJeton(data?.updated_at)
          }
          for (const chemin of regenerer) {
            const { data } = await ventesApi.regenererOverride(devisId, chemin, ...suite) // parametres-requete: (aucun — en-tête seul)
            setOverridesReg(data)
            armerJeton(data?.updated_at)
          }
        } catch (errOv) {
          const msg = messageErreurOverrides(errOv)
          setOverridesErreur(msg)
          const message = `Devis enregistré, registre non mis à jour : ${msg}`
          if (refusDistant(errOv)) reserve = reserve || message
          toast.error(message)
        }
      }

      // D-AGR-16 — à la création seulement, une fois le devis entièrement écrit.
      if (!editDevis) {
        const nonLie = await lierDevisALAtelier({ atelier, mode: modeInstallation, leadId, devisId })
        if (nonLie) toast.error(nonLie)
      }

      // Sur une réserve, l'écran garde la saisie : elle suit la version que ses propres écritures viennent de poser,
      // sinon la page rechargée l'écarterait comme « modifiée depuis » (QJR581).
      if (reserve) setEditDevis((d) => (d ? { ...d, updated_at: jetonRef.current || d.updated_at } : d))
      setReserveEnregistrement(reserve)
      return { devisId, devisCree, reserve }
    } catch (err) {
      if (refusDejaDit(err)) return null
      // Message HUMAIN, jamais de JSON brut — et le formulaire reste vivant.
      const raw = err?.response?.data ?? err
      let msg
      if (raw?.lead) {
        msg = 'Ce lead n\'existe plus (supprimé entre-temps ?). '
          + 'Choisissez-en un autre.'
        setLeadId('')
        setLeads(ls => ls.filter(l => String(l.id) !== String(leadId)))
      } else if (raw?.client) {
        msg = 'Ce client n\'existe plus. Choisissez un autre client ou un lead.'
        setClientId('')
        setClients(cs => cs.filter(c => String(c.id) !== String(clientId)))
      } else if (raw?.code === 'kwh_incoherent_factures') {
        // ERR-QAC-KWH-SAISI-INCOHERENT-FACTURES — refus serveur : sous le champ.
        msg = typeof raw.detail === 'string' ? raw.detail : MESSAGE_KWH_INCOHERENT
        setErrors(prev => ({ ...prev, conso: msg }))
      } else if (Object.keys(erreursBaseLegaleServeur(raw, lines)).length) {
        // AGR218 — refus « base légale obligatoire à 0 % » : le message du
        // serveur s'affiche SOUS le champ de la ligne visée.
        const parLigne = erreursBaseLegaleServeur(raw, lines)
        setLines(ls => ls.map(l => (parLigne[l._key]
          ? { ...l, _erreurBaseLegale: parLigne[l._key] } : l)))
        msg = raw.detail
      } else if (champsEntete(err)) {
        // AGNR33 — un refus 400 « par champ » de l'en-tête s'affiche SOUS le
        // champ et le bandeau le NOMME (jamais la phrase générique).
        const parChamp = champsEntete(err)
        setErreursChamps(parChamp)
        // Une étude C&I refusée à la création : le tarif fautif sous son champ.
        const tarif = erreursTarifDeclare(parChamp.etude_params)
        if (Object.keys(tarif).length) setErrors(prev => ({ ...prev, tarifDeclare: tarif }))
        // AGNR37 — le refus `echeancier` (AGNR12) s'affiche aussi sous la carte.
        if (parChamp.echeancier) setErrors(prev => ({ ...prev, echeancier: parChamp.echeancier }))
        msg = Object.entries(parChamp)
          .map(([champ, texte]) => `${LIBELLES_CHAMPS_ENTETE[champ]} : ${texte}`).join(' · ')
      } else if (!editDevis && issueInconnue(err)) {
        // AGNR40 — jamais « vérifiez les champs » quand le devis a pu être créé.
        msg = 'La connexion a été interrompue — vérifiez la liste des devis avant de recréer.'
      } else if (err?.response?.status === 401) {
        msg = SESSION_EXPIREE
      } else if (typeof raw?.detail === 'string') {
        msg = raw.detail
      } else {
        msg = 'L\'enregistrement a échoué — vérifiez les champs et réessayez.'
      }
      setErrors(prev => ({ ...prev, submit: msg }))
      return null
    } finally {
      setSaving(false)
    }
  }

  // D1 (relecture lot 5) — un devis accepté, refusé ou expiré ouvert par le
  // Directeur et NON modifié : rien n'est écrit. Sinon les défauts de l'écran
  // (scénario jamais déclaré…) partaient comme une modification, et le PDF du
  // client disait « Modifié … après acceptation ». La ville et la phase d'un
  // devis sans lead ne sont pas dans l'instantané que `dirty` compare.
  const rienAEnregistrer = () => {
    if (dirty || retoucheAbsorbeeRef?.current || !gelFranchissable(editDevis)) return false
    const servies = editDevis.saisiesSansLead ?? {}
    return Boolean(leadId)
      || ((sansLead?.ville ?? '') === (servies.ville ?? '')
        && (sansLead?.phase ?? '') === (servies.phase ?? ''))
  }

  // QJR547 — « Enregistrer comme modèle » photographie l'ÉCRAN : le devis
  // est d'abord enregistré par le chemin unique (`persisterDevis`), sans
  // quitter l'écran ; un échec (validation ou serveur) → aucun modèle.
  const enregistrerAvantModele = async () => {
    if (!validate()) return false
    if (rienAEnregistrer()) return true
    const res = await persisterDevis()
    if (!res || res.reserve) return false
    clear(); marquerEnregistre()
    return true
  }

  // QJR553 (D-QJR5-7) — « Revenir à cette version » : l'écran est rechargé
  // depuis le contenu de l'instantané (lignes, remise) puis enregistré par le
  // chemin NORMAL (replace-lines avec entete + etude_params + jeton) ; sur un
  // envoyé, c'est une correction sur place tracée (QJR518). Puis l'écran
  // relit le devis enregistré.
  const [versionHistorique, setVersionHistorique] = useState(0)
  const revenirAVersion = async (snap) => {
    const contenu = snap?.contenu || {}
    // Le lot (propre à UN devis) ne voyage pas : l'écran ne gère pas les lots.
    const lignesSnap = (contenu.lignes || []).map((l) => {
      const copie = { ...l }
      delete copie.lot
      return copie
    })
    if (!lignesSnap.length) return
    // AGNR22 — un instantané ancien SANS étude n'est jamais fusionné avec
    // l'état d'écran courant : la restauration est refusée, rien n'est écrit.
    if (!contenu.etude || typeof contenu.etude !== 'object') {
      toast.error('Version sans étude — restauration impossible.')
      return
    }
    const ok = await confirm({
      title: 'Revenir à cette version ?',
      description: 'Le devis reprend les lignes, la remise et l\'échéancier de cette '
        + 'version, puis il est enregistré. La version actuelle reste dans l\'historique.',
      confirmLabel: 'Revenir à cette version',
    })
    if (!ok) return
    setLines(withKeys(lignesServeurVersEcran(lignesSnap, tauxTva)))
    if (contenu.remise_globale != null) {
      setDiscountPct(String(parseFloat(contenu.remise_globale) || 0))
    }
    const entete = {}
    if (contenu.remise_globale != null) entete.remise_globale = contenu.remise_globale
    if (Array.isArray(contenu.echeancier)) entete.echeancier = contenu.echeancier
    const etude = contenu.etude
    const res = await persisterDevis({ lignes: lignesSnap, entete, etude_params: etude })
    if (res && !res.reserve) {
      // AGNR22 — l'écran suit l'étude de la version : le rechargement `?edit=`
      // ne repose le mode multi-propriétés que si la clé existe ; une version
      // mono (`nombre_proprietes` null) ramène l'écran à « Une seule ».
      if (!lignesSnap.some((l) => l.groupe_index != null)) {
        const n = parseInt(etude.nombre_proprietes, 10)
        if (Number.isFinite(n) && n > 1) {
          setMultiMode('multiplier')
          setNombreProprietes(String(n))
        } else {
          setMultiMode('none')
        }
      }
      toast.success('Version restaurée et enregistrée.')
      clear()
      setVersionHistorique(n => n + 1)
      setRechargeEdit(n => n + 1)
    }
  }

  // T4-U3-008 — un 1er clic qui ne fait qu'annoncer des lignes écartées amène
  // le bandeau (et son bouton de confirmation) sous les yeux.
  const montrerLignesEcartees = () => setTimeout(() => {
    globalThis.document?.querySelector('[data-testid="lignes-ecartees"]')
      ?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, 0)

  // R5-01 — un refus de `validate()` amène le bandeau des raisons sous les yeux :
  // le bouton « Créer » de l'en-tête est loin de lui, le clic paraissait muet.
  // V-E-12 — un échec du SERVEUR aussi : sur un devis de 39 lignes, sa raison
  // s'affichait au pied, hors écran. Conflit de version : son bandeau, en tête.
  const montrerRefus = () => setTimeout(() => {
    const chercher = (id) => globalThis.document?.querySelector(`[data-testid="${id}"]`);
    (chercher('erreur-enregistrement') ?? chercher('devis-verrou-banner'))
      ?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }, 0)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) { montrerRefus(); return }
    // AGNR73 — 1er clic : l'avertissement des lignes sans produit est affiché, rien n'est écrit ;
    // 2e clic sur les MÊMES lignes : enregistré sans elles ; lignes changées : nouvel avertissement.
    const signature = lignesEcartees(lines).map(l => `${l.designation.trim()}×${l.quantite}`).join('|')
    if (signature && lignesEcarteesConfirmeRef.current !== signature) {
      lignesEcarteesConfirmeRef.current = signature
      montrerLignesEcartees()
      return
    }
    if (rienAEnregistrer()) {
      toast.info('Aucune modification à enregistrer : le devis reste tel quel.')
      if (embedded && !onEnregistre) finish(editDevis.id, null)
      return
    }
    // EDC7 — capturé AVANT l'écriture : `editDevis` décide édition vs création.
    const enEdition = Boolean(editDevis)
    const res = await persisterDevis()
    if (!res) montrerRefus()
    // AGNR21 — sur une réserve, l'écran RESTE (formulaire, brouillon local,
    // bandeau persistant) : aucun panneau de succès ni envoi depuis un état
    // partiel.
    if (!res || res.reserve) return
    clear(); marquerEnregistre()
    // EDC7 (contrat EDC, fondateur 09/10/2026 : « l'édition complète revient
    // d'un coup au devis ») — un devis EXISTANT enregistré en Édition complète
    // embarquée RESTE dans l'éditeur, avec tout son état : le jeton vient
    // d'être ré-armé par `persisterDevis`, `marquerEnregistre()` remet `dirty`
    // à faux, la version locale suit `updated_at` (un brouillon local écrit
    // ensuite porte la BONNE version, QJR581) et l'historique des versions se
    // relit. Sans `onEnregistre` : `onDone` comme avant ; la création appelle
    // toujours `onDone` (le panneau bascule alors sur l'aperçu).
    if (embedded && enEdition && onEnregistre) {
      // MAJEUR1i — l'option du document chargé n'est plus celle du devis enregistré : l'aperçu la redit.
      setEditDevis(d => (d ? { ...d, updated_at: jetonRef.current || d.updated_at, option_recommandee: null } : d))
      setVersionHistorique(n => n + 1)
      toast.success('Modifications enregistrées.')
      if (res.devisCree?.alertes?.length) {
        toast.warning(`${res.devisCree.titreAlertes} ${res.devisCree.alertes.map(a => a.message).join(' ')}`)
      }
      onEnregistre(res.devisId)
      return
    }
    finish(res.devisId, res.devisCree)
  }

  // T4-U3-008 — « Créer / Enregistrer sans ces lignes » : la confirmation
  // EXPLICITE des lignes écartées annoncées (même chemin que le 2e clic).
  const confirmerSansLignesEcartees = () => {
    lignesEcarteesConfirmeRef.current = lignesEcartees(lines)
      .map(l => `${l.designation.trim()}×${l.quantite}`).join('|')
    return handleSubmit({ preventDefault: () => {} })
  }

  // PV23bis (fondateur 20/08) — « Concevoir en 3D » depuis l'écran de devis :
  // l'outil 3D travaille désormais TOUJOURS SUR LE DEVIS (jamais un aller-
  // retour lead déconnecté qui en créerait un second, cf. le bouton
  // ci-dessous). Le formulaire est d'abord enregistré (création ou édition,
  // via `persisterDevis` ci-dessus) pour que l'outil s'ouvre attaché à un
  // devis réel et resynchronise ses lignes (PV21) ; le chemin lead ne
  // survit que comme repli « conception avant devis valide », quand le
  // formulaire n'est pas encore un devis enregistrable.
  const ouvrirConception3D = async () => {
    if (!validate()) {
      if (leadId && selectedLead) navigate(`/devis-design/${selectedLead.id}`)
      return
    }
    // R2-19 (recette 22/11/2026) — un devis ouvert en édition et NON modifié
    // depuis son chargement (`dirty` = différent de la référence d'écran) n'a
    // rien à enregistrer : on ouvre l'outil 3D sans réécrire les lignes (qui
    // avançait le jeton et pouvait se heurter au verrou pour rien).
    if (editDevis && !dirty) {
      navigate(`/ventes/devis/${editDevis.id}/design`)
      return
    }
    const res = await persisterDevis()
    if (!res || res.reserve) return
    clear()
    marquerEnregistre()
    navigate(`/ventes/devis/${res.devisId}/design`)
  }

  return {
    usableLines, enregistrerAvantModele, versionHistorique, revenirAVersion, handleSubmit,
    ouvrirConception3D, confirmerSansLignesEcartees,
  }
}
