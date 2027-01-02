// VX87 — Journal d'appel en un geste : ressusciter `crmApi.logInteraction`
// (mort UI, ZÉRO site d'appel avant cette tâche) + poser la prochaine
// relance dans le MÊME geste. L'action la plus fréquente du commercial
// (15-30 appels/jour) coûtait ~6 interactions dans 3 zones de la modale ;
// ce popover réduit ça à : issue (1 clic) + note (facultative) + prochaine
// action (1 clic optionnel) → 1 requête, journalisé au chatter.
// EZ1 — ce popover devient LE planificateur rapide (fondateur 2026-08-01,
// « l'ERP le plus facile »).
// ----------------------------------------------------------------------------
// État vérifié : trois mécanismes RIVAUX se disputaient « planifier la suite »
//   • ici : 4 offsets figés (J+0/1/3/7) qui écrasaient EN SILENCE une relance
//     déjà posée — jamais lue, jamais affichée ;
//   • `LeadsPage.onPlanifierRelance` : ouvrait simplement la fiche ;
//   • `PlanActiviteDialog` : applique un GABARIT de plan prédéfini, sans date
//     libre.
// EZ1 en fait UNE seule surface rapide : date LIBRE + objet optionnel, et
// PLUS AUCUN écrasement silencieux. `PlanActiviteDialog` garde son rôle —
// appliquer un gabarit multi-étapes — qui est autre chose.
//
// CAD156 — L'HEURE PROMISE (« je vous rappelle jeudi à 18 h ») : `Lead.
// relance_date` reste une DateField, mais l'heure voyage avec elle dans le
// MÊME PATCH (`relance_heure`, HH:MM) et emprunte le chemin du report de
// touche côté serveur (`reporter_prochaine_touche` : date + heure) — un seul
// système de rappel (MRY10), aucun second champ. Contrat :
// `apps/crm/contract_samples/lead_relance_heure.json`. L'activité datée d'un
// OBJET (`records.Activity.due_date`) reste, elle, au jour.
import { useEffect, useRef, useState } from 'react'
import { Phone, Mail } from 'lucide-react'
import crmApi from '../../api/crmApi'
import recordsApi from '../../api/recordsApi'
import { OUTCOME_LABELS } from '../../components/ChatterTimeline'
import {
  Button, Input, Label, Popover, PopoverTrigger, PopoverContent, Textarea,
} from '../../ui'
import { DatePicker } from '../../ui/DatePicker'
import { toastError, toastSuccess } from '../../lib/toast'
import { suiteJournal } from './relances/suite'
import PiedPopover from '../../ui/PiedPopover'
import { versionDe } from './workspace/draftCore'

// Choix d'issue proposés (miroir de LeadActivity.OUTCOMES côté serveur, hors
// la clé vide '—' qui ne fait pas sens comme choix explicite ici).
const OUTCOME_CHOICES = Object.entries(OUTCOME_LABELS).filter(([k]) => k !== '')

// « Prochaine action » : J+0 (aujourd'hui même), J+1, J+3, J+7 — les délais
// de relance les plus fréquents observés côté commercial.
const NEXT_ACTION_DAYS = [
  { key: 0, label: "Aujourd'hui" },
  { key: 1, label: 'Demain' },
  { key: 3, label: 'Dans 3 j' },
  { key: 7, label: 'Dans 7 j' },
]

function dateInDays(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/** Date JS → 'YYYY-MM-DD' (jamais un ISO UTC : `relance_date` est une DATE
    locale, et `toISOString()` décale d'un jour le soir en heure marocaine). */
function ymd(d) {
  if (!d) return ''
  const date = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const dateFromYmd = (s) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00`) : null)
const formatFr = (s) => (s ? dateFromYmd(s).toLocaleDateString('fr-FR') : '')

/**
 * @param {number} leadId
 * @param {'appel'|'email'} [kind]  Type d'interaction journalisée (défaut 'appel').
 * @param {ReactNode} [trigger]  Élément déclencheur custom (défaut : bouton compact).
 * @param {boolean} [open]  Contrôlé (nudge post-appel) — sinon non contrôlé.
 * @param {(open: boolean) => void} [onOpenChange]
 * @param {() => void} [onLogged]  Notifié après journalisation réussie (rafraîchir le chatter).
 * @param {() => void} [onPartiel]  MAJEUR2 — l'appel est écrit mais une étape suivante a échoué : le popover
 *   reste ouvert pour réessayer, l'écran qui montre la fiche se relit.
 * @param {string|null} [relanceActuelle]  EZ1 — relance DÉJÀ posée sur le lead
 *   (`lead.relance_date`). Fournie, elle est AFFICHÉE et l'utilisateur doit
 *   choisir « Remplacer » ou « Garder » — fin de l'écrasement silencieux.
 * @param {'journal'|'planification'} [mode]  EZ1 — 'planification' = on n'a pas
 *   appelé, on planifie seulement : le choix d'issue disparaît et n'est plus
 *   exigé pour enregistrer.
 */
export default function CallLogPopover({
  leadId, kind = 'appel', trigger, open, onOpenChange, onLogged, onPartiel,
  relanceActuelle = null, mode = 'journal',
}) {
  const planificationSeule = mode === 'planification'
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = open !== undefined
  const isOpen = isControlled ? open : internalOpen
  const setOpen = (next) => {
    if (!isControlled) setInternalOpen(next)
    onOpenChange?.(next)
  }

  const [outcome, setOutcome] = useState('')
  const [note, setNote] = useState('')
  // EZ1 — UNE seule valeur de date : les chips J+0/1/3/7 ne sont plus un
  // mécanisme parallèle, ce sont des raccourcis qui REMPLISSENT ce champ.
  const [dateRelance, setDateRelance] = useState('')
  // CAD156 — l'heure convenue (facultative, HH:MM) et l'erreur de CHAMP que
  // le serveur renverrait (400 `{relance_heure: …}`), affichée sous le champ.
  const [heureRelance, setHeureRelance] = useState('')
  const [erreurHeure, setErreurHeure] = useState('')
  const [objet, setObjet] = useState('')
  // EZ1 — décision explicite quand une relance existe déjà. Défaut 'garder' :
  // on ne peut pas écraser sans avoir dit oui.
  const [conflit, setConflit] = useState('garder')
  const [busy, setBusy] = useState(false)
  // AERR103 — « l'appel est DÉJÀ journalisé » : un second essai (après l'échec
  // de la relance) ne rejoue jamais `logInteraction` (aucune clé d'idempotence
  // serveur → un 2e appel au chatter). Remis à zéro par `reset()`.
  const [appelJournalise, setAppelJournalise] = useState(false)

  const reset = () => {
    setAppelJournalise(false)
    setOutcome('')
    setNote('')
    setDateRelance('')
    setHeureRelance('')
    setErreurHeure('')
    setObjet('')
    setConflit('garder')
  }
  // AERR156/186 — autre lead ⇒ reset(); fermeture ⇒ reset() seulement si l'appel est déjà journalisé (sinon la saisie est gardée).
  const [leadVu, setLeadVu] = useState(leadId)
  const [ouvertVu, setOuvertVu] = useState(isOpen)
  if (leadVu !== leadId) { setLeadVu(leadId); setOuvertVu(isOpen); reset() }
  else if (ouvertVu !== isOpen) { setOuvertVu(isOpen); if (appelJournalise) reset() }

  // EZ1 — y a-t-il un conflit à trancher ? Seulement si une relance existe
  // DÉJÀ, qu'une nouvelle date est choisie, et qu'elle est différente.
  const relanceExistante = relanceActuelle ? String(relanceActuelle).slice(0, 10) : null
  const enConflit = !!relanceExistante && !!dateRelance && dateRelance !== relanceExistante
  const ecrasera = enConflit ? conflit === 'remplacer' : !!dateRelance

  const submit = async () => {
    // En mode journal, l'issue reste obligatoire (on journalise un APPEL).
    // En mode planification, il n'y a pas eu d'appel : il suffit d'une date.
    if (!planificationSeule && !outcome) return
    if (planificationSeule && !dateRelance) return
    setBusy(true)
    const reprise = appelJournalise
    let etape = 'journal'
    try {
      // L5F-234 — l'appel et sa relance partent en UN envoi quand le serveur sait tout prendre : une date seule (ni heure
      // ni objet). Il refuse (409 sous `relance_date`, rien d'écrit) un lead dont le plan de relance est en cours : la
      // suite reprend alors en deux temps, et le PATCH reporte la touche.
      const appel = { kind, outcome, body: note.trim() || undefined }
      let relancePosee = false
      if (!planificationSeule && !reprise) {
        const ensemble = ecrasera && !heureRelance && !objet.trim()
        try {
          await crmApi.logInteraction(leadId, ensemble ? { ...appel, relance_date: dateRelance } : appel)
          relancePosee = ensemble
        } catch (err) {
          if (!ensemble || err?.response?.status !== 409 || !err.response.data?.relance_date) throw err
          await crmApi.logInteraction(leadId, appel)
        }
        setAppelJournalise(true)
      }
      etape = 'relance'
      if (ecrasera && !relancePosee) {
        // CAD156 — l'heure part AVEC la date (même PATCH) : le serveur
        // reporte la touche à cette date ET à cette heure.
        // La version est lue APRÈS le journal (qui écrit lui-même la fiche)
        // et renvoyée : une fiche changée entre-temps répond 409.
        const { data: fiche } = await crmApi.getLead(leadId)
        const version = versionDe(fiche)
        await crmApi.updateLead(leadId, {
          relance_date: dateRelance,
          ...(heureRelance ? { relance_heure: heureRelance } : {}),
          ...(version == null ? {} : { lock_version: version }),
        })
      }
      // EZ1 — un OBJET transforme la relance en vraie activité datée
      // (`POST /records/activities/`, cible `crm.lead` déjà déclarée dans
      // `apps/crm/platform.py`) : zéro backend, l'item apparaît dans « Ma
      // file » comme n'importe quelle autre activité.
      if (objet.trim() && dateRelance) {
        etape = 'objet'
        await recordsApi.createActivity({
          model: 'crm.lead',
          id: leadId,
          summary: objet.trim(),
          due_date: dateRelance,
        })
      }
      toastSuccess(planificationSeule || reprise ? 'Relance planifiée.' : 'Appel journalisé.')
      reset()
      setOpen(false)
      onLogged?.()
    } catch (err) {
      if (etape !== 'journal') onPartiel?.()
      // CAD156 — règle « le champ fautif, le message exact » : un refus
      // sur l'heure s'affiche SOUS le champ Heure, jamais un toast générique.
      const refusHeure = err?.response?.status === 400
        ? err?.response?.data?.relance_heure : null
      const refusConflit = etape === 'relance' && err?.response?.status === 409
        ? err.response.data?.detail : null
      if (refusHeure) {
        setErreurHeure(Array.isArray(refusHeure) ? refusHeure.join(' ') : String(refusHeure))
      } else if (refusConflit) {
        toastError(`${planificationSeule ? 'Relance' : 'Appel journalisé ; relance'} non planifiée : ${refusConflit}`)
      } else if (!planificationSeule && etape !== 'journal') {
        // AERR103 — dire QUELLE étape a échoué : l'appel, lui, est journalisé.
        toastError(etape === 'relance'
          ? "Appel journalisé ; la relance n'a pas pu être planifiée — réessayez."
          : "Appel journalisé ; l'objet de la relance n'a pas pu être enregistré — réessayez.")
      } else {
        toastError(planificationSeule
          ? "La relance n'a pas pu être planifiée — réessayez."
          : "L'appel n'a pas pu être journalisé — réessayez.")
      }
    } finally {
      setBusy(false)
    }
  }

  const Icon = kind === 'email' ? Mail : Phone

  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {trigger ?? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-call-log-trigger
            title="Journaliser un appel"
          >
            <Icon size={14} aria-hidden="true" /> Journaliser
          </Button>
        )}
      </PopoverTrigger>
      {/* L5F-305 — plus haut que la place libre, le panneau défile au lieu de
          sortir de l'écran ; « Enregistrer » reste collé en bas. */}
      <PopoverContent align="start" collisionPadding={8} className="clp-popover" data-call-log-popover>
        <div className="clp-body">
          <p className="clp-title">
            {planificationSeule
              ? 'Planifier une relance'
              : `Journaliser ${kind === 'email' ? 'un e-mail' : 'un appel'}`}
          </p>

          {/* En planification pure, il n'y a pas eu d'appel : pas d'issue. */}
          {!planificationSeule && (
            <>
              <div className="clp-outcomes" role="group" aria-label="Résultat de l'appel">
                {OUTCOME_CHOICES.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`clp-outcome-btn${outcome === key ? ' clp-outcome-btn-active' : ''}`}
                    onClick={() => setOutcome(key)}
                    data-outcome={key}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {/* CAD15 — l'issue journalisée ici n'est pas qu'une trace : les
                  récepteurs du moteur y réagissent (un « Refus » coché pour
                  mémoire éteint toutes les relances du dossier). La
                  conséquence est DITE, dans la MÊME table de phrases que le
                  panneau « Fait » des touches (`relances/suite.js`), et gardée
                  vraie par la garde CAD17. */}
              {outcome && (
                <p className="clp-suite text-xs text-muted-foreground" data-testid="clp-suite">
                  {suiteJournal(outcome)}
                </p>
              )}

              <Textarea
                className="clp-note"
                placeholder="Note (facultative)…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
              />
            </>
          )}

          <div className="clp-next-action">
            <span className="clp-next-action-label">Prochaine action :</span>
            {/* EZ1 — les 4 offsets ne sont plus un mécanisme parallèle : ce
                sont des RACCOURCIS qui remplissent la date libre ci-dessous.
                Une seule valeur, donc plus rien à réconcilier. */}
            <div className="clp-next-action-btns">
              {NEXT_ACTION_DAYS.map((n) => {
                const iso = dateInDays(n.key)
                return (
                  <button
                    key={n.key}
                    type="button"
                    className={`clp-next-btn${dateRelance === iso ? ' clp-next-btn-active' : ''}`}
                    onClick={() => setDateRelance((cur) => (cur === iso ? '' : iso))}
                  >
                    {n.label}
                  </button>
                )
              })}
            </div>
            {/* EZ1 — DATE LIBRE. CAD156 — et l'HEURE promise au client
                (facultative) : elle part avec la date et place la touche de
                relance à cette heure-là (chemin du report de touche). */}
            <div className="clp-free-date">
              <Label htmlFor={`clp-date-${leadId}`}>Ou une date précise</Label>
              <DatePicker
                id={`clp-date-${leadId}`}
                aria-label="Date de relance"
                value={dateFromYmd(dateRelance)}
                onChange={(d) => setDateRelance(ymd(d))}
              />
            </div>
            {dateRelance && (
              <div className="clp-free-date">
                <Label htmlFor={`clp-heure-${leadId}`}>Heure promise (facultative)</Label>
                <Input
                  id={`clp-heure-${leadId}`}
                  type="time"
                  aria-invalid={Boolean(erreurHeure)}
                  value={heureRelance}
                  onChange={(e) => { setHeureRelance(e.target.value); setErreurHeure('') }}
                />
                {erreurHeure && (
                  <p className="text-xs text-danger" role="alert" data-testid="clp-erreur-heure">
                    {erreurHeure}
                  </p>
                )}
              </div>
            )}
            {/* EZ1 — OBJET optionnel : renseigné, il crée une vraie activité
                datée (records) en plus de la relance — elle apparaît dans
                « Ma file » comme n'importe quelle autre. */}
            <div className="clp-objet">
              <Label htmlFor={`clp-objet-${leadId}`}>Objet (facultatif)</Label>
              <Input
                id={`clp-objet-${leadId}`}
                placeholder="Ex. Rappeler après réception du devis"
                value={objet}
                onChange={(e) => setObjet(e.target.value)}
              />
            </div>
          </div>

          {/* EZ1 — LE correctif du bug d'origine : une relance déjà posée était
              écrasée EN SILENCE, jamais lue ni affichée. Elle est désormais
              montrée, et rien ne bouge sans un choix explicite. */}
          {enConflit && (
            <div className="clp-conflit" role="group" aria-label="Relance déjà planifiée">
              <p className="clp-conflit-texte">
                Une relance est déjà prévue le <strong>{formatFr(relanceExistante)}</strong>.
              </p>
              <div className="clp-conflit-btns">
                <button
                  type="button"
                  className={`clp-next-btn${conflit === 'garder' ? ' clp-next-btn-active' : ''}`}
                  aria-pressed={conflit === 'garder'}
                  onClick={() => setConflit('garder')}
                >
                  Garder le {formatFr(relanceExistante)}
                </button>
                <button
                  type="button"
                  className={`clp-next-btn${conflit === 'remplacer' ? ' clp-next-btn-active' : ''}`}
                  aria-pressed={conflit === 'remplacer'}
                  onClick={() => setConflit('remplacer')}
                >
                  Remplacer par le {formatFr(dateRelance)}
                </button>
              </div>
            </div>
          )}

          <PiedPopover className="clp-actions" onAnnuler={() => setOpen(false)}>
            <Button
              type="button"
              size="sm"
              disabled={busy || (planificationSeule ? !dateRelance : !outcome)}
              loading={busy}
              onClick={submit}
            >
              Enregistrer
            </Button>
          </PiedPopover>
        </div>
      </PopoverContent>
    </Popover>
  )
}

// VX87 — nudge post-appel : après un tap `tel:` sur LeadCard/ListView, au
// retour dans l'onglet (`visibilitychange`), proposer « Appel terminé —
// noter le résultat ? ». Armé par `armCallNudge()` juste avant d'ouvrir le
// lien tel: (l'OS bascule sur l'app Téléphone, revient au navigateur au
// raccroché) ; se désarme automatiquement après déclenchement ou 10 minutes
// (un onglet resté en fond des heures ne doit pas surprendre au retour).
const NUDGE_TIMEOUT_MS = 10 * 60 * 1000

/* EZ2 — LE NUDGE MARCHE AUSSI AU BUREAU.
   ---------------------------------------------------------------------------
   État vérifié : le nudge ne dépendait QUE de `visibilitychange`. C'est exact
   sur téléphone (l'OS bascule sur l'app Téléphone, l'onglet est masqué, puis
   revient au raccroché) — mais sur POSTE FIXE un tap `tel:` ne masque rien :
   au mieux il ouvre un softphone dans une autre FENÊTRE. L'onglet reste
   « visible », l'événement ne part jamais, le nudge n'apparaît JAMAIS, et
   noter l'appel repasse par la fiche (le repli à 7 clics).

   Trois déclencheurs, LE PREMIER GAGNE — jamais deux nudges :
     1. `visibilitychange` (téléphone, comportement d'origine intact) ;
     2. le retour de FOCUS de la fenêtre (softphone/appli desktop dans une
        autre fenêtre : l'onglet n'est jamais masqué, mais il perd le focus) ;
     3. une TEMPORISATION (~45 s) — le cas du téléphone posé à côté du clavier,
        où le navigateur ne voit strictement rien.

   `delayMs` est INJECTABLE (et la gate e2e peut l'avancer avec `page.clock`) :
   une gate ne doit pas attendre 45 secondes réelles pour prouver un nudge. */
const NUDGE_DELAY_MS = 45 * 1000

// eslint-disable-next-line react-refresh/only-export-components -- hook co-localisé (dev HMR only) (D-ENF22)
export function useCallEndedNudge({ delayMs = NUDGE_DELAY_MS } = {}) {
  const [nudgeVisible, setNudgeVisible] = useState(false)
  const armedAt = useRef(null)
  const timerRef = useRef(null)

  // Désarme TOUT (le premier déclencheur gagne — jamais deux nudges).
  const desarmer = () => {
    armedAt.current = null
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
  }

  const declencher = () => {
    if (!armedAt.current) return
    const elapsed = Date.now() - armedAt.current
    desarmer()
    if (elapsed <= NUDGE_TIMEOUT_MS) setNudgeVisible(true)
  }

  const armCallNudge = () => {
    desarmer()
    armedAt.current = Date.now()
    // Déclencheur 3 — la temporisation. `window.setTimeout` (jamais l'import
    // global) pour rester interceptable par les horloges de test.
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      declencher()
    }, delayMs)
  }

  const dismissNudge = () => { setNudgeVisible(false); desarmer() }

  // Dernier `declencher` (recréé à chaque rendu) : les écouteurs, posés une
  // seule fois, appellent toujours la version à jour.
  const declencherRef = useRef(declencher)
  useEffect(() => { declencherRef.current = declencher })

  useEffect(() => {
    // Déclencheur 1 — retour d'onglet (téléphone). Inchangé.
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return
      declencherRef.current()
    }
    // Déclencheur 2 — retour de focus fenêtre (bureau : l'onglet n'a jamais
    // été masqué, mais le focus est parti vers le softphone).
    const onFocus = () => { declencherRef.current() }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', onFocus)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', onFocus)
      // Le démontage ne doit pas laisser un timer réveiller un composant mort.
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  return { nudgeVisible, armCallNudge, dismissNudge }
}
