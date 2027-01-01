/* Les bandeaux d'état de la page des leads, et le squelette de la zone de vue. */
import { X } from 'lucide-react'
import { Button, IconButton, Skeleton, SkeletonCard } from '../../../ui'
import StateBlock from '../../../components/StateBlock'
import { errorMessageFrom } from '../../../lib/toast'
import crmApi from '../../../api/crmApi'
import { formatPhoneMA } from '../../../lib/format'
import { LIST_COLUMNS } from './views/colonnesLeads'
import useColonnesTableau from './views/useColonnesTableau'
import { lireListGroup, lireTri } from './views/memoireTableau'
import { TRIS_PAR_URGENCE } from './views/sectionsUrgence'

// ERR-W33-WA-MOTIFS — les deux codes de réactivation renvoyés par `prepare_whatsapp`
// (les autres motifs du serveur sont déjà en français).
const MOTIFS_FILE_WA = {
  palier2_ferme: 'cette réactivation n’est pas encore ouverte',
  'hors seau': 'hors du groupe de réactivation choisi',
}

// L5F-069 — le lien s'ouvre seul ; la trace suit, et son échec ne gêne personne. Sans lien
// (numéro masqué pour ce compte), rien ne s'ouvre : rien à écrire.
const noterOuverture = ({ lead_id: id, modele, wa_url: url }) => {
  if (url && modele) crmApi.journaliserDiscussionOuverte(id, modele).catch(() => {})
}

// L5F-109 — une phrase par cause d'un lien `?lead=` qui ne mène à rien.
function phraseEchecLien(statut) {
  if (statut === 404) return 'Ce lead est introuvable : il a peut-être été supprimé.'
  if (statut === 403) return 'Vous n’avez pas le droit d’ouvrir ce lead.'
  return 'Impossible d’ouvrir ce lead pour le moment : le serveur ou le réseau ne répond pas. Rechargez la page pour réessayer.'
}

export function BandeauLienEchec({ statut, onFermer }) {
  return (
    <div className="lp-stage-error" role="alert" data-testid="lead-lien-echec">
      <span>{phraseEchecLien(statut)}</span>
      <IconButton
        variant="ghost"
        className="lp-stage-error-close"
        label="Fermer le message du lien"
        onClick={onFermer}
      >
        <X />
      </IconButton>
    </div>
  )
}

// LB27, L5F-188 — squelette EN FORME de la vue active : quatre colonnes et deux
// bandes par étape ; en liste, les colonnes, largeurs et hauteurs du tableau.
// Calendrier, graphiques et carte prennent la forme par étape.
const COLONNES_MONTREES = LIST_COLUMNS.filter((c) => !c.masqueeParDefaut)

// L5F-188 — le tableau du bureau avant ses lignes : mêmes colonnes, même en-tête, mêmes hauteurs que la liste.
export function SqueletteListe({ tri }) {
  const { visibleColumns } = useColonnesTableau()
  const avecActions = visibleColumns.some((c) => c.id === 'actions')
  const elastique = avecActions && !visibleColumns.some((c) => c.masqueeParDefaut)
  const groupee = !lireTri().key && lireListGroup() !== 'stage' && TRIS_PAR_URGENCE.includes(tri)
  return (
    <div className="lp-skeleton-liste lp-squelette-liste lv-view" aria-hidden="true">
      <div className="lv-wrap">
        <table className={`data-table lv-table calm-list${avecActions ? ' lv-avec-actions' : ''}${elastique ? ' lv-nom-elastique' : ''}`}>
          <colgroup>
            <col style={{ width: 36 }} />
            {visibleColumns.map((c) => <col key={c.id} data-col={c.id} style={{ width: c.width }} />)}
          </colgroup>
          <thead>
            <tr>
              <th className="lv-check-col"><span className="lp-squelette-case" /></th>
              {visibleColumns.map((c) => (
                <th key={c.id} className={c.classeEntete}>
                  <span className="inline-flex items-center gap-1"><span className="lv-th-btn">{c.header}</span></span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groupee && (
              <tr className="lv-titre">
                <td colSpan={visibleColumns.length + 1}><span className="lp-squelette-barre" style={{ width: 120 }} /></td>
              </tr>
            )}
            {Array.from({ length: 8 }).map((unused, i) => (
              <tr key={i}>
                <td className="lv-check-col"><span className="lp-squelette-case" /></td>
                {visibleColumns.map((c) => <td key={c.id} className={c.classeEntete}><span className="lp-squelette-barre" /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// « liste » : au téléphone seulement, sans en-tête comme la vraie liste.
export function SqueletteVue({ view }) {
  if (view === 'liste') {
    return (
      <div className="lp-skeleton-liste" aria-hidden="true">
        {/* L5F-312 — `w-full` : sans largeur, chaque cellule ne garde que ses
            marges et les barres font 0 px (cadre blanc, sans un mot). */}
        <table className="lv-table w-full">
          <tbody>
            {Array.from({ length: 8 }).map((unused, i) => (
              <tr key={i}>{COLONNES_MONTREES.map((c) => (
                <td key={c.id} className={c.classeEntete}><Skeleton className="h-3.5 w-3/4" /></td>
              ))}</tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return (
    <div className="lp-skeleton-kanban" aria-hidden="true">
      {Array.from({ length: 4 }).map((unused, col) => (
        <div key={col} className="lp-skeleton-col">
          {Array.from({ length: 3 }).map((unused2, card) => (
            <SkeletonCard key={card} />
          ))}
        </div>
      ))}
      <Skeleton className="lp-skeleton-bande" />
      <Skeleton className="lp-skeleton-bande" />
    </div>
  )
}

// L5F-107 — la phrase d'un échec de lecture de la liste. Un corps en texte (page HTML, relais en panne, corps vide) ne
// s'affiche jamais : on écrit la phrase nous-mêmes, avec le code d'erreur quand on le connaît.
function phraseEchecListe(erreur, status) {
  const repli = status
    ? `Impossible de charger les leads (code ${status}). Réessayez dans un instant.`
    : 'Impossible de charger les leads.'
  if (typeof erreur === 'string' && (status || /^\s*</.test(erreur))) return repli
  return errorMessageFrom({ response: { data: erreur, status } }, repli)
}

export function EchecLectureLeads({ erreur, statut, onRetry }) {
  return (
    <StateBlock
      error={`Erreur : ${phraseEchecListe(erreur, statut)}`}
      onRetry={onRetry}
    />
  )
}

export default function BandeauxEtatLeads({
  waQueue, waSkipped, setWaQueue, setWaSkipped, bulkMsg, setBulkMsg, stageError, setStageError,
  bandeauLien, leads, leadsError, leadsErrorStatus, nonRelu, refetch,
}) {
  return (
    <>
      {/* WIR229/FG33 — file de liens WhatsApp pré-remplis (prepare_whatsapp) :
          chaque lien s'ouvre à la main, un par un — jamais un envoi auto. */}
      {waQueue && (
        <div className="lp-bulk-msg" role="status" data-testid="lp-wa-queue">
          {waQueue.length === 0 ? (
            <span>
              {waSkipped.length > 0
                ? 'Aucun message préparé :'
                : "Aucun lead sélectionné n'a de numéro WhatsApp/téléphone."}
            </span>
          ) : (
            <ul>
              {waQueue.map((q) => (
                <li key={q.lead_id}>
                  <a href={q.wa_url} target="_blank" rel="noopener noreferrer"
                    onClick={() => noterOuverture(q)}
                    onAuxClick={(e) => { if (e.button === 1) noterOuverture(q) }}>
                    <bdi>{q.nom}</bdi> (<bdi dir="ltr">{formatPhoneMA(q.phone)}</bdi>)
                  </a>
                </li>
              ))}
            </ul>
          )}
          {waSkipped.length > 0 && (
            <ul data-testid="lp-wa-skipped">
              {waSkipped.map((s) => <li key={s.id}>{s.nom} : {MOTIFS_FILE_WA[s.reason] ?? s.reason}</li>)}
            </ul>
          )}
          <IconButton
            variant="ghost"
            className="lp-stage-error-close"
            label="Fermer la file WhatsApp"
            onClick={() => { setWaQueue(null); setWaSkipped([]) }}
          >
            <X />
          </IconButton>
        </div>
      )}

      {bulkMsg && (
        <div className="lp-bulk-msg" role="status">
          <span>{bulkMsg}</span>
          <IconButton
            variant="ghost"
            className="lp-stage-error-close"
            label="Fermer le message"
            onClick={() => setBulkMsg(null)}
          >
            <X />
          </IconButton>
        </div>
      )}

      {stageError && (
        <div className="lp-stage-error" role="alert">
          <span>{stageError}</span>
          <IconButton
            variant="ghost"
            className="lp-stage-error-close"
            label="Fermer le message d'erreur"
            onClick={() => setStageError(null)}
          >
            <X />
          </IconButton>
        </div>
      )}

      {bandeauLien}

      {/* AERR100 — relecture échouée alors que des leads sont déjà là : la liste
          et la fiche restent, on le DIT et on offre de réessayer. */}
      {((leadsError && leads.length > 0) || nonRelu !== undefined) && (
        <div className="lp-stage-error" role="status" data-testid="leads-pas-a-jour">
          <span>Liste pas à jour — {leadsError
            ? phraseEchecListe(leadsError, leadsErrorStatus) : phraseEchecListe(null, nonRelu)}</span>
          <Button type="button" size="sm" variant="outline" onClick={refetch}>
            Réessayer
          </Button>
        </div>
      )}
    </>
  )
}
