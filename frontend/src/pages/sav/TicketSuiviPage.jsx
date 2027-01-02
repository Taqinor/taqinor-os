/**
 * XSAV10/FG86 — Page PUBLIQUE de suivi client d'un ticket SAV (aucun login).
 * Route /suivi/:token — autonome (pas de layout ERP). Affiche uniquement le
 * statut public (référence, statut, date_modification) et, une fois le
 * ticket résolu/clôturé, propose l'enquête de satisfaction (CSAT, une seule
 * réponse par ticket). PT-35 : le fil du client (ses messages, ceux que le SAV
 * lui adresse) et sa réponse. Jamais de prix, d'historique interne —
 * garanti côté serveur (voir apps/sav/public_views.py).
 */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Star } from 'lucide-react'
import api from '../../api/axios'
import { Button, Textarea } from '../../ui'
import { formatDateTime } from '../../lib/format'
import NoIndex from '../../components/NoIndex'
import { EnvoiAvecPhoto } from '../../features/installations/client/PanneClient'

const RESOLU_STATUTS = ['resolu', 'cloture']

// ASAV32 — sous-notes optionnelles (clés fermées côté serveur, NTSRV23).
const SOUS_NOTES = [
  { cle: 'rapidite', libelle: 'Rapidité' },
  { cle: 'courtoisie', libelle: 'Courtoisie' },
  { cle: 'resolution', libelle: 'Résolution' },
]

export default function TicketSuiviPage() {
  const { token } = useParams()
  const [status, setStatus] = useState('loading') // loading | valid | invalid
  const [ticket, setTicket] = useState(null)
  const [error, setError] = useState(null)

  const [note, setNote] = useState(0)
  const [commentaire, setCommentaire] = useState('')
  const [sousNotes, setSousNotes] = useState({})
  const [csatState, setCsatState] = useState('idle') // idle | sending | sent | error
  const [csatError, setCsatError] = useState(null)

  useEffect(() => {
    let alive = true
    api.get(`/public/sav/ticket/${token}/`)
      .then((res) => {
        if (!alive) return
        setTicket(res.data)
        setStatus('valid')
      })
      .catch((err) => {
        if (!alive) return
        setError(
          err?.response?.data?.detail
          || 'Ce lien de suivi est invalide ou introuvable.')
        setStatus('invalid')
      })
    return () => { alive = false }
  }, [token])

  const repondre = async (corps) => {
    const r = await api.post(`/public/sav/ticket/${token}/repondre/`, corps, { suppressErrorToast: true })
    setTicket((t) => ({ ...t, messages: r.data.messages }))
  }

  const submitCsat = async (e) => {
    e.preventDefault()
    if (!note) return
    setCsatState('sending')
    setCsatError(null)
    try {
      const corps = { note, commentaire: commentaire.trim() || undefined }
      if (ticket?.csat_detaille_actif) {
        const remplies = Object.fromEntries(
          Object.entries(sousNotes).filter(([, v]) => Number(v) >= 1))
        if (Object.keys(remplies).length) corps.sous_notes = remplies
      }
      await api.post(`/public/sav/ticket/${token}/satisfaction/`, corps)
      setCsatState('sent')
    } catch (err) {
      const detail = err?.response?.data?.detail
      setCsatError(detail || "Impossible d'enregistrer votre réponse.")
      // 409 = déjà répondu : on considère l'enquête close côté client aussi.
      setCsatState(err?.response?.status === 409 ? 'sent' : 'error')
    }
  }

  return (
    <div className="ui-root page" style={{ maxWidth: 480, margin: '40px auto' }}>
      <NoIndex />
      <h2>Suivi de votre ticket</h2>

      {status === 'loading' && <p>Chargement…</p>}
      {status === 'invalid' && (
        <p role="alert" className="page-error">{error}</p>
      )}

      {status === 'valid' && ticket && (
        <div className="flex flex-col gap-3">
          <p><strong>Référence :</strong> {ticket.reference}</p>
          {ticket.fusionne_dans_reference ? (
            <p role="status">
              <strong>Fusionné dans {ticket.fusionne_dans_reference}</strong>
            </p>
          ) : ticket.annule ? (
            <p role="status"><strong>Annulé</strong></p>
          ) : (
            <p><strong>Statut :</strong> {ticket.statut_display || ticket.statut}</p>
          )}
          {ticket.date_modification && (
            <p className="text-sm text-muted-foreground">
              Dernière mise à jour :{' '}
              {formatDateTime(ticket.date_modification)}
            </p>
          )}

          {ticket.messages?.length > 0 && (
            <ol aria-label="Messages" className="flex flex-col gap-2">
              {ticket.messages.map((m) => (
                <li key={`${m.le}|${m.texte}`} className="rounded-lg border border-border p-3 text-sm">
                  <span className="block text-muted-foreground">
                    {m.du_client ? 'Vous' : m.auteur || 'Notre équipe'} · {formatDateTime(m.le)}
                  </span>
                  <span style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{m.texte}</span>
                </li>
              ))}
            </ol>
          )}
          {ticket.peut_repondre === true && (
            <div className="chantiers-v2">
              <EnvoiAvecPhoto champ="texte" question="Votre message" bouton="Envoyer" onEnvoyer={repondre} />
            </div>
          )}

          {!ticket.annule && !ticket.fusionne_dans_reference
            && RESOLU_STATUTS.includes(ticket.statut) && csatState !== 'sent' && (
            <form onSubmit={submitCsat} className="flex flex-col gap-2" noValidate>
              <p className="font-medium">Votre ticket est résolu — êtes-vous satisfait(e) ?</p>
              <div className="flex gap-1" role="radiogroup" aria-label="Note de satisfaction">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n} étoile${n > 1 ? 's' : ''}`}
                    aria-pressed={note === n}
                    onClick={() => setNote(n)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}
                  >
                    <Star
                      className="size-6"
                      fill={n <= note ? 'currentColor' : 'none'}
                      style={{ color: n <= note ? '#f5a623' : '#ccc' }}
                    />
                  </button>
                ))}
              </div>
              {ticket.csat_detaille_actif && SOUS_NOTES.map(({ cle, libelle }) => (
                <label key={cle} className="flex items-center gap-2 text-sm">
                  <span>{libelle} (optionnel)</span>
                  <select
                    aria-label={`${libelle} (optionnel)`}
                    value={sousNotes[cle] ?? ''}
                    onChange={(e) => setSousNotes((prev) => ({
                      ...prev, [cle]: e.target.value ? Number(e.target.value) : undefined,
                    }))}
                  >
                    <option value="">—</option>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              ))}
              <Textarea
                placeholder="Commentaire (optionnel)"
                value={commentaire}
                onChange={(e) => setCommentaire(e.target.value)}
                rows={3}
              />
              {csatError && <p role="alert" className="page-error">{csatError}</p>}
              <Button type="submit" disabled={!note || csatState === 'sending'}>
                {csatState === 'sending' ? 'Envoi…' : 'Envoyer ma réponse'}
              </Button>
            </form>
          )}

          {csatState === 'sent' && (
            <p role="status">Merci pour votre retour !</p>
          )}
        </div>
      )}
    </div>
  )
}
