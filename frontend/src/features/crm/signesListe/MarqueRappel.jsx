// « ☎ Rappel demandé » : le client a demandé à être rappelé par téléphone. La
// ligne du tableau, celle du téléphone et la carte portent le même signe, qu'une
// action soit prévue ou non.
// Nouveau fichier car : trois écrans le montrent, il n'a sa place dans aucun.
export default function MarqueRappel({ lead, perdu }) {
  if (perdu || lead.contact_preference !== 'phone_ok') return null
  return (
    <span className="sg-rappel" title="Le client a demandé à être rappelé par téléphone">
      ☎ Rappel demandé
    </span>
  )
}
