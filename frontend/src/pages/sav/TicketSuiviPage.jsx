/**
 * XSAV10/FG86 — Page PUBLIQUE de suivi client d'un ticket SAV (aucun login).
 * Route /suivi/:token — autonome (pas de layout ERP). Affiche le statut public,
 * les étapes datées, l'attente, la prochaine date et le contact (D2), puis, une fois le
 * ticket résolu/clôturé, propose l'enquête de satisfaction (CSAT, une seule
 * réponse par ticket). PT-35 : le fil du client (ses messages, ceux que le SAV
 * lui adresse) et sa réponse. Jamais de prix ni d'historique interne —
 * garanti côté serveur (voir apps/sav/public_views.py).
 */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import api from '../../api/axios'
import { Button } from '../../ui/Button'
import { Textarea } from '../../ui/Textarea'
import { formatDateTime } from '../../lib/format'
import NoIndex from '../../components/NoIndex'
import CoordonneesSociete from '../../features/lien/CoordonneesSociete'
import PageBilingue from '../../features/lien/PageBilingue'
import { ENVOI_FICHIER } from '../../features/lien/envoi'
import { useT } from '../../features/lien/langueLien'
import { useBrouillon } from '../../features/lien/useBrouillon'
import { EnvoiAvecPhoto } from '../../features/installations/client/PanneClient'
import FilClient from '../../components/sav/FilClient'
import { CadrePublic, LienInvalide, Panne } from '../../components/sav/PagePublique'
import NoteEtoiles from '../../components/sav/NoteEtoiles'
import { AttenteEtDate, EtapesDemande, NousJoindre } from '../../components/sav/SuiviDemande'
import { BOUTON, CARTE, lienInconnu, pannePassagere, titreDemande } from '../../components/sav/pagePublique'

const RESOLU_STATUTS = ['resolu', 'cloture']

// ASAV32 — sous-notes optionnelles (clés fermées côté serveur, NTSRV23).
const SOUS_NOTES = [
  { cle: 'rapidite', libelle: 'Rapidité' },
  { cle: 'courtoisie', libelle: 'Courtoisie' },
  { cle: 'resolution', libelle: 'Résolution' },
]

export default function TicketSuiviPage() {
  return <PageBilingue><PageDuLien /></PageBilingue>
}

function PageDuLien() {
  const t = useT()
  const { token } = useParams()
  const [status, setStatus] = useState('loading') // loading | valid | invalid | panne
  const [essai, setEssai] = useState(0)
  const [ticket, setTicket] = useState(null)

  const [{ note, commentaire, sousNotes }, changer, vider] = useBrouillon(`avis:${token}`,
    { note: 0, commentaire: '', sousNotes: {} })
  const [csatState, setCsatState] = useState('idle') // idle | sending | sent | error
  const [csatError, setCsatError] = useState(null)

  useEffect(() => {
    let alive = true
    api.get(`/public/sav/ticket/${token}/`, { suppressErrorToast: true })
      .then((res) => {
        if (!alive) return
        setTicket(res.data)
        setStatus('valid')
      })
      .catch((err) => {
        if (alive) setStatus(lienInconnu(err) ? 'invalid' : 'panne')
      })
    return () => { alive = false }
  }, [token, essai])

  const reessayer = () => {
    setStatus('loading')
    setEssai((n) => n + 1)
  }

  const repondre = async (corps) => {
    const r = await api.post(`/public/sav/ticket/${token}/repondre/`, corps,
      { suppressErrorToast: true, timeout: ENVOI_FICHIER.timeout })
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
      if (lienInconnu(err)) {
        setStatus('invalid')
        return
      }
      setCsatError(pannePassagere(err)
        ? "Votre réponse n'est pas partie. Vérifiez votre connexion et réessayez dans un instant."
        : err.response.data?.detail || "Impossible d'enregistrer votre réponse.")
      // 409 = déjà répondu : on considère l'enquête close côté client aussi.
      setCsatState(err?.response?.status === 409 ? 'sent' : 'error')
    }
  }

  const enqueteOuverte = ticket && !ticket.annule && !ticket.fusionne_dans_reference
    && RESOLU_STATUTS.includes(ticket.statut)

  return (
    <CadrePublic titre={t('Suivi de votre demande')} societe={ticket?.societe?.nom}>
      <NoIndex />

      {status === 'loading' && <p role="status">{t('Chargement…')}</p>}
      {status === 'invalid' && (
        <LienInvalide detail={t("Ce lien n'est plus valide. Répondez au message qui vous l'a transmis pour en recevoir un nouveau.")} />
      )}
      {status === 'panne' && (
        <Panne onReessayer={reessayer}
          message={`${t('Un souci de notre côté, réessayez dans un instant.')} ${t('Votre lien de suivi reste valable.')}`} />
      )}

      {status === 'valid' && ticket && (
        <>
          <section className={`${CARTE} flex flex-col gap-2`}>
            <p className="text-sm text-muted-foreground">
              {t('Référence')} : <span className="tabular-nums">{ticket.reference}</span>
            </p>
            {ticket.fusionne_dans_reference ? (
              <p role="status" className="text-xl font-bold">
                {t(`Fusionné dans ${ticket.fusionne_dans_reference}`)}
              </p>
            ) : ticket.annule ? (
              <p role="status" className="text-xl font-bold">{t('Annulé')}</p>
            ) : (
              <p className="text-xl font-bold">{t(titreDemande(ticket))}</p>
            )}
            <AttenteEtDate motif={ticket.attente_motif} prochaine={ticket.prochaine_date} />
            {ticket.date_modification && (
              <p className="text-sm text-muted-foreground">
                {t('Dernière mise à jour')} :{' '}
                {formatDateTime(ticket.date_modification)}
              </p>
            )}
          </section>

          <EtapesDemande etapes={ticket.etapes} />

          <FilClient messages={ticket.messages} />
          {ticket.peut_repondre === true && (
            <section className={`${CARTE} chantiers-v2`}>
              <EnvoiAvecPhoto champ="texte" question="Votre message" bouton="Envoyer"
                brouillon={`reponse:${token}`} onEnvoyer={repondre} />
            </section>
          )}

          {enqueteOuverte && csatState !== 'sent' && (
            <form onSubmit={submitCsat} className={`${CARTE} flex flex-col gap-3`} noValidate>
              <p className="text-center font-semibold">
                {t('Votre demande est résolue. Êtes-vous satisfait(e) ?')}
              </p>
              <NoteEtoiles note={note} onChange={(n) => changer({ note: n })} />
              {ticket.csat_detaille_actif && SOUS_NOTES.map(({ cle, libelle }) => (
                <label key={cle} className="flex items-center justify-between gap-3">
                  <span>{t(libelle)} <span className="text-muted-foreground">({t('optionnel')})</span></span>
                  <select
                    aria-label={`${t(libelle)} (${t('optionnel')})`}
                    className="min-h-11 w-24 rounded-md border border-input bg-card px-3 text-base focus-ring"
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
                className="text-base sm:text-base"
                value={commentaire}
                onChange={(e) => changer({ commentaire: e.target.value })}
                rows={3}
              />
              {csatError && <p role="alert" className="text-destructive">{t(csatError)}</p>}
              <Button type="submit" className={BOUTON} disabled={!note || csatState === 'sending'}>
                {t(csatState === 'sending' ? 'Envoi…'
                  : csatState === 'error' ? 'Réessayer' : 'Envoyer ma réponse')}
              </Button>
            </form>
          )}

          {csatState === 'sent' && (
            <p role="status" className={`${CARTE} text-center font-semibold`}>
              {t('Merci pour votre retour !')}
            </p>
          )}

          <NousJoindre
            contact={ticket.contact}
            secondaire={ticket.peut_repondre === true || (enqueteOuverte && csatState !== 'sent')}
          />
          {/* PT-40 — le nom est en tête de page, le numéro sur le bouton d'appel. */}
          <CoordonneesSociete className="text-sm text-muted-foreground" societe={{ ...ticket.societe,
            nom: null, telephone: ticket.contact?.telephone ? null : ticket.societe?.telephone }} />
        </>
      )}
    </CadrePublic>
  )
}
