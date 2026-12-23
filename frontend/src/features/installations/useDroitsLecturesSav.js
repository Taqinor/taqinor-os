import { usePermissionAchats } from '../stock/useVoitPrixAchat'

// ACHT1447 — lectures SAV : le droit exigé par le serveur (equipement_voir,
// sav_voir) ; sans lui, pas de requête (plus de 403).
export default function useDroitsLecturesSav() {
  const voitEquipements = usePermissionAchats('equipement_voir')
  const voitSav = usePermissionAchats('sav_voir')
  return { voitEquipements, voitSav }
}
