/* Les bandeaux d'état de la page des leads, et le squelette de la zone de vue. */
import { X } from 'lucide-react'
import { Button, IconButton, SkeletonCard, SkeletonTableRow } from '../../../ui'
import StateBlock from '../../../components/StateBlock'
import { errorMessageFrom } from '../../../lib/toast'
import crmApi from '../../../api/crmApi'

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

// LB27 — squelette EN FORME de la vue active (blueprint I9) : 6 colonnes ×
// 3 SkeletonCard en kanban/prévision (la forme du board), SkeletonTableRow en
// liste ; calendrier/graphique/carte retombent sur le même bloc kanban (des
// vues moins fréquentes au premier chargement, une forme neutre suffit).
export function SqueletteVue({ view }) {
  if (view === 'liste') {
    return (
      <div className="lp-skeleton-liste" aria-hidden="true">
        {/* L5F-312 — `w-full` : sans largeur, chaque cellule ne garde que ses
            marges et les barres font 0 px (cadre blanc, sans un mot). */}
        <table className="lv-table w-full">
          <tbody>
            {Array.from({ length: 8 }).map((unused, i) => (
              <SkeletonTableRow key={i} columns={7} />
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return (
    <div className="lp-skeleton-kanban" aria-hidden="true">
      {Array.from({ length: 6 }).map((unused, col) => (
        <div key={col} className="lp-skeleton-col">
          {Array.from({ length: 3 }).map((unused2, card) => (
            <SkeletonCard key={card} />
          ))}
        </div>
      ))}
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
                    {q.nom} ({q.phone})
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
