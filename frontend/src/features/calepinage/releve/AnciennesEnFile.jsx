import { useCallback, useEffect, useState } from 'react'
import { adopterAnciennes, anciennesEnFile, supprimerAnciennes } from '../fileEnvoiPhotos'
import AvisLectureEnEchec from '../commun/AvisLectureEnEchec'

const AUCUNE = { releve: false, photos: 0 }

/** Le libellé de ce qui attend un choix : le relevé, puis les photos (accordées). */
function texteAnciennes({ releve, photos }) {
  const morceaux = []
  if (releve) morceaux.push('Relevé enregistré avant la mise à jour — à vérifier')
  if (photos) {
    morceaux.push(`${photos} photo${photos > 1 ? 's' : ''} gardée${photos > 1 ? 's' : ''} avant la mise à jour — à vérifier`)
  }
  return morceaux.join(' · ')
}

/* Revue ACAL1949 (points 3 et 4) — ce qui a été gardé sur cet appareil AVANT la règle « une entrée = son utilisateur »
   (relevé ou photos, aucun utilisateur noté) n'est ni envoyé seul ni jeté en silence : l'utilisateur connecté le voit
   ici et choisit. Rien n'est montré tant que la session n'est pas connue. `onApres()` : relancer le rejeu ordinaire. */
export default function AnciennesEnFile({ calepinageId, onApres }) {
  const [anciennes, setAnciennes] = useState(AUCUNE)
  const [enCours, setEnCours] = useState(false)
  const [echec, setEchec] = useState(false) // Lot 69 — la file non relue se dit, le lu reste
  const relire = useCallback(
    () => Promise.resolve(anciennesEnFile(calepinageId))
      .then((a) => { setAnciennes(a ?? AUCUNE); setEchec(false) })
      .catch(() => setEchec(true)),
    [calepinageId],
  )
  useEffect(() => { if (calepinageId) relire() }, [calepinageId, relire])

  const presentes = anciennes.releve || anciennes.photos > 0
  const avis = echec && (
    <AvisLectureEnEchec perimee={presentes} testId="releve-anciennes-illisibles"
      message="Les envois gardés avant la mise à jour n’ont pas pu être relus sur cet appareil." onReessayer={relire} />
  )
  if (!presentes) return avis || null
  const agir = async (geste) => {
    setEnCours(true)
    try {
      await geste(calepinageId)
      await relire()
      onApres?.()
    } finally {
      setEnCours(false)
    }
  }
  return (
    <>
    {avis}
    <section className="cal-tel-note" role="status" data-testid="releve-anciennes">
      <span>{texteAnciennes(anciennes)}</span>
      <button type="button" className="cal-tel-pied-secondaire" disabled={enCours}
        onClick={() => agir(adopterAnciennes)} data-testid="releve-anciennes-envoyer">Envoyer sous mon compte</button>
      <button type="button" className="cal-tel-pied-secondaire" disabled={enCours}
        onClick={() => agir(supprimerAnciennes)} data-testid="releve-anciennes-supprimer">Supprimer</button>
    </section>
    </>
  )
}
