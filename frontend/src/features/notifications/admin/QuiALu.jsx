import { useState } from 'react'
import notificationsApi from '../../../api/notificationsApi'
import { Button, Spinner } from '../../../ui'
import { formatDate } from '../../../lib/format'
import { toastErreurNonAffichee } from '../../../lib/toast'

const Groupe = ({ titre, lignes, texte }) => (
  <div>
    <h4 className="font-medium">{`${titre} (${lignes.length})`}</h4>
    {lignes.length === 0 ? <p className="text-muted-foreground">Personne.</p> : (
      <ul>{lignes.map((l) => <li key={l.user_id}>{texte(l)}</li>)}</ul>
    )}
  </div>
)

/* Lecture obligatoire publiée : qui a lu et qui manque, sur demande. */
export default function QuiALu({ annonce }) {
  const [ouvert, setOuvert] = useState(false)
  const [rapport, setRapport] = useState(null)
  const basculer = async () => {
    if (ouvert) { setOuvert(false); return }
    setRapport(null)
    setOuvert(true)
    try { setRapport((await notificationsApi.conformiteAnnonce(annonce.id)).data) }
    catch (e) {
      setOuvert(false)
      toastErreurNonAffichee(e, 'Chargement des lectures impossible.')
    }
  }
  return (
    <div className="w-full">
      <Button type="button" variant="outline" size="sm" aria-expanded={ouvert} onClick={basculer}
              aria-label={`Qui a lu : ${annonce.titre}`}>
        Qui a lu
      </Button>
      {ouvert && (rapport ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <Groupe titre="Ont lu" lignes={rapport.lus}
                  texte={(l) => `${l.nom}, le ${formatDate(l.date_lecture)}`} />
          <Groupe titre="N’ont pas lu" lignes={rapport.manquants} texte={(l) => l.nom} />
        </div>
      ) : <Spinner />)}
    </div>
  )
}
