/* QJ20 — Planifier une visite (inline dans la fiche lead).
   Contrôle minimal, style cohérent avec la fiche existante.
   Un clic sur « Planifier une visite » révèle un mini-formulaire
   (date/heure + notes optionnelles) ; la soumission POST /crm/appointments/
   et affiche les RDV existants du lead. Aucun état global Redux : local only.

   LW36 — sortie de l'inline : les 30 blocs de style en ligne (px bruts,
   radius 6/8/10 — recon 04 §2) migrent vers des classes `.lw-booker*`
   (index.css, tokens) + les primitives du kit compatibles SANS changement de
   comportement (Badge pour la pastille de statut, Button/Input/Label pour
   les contrôles) — aucune logique touchée (LW6 a déjà traité cancel/form). */
import { useState, useEffect, useCallback } from 'react'
import crmApi from '../../../api/crmApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import { formatDateTime } from '../../../lib/format'
import { RAISON_WHATSAPP_OPPOSE } from '../../../features/crm/stages'
import { Badge, Button, Input, Label } from '../../../ui'
// LW6 — toast d'erreur explicite quand l'annulation échoue (import direct,
// même convention que PlaybookChecklistPanel.jsx/KanbanView.jsx dans ce
// même dossier — ce fichier est un composant JSX, jamais exécuté sous
// `node --test`, donc aucune contrainte d'import paresseux ici).
import { toast } from '../../../ui/confirm'
import { useConfirmDialog } from '../../../ui/confirm'
import { messageVisiteExistante } from '../../../features/visites/visiteExistante'
import { downloadBlobInGesture, filenameFromResponse } from '../../../utils/downloadBlob'

const STATUS_LABELS = {
  planifie: 'Planifié',
  confirme: 'Confirmé',
  effectue: 'Effectué',
  annule: 'Annulé',
}

// VX245(a)/(b) — l'endpoint .ics est authentifié JWT : jamais un `<a href>`
// brut, le fichier passe par axios puis par le helper partagé de téléchargement.

export default function AppointmentBooker({ leadId, oppose = false }) {
  const [open, setOpen] = useState(false)
  const [scheduledAt, setScheduledAt] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  // AERR176 — champ fautif du refus : 'notes' ou la date (défaut) ; jamais les deux.
  const [champNotes, setChampNotes] = useState(false)
  const [appointments, setAppointments] = useState([])
  const [loading, setLoading] = useState(true)
  // LW6 — id du RDV en cours d'annulation (bouton désactivé pendant la
  // requête, jamais un échec silencieux qui laisse croire au commercial que
  // le RDV a bien été annulé alors qu'il tient toujours — double-booking).
  const [cancellingId, setCancellingId] = useState(null)
  const { confirm } = useConfirmDialog()
  // VX245(b) — aperçu du message de confirmation WhatsApp avant ouverture de
  // wa.me : { apptId, message, wa_url } | null.
  const [waPreview, setWaPreview] = useState(null)

  const load = useCallback(() => {
    if (!leadId) return
    fetchAllPages((page, { page_size: pageSize } = {}) =>
      crmApi.getAppointments(leadId, { page, page_size: pageSize }).then((r) => r.data))
      .then(rows => setAppointments(Array.isArray(rows) ? rows : (rows?.results ?? [])))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [leadId])

  useEffect(() => { load() }, [load])

  // D-CHL5-74 — un second rendez-vous REMPLACE la visite à venir : le serveur
  // le refuse sans accord. Rend false si l'utilisateur garde celle qui existe.
  async function creerOuRemplacer(corps) {
    try {
      await crmApi.createAppointment(corps)
    } catch (err) {
      const dejaPosee = messageVisiteExistante(err)
      if (!dejaPosee) throw err
      const ok = await confirm({
        title: dejaPosee,
        confirmLabel: 'Remplacer la visite',
        cancelLabel: 'Garder',
      })
      if (!ok) return false
      await crmApi.createAppointment({ ...corps, replanifier: true })
    }
    return true
  }

  // LW6 — plus de balise `form` (soumission au clic ET à Entrée, gérée
  // localement ci-dessous) : `e` peut désormais être un KeyboardEvent, un
  // MouseEvent, ou absent — `preventDefault` optionnel, jamais requis
  // (aucune soumission de formulaire natif à bloquer).
  async function handleBook(e) {
    e?.preventDefault?.()
    if (!scheduledAt) { setError('La date et heure sont requises.'); return }
    setSaving(true)
    setError(null)
    setChampNotes(false)
    try {
      if (!await creerOuRemplacer({ lead: leadId, scheduled_at: scheduledAt, notes })) return
      setOpen(false)
      setScheduledAt('')
      setNotes('')
      load()
    } catch (err) {
      const notes = err?.response?.data?.notes
      setChampNotes(!err?.response?.data?.detail && !err?.response?.data?.scheduled_at?.[0] && Array.isArray(notes))
      setError(
        err?.response?.data?.detail
        || err?.response?.data?.scheduled_at?.[0]
        // AERR117 — le refus nommé du champ « notes » (400 `{notes: […]}`).
        || (Array.isArray(notes) ? `Notes : ${notes[0]}` : null)
        || 'Erreur lors de la création du rendez-vous.'
      )
    } finally {
      setSaving(false)
    }
  }

  // LW6 — l'échec était avalé en silence (`catch {}`) : le commercial
  // croyait le RDV annulé alors qu'il tenait toujours (double-booking client
  // réel, recon 05 P2#11). Toast d'erreur explicite + bouton désactivé
  // pendant la requête ; en échec, `load()` n'est PAS rappelé — la liste
  // reste honnête, le RDV toujours affiché puisqu'il n'a pas été annulé.
  async function handleCancel(apptId) {
    // AERR105 — une confirmation NOMMÉE avant l'annulation (aucun envoi au client).
    const rdv = appointments.find((a) => a.id === apptId)
    const ok = await confirm({
      title: `Annuler le rendez-vous du ${formatDateTime(rdv?.scheduled_at).replace(/[\s\u202f]+/, ' à ')} ?`,
      confirmLabel: 'Annuler le rendez-vous',
      cancelLabel: 'Garder',
    })
    if (!ok) return
    setCancellingId(apptId)
    try {
      await crmApi.updateAppointment(apptId, { statut: 'annule' })
      load()
    } catch {
      toast.error('Annulation du rendez-vous impossible — réessayez.')
    } finally {
      setCancellingId(null)
    }
  }

  // VX245(a) — « Ajouter à mon agenda (.ics) » : télécharge un .ics
  // d'événement UNIQUE pour ce rendez-vous (jamais le flux d'abonnement
  // complet — distinct, réservé à Mes préférences).
  async function handleDownloadIcs(apptId) {
    // QJR652 — fenêtre ouverte dans le geste, avant le premier await (iOS / PWA).
    const pending = downloadBlobInGesture()
    try {
      const res = await crmApi.getAppointmentIcs(apptId)
      pending.deliver(res.data, filenameFromResponse(res, `rdv-${apptId}.ics`))
    } catch {
      try { pending.win?.close() } catch { console.warn('AppointmentBooker (handleDownloadIcs) : fenêtre déjà fermée') }
      setError("Téléchargement de l'agenda impossible.")
    }
  }

  // VX245(b) — « Confirmer par WhatsApp » : construit l'aperçu côté serveur
  // (date/heure + lien .ics), puis n'ouvre wa.me qu'après confirmation
  // explicite — jamais un envoi automatique.
  async function handleConfirmWhatsapp(apptId) {
    try {
      const res = await crmApi.confirmerAppointmentWhatsapp(apptId)
      setWaPreview({
        apptId, message: res.data?.message ?? '', wa_url: res.data?.wa_url ?? '',
      })
    } catch (err) {
      setError(err?.response?.data?.detail ?? 'Aperçu WhatsApp impossible.')
    }
  }

  function openWhatsapp() {
    if (waPreview?.wa_url) window.open(waPreview.wa_url, '_blank', 'noopener')
    setWaPreview(null)
  }

  const upcoming = appointments.filter(a => a.statut !== 'annule' && a.statut !== 'effectue')

  return (
    <div className="lw-booker">
      {/* Liste des RDV existants */}
      {!loading && upcoming.length > 0 && (
        <div className="lw-booker-upcoming">
          <div className="lw-booker-upcoming-label">Visites planifiées</div>
          <div className="lw-booker-list">
            {upcoming.map(a => (
              <div key={a.id} className="lw-booker-row">
                <span className="lw-booker-datetime">
                  {/* VX75 — variante lisible « 18 juin 2026, 14:05 » via
                      formatDateTime(..., { long: true }), une seule source
                      de vérité (lib/format.js) au lieu d'un toLocaleString
                      natif dupliqué. */}
                  {formatDateTime(a.scheduled_at, { long: true })}
                </span>
                {/* LW36 — pastille de statut : ui/Badge (tons tokenisés),
                    remplace le fond/texte conditionnel en inline. */}
                <Badge tone={a.statut === 'confirme' ? 'success' : 'warning'}>
                  {STATUS_LABELS[a.statut] ?? a.statut}
                </Badge>
                {a.notes && (
                  <span className="lw-booker-notes">— {a.notes}</span>
                )}
                {/* VX245(a) — .ics d'événement unique pour CE rendez-vous. */}
                <button
                  type="button"
                  onClick={() => handleDownloadIcs(a.id)}
                  className="lw-booker-link lw-booker-link--muted lw-booker-link--push"
                  title="Télécharger un fichier .ics pour cet unique rendez-vous"
                >
                  📅 Agenda
                </button>
                {/* VX245(b) — aperçu de confirmation WhatsApp (jamais un envoi
                    automatique — le commercial ouvre wa.me lui-même). */}
                {!oppose && (
                  <button
                    type="button"
                    onClick={() => handleConfirmWhatsapp(a.id)}
                    className="lw-booker-link lw-booker-link--success"
                    title="Aperçu du message de confirmation WhatsApp"
                  >
                    Confirmer par WhatsApp
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCancel(a.id)}
                  disabled={cancellingId === a.id}
                  className="lw-booker-link lw-booker-link--destructive"
                  title="Annuler ce rendez-vous"
                >
                  {cancellingId === a.id ? 'Annulation…' : 'Annuler'}
                </button>
              </div>
            ))}
          </div>
          {oppose && <p className="gen-hint">{RAISON_WHATSAPP_OPPOSE}</p>}
          {/* VX245(b) — aperçu inline (pas de Dialog ici — composant léger)
              avant ouverture de wa.me. Jamais un envoi automatique. */}
          {waPreview && !oppose && (
            <div className="lw-booker-wa-preview">
              <div className="lw-booker-wa-preview-title">
                Aperçu du message WhatsApp
              </div>
              <pre className="lw-booker-wa-preview-text">
                {waPreview.message}
              </pre>
              <div className="lw-booker-wa-preview-actions">
                <Button type="button" variant="default" size="sm" disabled={!waPreview.wa_url} onClick={openWhatsapp}>
                  Ouvrir WhatsApp
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setWaPreview(null)}>
                  Annuler
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bouton / formulaire — disclosure : aria-expanded reflète l'état
          réel (ce bouton n'existe que quand !open, donc toujours false tant
          qu'il est rendu) ; aria-controls pointe vers le groupe ci-dessous
          (id="appt-booker-form", hook stable — testé en LW6). */}
      {!open ? (
        <Button
          type="button" variant="outline" size="sm" className="lw-booker-toggle"
          aria-expanded={false}
          aria-controls="appt-booker-form"
          onClick={() => setOpen(true)}
        >
          + Planifier un rendez-vous
        </Button>
      ) : (
        // LW6 — une balise `form` ici imbriquait un formulaire DANS le
        // formulaire de LeadForm (HTML invalide, propriété du Enter
        // fragile, recon 05 P2#10). `div role="group"` = équivalent
        // sémantique pour un groupe de contrôles ; la soumission au clic
        // (bouton Confirmer) et à Entrée (onKeyDown ci-dessous, réservé aux
        // champs texte — comme un formulaire natif, jamais sur les boutons
        // qui gèrent déjà Entrée eux-mêmes) est gérée localement.
        <div
          id="appt-booker-form"
          role="group"
          aria-label="Planifier un rendez-vous"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !saving) {
              e.preventDefault()
              handleBook(e)
            }
          }}
          className="lw-booker-form"
        >
          <div className="lw-booker-field lw-booker-field--date">
            <Label htmlFor="appt-scheduled-at" required>Date et heure</Label>
            <Input
              id="appt-scheduled-at"
              type="datetime-local"
              value={scheduledAt}
              onChange={e => setScheduledAt(e.target.value)}
              invalid={!!error && !champNotes}
              aria-describedby={error && !champNotes ? 'appt-error' : undefined}
              required
            />
          </div>
          <div className="lw-booker-field lw-booker-field--notes">
            <Label htmlFor="appt-notes">Notes (optionnel)</Label>
            <Input
              id="appt-notes"
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              invalid={!!error && champNotes}
              aria-describedby={error && champNotes ? 'appt-error' : undefined}
              placeholder="Objet de la visite…"
            />
          </div>
          {error && (
            <div id="appt-error" role="alert" className="lw-booker-error">
              {error}
            </div>
          )}
          <div className="lw-booker-form-actions">
            <Button type="button" variant="default" size="sm" disabled={saving} onClick={handleBook}>
              {saving ? 'Enregistrement…' : 'Confirmer'}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => { setOpen(false); setError(null); setChampNotes(false) }}>
              Annuler
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
