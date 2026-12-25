import { useState } from 'react'

/* P410-01 — un son que le serveur refuse (ou perdu) laissait un lecteur muet
   à 0:00. Le chargement échoué se dit en clair, à la place du lecteur. */
export default function InterventionLecteurSon({ src, classeRepli, ...reste }) {
  const [echec, setEchec] = useState(null)
  if (echec === src) return <span className={classeRepli}>Enregistrement impossible à lire ici.</span>
  return <audio controls preload="metadata" src={src} onError={() => setEchec(src)} {...reste} />
}
