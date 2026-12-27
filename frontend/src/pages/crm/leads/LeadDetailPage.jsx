import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import crmApi from '../../../api/crmApi'
import LeadWorkspace from '../../../features/crm/workspace/LeadWorkspace'
import { departLecture, marquerFicheLue } from '../../../features/crm/workspace/useLeadDraft'
import fieldLabels from '../../../features/crm/workspace/fieldLabels'
import jumpToField from '../../../features/crm/workspace/jumpToField'
import FavoriButton from '../../../features/uxviews/FavoriButton'
import SigneDialog from './SigneDialog'
import { Spinner, EmptyState, Button } from '../../../ui'
import { RefusDeDroit, estRefusDeDroit } from '../../../ui/Forbidden'

/* VX22 — Une vraie page lead : route `/crm/leads/:id`.
   ----------------------------------------------------------------------------
   Jusqu'ici la fiche lead ne vivait QUE comme overlay de `LeadsPage`
   (`?lead=<id>` dépendant du cache de la liste déjà chargée) : pas de
   deep-link fiable, F5 pouvait retomber sur une liste vide selon le filtre,
   et un ctrl-clic depuis Kanban/Liste ouvrait un nouvel onglet... sur la
   liste, pas la fiche.

   Cette page est ADRESSABLE : elle charge le lead via `crmApi.getLead(id)`
   (jamais depuis le cache Redux de la liste, qui peut être vide/filtré/absent
   au premier chargement), rend le même `LeadForm` qu'ailleurs, et `onClose`
   ramène vers `/crm/leads` (la liste). Le flux overlay rapide du Kanban reste
   inchangé (LeadsPage garde `?lead=`) — cette page est l'ADRESSE canonique,
   pas un remplacement du panneau rapide. */
export default function LeadDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [lead, setLead] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  // AERR112 — « introuvable » seulement sur un 404 ; toute autre panne = Lecture impossible + Réessayer.
  const [lectureEchec, setLectureEchec] = useState(false)
  // T4-X8-016 — un 403 est un DROIT manquant, jamais « vérifiez votre connexion ».
  const [refus, setRefus] = useState(false)
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- init loading au changement d'id (D-ENF22)
    setLoading(true)
    setNotFound(false)
    setLectureEchec(false)
    setRefus(false)
    setLead(null)
    const depart = departLecture(id)
    crmApi.getLead(id)
      // L5F-142 — la fiche lue ici est passée au moteur, qui ne la redemande pas à l'ouverture (sauf écriture depuis `depart`).
      .then((r) => { if (!cancelled) setLead(marquerFicheLue(r.data, depart)) })
      .catch((err) => {
        if (cancelled) return
        if (err?.response?.status === 404) setNotFound(true)
        else if (estRefusDeDroit(err)) setRefus(true)
        else setLectureEchec(true)
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [id, essai])

  // Lot 73 (P87-4) — `?champ=<champ du lead>` (refus d'un autre écran) : la fiche s'ouvre sur ce champ. La section est
  // attendue quelques trames : la fiche la monte après la page.
  const [params] = useSearchParams()
  const champ = params.get('champ')
  const ficheLue = lead?.id ?? null
  useEffect(() => {
    const cible = ficheLue != null ? fieldLabels[champ] : null
    if (!cible) return undefined
    let essais = 0
    let trame = null
    const aller = () => {
      essais += 1
      if (essais < 120 && !document.querySelector(`[data-nav-id="${cible.section}"]`)) {
        trame = requestAnimationFrame(aller)
      } else jumpToField({ section: cible.section, field: cible.inputId })
    }
    trame = requestAnimationFrame(aller)
    return () => cancelAnimationFrame(trame)
  }, [ficheLue, champ])

  const backToList = () => navigate('/crm/leads')
  // Recharge la fiche depuis le serveur pour refléter la modification (ex. devis
  // créé inline) — même logique que LeadsPage.onSaved, mais ciblée sur CE lead.
  const recharger = useCallback(
    () => crmApi.getLead(id).then((r) => setLead(r.data)).catch(() => {}), [id])

  // AERR120 — jumeau d'ACVI68 (patron `LeadsPage.rouvrirSigne`) : un refus
  // d'acceptation rouvre « Signé » pré-rempli, l'erreur sous son champ, sans
  // quitter la page.
  const [signeLead, setSigneLead] = useState(null)
  const [signeSaisie, setSigneSaisie] = useState(null)
  const rouvrirSigne = useCallback((fiche, echec) => {
    if (!echec) return
    setSigneSaisie({ ...echec.saisie, erreurs: echec.erreurs })
    setSigneLead(fiche)
  }, [])

  if (loading) {
    return (
      <p className="page-loading"><Spinner /> Chargement du lead…</p>
    )
  }

  if (refus) return <RefusDeDroit objet="ce lead" />

  if (lectureEchec) {
    return (
      <EmptyState
        title="Lecture impossible"
        description="Le lead n'a pas pu être lu. Vérifiez votre connexion puis réessayez."
        action={<Button size="sm" onClick={() => setEssai((n) => n + 1)}>Réessayer</Button>}
      />
    )
  }

  if (notFound || !lead) {
    return (
      <EmptyState
        title="Lead introuvable"
        description="Ce lead n'existe pas ou a été supprimé."
        action={<Button size="sm" onClick={backToList}>Retour à la liste</Button>}
      />
    )
  }

  return (
    // LW13 — la route détail rend le LeadWorkspace en PLEINE PAGE (parité de
    // fonctionnalités avec le flux liste : même cockpit, mêmes rails).
    <>
      <div
        style={{
          display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap',
          padding: '8px 16px', borderBottom: '1px solid #e2e8f0',
        }}
      >
        {/* NTUX12 — épingler la fiche dans les favoris */}
        <FavoriButton modele="crm.lead" objectId={id} />
      </div>
      <LeadWorkspace
        variant="page"
        lead={lead}
        onClose={backToList}
        onSaved={recharger}
        onSigneRefuse={rouvrirSigne}
      />
      {signeLead && (
        <SigneDialog
          lead={signeLead}
          saisieInitiale={signeSaisie}
          onClose={() => { setSigneLead(null); setSigneSaisie(null); recharger() }}
          onConfirmed={() => setSigneLead(null)}
          onAccepted={() => { setSigneSaisie(null); recharger() }}
          onFailed={(echec) => { recharger(); rouvrirSigne(signeLead, echec) }}
        />
      )}
    </>
  )
}
