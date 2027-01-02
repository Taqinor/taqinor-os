// WIR112 — Équipes terrain canoniques (DC40, `installations.Equipe`), dans
// Paramètres → Avancé. TP-34 : la liste seule, on les modifie dans « Équipe ».
import installationsApi from '../../api/installationsApi'
import EquipesLecture from './EquipesLecture'
import useEquipesLues, { personnes } from './useEquipesLues'

const lireTerrain = (params) => installationsApi.getEquipesTerrain(params)

export default function EquipeTerrainSection({ assignables = [] }) {
  const { equipes, loading, echec, relire } = useEquipesLues(lireTerrain)
  return (
    <EquipesLecture
      titre="Équipes terrain"
      description={`Les équipes de techniciens assignables à une intervention.
        Distinctes des équipes commerciales (Leads) et des équipes de projet.`}
      vide="Aucune équipe terrain configurée."
      chefLabel="Chef d'équipe" testIdPrefix="equipe-terrain"
      equipes={equipes} loading={loading} echec={echec} onRetry={relire}
      lire={(eq) => personnes(eq, eq.chef, eq.chef_nom, assignables)} />
  )
}
