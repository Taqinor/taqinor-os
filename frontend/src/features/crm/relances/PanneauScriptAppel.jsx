// CAD152 — T5 : LE SCRIPT SOUS LES YEUX PENDANT L'APPEL.
//
// Avant : « Appeler » était un `tel:` nu sur les trois écrans qui l'exposent
// (ligne de touche, rail de la fiche), et le seul chemin vers un script
// passait par la modale WhatsApp, dont le CTA journalise un « WhatsApp
// ouvert ». Ce panneau est le FRÈRE de `PanneauProposerVisite` (même ligne,
// même patron dépliable) : il charge le lead (la ligne n'a que l'étape),
// affiche le script et les questions encore à poser, écrit les réponses par
// le CHEMIN DE LA FICHE (`PATCH /crm/leads/<id>/` — le serveur y recalcule le
// score), et mène à l'issue avec le vocabulaire EXISTANT de la touche (CKP4).
//
// Trois règles tenues ici, et testées :
//   · aucun envoi, aucun POST « WhatsApp ouvert » — le panneau ne fait que
//     LIRE (`getPanneauAppel`, `getRelanceEtapeMessage`) et écrire la fiche ;
//   · aucune question formulée ici : le texte est le `help_text` servi par le
//     contrat (`panneau_appel.json`), l'ORDRE et les consignes viennent de
//     `appelGuidance.js` ;
//   · une erreur NOMME le champ, sous le champ (règle fondateur du 08/09).
//
// Décision fondateur du 24/09/2026 (revue des questions d'appel) : plus de
// question « propriétaire ou locataire » ni de flux locataire (un locataire
// qui paie est installé), plus de question « abonnement et entretien du
// compteur » (toute facture les porte, toujours) ; chaque question s'affiche
// SEULE, ses remarques internes en retrait (`decouperQuestion`). Le panneau
// reste ouvert d'une réponse à l'autre : c'est la FRISE qui garde ses lignes
// montées pendant un rechargement (`CadenceFrise.jsx`), pas ce composant.
import { useEffect, useRef, useState } from 'react'
import {
  Copy, PhoneCall, TriangleAlert,
} from 'lucide-react'
import { Badge, Button } from '../../../ui'
import { toastInfo } from '../../../lib/toast'
import crmApi from '../../../api/crmApi'
import fieldLabels from '../workspace/fieldLabels'
import MessageVisiteDialog from './MessageVisiteDialog'
import { RAISON_WHATSAPP_OPPOSE } from '../stages'
import {
  guidanceAppel, scriptTouche,
  normaliserSaisie, messageErreurServeur, fenetreAppel,
  mentionEquipementNonCompte, MENTION_D7, BANDEAU_PROFIL_SUPPOSE,
  EXPLICATION_PROFIL_SUPPOSE,
  CONSIGNE_CRENEAU, RAMADAN_PAS_DE_SOIR, JOUR_NON_APPELABLE,
  NON_COMPTE_TITRE, NON_COMPTE_FUTURES_CHARGES, NON_COMPTE_TRANCHE_ONEE,
  VISITE_POINT_EAU_TITRE, VISITE_POINT_EAU_CONSIGNE,
  VISITE_PRO_TITRE, VISITE_PRO_CONSIGNE,
} from './appelGuidance'
import { refusConflit } from '../../../lib/apiError'
import BasculeReplie from './BasculeReplie'
import { QuestionPosee, SectionQuestions } from './QuestionsAppel'
import IssuesAppel from './IssuesAppel'
import { useNumeroACorriger } from './numeroACorriger'
import { useOuvertureScript } from './ouvertureScript'
import { typeEtape } from './parcours'
import { ecrireReponses, lireReponses, placeDe, questionsEnPlace, useFormeAppel } from './reponsesAppel'

const PANNEAU_INDISPONIBLE = 'Questions indisponibles pour le moment — le '
  + 'script de l’étape reste lisible.'

// Écritures de droite à gauche — seulement quand le texte EST dans cette
// langue (jamais pour une version française partie en repli, CAD64).
const LANGUES_RTL = ['darija', 'ar']

/** CSV15 — la facture d'un lead résidentiel se dit « pour un mois » ou « pour
 *  deux mois » : le serveur la ramène au mois (`facture_periodicite`, CAD158,
 *  mêmes valeurs que la fiche). Sans la période, un montant de deux mois serait
 *  enregistré deux fois trop grand. */
const CHAMPS_FACTURE_PERIODE = Object.freeze(['facture_hiver', 'facture_ete'])

const sansCle = (cle) => (objet) => Object.fromEntries(Object.entries(objet).filter(([k]) => k !== cle))

// L5S-189 — sur un numéro à corriger, aucun script d'appel : rien à composer.
export default function PanneauScriptAppel(props) {
  return useNumeroACorriger(props.etape) ? null : <Panneau {...props} />
}

function Panneau({
  leadId,
  // La touche de la LIGNE d'où le panneau s'ouvre (`relance_etape_v2`) :
  // son script est lu tel quel, et sa phase prime (la frise peut ouvrir une
  // touche à venir). Absente sur la fiche : la prochaine touche du lead.
  etape = null,
  // 'ligne' : bulle dépliable sur la touche ; 'fiche' : toujours déplié
  // (dans la modale d'appel du rail de la fiche).
  mode = 'ligne',
  ouvert = false,
  onBasculer,
  telephone = '',
  onComposer,
  onSaisirIssue,
  // SUIVI-BLOCAGE (30/09/2026) — la touche de la ligne est datée d'un jour À
  // VENIR. L'issue n'est PLUS verrouillée pour autant : un appel passé en
  // avance a bien eu lieu, et ne pas pouvoir dire ce qui s'y est dit bloquait
  // tout le suivi jusqu'à l'échéance. Le drapeau ne sert plus qu'à DIRE que
  // la réponse sera datée d'aujourd'hui (« traitée en avance », CAD44).
  issueEnAvance = false,
  onLeadEcrit,
  // L5S-153 à 156 — dans la file : deux formes, des coches en place, et rien de perdu. `issues` remplace alors
  // « Composer » et « Saisir l'issue » (absent : la colonne de droite les porte).
  dansFile = false,
  issues,
}) {
  const actif = mode === 'fiche' || ouvert
  const [etat, setEtat] = useState({ chargement: false, panneau: null, erreur: '' })
  const [version, setVersion] = useState(0)
  const [script, setScript] = useState({ chargement: false, rendu: null, erreur: false })
  const [courte, changerForme] = useFormeAppel()
  const [garde] = useState(() => (dansFile && etape ? lireReponses(etape.id) : {}))
  const [saisies, setSaisies] = useState(garde.saisies ?? {})
  // Les réponses enregistrées pendant cet appel : leur valeur, et l'entrée gardée à sa place.
  const [ecrites, setEcrites] = useState(garde.ecrites ?? {})
  const [faites, setFaites] = useState(garde.faites ?? [])
  const [erreurs, setErreurs] = useState({})
  const [enCours, setEnCours] = useState('')
  const [objetsEcrits, setObjetsEcrits] = useState({})
  const [periodes, setPeriodes] = useState(garde.periodes ?? {})
  const [score, setScore] = useState(null)

  // N3 — un choix parti et pas encore enregistré se voit, mais ne se garde pas : rechargé, il n'est pas choisi.
  const enAttente = useRef(new Set())

  const etapeId = etape?.id ?? null
  useEffect(() => {
    if (!dansFile || etapeId === null) return
    const gardees = Object.fromEntries(Object.entries(saisies).filter(([champ]) => !enAttente.current.has(champ)))
    ecrireReponses(etapeId, { saisies: gardees, ecrites, faites, periodes })
  }, [dansFile, etapeId, saisies, ecrites, faites, periodes])
  const oppose = !!etape?.lead_ne_plus_contacter
  // Le script de la LIGNE : une touche d'APPEL qui porte un gabarit (CAD78).
  const scriptLigne = Boolean(etape) && etape.canal === 'appel' && Boolean(etape.template_cle)

  // Le panneau du lead, lu à chaque ouverture et après chaque réponse
  // enregistrée (la question répondue disparaît : c'est le SERVEUR qui le
  // dit). Patron `queueMicrotask` : aucun setState synchrone dans l'effet.
  useEffect(() => {
    let active = true
    if (!actif || !leadId) return () => { active = false }
    if (typeof crmApi.getPanneauAppel !== 'function') {
      queueMicrotask(() => {
        if (active) setEtat({ chargement: false, panneau: null, erreur: PANNEAU_INDISPONIBLE })
      })
      return () => { active = false }
    }
    queueMicrotask(() => { if (active) setEtat((e) => ({ ...e, chargement: true, erreur: '' })) })
    crmApi.getPanneauAppel(leadId)
      .then((r) => { if (active) setEtat({ chargement: false, panneau: r?.data ?? null, erreur: '' }) })
      .catch(() => {
        if (active) setEtat((e) => ({ ...e, chargement: false, erreur: PANNEAU_INDISPONIBLE }))
      })
    return () => { active = false }
  }, [actif, leadId, version])

  // Le script de la touche : le MÊME rendu que le message (lecture pure,
  // jamais le POST qui journaliserait un « WhatsApp ouvert »).
  useEffect(() => {
    let active = true
    if (!actif || !scriptLigne) return () => { active = false }
    if (typeof crmApi.getRelanceEtapeMessage !== 'function') {
      queueMicrotask(() => { if (active) setScript({ chargement: false, rendu: null, erreur: true }) })
      return () => { active = false }
    }
    queueMicrotask(() => { if (active) setScript((s) => ({ ...s, chargement: true, erreur: false })) })
    crmApi.getRelanceEtapeMessage(etapeId)
      .then((r) => { if (active) setScript({ chargement: false, rendu: r?.data ?? null, erreur: false }) })
      .catch((err) => { if (active) setScript({ chargement: false, rendu: null, erreur: refusConflit(err, 'Script indisponible pour le moment.') }) })
    return () => { active = false }
  }, [actif, scriptLigne, etapeId])

  // AGR418 (D-AGR-4) — fin d'appel AGRICOLE : la visite de relevé du point
  // d'eau est-elle requise AVANT le devis ? La règle est celle du SERVEUR
  // (`devis_auto.visite_point_eau_avant_devis`, détail du lead, AGR403) —
  // jamais recalculée ici. Relue avec le panneau (même `version`).
  const segmentPanneau = etat.panneau?.segment || null
  const [visitePointEau, setVisitePointEau] = useState(null)
  const [messagePointEau, setMessagePointEau] = useState(false)
  // CIQ420 — fin d'appel PRO : la visite avant devis, lue au serveur
  // (`devis_auto.visite_avant_devis`, CIQ404) et jamais recalculée ici.
  const [visitePro, setVisitePro] = useState(null)
  const [messageVisitePro, setMessageVisitePro] = useState(false)
  useEffect(() => {
    let active = true
    if (!actif || !leadId || !['industriel', 'commercial'].includes(segmentPanneau)
        || typeof crmApi.getLead !== 'function') {
      queueMicrotask(() => { if (active) setVisitePro(null) })
      return () => { active = false }
    }
    crmApi.getLead(leadId)
      .then((r) => {
        if (active) setVisitePro(r?.data?.devis_auto?.visite_avant_devis ?? null)
      })
      .catch(() => { if (active) setVisitePro(null) })
    return () => { active = false }
  }, [actif, leadId, segmentPanneau, version])
  useEffect(() => {
    let active = true
    if (!actif || !leadId || segmentPanneau !== 'agricole'
        || typeof crmApi.getLead !== 'function') {
      queueMicrotask(() => { if (active) setVisitePointEau(null) })
      return () => { active = false }
    }
    crmApi.getLead(leadId)
      .then((r) => {
        if (active) setVisitePointEau(r?.data?.devis_auto?.visite_point_eau_avant_devis ?? null)
      })
      .catch(() => { if (active) setVisitePointEau(null) })
    return () => { active = false }
  }, [actif, leadId, segmentPanneau, version])

  const panneau = etat.panneau
  const toucheLigne = etape
    ? { id: etape.id, template_cle: etape.template_cle || '', canal: etape.canal }
    : undefined
  const g = panneau ? guidanceAppel(panneau, etape ? { touche: toucheLigne } : {}) : null
  // Dans la file, la présence supposée est une question comme les autres, la première : jamais posée deux fois.
  const listeQuestions = dansFile && g?.livre
    ? questionsEnPlace([...(g.enTete ? [g.enTete] : []), ...g.questions.filter((q) => q.champ !== g.enTete?.champ)], faites) : null
  const cleTouche = etape ? etape.template_cle : panneau?.touche?.template_cle
  const titreTouche = scriptTouche(cleTouche)?.titre ?? null
  // L5S-190 — la clé du script lu : celle de la touche d'appel, à défaut son type d'étape.
  useOuvertureScript({
    lead: leadId, actif, place: etapeId ?? 'fiche',
    scriptCle: etape ? ((etape.canal === 'appel' && etape.template_cle) || typeEtape(etape).id) : panneau?.touche?.template_cle,
  })
  // CAD155 — la fenêtre RÉELLE du jour (servie, jamais recopiée) : elle vaut
  // pour tout appel, quel que soit le segment.
  const fenetre = panneau ? fenetreAppel(panneau) : null

  // Le texte à lire : celui de la LIGNE (touche d'appel scriptée), sinon
  // l'accroche servie par le contrat pour la prochaine touche (fiche).
  const rendu = scriptLigne ? script.rendu : null
  const accroche = scriptLigne ? (rendu?.message ?? null) : (etape ? null : g?.accroche ?? null)
  const langueScript = scriptLigne ? rendu?.langue : panneau?.script?.langue
  const rtl = Boolean(accroche) && !(scriptLigne && rendu?.repli_langue)
    && LANGUES_RTL.includes(langueScript)
  const manquants = (scriptLigne ? rendu?.placeholders_manquants : panneau?.script?.placeholders_manquants) || []

  const copier = async () => {
    if (!accroche) return
    try {
      await navigator.clipboard.writeText(accroche)
      toastInfo('Texte copié.')
    } catch {
      console.warn('PanneauScriptAppel (copier) : best-effort — presse-papier indisponible : le texte reste lisible.')
    }
  }

  const ecrire = (entree, valeur, supplement = {}) => {
    if (enCours || typeof crmApi.updateLead !== 'function') return
    setEnCours(entree.champ)
    setErreurs((e) => ({ ...e, [entree.champ]: '' }))
    if (dansFile) {
      // Le choix touché se voit tout de suite ; la coche attend le serveur. Une panne le laisse marqué, à renvoyer.
      if (Array.isArray(entree.choix)) {
        enAttente.current.add(entree.champ)
        setSaisies((s) => ({ ...s, [entree.champ]: valeur }))
      }
      setEcrites(sansCle(entree.champ))
    }
    Promise.resolve()
      .then(() => crmApi.updateLead(leadId, { [entree.champ]: valeur, ...supplement }))
      .then((r) => {
        const data = r?.data
        // Le score est recalculé par le serveur à chaque écriture de fiche
        // (`LeadViewSet.perform_update`) : on AFFICHE le sien, jamais un
        // calcul d'écran.
        if (data && data.score !== undefined && data.score !== null) setScore(data.score)
        // CSV1 — un objet écrit (réponses d'activité) devient la base de la
        // prochaine fusion tout de suite, sans attendre le rechargement du
        // panneau : deux réponses données coup sur coup ne s'effacent pas.
        if (valeur && typeof valeur === 'object' && !Array.isArray(valeur)) {
          const ecrit = data?.[entree.champ]
          setObjetsEcrits((o) => ({
            ...o,
            [`${leadId}.${entree.champ}`]: ecrit && typeof ecrit === 'object' ? ecrit : valeur,
          }))
        }
        enAttente.current.delete(entree.champ)
        if (dansFile) {
          const place = placeDe(listeQuestions, entree.champ)
          setEcrites((e) => ({ ...e, [entree.champ]: valeur }))
          if (place) setFaites((f) => (placeDe(f.map((x) => x.entree), entree.champ) ? f : [...f, place]))
          setVersion((v) => v + 1)
          onLeadEcrit?.(data)
          return
        }
        setSaisies(sansCle(entree.champ))
        setPeriodes(sansCle(entree.champ))
        toastInfo(`« ${entree.libelle} » enregistré sur la fiche.`)
        setVersion((v) => v + 1)
        onLeadEcrit?.(data)
      })
      .catch((err) => {
        const statutEcriture = err?.response?.status
        const donnees = (statutEcriture === 400 || statutEcriture === 409) ? err?.response?.data : null
        // N3 — refusé par le serveur : la réponse n'est plus choisie, le message reste sous la question.
        if (statutEcriture >= 400 && statutEcriture < 500 && Array.isArray(entree.choix)) setSaisies(sansCle(entree.champ))
        setErreurs((e) => ({
          ...e,
          [entree.champ]: messageErreurServeur(entree, donnees)
            || `« ${entree.libelle} » : la réponse n’a pas pu être enregistrée — réessayez.`,
        }))
      })
      .finally(() => setEnCours(''))
  }

  // CSV16 — « Non » à « L'été, votre facture change-t-elle ? » : le client a dit
  // « pareil », donc la facture d'été EST celle de l'hiver (déjà au mois) ; les
  // deux champs partent ensemble, et la question n'est plus reposée. Sans
  // facture d'hiver connue, rien n'est copié (aucun montant inventé).
  const choisir = (entree, valeur) => {
    const hiver = panneau?.prefill?.facture_hiver
    if (entree.champ === 'ete_differente' && valeur === false
        && hiver !== undefined && hiver !== null && hiver !== '') {
      ecrire(entree, false, { facture_ete: hiver })
      return
    }
    ecrire(entree, valeur)
  }

  const avecPeriode = (entree) => g?.famille === 'residentiel'
    && CHAMPS_FACTURE_PERIODE.includes(entree.champ)

  const enregistrerLibre = (entree) => {
    const { valeur, erreur } = normaliserSaisie(entree, saisies[entree.champ] ?? '')
    if (erreur) {
      setErreurs((e) => ({ ...e, [entree.champ]: erreur }))
      return
    }
    // CSV15 — la période de la facture part AVEC le montant (jamais seul).
    ecrire(entree, valeur, avecPeriode(entree)
      ? { facture_periodicite: periodes[entree.champ] || 'mensuelle' } : {})
  }

  // Ce qu'il faut à une question posée (`QuestionsAppel.jsx`) : l'état reste ici.
  const contexteQuestions = {
    leadId, prefill: panneau?.prefill, objetsEcrits, saisies, erreurs, enCours,
    periodes, setSaisies, setErreurs, setPeriodes, ecrire, choisir, avecPeriode,
    enregistrerLibre, ecrites: dansFile ? ecrites : null,
  }

  const issuesDuPanneau = issues === undefined ? (
    <IssuesAppel
      telephone={telephone} onComposer={onComposer}
      onSaisirIssue={onSaisirIssue} issueEnAvance={issueEnAvance}
    />
  ) : issues

  const contenu = (
    <div className="mt-2 flex flex-col gap-2 text-xs text-muted-foreground">
      {/* CADV141 — la visite : demandée par le client (créneaux) ou à proposer. */}
      {panneau?.visite_client?.ligne && (
        <p className="rounded-md border border-border bg-muted/40 p-2 text-sm font-medium text-foreground"
          role="status" data-testid="ligne-visite-client">
          {panneau.visite_client.ligne}
        </p>
      )}
      {/* CAD152/CAD172 (Q5) — profil SUPPOSÉ (drapeau servi, le même que la
          proposition) : le bandeau, et la question de présence EN TÊTE. */}
      {g?.livre && g.profilSuppose && (
        <div
          className="flex flex-col gap-1.5 rounded-md border border-warning/40 bg-warning/10 p-2"
          role="status" data-testid="bandeau-profil-suppose"
        >
          <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <TriangleAlert className="size-3.5 shrink-0 text-warning" aria-hidden="true" />
            {BANDEAU_PROFIL_SUPPOSE}
          </p>
          <p>{EXPLICATION_PROFIL_SUPPOSE}</p>
          {g.enTete && !dansFile && (
            <QuestionPosee key={g.enTete.champ} entree={g.enTete} {...contexteQuestions} />
          )}
        </div>
      )}
      {g?.avertissement && (
        <p className="text-xs text-warning-text" data-testid="segment-a-confirmer">{g.avertissement}</p>
      )}
      {titreTouche && <Badge tone="neutral" className="self-start">{titreTouche}</Badge>}
      {scriptLigne && (
        <div className="flex flex-col gap-1.5" data-testid="texte-touche">
          {script.chargement && <p>Chargement du script…</p>}
          {script.erreur && <p>{script.erreur === true ? 'Script indisponible pour le moment.' : script.erreur}</p>}
          {rendu && (
            <p
              className={`whitespace-pre-wrap rounded-md bg-muted/40 p-2 text-foreground ${dansFile ? 'cs-appel__dire' : 'text-sm'}${rtl ? ' text-right' : ''}`}
              dir={rtl ? 'rtl' : 'auto'} lang={rtl ? 'ar' : 'fr'}
              data-testid="texte-touche-contenu"
            >
              {rendu.message || '—'}
            </p>
          )}
        </div>
      )}
      {!scriptLigne && accroche && (
        <p
          className={`whitespace-pre-wrap rounded-md bg-muted/40 p-2 text-sm text-foreground${rtl ? ' text-right' : ''}`}
          dir={rtl ? 'rtl' : 'auto'} lang={rtl ? 'ar' : 'fr'}
          data-testid="script-accroche"
        >
          {accroche}
        </p>
      )}
      {accroche && (
        <div className="flex justify-end">
          <Button type="button" size="sm" variant="outline" onClick={copier}>
            <Copy className="size-3.5" /> Copier
          </Button>
        </div>
      )}
      {manquants.length > 0 && (
        <p className="text-xs text-warning-text">
          Informations manquantes ({manquants.join(', ')}) — la phrase correspondante a été omise du script.
        </p>
      )}
      {fenetre && (
        <div className="flex flex-col gap-1 rounded-md border border-border p-2" data-testid="fenetre-du-jour">
          {fenetre.appelable ? (
            <>
              <p className="font-medium text-foreground" data-testid="fenetre-plage">
                Fenêtre d’appel du jour : {fenetre.plage}
                {fenetre.pause ? ` (pause ${fenetre.pause})` : ''}
              </p>
              {fenetre.ramadan && (
                <p className="text-warning-text" data-testid="ramadan-pas-de-soir">{RAMADAN_PAS_DE_SOIR}</p>
              )}
              <p>{CONSIGNE_CRENEAU}</p>
              <ul className="ml-4 list-disc">
                {fenetre.creneaux.map((c) => (
                  <li key={c} data-testid="creneau-propose">{c}</li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <p data-testid="jour-non-appelable">{JOUR_NON_APPELABLE}</p>
              {fenetre.ramadan && (
                <p className="text-warning-text" data-testid="ramadan-pas-de-soir">{RAMADAN_PAS_DE_SOIR}</p>
              )}
            </>
          )}
        </div>
      )}
      {etat.chargement && !panneau && <p>Chargement des questions…</p>}
      {etat.erreur && <p data-testid="panneau-indisponible">{etat.erreur}</p>}
      {g && !g.livre && (
        <p className="text-sm text-foreground" role="status" data-testid="segment-non-livre">{g.message}</p>
      )}
      {/* CAD175 — garde-fou des segments que le calcul ne traite pas : aucun
          chiffre d'économie ne s'annonce au téléphone. */}
      {g?.livre && g.gardeFous?.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md border border-warning/40 bg-warning/10 p-2" role="status">
          {g.gardeFous.map((t) => (
            <p key={t} className="text-foreground" data-testid="garde-fou-segment">{t}</p>
          ))}
        </div>
      )}
      {g?.livre && <SectionQuestions g={g} contexte={contexteQuestions} liste={listeQuestions} />}
      {/* CAD157 — ce que le chiffre ne compte PAS, dit à côté des réponses :
          aucune de ces mentions n'ouvre un champ au calcul (D7 tranchée). */}
      {/* CSV6 — ce bloc est RÉSIDENTIEL (orientation et ombrage, clim/VE/pompe,
          tranche ONEE, montant de la facture) : un lead pro ou agricole n'a ni
          D7 ni ces mentions, il ne les voit pas. */}
      {g?.livre && g.famille === 'residentiel' && (
        <div className="flex flex-col gap-1 rounded-md border border-border p-2" data-testid="non-compte">
          <p className="font-medium text-foreground">{NON_COMPTE_TITRE}</p>
          <p data-testid="mention-d7">{MENTION_D7}</p>
          <p data-testid="non-compte-futures-charges">{NON_COMPTE_FUTURES_CHARGES}</p>
          <p data-testid="non-compte-tranche-onee">{NON_COMPTE_TRANCHE_ONEE}</p>
          {(panneau?.equipements || []).map((e) => {
            const mention = mentionEquipementNonCompte(
              e, (champ) => fieldLabels[champ]?.label || champ)
            return mention && (
              <p key={e.cle} className="text-warning-text" data-testid={`non-compte-equipement-${e.cle}`}>
                {mention}
              </p>
            )
          })}
        </div>
      )}
      {score !== null && (
        <p className="font-medium text-foreground" data-testid="score-recalcule">
          Score recalculé : {score}/100
        </p>
      )}
      {g?.livre && (
        <details data-testid="objections-appel">
          <summary className="cursor-pointer font-medium text-foreground">
            Si le client objecte
          </summary>
          <div className="mt-1.5 flex flex-col gap-1.5">
            {g.objections.map((o) => (
              <div key={o.cle} data-testid={`objection-${o.cle}`}>
                <p className="font-medium text-foreground">{o.titre}</p>
                <p>{o.quand}</p>
                <p className="italic text-foreground">« {o.reponse} »</p>
                <p>{o.jamais}</p>
                {o.ensuite && <p>{o.ensuite}</p>}
              </div>
            ))}
          </div>
        </details>
      )}
      {g?.livre && (
        <details data-testid="interdits-appel">
          <summary className="cursor-pointer font-medium text-foreground">
            Ce qui ne se dit jamais au téléphone
          </summary>
          <ul className="ml-4 mt-1.5 list-disc">
            {g.interdits.map((t) => <li key={t}>{t}</li>)}
          </ul>
        </details>
      )}
      {/* AGR418 — fin d'appel agricole : niveau ou débit du forage inconnu →
          la visite de relevé AVANT le devis, et son message (AGR414). */}
      {g?.livre && g.famille === 'agricole' && visitePointEau?.requise && (
        <div
          className="flex flex-col gap-1.5 rounded-md border border-warning/40 bg-warning/10 p-2"
          role="status" data-testid="visite-point-eau"
        >
          <p className="font-medium text-foreground">{VISITE_POINT_EAU_TITRE}</p>
          <p>{VISITE_POINT_EAU_CONSIGNE}</p>
          {Array.isArray(visitePointEau.motifs) && visitePointEau.motifs.length > 0 && (
            <ul className="ml-4 list-disc">
              {visitePointEau.motifs.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
          {oppose ? <p>{RAISON_WHATSAPP_OPPOSE}</p> : (
            <Button
              type="button" size="sm" variant="outline" className="self-start"
              onClick={() => setMessagePointEau(true)}
            >
              Proposer la visite (message)
            </Button>
          )}
          <MessageVisiteDialog
            leadId={leadId} cle="visite_releve_point_eau" etapeId={etapeId}
            open={messagePointEau} onOpenChange={setMessagePointEau}
          />
        </div>
      )}
      {/* CIQ420 — fin d'appel PRO : visite requise avant le devis. */}
      {g?.livre && g.famille === 'pro' && visitePro?.requise && (
        <div
          className="flex flex-col gap-1.5 rounded-md border border-warning/40 bg-warning/10 p-2"
          role="status" data-testid="visite-avant-devis-pro"
        >
          <p className="font-medium text-foreground">{VISITE_PRO_TITRE}</p>
          <p>{VISITE_PRO_CONSIGNE}</p>
          {Array.isArray(visitePro.motifs) && visitePro.motifs.length > 0 && (
            <ul className="ml-4 list-disc">
              {visitePro.motifs.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
          {oppose ? <p>{RAISON_WHATSAPP_OPPOSE}</p> : (
            <Button
              type="button" size="sm" variant="outline" className="self-start"
              onClick={() => setMessageVisitePro(true)}
            >
              Proposer la visite (message)
            </Button>
          )}
          <MessageVisiteDialog
            leadId={leadId} cle="visite_proposition" etapeId={etapeId}
            open={messageVisitePro} onOpenChange={setMessageVisitePro}
          />
        </div>
      )}
      {!dansFile && issuesDuPanneau}
    </div>
  )

  // L5S-153 — la forme courte : ce qui se dit, puis trois questions. Les consignes restent dans le script entier.
  const contenuCourt = dansFile && courte && (
    <div className="flex flex-col gap-2 text-sm">
      {panneau?.visite_client?.ligne && <p className="font-medium" role="status" data-testid="ligne-visite-client">{panneau.visite_client.ligne}</p>}
      {accroche
        ? <p className={`cs-appel__dire${rtl ? ' text-right' : ''}`} dir={rtl ? 'rtl' : 'auto'} lang={rtl ? 'ar' : 'fr'} data-testid="texte-touche-contenu">{accroche}</p>
        : scriptLigne && <p>{script.erreur ? (script.erreur === true ? 'Script indisponible pour le moment.' : script.erreur) : 'Chargement du script…'}</p>}
      {etat.chargement && !panneau && <p>Chargement des questions…</p>}
      {etat.erreur && <p data-testid="panneau-indisponible">{etat.erreur}</p>}
      {g && !g.livre && <p role="status" data-testid="segment-non-livre">{g.message}</p>}
      {g?.livre && <SectionQuestions g={{ ...g, aNoter: null }} contexte={contexteQuestions} liste={listeQuestions.slice(0, 3)} />}
    </div>
  )

  if (mode === 'fiche') {
    return <div data-testid="panneau-script-appel">{contenu}</div>
  }
  return (
    <div className="mt-1.5 rounded-md border border-dashed border-border p-2" data-testid="panneau-script-appel">
      <BasculeReplie ouvert={ouvert} onBasculer={onBasculer}>
        <PhoneCall className="size-3.5 shrink-0" aria-hidden="true" />
        <span>Script d’appel</span>
      </BasculeReplie>
      {ouvert && (dansFile ? (
        <div className="cs-appel">
          <div className="cs-appel__zone" role="region" aria-label={courte ? 'Trois questions' : 'Script entier'} tabIndex={0}>
            {courte ? contenuCourt : contenu}
          </div>
          <button type="button" className="cs-geste cs-appel__forme" onClick={changerForme}>
            {courte ? 'Voir tout le script' : 'Revenir à trois questions'}
          </button>
          {issuesDuPanneau}
        </div>
      ) : contenu)}
    </div>
  )
}
