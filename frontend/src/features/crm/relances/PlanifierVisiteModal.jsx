// VISCAD3 — Modale « Planifier la visite technique », PARTAGÉE par les trois
// entrées de la fonctionnalité « la visite devient une étape du suivi
// commercial » : le CTA du panneau de coaching (PanneauProposerVisite), le
// bouton principal de SectionVisite (fiche lead), et l'issue « Visite
// acceptée » du mini-formulaire Fait (RelanceEtapeRow) — une seule modale,
// un seul appel serveur (`crmApi.planifierVisiteLead`), jamais trois copies.
//
// Écrit dans le VRAI module visites (apps/visites) : aucun doublon de champ
// côté lead (contrairement aux anciens `visite_prevue_le`/`visite_effectuee`
// legacy de SectionVisite, conservés à part).
//
// Self-suffisante comme `ToucheMessageDialog.jsx` : charge elle-même la liste
// des commerciaux assignables (même source que le sélecteur « Responsable »
// du Suivi commercial, `crmApi.getAssignableUsers`) à l'ouverture — aucune
// prop `users` à faire remonter depuis les trois points d'entrée différents.
//
// Erreurs de champ (règle fondateur « le champ fautif, message exact ») :
// une 400 `{date_prevue: ["…"]}` s'affiche SOUS le champ concerné (message
// EXACT du serveur) ET dans un bandeau qui NOMME le(s) champ(s) en cause
// (`FormErrorSummary`, clic = focus le champ) — jamais un « Non enregistré »
// générique. Une erreur inattendue (réseau/500) affiche UNE phrase claire.
import { useState, useEffect } from 'react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  Button, Input, Textarea, FormField, FormErrorSummary,
} from '../../../ui'
import crmApi from '../../../api/crmApi'
import { toastSuccess, toastWarning } from '../../../lib/toast'
import { aujourdhuiCasa } from './datesSuivi'
import MicDicteeButton from '../../../components/MicDicteeButton'
import ChampDecimal from '../workspace/ChampDecimal'
import VisiteExistanteAvertissement from '../../visites/VisiteExistanteAvertissement'
import { messageVisiteExistante } from '../../visites/visiteExistante'
import { nomPersonne } from './libellesSuivi'

// SUIVI-BLOCAGE — ce que fait chacun des deux boutons quand la modale vient
// de la réponse « Visite acceptée » : dit AVANT le clic (règle CAD17, jamais
// un effet caché).
const CONSIGNE_SANS_DATE = 'La date est connue : planifiez-la ici, la réponse '
  + '« Visite acceptée » est enregistrée dans la foulée. Pas encore de date : '
  + '« Date pas encore fixée » enregistre la réponse et pose l’étape '
  + '« Planifier la visite technique convenue » pour aujourd’hui.'

// Un libellé FR par champ que le serveur peut refuser : le bandeau ne montre
// JAMAIS la clé technique brute (« etape : … »). SUIVI-REFUS : `etape` (la
// touche qui demande la planification, SUIVI E18 — « Étape de relance inconnue
// sur ce lead ») n'avait pas de libellé ; les trois clés des exemples d'erreur
// du contrat `lead_visite_planifier.json` (`date_prevue`, `commercial`,
// `etape`) sont couvertes, garde dans `PlanifierVisiteModal.test.jsx`.
const FIELD_LABELS = {
  date_prevue: 'Date prévue',
  commercial: 'Technicien',
  notes: 'Note',
  heure_debut: 'Heure de début',
  duree_minutes: 'Durée',
  etape: 'Étape',
}

// AVIS10 (D-VIS-1) — durée par défaut (minutes) par gabarit de visite : même
// table que `DUREE_PAR_DEFAUT_MIN` du serveur (apps/visites/services.py).
const DUREE_PAR_GABARIT = { toiture: 60, point_eau: 90, ci: 120 }
const GABARITS = [
  ['toiture', 'Résidentiel · toiture'],
  ['point_eau', 'Agricole · pompage'],
  ['ci', 'Commercial · site professionnel'],
]

// AVIS10 — avertissement de conflit (sans blocage) : une phrase qui nomme
// le lead déjà planifié sur le créneau.
// AVIS333 — chaque conflit une seule fois (par id), avec son créneau.
const heureDe = (iso) => (String(iso).includes('T') ? String(iso).slice(11, 16) : String(iso))
function phraseConflits(conflits) {
  if (!Array.isArray(conflits) || conflits.length === 0) return ''
  const uniques = [...new Map(conflits.map((c) => [c.id, c])).values()]
  const noms = uniques.map((c) => {
    const nom = c.lead_nom || `visite n° ${c.id}`
    return c.debut && c.fin ? `${nom} ${heureDe(c.debut)}–${heureDe(c.fin)}` : nom
  }).join(', ')
  return `Attention : le technicien a déjà une visite sur ce créneau (${noms}). La visite est planifiée quand même.`
}

export default function PlanifierVisiteModal({
  leadId, open, onOpenChange, onPlanifie,
  // SUIVI-BLOCAGE (30/09/2026) — ouverte par la réponse « Visite acceptée »
  // d'une touche, la modale s'ouvre AVANT tout enregistrement : le client a
  // dit oui, mais la date n'est pas toujours connue à cet instant. Ce second
  // bouton enregistre la réponse sans date (le serveur pose alors l'étape
  // « Planifier la visite technique convenue », pour aujourd'hui). Absent
  // partout ailleurs (CTA de coaching, fiche, étape « planifier » elle-même).
  onSansDate,
  // SUIVI-PARCOURS — la TOUCHE qui a demandé la planification (`etape` du
  // corps) : le serveur la clôt lui-même, en une seule requête, avec sa
  // réponse « Visite acceptée » et la note tapée (`note_etape`). Jamais un
  // second aller-retour « Fait » depuis l'écran, qui pouvait échouer après
  // une visite déjà créée. `replanifier` : déplacer la visite EXISTANTE du
  // lead (« reportée ») au lieu d'en créer une seconde.
  etapeId,
  noteEtape,
  replanifier = false,
  // R2-06 — les créneaux que le CLIENT a demandés (texte de la note de l'étape
  // « Le client a demandé une visite » ; aucune forme structurée n'est servie) :
  // rappelés en tête du formulaire pour ne pas avoir à s'en souvenir.
  creneauxClient,
  // K7 — fiche d'exemple : le serveur planifie à blanc, l'écran le dit.
  exemple = false,
}) {
  const [date, setDate] = useState('')
  const [commercial, setCommercial] = useState('')
  const [notes, setNotes] = useState('')
  const [heure, setHeure] = useState('')
  const [gabarit, setGabarit] = useState('toiture')
  const [duree, setDuree] = useState(String(DUREE_PAR_GABARIT.toiture))
  const [users, setUsers] = useState([])
  const [saving, setSaving] = useState(false)
  const [erreurs, setErreurs] = useState({})
  const [erreurGenerale, setErreurGenerale] = useState('')
  // D-CHL5-74 — phrase du serveur : une visite à venir existe déjà.
  const [existante, setExistante] = useState('')

  // Réinitialise le formulaire à CHAQUE ouverture (jamais les valeurs d'une
  // planification précédente qui traîneraient sur le lead suivant). Même
  // patron que `ToucheMessageDialog.jsx` — `queueMicrotask` plutôt qu'un
  // `setState` synchrone direct dans l'effet.
  useEffect(() => {
    if (!open) return undefined
    let active = true
    queueMicrotask(() => {
      if (!active) return
      setDate(''); setCommercial(''); setNotes('')
      setHeure(''); setGabarit('toiture'); setDuree(String(DUREE_PAR_GABARIT.toiture))
      setErreurs({}); setErreurGenerale(''); setExistante(''); setSaving(false)
    })
    return () => { active = false }
  }, [open])

  // Liste des commerciaux assignables — même endpoint que le sélecteur
  // « Responsable » déjà utilisé dans le Suivi commercial (SectionPipeline
  // AssigneePicker), jamais un champ numérique brut.
  // L5S-260 — une lecture en panne ne vide jamais la liste : elle reste, la panne se dit sous le champ,
  // « Réessayer » relit.
  const [panneUsers, setPanneUsers] = useState(false)
  const [lecture, setLecture] = useState(0)
  useEffect(() => {
    if (!open) return undefined
    let active = true
    crmApi.getAssignableUsers()
      .then((r) => { if (active) { setUsers(r.data ?? []); setPanneUsers(false) } })
      .catch(() => { if (active) setPanneUsers(true) })
    return () => { active = false }
  }, [open, lecture])

  const fermer = () => { if (!saving) onOpenChange(false) }

  const soumettre = async (e, remplacer = replanifier) => {
    e?.preventDefault?.()
    if (!leadId || !date) return
    if (e?.currentTarget?.closest('form')?.querySelector('[data-refus]')) return // durée illisible
    setSaving(true)
    setErreurs({})
    setErreurGenerale('')
    setExistante('')
    const payload = { date_prevue: date }
    if (commercial) payload.commercial = Number(commercial)
    if (notes.trim()) payload.notes = notes.trim()
    if (heure) {
      payload.heure_debut = heure
      if (duree !== '' && Number.isFinite(Number(duree))) payload.duree_minutes = Number(duree)
    }
    if (etapeId != null) payload.etape = etapeId
    if (etapeId != null && noteEtape) payload.note_etape = noteEtape
    if (remplacer) payload.replanifier = true
    try {
      const res = await crmApi.planifierVisiteLead(leadId, payload)
      const conflit = phraseConflits(res?.data?.conflits)
      if (exemple) toastSuccess('Fiche d’exemple : rien n’est réellement planifié.')
      else {
        toastSuccess(remplacer
          ? 'Visite déplacée — ses étapes suivent la nouvelle date'
          : 'Visite planifiée — relances décalées après la visite')
      }
      if (conflit) toastWarning(conflit)
      // Le parent reçoit TOUTE la réponse (`{visite, prochaine_touche}`) :
      // c'est elle qui dit l'étape suivante, jamais un calcul d'écran.
      onPlanifie?.(res?.data)
      onOpenChange(false)
    } catch (err) {
      const data = err?.response?.data
      const dejaPosee = messageVisiteExistante(err)
      // CKP4 — même distinction que RelanceEtapeRow : une 400 de VALIDATION
      // (objet de champs) s'affiche SOUS les champs + un bandeau qui les
      // nomme ; toute autre erreur (réseau, 500…) affiche UNE phrase claire,
      // jamais « Non enregistré ».
      if (dejaPosee) {
        setExistante(dejaPosee)
      } else if ([400, 404, 409].includes(err?.response?.status) && data && typeof data === 'object' && !Array.isArray(data)) {
        setErreurs(data)
      } else {
        setErreurGenerale('La planification de la visite a échoué — réessayez.')
      }
    } finally {
      setSaving(false)
    }
  }

  // FormErrorSummary : chaque entrée NOMME le champ (libellé FR) ET porte le
  // message EXACT du serveur — jamais l'un sans l'autre (règle fondateur).
  const bandeauErreurs = Object.entries(erreurs).map(([champ, messages]) => {
    const msg = Array.isArray(messages) ? messages[0] : String(messages)
    const libelle = FIELD_LABELS[champ] ?? champ
    return { field: `pv-${champ.replace(/_/g, '-')}`, message: `${libelle} : ${msg}` }
  })

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) fermer() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{replanifier ? 'Déplacer la visite technique' : 'Planifier la visite technique'}</DialogTitle>
          <DialogDescription>
            {exemple ? 'Fiche d’exemple : rien n’est réellement planifié — aucun '
              + 'rendez-vous à l’agenda, aucun envoi.'
              : 'Crée une visite dans le module Visites — les relances en attente '
              + 'sont décalées après la visite (jamais annulées, jamais '
              + 'redémarrées). La visite se fait avec le client lui-même — jamais '
              + 'le gardien ni la bonne : confirmez sa présence au créneau choisi.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={soumettre} noValidate className="flex flex-col gap-3">
          {bandeauErreurs.length > 0 && <FormErrorSummary errors={bandeauErreurs} />}
          {creneauxClient && (
            <p className="rounded-md border border-border bg-muted/40 p-2 text-sm font-medium" data-testid="creneaux-client">
              Créneaux demandés par le client : {creneauxClient}
            </p>
          )}
          <FormField
            label="Date prévue" required htmlFor="pv-date-prevue"
            error={erreurs.date_prevue?.[0]} errorKind="required"
          >
            <Input
              id="pv-date-prevue" type="date" min={aujourdhuiCasa()}
              invalid={!!erreurs.date_prevue} value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Heure de début" htmlFor="pv-heure-debut" error={erreurs.heure_debut?.[0]}>
              <Input
                id="pv-heure-debut" type="time" step="any" className="min-h-12"
                invalid={!!erreurs.heure_debut} value={heure}
                onChange={(e) => setHeure(e.target.value)}
              />
            </FormField>
            <FormField label="Durée (minutes)" htmlFor="pv-duree" error={erreurs.duree_minutes?.[0]}>
              <ChampDecimal
                entier id="pv-duree" className="min-h-12"
                invalid={!!erreurs.duree_minutes} value={duree} onValue={setDuree}
              />
            </FormField>
          </div>
          <FormField label="Type de visite" htmlFor="pv-gabarit">
            <select
              id="pv-gabarit" className="form-select min-h-12" value={gabarit}
              onChange={(e) => {
                setGabarit(e.target.value)
                setDuree(String(DUREE_PAR_GABARIT[e.target.value] ?? 60))
              }}
            >
              {GABARITS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </FormField>
          <FormField label="Technicien" htmlFor="pv-commercial" error={erreurs.commercial?.[0]}>
            <select
              id="pv-commercial" className={erreurs.commercial ? 'form-select is-invalid' : 'form-select'}
              value={commercial} onChange={(e) => setCommercial(e.target.value)}
            >
              <option value="">— Non assigné —</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{nomPersonne(u)}</option>
              ))}
            </select>
            {panneUsers && (
              <p className="form-error" role="alert" data-testid="pv-panne-techniciens">
                La liste des techniciens n’a pas pu être lue.{' '}
                <Button type="button" variant="outline" size="sm" onClick={() => setLecture((n) => n + 1)}>Réessayer</Button>
              </p>
            )}
          </FormField>
          <FormField label="Note (optionnelle)" htmlFor="pv-notes" error={erreurs.notes?.[0]}>
            <div className="flex items-start gap-2">
              <Textarea
                id="pv-notes" rows={2} value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contexte pour le technicien…"
                className="flex-1"
              />
              <MicDicteeButton
                onTexte={(texte) => setNotes((n) => (n ? `${n} ${texte}` : texte))}
              />
            </div>
          </FormField>
          {erreurGenerale && (
            <p role="alert" className="text-sm text-destructive">{erreurGenerale}</p>
          )}
          <VisiteExistanteAvertissement message={existante} disabled={saving} onRemplacer={(e) => soumettre(e, true)} />
          {onSansDate && (
            <p className="text-xs text-muted-foreground" data-testid="pv-consigne-sans-date">
              {CONSIGNE_SANS_DATE}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={fermer}>
              Annuler
            </Button>
            {onSansDate && (
              <Button
                type="button" variant="outline" disabled={saving}
                onClick={() => { onSansDate(); onOpenChange(false) }}
              >
                Date pas encore fixée
              </Button>
            )}
            <Button type="submit" disabled={saving || !date} loading={saving} data-aide={exemple ? 'geste-planifier-visite' : undefined}>
              {exemple ? 'Essayer : rien n’est planifié' : 'Planifier la visite'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
