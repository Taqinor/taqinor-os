// XS-B4 — la fiche de l'équipement lié, par-dessus le ticket, en un clic.
// Posée HORS du formulaire du ticket : un « Enregistrer » de la fiche
// équipement ne doit jamais remonter jusqu'à celui du ticket.
import { Suspense, lazy, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import savApi from '../../api/savApi'
import { Button } from '../../ui'
import { frError } from '../../pages/sav/ticketsLogique'

const EquipementDetail = lazy(() => import('../../pages/sav/EquipementsPage')
  .then((m) => ({ default: m.EquipementDetail })))

export function FicheEquipement({ id }) {
  const [equipement, setEquipement] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [lecture, setLecture] = useState(false)
  const ouvrir = async () => {
    setErreur(null)
    setLecture(true)
    try {
      setEquipement((await savApi.getEquipement(id)).data)
    } catch (err) {
      setErreur(frError(err, 'Fiche de l’équipement non chargée.'))
    } finally { setLecture(false) }
  }
  return (
    <>
      <Button type="button" variant="ghost" size="sm" loading={lecture} onClick={ouvrir}>
        <ExternalLink /> Fiche de l’équipement
      </Button>
      {erreur && <p className="form-error w-full" role="status">{erreur}</p>}
      {equipement && (
        <Suspense fallback={null}>
          <EquipementDetail equipement={equipement} onClose={() => setEquipement(null)}
                            onSaved={() => setEquipement(null)} />
        </Suspense>
      )}
    </>
  )
}
