/* FB-02, A2-15 — le bouton doré d'un accueil vise le geste que la carte montre en cours (jamais un
   geste coché) ; sans geste à faire ici, le retour du métier. La carte dit « sur un vrai client » :
   pas de bouton vers lui, sauf un geste détourné, qui mène à son écran de repli (Z18). */
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { chemin, estTechnicien, reste, retourDuMetier, signalerClic, surUnVraiClient } from './commun'
import { useViser } from './viser'

export default function DoreDuJour({ donnees, className }) {
  const { viser } = useViser()
  const tous = donnees.paliers.flatMap((p) => p.gestes)
  const journee = estTechnicien(donnees) ? tous.find((g) => g.cle === 'ouvrir_ma_journee') : null
  const enCours = tous.find((g) => g.cle === donnees.geste_suivant && reste(g)) ?? tous.find(reste)
  const autre = !journee && enCours && enCours.cle !== 'ouvrir_file_du_jour'
    && (enCours.detourne || !surUnVraiClient(enCours)) ? enCours : null
  const cible = journee ?? autre
  const retour = retourDuMetier(donnees)
  const file = retour.vers === '/crm/relances'
  // Z18 A3-01 — à l'arrivée, le geste en cours est amené sous les yeux.
  const toucher = (clic) => { if (autre) viser(autre, clic); signalerClic(cible) }
  return (
    <Link to={cible ? chemin(cible) : retour.vers} onClick={cible ? toucher : undefined} className={className}>
      {journee ? 'Ouvrir ma journée' : autre ? 'Le faire maintenant' : file ? 'Ouvrir ma file du jour' : retour.libelle}<ArrowRight size={18} aria-hidden="true" />
    </Link>
  )
}
