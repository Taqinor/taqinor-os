/* DT-26 — un nom de fichier long garde son début ET sa fin : deux fichiers au
   même début restent distincts, l'extension reste lisible. Le nom entier est
   dans le texte (lecteur d'écran, recherche dans la page) et au survol. Son sens
   de lecture est le sien (`dir="auto"`), même dans une page en arabe. */
const FIN = 14

export default function NomDeFichier({ nom = '', className = '' }) {
  if (nom.length <= FIN * 2) return <span dir="auto" className={`min-w-0 truncate ${className}`}>{nom}</span>
  return (
    <span dir="auto" className={`flex min-w-0 ${className}`} title={nom}>
      <span className="truncate whitespace-pre">{nom.slice(0, -FIN)}</span>
      <span className="shrink-0 whitespace-pre">{nom.slice(-FIN)}</span>
    </span>
  )
}
