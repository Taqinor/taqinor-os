import { useEffect, useMemo, useState } from 'react'
import { Button, Dialog, DialogContent, DialogTitle } from '../../../ui'
import { useConfirmDialog, toast } from '../../../ui/confirm'
import { useDuplicateCheck } from '../../../hooks/useDuplicateCheck'
import crmApi from '../../../api/crmApi'
import { numeroCherchable } from './numeroCherchable'
import { getField, versionDe } from './draftCore'
import { SEGMENTS_PRO } from './reglesSections'
import CinClientLie from './CinClientLie'

// AGR417 — libellés des segments (`crm.Lead.TypeInstallation`) dans les
// bandeaux « incohérence » et « segment probable ».
const SEGMENT_LABELS = {
  residentiel: 'Résidentiel', commercial: 'Commercial',
  industriel: 'Industriel', agricole: 'Agricole',
}

// QJR590 — libellés des champs d'identité de `client_ecart`.
const ECART_LABELS = {
  nom: 'nom', prenom: 'prénom', email: 'e-mail', telephone: 'téléphone', adresse: 'adresse',
  // Client société (identité d'entreprise, et fiche à passer en entreprise).
  type_client: 'passage en entreprise', contact_nom: 'contact', contact_fonction: 'fonction',
  ice: 'ICE', rc: 'RC', if_fiscal: 'IF', adresse_siege: 'adresse du siège',
  tva_recuperable: 'TVA récupérable',
}

// L5F-202 — les bannières du haut du rail : doublons (et leur fusion), client
// correspondant, client lié, segment. Écritures : mêmes appels qu'avant.
export default function BandeauxIdentite({
  state, leadId, exemple, peutModifier, onAction, onFusion, doublonsEnDirect,
}) {
  const server = state.server || {}

  // ── Bannières intelligentes (LW18) : doublons · client_match · carte collée ──
  const { confirm } = useConfirmDialog()
  const [dups, setDups] = useState([])
  const [clientMatch, setClientMatch] = useState([])
  const [dupOpen, setDupOpen] = useState(false)
  useEffect(() => {
    if (!leadId) return undefined
    // LW43 — garde d'identité (patron `cancelled` LeadDetailPage.jsx) : une
    // réponse lente pour le lead A arrivant après la navigation vers B ne
    // peint plus les bannières doublons/client_match du lead B.
    let cancelled = false
    // GET paresseux, silencieux sur 404/vide (jamais de bruit).
    crmApi.getLeadDuplicates(leadId)
      .then((r) => { if (!cancelled) setDups(Array.isArray(r.data) ? r.data : []) })
      .catch(() => { if (!cancelled) setDups([]) })
    crmApi.getLeadClientMatch(leadId)
      .then((r) => { if (!cancelled) setClientMatch(Array.isArray(r.data) ? r.data : []) })
      .catch(() => { if (!cancelled) setClientMatch([]) })
    return () => { cancelled = true }
  }, [leadId])
  // VX239 — doublons EN DIRECT (téléphone/email tapés), fusionnés aux probables.
  // L5F-212 — la fiche les cherche une fois et les passe ; monté seul, le
  // bandeau les cherche lui-même (saisie vide = aucun appel).
  const recus = doublonsEnDirect !== undefined
  const propres = useDuplicateCheck(
    recus ? '' : numeroCherchable(getField(state, 'telephone')), recus ? '' : getField(state, 'email'),
    { exclude: leadId ?? undefined },
  )
  const liveDups = doublonsEnDirect ?? propres
  const allDups = useMemo(() => {
    const map = new Map()
    for (const d of [...dups, ...liveDups]) {
      if (d && d.id != null && d.id !== leadId) map.set(d.id, d)
    }
    return [...map.values()]
  }, [dups, liveDups, leadId])
  // « Identité forte » (backend `match_fort`) : même e-mail ET même téléphone.
  // Le webhook du site ne fusionne plus rien — ce bandeau est ce qui dit au
  // commercial que c'est très probablement le même client. Absent (anciennes
  // réponses) ⇒ falsy ⇒ libellé strictement inchangé.
  const hasMatchFort = useMemo(
    () => allDups.some((d) => d && d.match_fort), [allDups])
  const doMerge = async (otherId) => {
    const ok = await confirm({
      title: 'Fusionner ce doublon dans la fiche courante ?',
      description: 'Le doublon sera archivé (jamais supprimé) et ses devis/activités rattachés à cette fiche.',
      confirmLabel: 'Fusionner',
      cancelLabel: 'Annuler',
      destructive: false,
    })
    if (!ok) return
    try {
      await crmApi.mergeLeads(leadId, [otherId])
      onFusion?.()
      setDups((d) => d.filter((x) => x.id !== otherId))
      onAction('refresh')
      setDupOpen(false)
    } catch (err) {
      toast.error(err?.response?.data?.detail ?? 'La fusion a échoué — réessayez.')
      onFusion?.()  // sans réponse, elle a pu avoir lieu : le parent relit sa liste
    }
  }

  // ── AGR417 (D-AGR-9) — segment : incohérence lead ↔ devis et suggestion ────
  // Deux blocs SERVIS par le détail du lead (contrat lead_pompage.json) :
  // `incoherence_segment` (AGR405) et `segment_suggere` (AGR406). Jamais rien
  // d'automatique : le bouton demande une confirmation, puis fait UN PATCH de
  // `type_installation` — le journal ancien→nouveau existant trace le geste.
  // `null` côté serveur ⇒ aucun bandeau.
  const incoherence = (server.incoherence_segment
    && typeof server.incoherence_segment === 'object')
    ? server.incoherence_segment : null
  const suggestion = (server.segment_suggere
    && typeof server.segment_suggere === 'object')
    ? server.segment_suggere : null
  // CIQ419 — un devis commercial/industriel sur un lead d'un autre type :
  // DEUX boutons (Commercial, Industriel), celui du mode du devis en premier.
  // Les autres segments gardent le bouton unique d'AGR417.
  const choixIncoherence = !incoherence?.mode_devis ? []
    : SEGMENTS_PRO.includes(incoherence.mode_devis)
      ? [incoherence.mode_devis, ...SEGMENTS_PRO.filter((s) => s !== incoherence.mode_devis)]
      : [incoherence.mode_devis]
  const [segmentBusy, setSegmentBusy] = useState(false)
  const changerSegment = async (valeur) => {
    if (!leadId || !valeur || segmentBusy) return
    const libelle = SEGMENT_LABELS[valeur] || valeur
    const ok = await confirm({
      title: `Passer ce lead en « ${libelle} » ?`,
      description: 'Le type du lead change à la main ; le changement est '
        + 'tracé dans l’historique.',
      confirmLabel: `Passer en ${libelle}`,
      cancelLabel: 'Annuler',
      destructive: false,
    })
    if (!ok) return
    setSegmentBusy(true)
    try {
      // E-7 — la version lue part avec l'écriture : une fiche changée entre-temps répond 409, dit ci-dessous.
      const version = versionDe(server)
      await crmApi.updateLead(leadId, {
        type_installation: valeur, ...(version == null ? {} : { lock_version: version }),
      })
    } catch (err) {
      const corps = err?.response?.data
      const motif = corps?.type_installation ?? corps?.detail
      toast.error(`Type du lead : ${Array.isArray(motif) ? motif.join(' ')
        : (motif || 'le changement n’a pas été enregistré.')}`)
    } finally {
      setSegmentBusy(false)
      onAction?.('refresh')  // acceptée, refusée ou sans réponse : relue
    }
  }

  const alreadyClient = !!server.client
  const autresClients = clientMatch.filter((c) => c && c.id !== server.client)
  // QJR590 — écart d'identité lead ↔ fiche client (servi par le GET lead).
  const clientEcart = Array.isArray(server.client_ecart) ? server.client_ecart : []
  const [syncBusy, setSyncBusy] = useState(false)
  const synchroniserClient = () => {
    if (!leadId) return
    setSyncBusy(true)
    crmApi.synchroniserClient(leadId)
      .then(() => {
        toast.success('Fiche client mise à jour.')
        onAction?.('refresh')
      })
      .catch((err) => toast.error(err?.response?.data?.detail || 'Mise à jour de la fiche client impossible.'))
      .finally(() => setSyncBusy(false))
  }

  return (
    <>
      {/* Bannières intelligentes (LW18) — en tête, tones sémantiques (jamais
          de hex : dark-mode par tokens). */}
      {!exemple && allDups.length > 0 && (
        <div className="lw-banner-card lw-banner-card--warning" role="status">
          <span>
            {allDups.length} doublon{allDups.length > 1 ? 's' : ''} probable{allDups.length > 1 ? 's' : ''}
            {hasMatchFort ? ' — très probablement le même client' : ''}
          </span>
          <Button type="button" size="sm" variant="outline" disabled={!peutModifier} onClick={() => setDupOpen(true)}>
            Examiner
          </Button>
        </div>
      )}
      {/* T4-X9-017 — le client DÉJÀ lié n'est pas une correspondance trouvée : son seul
          encart est « Client lié » plus bas. */}
      {!exemple && autresClients.length > 0 && (
        <div className="lw-banner-card lw-banner-card--info" role="status">
          <span>Ce contact correspond au client {autresClients[0].nom}</span>
          <a
            className="lw-banner-link"
            /* APX1 — `/crm/clients/:id` n'a JAMAIS existé côté routeur (404
               vérifié) : la fiche client s'ouvre par le lien profond `?id=`
               que ClientList lit déjà (VX220, `ClientList.jsx:71-75`). */
            href={`/crm?id=${autresClients[0].id}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ouvrir la fiche
          </a>
        </div>
      )}
      {/* QJR590 (contrat lead_client_ecart.json) — le client lié, et l'écart
          entre la fiche client IMPRIMÉE sur les devis et le lead. */}
      {alreadyClient && (
        <div
          className={`lw-banner-card ${clientEcart.length ? 'lw-banner-card--warning' : 'lw-banner-card--info'}`}
          role="status"
          data-testid="lw-client-lie"
        >
          <span>
            Client lié : {server.client_nom || `#${server.client}`}
            {clientEcart.length > 0 && (
              <> — La fiche client diffère du lead ({clientEcart.map((c) => ECART_LABELS[c] || c).join(', ')})</>
            )}
          </span>
          {clientEcart.length > 0 && (
            <Button
              type="button" size="sm" variant="outline"
              disabled={syncBusy || !peutModifier}
              onClick={synchroniserClient}
            >
              Mettre à jour la fiche client
            </Button>
          )}
          <CinClientLie clientId={server.client} peutModifier={peutModifier} />

        </div>
      )}
      {/* AGR417 — incohérence de segment (AGR405) : le message est celui du
          serveur ; le bouton propose le changement, jamais automatique. */}
      {incoherence && (
        <div
          className="lw-banner-card lw-banner-card--warning" role="status"
          data-testid="lw-incoherence-segment"
        >
          <span>{incoherence.message}</span>
          {choixIncoherence.map((valeur) => (
            <Button
              key={valeur}
              type="button" size="sm" variant="outline"
              disabled={segmentBusy || !peutModifier}
              onClick={() => changerSegment(valeur)}
            >
              Passer en {SEGMENT_LABELS[valeur] || valeur}
            </Button>
          ))}
        </div>
      )}
      {/* AGR417 — segment suggéré (AGR406) : jamais écrit par le serveur. */}
      {suggestion && suggestion.valeur && (
        <div
          className="lw-banner-card lw-banner-card--info" role="status"
          data-testid="lw-segment-suggere"
        >
          <span>
            Segment probable : {(SEGMENT_LABELS[suggestion.valeur] || suggestion.valeur).toLowerCase()}
            {suggestion.raison ? ` (${suggestion.raison})` : ''} — à confirmer
          </span>
          {!choixIncoherence.includes(suggestion.valeur) && (
            <Button
              type="button" size="sm" variant="outline"
              disabled={segmentBusy || !peutModifier}
              onClick={() => changerSegment(suggestion.valeur)}
            >
              Passer en {SEGMENT_LABELS[suggestion.valeur] || suggestion.valeur}
            </Button>
          )}
        </div>
      )}
      {/* CRX36 — la bannière « Carte de visite détectée » (VX237) a été
          RETIRÉE : `state.cardPaste` n'a jamais été exposé par le moteur, et
          l'action 'apply-card' n'a jamais eu de câblage côté shell. Le bloc
          était donc inatteignable — une promesse d'UI morte. La rétablir
          suppose d'exposer l'état ET de câbler l'action, pas seulement de
          remettre le JSX. */}

    {/* Dialog de fusion des doublons (LW18) — portalisé hors du rail. */}
    {dupOpen && (
      <Dialog open onOpenChange={(o) => { if (!o) setDupOpen(false) }}>
        <DialogContent className="lw-dup-dialog">
          <DialogTitle>Doublons probables</DialogTitle>
          <table className="lw-dup-table">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Téléphone</th>
                <th>Ville</th>
                <th aria-label="Action" />
              </tr>
            </thead>
            <tbody>
              {allDups.map((d) => (
                <tr key={d.id}>
                  <td>{`${d.nom ?? ''} ${d.prenom ?? ''}`.trim() || '—'}</td>
                  <td>{d.telephone || '—'}</td>
                  <td>{d.ville || '—'}</td>
                  <td>
                    <Button type="button" size="sm" onClick={() => doMerge(d.id)}>
                      Fusionner ici
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DialogContent>
      </Dialog>
    )}
    </>
  )
}
