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
import { useEffect, useState } from 'react'
import {
  Copy, PhoneCall, TriangleAlert,
} from 'lucide-react'
import { Badge, Button, Input } from '../../../ui'
import { toastInfo } from '../../../lib/toast'
import crmApi from '../../../api/crmApi'
import fieldLabels from '../workspace/fieldLabels'
import { COMMERCIAL_CATEGORY_QUESTIONS } from '../../ventes/solar'
import MessageVisiteDialog from './MessageVisiteDialog'
import { RAISON_WHATSAPP_OPPOSE } from '../stages'
import {
  guidanceAppel, texteQuestion, decouperQuestion, scriptTouche,
  normaliserSaisie, messageErreurServeur, fenetreAppel,
  mentionEquipementNonCompte, MENTION_D7, BANDEAU_PROFIL_SUPPOSE,
  EXPLICATION_PROFIL_SUPPOSE, CONSIGNE_ISSUE, ISSUE_EN_AVANCE,
  AUCUNE_QUESTION, CONSIGNE_CRENEAU, RAMADAN_PAS_DE_SOIR, JOUR_NON_APPELABLE,
  NON_COMPTE_TITRE, NON_COMPTE_FUTURES_CHARGES, NON_COMPTE_TRANCHE_ONEE,
  VISITE_POINT_EAU_TITRE, VISITE_POINT_EAU_CONSIGNE,
  VISITE_PRO_TITRE, VISITE_PRO_CONSIGNE, CONSIGNE_OUVERT_24H, CONSIGNE_CONTRAT_INCONNU,
  CONSIGNE_HMT_INCONNUE,
} from './appelGuidance'
import { refusConflit } from '../../../lib/apiError'
import BasculeReplie from './BasculeReplie'

const PANNEAU_INDISPONIBLE = 'Questions indisponibles pour le moment — le '
  + 'script de la touche reste lisible.'

// Écritures de droite à gauche — seulement quand le texte EST dans cette
// langue (jamais pour une version française partie en repli, CAD64).
const LANGUES_RTL = ['darija', 'ar']

/** Le texte de la question : le `help_text` servi ; à défaut (colonne sans
 *  question écrite, ex. `pompe_cv`), le libellé que la FICHE affiche pour ce
 *  champ (`fieldLabels`) plutôt que le `verbose_name` technique. Découpé en
 *  `{ question, consigne }` : la question seule se lit au client, la
 *  consigne (remarques internes du `help_text`) s'affiche en retrait. */
/** CSV2 — l'unité affichée à côté des saisies de facture : la question parle
 *  de dirhams ET de kWh, la case ne prend qu'une unité (jamais « 12 000 » MAD
 *  tapé dans la case des kWh). */
const UNITES_SAISIE = Object.freeze({
  conso_mensuelle_kwh: 'kWh / mois',
  facture_hiver: 'MAD / mois',
})

/** CSV15 — la facture d'un lead résidentiel se dit « pour un mois » ou « pour
 *  deux mois » : le serveur la ramène au mois (`facture_periodicite`, CAD158,
 *  mêmes valeurs que la fiche). Sans la période, un montant de deux mois serait
 *  enregistré deux fois trop grand. */
const CHAMPS_FACTURE_PERIODE = Object.freeze(['facture_hiver', 'facture_ete'])
const PERIODES_FACTURE = Object.freeze([
  { valeur: 'mensuelle', libelle: '1 mois' },
  { valeur: 'bimestrielle', libelle: '2 mois' },
])

function texteDeLaQuestion(entree) {
  return decouperQuestion(
    entree?.question || fieldLabels[entree?.champ]?.label || texteQuestion(entree))
}

/** CSV1 — la définition (type, options) d'une sous-question d'activité, lue
 *  dans la table du générateur (`COMMERCIAL_CATEGORY_QUESTIONS`, lecture seule :
 *  aucune seconde table de types). Catégorie connue d'abord, sinon la première
 *  catégorie qui porte cette clé. */
function definitionSousQuestion(categorie, cle) {
  const dans = (liste) => (liste || []).find((q) => q.key === cle)
  const trouve = dans(COMMERCIAL_CATEGORY_QUESTIONS[categorie])
    || Object.values(COMMERCIAL_CATEGORY_QUESTIONS).map(dans).find(Boolean)
  return trouve || { key: cle, type: 'text' }
}

/** CSV13 — les clés que le moteur C&I lit pour la courbe : des HEURES
 *  (`[[début, fin]]`, heures civiles, deux cases) et des DATES (`AAAA-MM-JJ`,
 *  le moteur y lit le mois et le jour). Aucune n'a de type dans la table du
 *  générateur : le type vient de la clé servie. */
const CLES_PLAGE_HEURES = Object.freeze(['heures', 'heures_cuisson', 'heures_garde'])
const CLES_DATE = Object.freeze(['fermeture_du', 'fermeture_au'])

/** CSV1 — « réponses propres à l'activité » : UNE entrée par clé encore vide,
 *  chaque réponse réécrit l'objet FUSIONNÉ `{...existant, cle: valeur}` (le PATCH
 *  remplace tout le JSON). Booléens en vrai/faux JSON, nombres numériques,
 *  choix en chaîne. */
function SousQuestions({
  entree, existant, categorie, saisies, occupe, onSaisie, onEcrire, erreur, onErreur,
}) {
  const ecrire = (cle, valeur) => onEcrire({ ...existant, [cle]: valeur })
  const enregistrerPlage = (sous) => {
    const cle = `${entree.champ}.${sous.cle}`
    const [debut, fin] = ['de', 'a'].map((bout) => String(saisies[`${cle}.${bout}`] ?? '').trim())
    const bornes = [debut, fin].map((v) => (v === '' ? NaN : Number(v.replace(',', '.'))))
    if (bornes.some((h) => !Number.isFinite(h) || h < 0 || h > 24) || bornes[0] === bornes[1]) {
      onErreur(`${decouperQuestion(sous.libelle).question} : indiquez deux heures différentes, de 0 à 24.`)
      return
    }
    ecrire(sous.cle, [bornes])
  }
  const enregistrerLibre = (sous, def) => {
    const brut = saisies[`${entree.champ}.${sous.cle}`] ?? ''
    if (def.type === 'number') {
      const { valeur, erreur: e } = normaliserSaisie({ ...sous, libelle: sous.libelle, nature: 'nombre' }, brut)
      if (e) { onErreur(e); return }
      ecrire(sous.cle, Number(valeur))
      return
    }
    const texte = String(brut).trim()
    if (!texte) { onErreur(`« ${sous.libelle} » : saisissez la réponse avant d’enregistrer.`); return }
    ecrire(sous.cle, texte)
  }
  return (
    <div className="flex flex-col gap-2" data-testid={`question-appel-${entree.champ}`}>
      <p className="text-sm text-foreground">{texteDeLaQuestion(entree).question}</p>
      {entree.sous_questions.map((sous) => {
        const def = definitionSousQuestion(categorie, sous.cle)
        const id = `panneau-appel-${entree.champ}-${sous.cle}`
        const { question: libelle } = decouperQuestion(sous.libelle)
        return (
          <div key={sous.cle} className="flex flex-col gap-1" data-testid={`sous-question-${sous.cle}`}>
            {def.type === 'bool' || def.type === 'select' ? (
              <p className="text-sm text-foreground">{libelle}</p>
            ) : (
              <label className="text-sm text-foreground" htmlFor={id}>{libelle}</label>
            )}
            {def.type === 'bool' ? (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={libelle}>
                {[{ v: true, l: 'Oui' }, { v: false, l: 'Non' }].map((c) => (
                  <Button
                    key={String(c.v)} type="button" size="sm" variant="outline"
                    disabled={occupe} onClick={() => ecrire(sous.cle, c.v)}
                  >
                    {c.l}
                  </Button>
                ))}
              </div>
            ) : def.type === 'select' ? (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={libelle}>
                {(def.options || []).map((c) => (
                  <Button
                    key={c.value} type="button" size="sm" variant="outline"
                    disabled={occupe} onClick={() => ecrire(sous.cle, c.value)}
                  >
                    {c.label}
                  </Button>
                ))}
              </div>
            ) : CLES_PLAGE_HEURES.includes(sous.cle) ? (
              <div className="flex flex-wrap items-center gap-1.5" data-testid={`plage-${sous.cle}`}>
                {[['de', 'De', 'début'], ['a', 'à', 'fin']].map(([bout, mot, nom]) => (
                  <label key={bout} className="flex items-center gap-1 text-sm text-muted-foreground">
                    {mot}
                    <Input
                      className="w-20" inputMode="decimal" aria-label={`${libelle} — ${nom}`}
                      value={typeof saisies[`${entree.champ}.${sous.cle}.${bout}`] === 'string'
                        ? saisies[`${entree.champ}.${sous.cle}.${bout}`] : ''}
                      onChange={(e) => onSaisie(`${entree.champ}.${sous.cle}.${bout}`, e.target.value)}
                    />
                    h
                  </label>
                ))}
                <Button type="button" size="sm" disabled={occupe} onClick={() => enregistrerPlage(sous)}>
                  Enregistrer
                </Button>
              </div>
            ) : CLES_DATE.includes(sous.cle) ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  id={id} type="date" className="w-44"
                  value={typeof saisies[`${entree.champ}.${sous.cle}`] === 'string'
                    ? saisies[`${entree.champ}.${sous.cle}`] : ''}
                  onChange={(e) => onSaisie(`${entree.champ}.${sous.cle}`, e.target.value)}
                />
                <Button
                  type="button" size="sm" disabled={occupe}
                  onClick={() => enregistrerLibre(sous, { type: 'date' })}
                >
                  Enregistrer
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  id={id} className="w-44"
                  value={typeof saisies[`${entree.champ}.${sous.cle}`] === 'string'
                    ? saisies[`${entree.champ}.${sous.cle}`] : ''}
                  inputMode={def.type === 'number' ? 'decimal' : undefined}
                  onChange={(e) => onSaisie(`${entree.champ}.${sous.cle}`, e.target.value)}
                />
                <Button
                  type="button" size="sm" disabled={occupe}
                  onClick={() => enregistrerLibre(sous, def)}
                >
                  Enregistrer
                </Button>
              </div>
            )}
          </div>
        )
      })}
      {erreur && (
        <p className="text-xs text-danger" role="alert" data-testid={`erreur-question-${entree.champ}`}>
          {erreur}
        </p>
      )}
    </div>
  )
}

function Question({
  entree, saisie, erreur, occupe, onChoix, onSaisie, onEnregistrer, periode, onPeriode,
}) {
  const id = `panneau-appel-${entree.champ}`
  const { question, consigne } = texteDeLaQuestion(entree)
  // AGR418 — `choix_multiple` (mois d'irrigation…) : des boutons À COCHER, puis
  // « Enregistrer » écrit la LISTE (jamais une seule valeur par clic).
  const multiple = entree.nature === 'choix_multiple' && Array.isArray(entree.choix)
  const coches = multiple && Array.isArray(saisie) ? saisie : []
  const basculer = (valeur) => onSaisie(coches.includes(valeur)
    ? coches.filter((v) => v !== valeur)
    : [...coches, valeur].sort((a, b) => (a > b ? 1 : -1)))
  return (
    <div className="flex flex-col gap-1" data-testid={`question-appel-${entree.champ}`}>
      {Array.isArray(entree.choix) ? (
        <p className="text-sm text-foreground">{question}</p>
      ) : (
        <label className="text-sm text-foreground" htmlFor={id}>{question}</label>
      )}
      {consigne && (
        <p className="text-xs text-muted-foreground" data-testid={`consigne-question-${entree.champ}`}>
          {consigne}
        </p>
      )}
      {entree.champ === 'contrat_electricite' && (
        <p className="text-xs text-muted-foreground" data-testid="consigne-contrat-inconnu">
          {CONSIGNE_CONTRAT_INCONNU}
        </p>
      )}
      {entree.champ === 'pompe_hmt_m' && (
        <p className="text-xs text-muted-foreground" data-testid="consigne-hmt-inconnue">
          {CONSIGNE_HMT_INCONNUE}
        </p>
      )}
      {['heure_debut', 'heure_fin'].includes(entree.champ) && (
        <p className="text-xs text-muted-foreground" data-testid={`consigne-24h-${entree.champ}`}>
          {CONSIGNE_OUVERT_24H}
        </p>
      )}
      {multiple ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={entree.libelle}>
            {entree.choix.map((c) => (
              <Button
                key={String(c.valeur)} type="button" size="sm"
                variant={coches.includes(c.valeur) ? 'default' : 'outline'}
                aria-pressed={coches.includes(c.valeur)}
                disabled={occupe} onClick={() => basculer(c.valeur)}
              >
                {c.libelle}
              </Button>
            ))}
          </div>
          <Button
            type="button" size="sm" disabled={occupe || coches.length === 0}
            onClick={() => onChoix(coches)}
          >
            Enregistrer
          </Button>
          {/* Rejeu CSV11 — « aucun mois de fermeture » est une réponse (`[]`) :
              sans ce bouton l'étape restait ouverte et cachait les questions
              d'activité qui la suivent. */}
          {entree.champ === 'fermeture_mois' && (
            <Button
              type="button" size="sm" variant="outline" disabled={occupe}
              data-testid="fermeture-aucun-mois" onClick={() => onChoix([])}
            >
              Aucun mois
            </Button>
          )}
        </div>
      ) : Array.isArray(entree.choix) ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={entree.libelle}>
          {entree.choix.map((c) => (
            <Button
              key={String(c.valeur)} type="button" size="sm" variant="outline"
              disabled={occupe} onClick={() => onChoix(c.valeur)}
            >
              {c.libelle}
            </Button>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            id={id} className="w-44" value={typeof saisie === 'string' ? saisie : ''}
            invalid={Boolean(erreur)}
            inputMode={entree.nature === 'nombre' ? 'decimal' : undefined}
            onChange={(e) => onSaisie(e.target.value)}
          />
          {onPeriode ? (
            <>
              <span className="text-sm text-muted-foreground">MAD pour</span>
              <div
                className="flex gap-1.5" role="group" aria-label="La facture couvre"
                data-testid={`periode-${entree.champ}`}
              >
                {PERIODES_FACTURE.map((p) => (
                  <Button
                    key={p.valeur} type="button" size="sm"
                    variant={periode === p.valeur ? 'default' : 'outline'}
                    aria-pressed={periode === p.valeur}
                    disabled={occupe} onClick={() => onPeriode(p.valeur)}
                  >
                    {p.libelle}
                  </Button>
                ))}
              </div>
            </>
          ) : UNITES_SAISIE[entree.champ] && (
            <span className="text-sm text-muted-foreground" data-testid={`unite-${entree.champ}`}>
              {UNITES_SAISIE[entree.champ]}
            </span>
          )}
          <Button type="button" size="sm" disabled={occupe} onClick={onEnregistrer}>
            Enregistrer
          </Button>
        </div>
      )}
      {entree.complements?.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Ensuite, selon la réponse : {entree.complements
            .map((c) => fieldLabels[c.champ]?.label || c.libelle).join(', ')}.
        </p>
      )}
      {erreur && (
        <p className="text-xs text-danger" role="alert" data-testid={`erreur-question-${entree.champ}`}>
          {erreur}
        </p>
      )}
    </div>
  )
}

export default function PanneauScriptAppel({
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
}) {
  const actif = mode === 'fiche' || ouvert
  const [etat, setEtat] = useState({ chargement: false, panneau: null, erreur: '' })
  const [version, setVersion] = useState(0)
  const [script, setScript] = useState({ chargement: false, rendu: null, erreur: false })
  const [saisies, setSaisies] = useState({})
  const [erreurs, setErreurs] = useState({})
  const [enCours, setEnCours] = useState('')
  const [objetsEcrits, setObjetsEcrits] = useState({})
  const [periodes, setPeriodes] = useState({})
  const [score, setScore] = useState(null)

  const etapeId = etape?.id ?? null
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
  const cleTouche = etape ? etape.template_cle : panneau?.touche?.template_cle
  const titreTouche = scriptTouche(cleTouche)?.titre ?? null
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
        setSaisies((s) => {
          const suite = { ...s }
          delete suite[entree.champ]
          return suite
        })
        setPeriodes((p) => {
          const suite = { ...p }
          delete suite[entree.champ]
          return suite
        })
        toastInfo(`« ${entree.libelle} » enregistré sur la fiche.`)
        setVersion((v) => v + 1)
        onLeadEcrit?.(data)
      })
      .catch((err) => {
        const statutEcriture = err?.response?.status
        const donnees = (statutEcriture === 400 || statutEcriture === 409) ? err?.response?.data : null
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

  const rendreQuestion = (entree) => (entree.complementsVisibles ? (
    // CSV2 — l'étape facture : la question une fois, puis les DEUX saisies
    // (dirhams et kWh) côte à côte, chacune étiquetée de son unité.
    <div key={entree.champ} className="flex flex-col gap-2" data-testid="groupe-appel-visible">
      <p className="text-sm text-foreground">{texteDeLaQuestion(entree).question}</p>
      {[entree, ...entree.complements].map((c) => rendreQuestion({
        ...c, question: '', complements: [], complementsVisibles: false,
      }))}
    </div>
  ) : entree.sous_questions?.length > 0 ? (
    <SousQuestions
      key={entree.champ}
      entree={entree}
      existant={objetsEcrits[`${leadId}.${entree.champ}`] || panneau?.prefill?.[entree.champ] || {}}
      categorie={panneau?.prefill?.categorie_commerciale}
      saisies={saisies}
      occupe={Boolean(enCours)}
      erreur={erreurs[entree.champ] || ''}
      onSaisie={(cle, valeur) => {
        setSaisies((s) => ({ ...s, [cle]: valeur }))
        setErreurs((e) => ({ ...e, [entree.champ]: '' }))
      }}
      onErreur={(message) => setErreurs((e) => ({ ...e, [entree.champ]: message }))}
      onEcrire={(objet) => ecrire(entree, objet)}
    />
  ) : (
    <Question
      key={entree.champ}
      entree={entree}
      saisie={saisies[entree.champ] ?? ''}
      erreur={erreurs[entree.champ] || ''}
      occupe={Boolean(enCours)}
      onChoix={(valeur) => choisir(entree, valeur)}
      onSaisie={(valeur) => {
        setSaisies((s) => ({ ...s, [entree.champ]: valeur }))
        setErreurs((e) => ({ ...e, [entree.champ]: '' }))
      }}
      onEnregistrer={() => enregistrerLibre(entree)}
      periode={periodes[entree.champ] || 'mensuelle'}
      onPeriode={avecPeriode(entree)
        ? (valeur) => setPeriodes((p) => ({ ...p, [entree.champ]: valeur })) : undefined}
    />
  ))

  // Q5 — la présence en journée remonte EN TÊTE : la liste ordonnée ne la
  // répète pas (l'ordre des autres étapes reste celui de CAD162).
  const questions = g?.livre
    ? g.questions.filter((q) => !g.enTete || q.champ !== g.enTete.champ)
    : []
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
          {g.enTete && rendreQuestion(g.enTete)}
        </div>
      )}
      {g?.avertissement && (
        <p className="text-xs text-warning" data-testid="segment-a-confirmer">{g.avertissement}</p>
      )}
      {titreTouche && <Badge tone="neutral" className="self-start">{titreTouche}</Badge>}
      {scriptLigne && (
        <div className="flex flex-col gap-1.5" data-testid="texte-touche">
          {script.chargement && <p>Chargement du script…</p>}
          {script.erreur && <p>{script.erreur === true ? 'Script indisponible pour le moment.' : script.erreur}</p>}
          {rendu && (
            <p
              className={`whitespace-pre-wrap rounded-md bg-muted/40 p-2 text-sm text-foreground${rtl ? ' text-right' : ''}`}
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
        <p className="text-xs text-warning">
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
                <p className="text-warning" data-testid="ramadan-pas-de-soir">{RAMADAN_PAS_DE_SOIR}</p>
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
                <p className="text-warning" data-testid="ramadan-pas-de-soir">{RAMADAN_PAS_DE_SOIR}</p>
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
      {g?.livre && (
        <div className="flex flex-col gap-2" data-testid="questions-appel">
          <p className="font-medium text-foreground">
            {g.phase === 'rappel' ? 'Questions du rappel' : 'Questions de l’appel'}
          </p>
          {questions.length > 0
            ? questions.map(rendreQuestion)
            : !g.enTete && <p data-testid="aucune-question">{AUCUNE_QUESTION}</p>}
          {/* CAD175 — réponses sans colonne : à NOTER, jamais un champ inventé. */}
          {g.aNoter?.length > 0 && (
            <ul className="ml-4 list-disc" data-testid="a-noter">
              {g.aNoter.map((t) => <li key={t}>{t}</li>)}
            </ul>
          )}
        </div>
      )}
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
              <p key={e.cle} className="text-warning" data-testid={`non-compte-equipement-${e.cle}`}>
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
      {(onComposer || onSaisirIssue) && (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap justify-end gap-1.5">
            {onSaisirIssue && (
              <Button
                type="button" size="sm" variant="outline" onClick={onSaisirIssue}
              >
                Saisir l’issue de l’appel
              </Button>
            )}
            {onComposer && telephone && (
              <Button type="button" size="sm" onClick={onComposer}>
                <PhoneCall className="size-3.5" /> Composer le numéro
              </Button>
            )}
          </div>
          {onSaisirIssue && (
            <p className="text-right" data-testid="consigne-issue">
              {issueEnAvance ? ISSUE_EN_AVANCE : CONSIGNE_ISSUE}
            </p>
          )}
        </div>
      )}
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
      {ouvert && contenu}
    </div>
  )
}
