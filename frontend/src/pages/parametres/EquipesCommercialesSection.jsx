// ZSAL3 — Équipes commerciales dans Paramètres → Leads. TP-34 : la liste seule,
// on les modifie dans « Équipe ». Les réglages d'attribution des leads de chaque
// équipe restent ici (le responsable d'équipe les règle).
import { useEffect, useState } from 'react'
import ReglesAttributionEditor from './ReglesAttributionEditor'
import crmApi from '../../api/crmApi'
import { apiErrorMessage } from '../../lib/apiError'
import useDroitsReglages from './useDroitsReglages'
import EquipesLecture from './EquipesLecture'
import useEquipesLues, { personnes } from './useEquipesLues'
import { PhraseLectureSeule } from './SectionEnregistrement'
import { Badge } from '../../ui'

const lireCommerciales = (params) => crmApi.getEquipes(params)

export default function EquipesCommercialesSection({ assignables = [] }) {
  const { equipes, loading, echec, relire } = useEquipesLues(lireCommerciales)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  // TP-42 — les réglages d'attribution s'écrivent par l'administrateur, le
  // responsable de l'équipe (ou celui de son département, que le serveur nomme
  // dans `equipes_reglables`), avec l'écriture du CRM.
  const { auth, admin, reglages } = useDroitsReglages()
  const [reglables, setReglables] = useState([])
  const demanderReglables = !!auth && !admin
  useEffect(() => {
    if (!demanderReglables) return
    Promise.resolve()
      .then(() => crmApi.getDispatch())
      .then((r) => setReglables((r?.data?.equipes_reglables ?? []).map((e) => e.id)))
      .catch(() => setReglables([]))
  }, [demanderReglables])
  const peutRegler = (equipe) => !auth
    || (((auth.permissions || []).includes('crm_modifier') || !auth.role_nom)
      && (admin || (!!auth.user?.id && equipe.responsable === auth.user.id)
        || reglables.includes(equipe.id)))

  // Attribution des leads : confirmation du responsable + délai automatique.
  const saveReglage = async (equipe, patch) => {
    setBusyId(equipe.id)
    try {
      await crmApi.saveReglagesDispatch(equipe.id, patch)
      setError(null)
      await relire()
    } catch (e) {
      setError(apiErrorMessage(e, 'Le réglage d’attribution des leads a échoué.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <EquipesLecture
      titre="Équipes commerciales"
      description={`Les équipes définissent qui manage qui : le responsable d'une
          équipe devient le manager de ses membres et voit leurs leads ; un
          membre ne voit que les siens. Une personne = une seule équipe.
          L'équipe « Reçoit les nouveaux leads » se partage les nouveaux leads
          en rotation.`}
      vide="Aucune équipe configurée."
      chefLabel="Responsable d'équipe" testIdPrefix="equipe-commerciale"
      equipes={equipes} loading={loading} echec={echec} onRetry={relire}
      lire={(eq) => ({
        ...personnes(eq, eq.responsable, eq.responsable_nom, assignables),
        badges: eq.recoit_leads ? <Badge tone="info">Reçoit les nouveaux leads</Badge> : null,
      })}
      renderExtra={(eq) => (
        <ReglesAttributionEditor equipe={eq} assignables={assignables}
                                 busy={busyId === eq.id} onSaveReglages={saveReglage}
                                 lectureSeule={!peutRegler(eq)} />
      )}>
      {!admin && reglages && <PhraseLectureSeule />}
      {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
    </EquipesLecture>
  )
}
