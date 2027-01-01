// D8 — écrire un contrat ou un retour fabricant : fermé au technicien. Même
// règle que le serveur (`apps/sav/droits_sav.py`) : droit d'écriture du SAV ET
// (prix de vente visibles OU gestion des équipements). Compte hérité sans rôle
// fin : palier responsable/admin.
import useDroitMetier from './useDroitMetier'

export default function useDroitBureau() {
  const sav = useDroitMetier('sav_gerer')
  const equipements = useDroitMetier('equipement_gerer')
  const prix = useDroitMetier('prix_vente_voir')
  return sav && (equipements || prix)
}
