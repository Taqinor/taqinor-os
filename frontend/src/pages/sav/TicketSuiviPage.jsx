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
import { Button } from '../../ui/Button'
import { Textarea } from '../../ui/Textarea'
import { formatDateTime } from '../../lib/format'
import CoordonneesSociete from '../../features/lien/CoordonneesSociete'
import { useBrouillon } from '../../features/lien/useBrouillon'
import NoIndex from '../../components/NoIndex'
import PageBilingue from '../../features/lien/PageBilingue'
import { useT } from '../../features/lien/langueLien'
import { ENVOI_FICHIER } from '../../features/lien/envoi'
import { EnvoiAvecPhoto } from '../../features/installations/client/PanneClient'

const RESOLU_STATUTS = ['resolu', 'cloture']

// ASAV32 — sous-notes optionnelles (clés fermées côté serveur, NTSRV23).
const SOUS_NOTES = [
  { cle: 'rapidite', libelle: 'Rapidité' },
  { cle: 'courtoisie', libelle: 'Courtoisie' },
  { cle: 'resolution', libelle: 'Résolution' },
]

// La mention que le serveur ajoute sous un message envoyé avec une photo.
const PHOTO_JOINTE = /\n\(Photo jointe\)$/

export default function TicketSuiviPage() {
  return <PageBilingue><PageDuLien /></PageBilingue>
}

function PageDuLien() {
  const t = useT()
  const { token } = useParams()
  const [status, setStatus] = useState('loading') // loading | valid | invalid | panne
  const [ticket, setTicket] = useState(null)

  const [{ note, commentaire, sousNotes }, changer, vider] = useBrouillon(`avis:${token}`,
    { note: 0, commentaire: '', sousNotes: {} })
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
        // PT-38 — seul un refus du serveur dit « lien mort » ; le reste est une panne, à réessayer.
        const statut = err?.response?.status
        setStatus(!statut || statut >= 500 || statut === 429 ? 'panne' : 'invalid')
      })
    return () => { alive = false }
  }, [token])

  const repondre = async (corps) => {
    const r = await api.post(`/public/sav/ticket/${token}/repondre/`, corps, { suppressErrorToast: true, timeout: ENVOI_FICHIER.timeout })
    setTicket((avant) => ({ ...avant, messages: r.data.messages }))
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
      await api.post(`/public/sav/ticket/${token}/satisfaction/`, corps, { suppressErrorToast: true })
      vider()
      setCsatState('sent')
    } catch (err) {
      const detail = err?.response?.data?.detail
      setCsatError(detail || "Impossible d'enregistrer votre réponse.")
      // 409 = déjà répondu : on considère l'enquête close côté client aussi.
      setCsatState(err?.response?.status === 409 ? 'sent' : 'error')
    }
  }

  return (
    <main className="ui-root page w-full px-4" style={{ maxWidth: 512, margin: '40px auto' }}>
      <NoIndex />
      <h1 className="text-xl font-semibold">{t('Suivi de votre ticket')}</h1>

      {status === 'loading' && <p>{t('Chargement…')}</p>}
      {status === 'invalid' && (
        <p role="alert" className="page-error">
          {t("Ce lien n'est plus valide. Répondez au message qui vous l'a transmis pour en recevoir un nouveau.")}
        </p>
      )}
      {status === 'panne' && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p>{t('Un souci de notre côté, réessayez dans un instant.')} {t('Votre lien de suivi reste valable.')}</p>
          <Button onClick={() => window.location.reload()}>{t('Réessayer')}</Button>
        </div>
      )}

      {status === 'valid' && ticket && (
        <div className="flex flex-col gap-3">
          <p><strong>{t('Référence')} :</strong> {ticket.reference}</p>
          {ticket.fusionne_dans_reference ? (
            <p role="status">
              <strong>{t(`Fusionné dans ${ticket.fusionne_dans_reference}`)}</strong>
            </p>
          ) : ticket.annule ? (
            <p role="status"><strong>{t('Annulé')}</strong></p>
          ) : (
            <p><strong>{t('Statut')} :</strong> {t(ticket.statut_display || ticket.statut)}</p>
          )}
          {ticket.date_modification && (
            <p className="text-sm text-muted-foreground">
              {t('Dernière mise à jour')} :{' '}
              {formatDateTime(ticket.date_modification)}
            </p>
          )}

          {ticket.messages?.length > 0 && (
            <ol aria-live="polite" aria-label={t('Messages')} className="flex flex-col gap-2">
              {ticket.messages.map((m) => (
                <li key={`${m.le}|${m.texte}`} className="rounded-lg border border-border p-3 text-sm">
                  <span className="block text-muted-foreground">
                    {m.du_client ? t('Vous') : m.auteur || t('Notre équipe')} · {formatDateTime(m.le)}
                  </span>
                  {/* `dir="auto"` : un texte français garde son sens de lecture dans la page en arabe. */}
                  <span dir="auto" className="block" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{m.texte.replace(PHOTO_JOINTE, '').trim()}</span>
                  {PHOTO_JOINTE.test(m.texte) && <span className="block">{t('(Photo jointe)')}</span>}
                </li>
              ))}
            </ol>
          )}
          {ticket.peut_repondre === true && (
            <div className="chantiers-v2">
              <EnvoiAvecPhoto champ="texte" question="Votre message" bouton="Envoyer" brouillon={`reponse:${token}`} onEnvoyer={repondre} />
            </div>
          )}

          {!ticket.annule && !ticket.fusionne_dans_reference
            && RESOLU_STATUTS.includes(ticket.statut) && csatState !== 'sent' && (
            <form onSubmit={submitCsat} className="flex flex-col gap-2" noValidate>
              <p className="font-medium">{t('Votre ticket est résolu. Êtes-vous satisfait(e) ?')}</p>
              <div className="flex flex-wrap gap-1" role="group" aria-label={t('Note de satisfaction')}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={t(`${n} étoile${n > 1 ? 's' : ''}`)}
                    aria-pressed={note === n}
                    onClick={() => changer({ note: n })}
                    className="grid min-h-11 min-w-11 place-items-center"
                    style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                  >
                    <Star
                      className="size-6 text-muted-foreground"
                      fill={n <= note ? '#f5a623' : 'none'}
                    />
                  </button>
                ))}
              </div>
              {ticket.csat_detaille_actif && SOUS_NOTES.map(({ cle, libelle }) => (
                <label key={cle} className="flex items-center gap-2 text-sm">
                  <span>{t(libelle)} ({t('optionnel')})</span>
                  <select
                    aria-label={`${t(libelle)} (${t('optionnel')})`}
                    value={sousNotes[cle] ?? ''}
                    onChange={(e) => changer({ sousNotes: {
                      ...sousNotes, [cle]: e.target.value ? Number(e.target.value) : undefined,
                    } })}
                  >
                    <option value="">—</option>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              ))}
              <Textarea
                aria-label={t('Commentaire (optionnel)')}
                placeholder={t('Commentaire (optionnel)')}
                value={commentaire}
                onChange={(e) => changer({ commentaire: e.target.value })}
                rows={3}
              />
              {csatError && <p role="alert" className="page-error">{t(csatError)}</p>}
              <Button type="submit" disabled={!note || csatState === 'sending'}>
                {t(csatState === 'sending' ? 'Envoi…' : csatState === 'error' ? 'Réessayer' : 'Envoyer ma réponse')}
              </Button>
            </form>
          )}

          {csatState === 'sent' && (
            <p role="status">{t('Merci pour votre retour !')}</p>
          )}
          <CoordonneesSociete societe={ticket.societe} className="border-t border-border pt-4 text-sm text-muted-foreground" />
        </div>
      )}
    </main>
  )
}
