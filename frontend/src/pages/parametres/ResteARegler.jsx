// « Il reste à régler » : les réglages vides qui servent aux documents, servis
// par `GET /parametres/reste-a-regler/` (aucune liste ici). Une ligne ouvre son
// onglet puis place le curseur dans le champ ; rien ne s'affiche quand tout est
// réglé. `profile` relance la lecture après un enregistrement.
import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, Button } from '../../ui'
import parametresApi from '../../api/parametresApi'
import EchecLecture from './EchecLecture'
import useEchecsLecture from './useEchecsLecture'

function viser(champ) {
  const cible = document.getElementById(champ)
  cible?.scrollIntoView?.({ block: 'center' })
  cible?.focus()
}

export default function ResteARegler({ profile, onOuvrir }) {
  const [manques, setManques] = useState([])
  const [echecs, suivre] = useEchecsLecture()
  const lire = useCallback(() => suivre(
    'manques',
    parametresApi.getResteARegler().then((r) => setManques(r.data.manques)),
  ), [suivre])

  useEffect(() => { lire() }, [lire, profile])

  const ouvrir = (manque) => {
    onOuvrir(manque.onglet)
    // Le champ n'existe qu'une fois l'onglet rendu.
    setTimeout(() => viser(manque.champ), 0)
  }

  if (echecs.manques) {
    return (
      <EchecLecture erreur={echecs.manques} onRetry={lire}
                    precision="Réglages à compléter non lus." />
    )
  }
  if (manques.length === 0) return null

  return (
    <Card data-testid="reste-a-regler">
      <CardContent className="flex flex-col gap-2 pt-4">
        <span className="text-sm font-semibold text-foreground">Il reste à régler</span>
        <ul className="flex flex-col gap-2">
          {manques.map((m) => (
            <li key={m.cle}>
              <Button type="button" variant="outline" onClick={() => ouvrir(m)}
                      className="h-auto min-h-11 w-full flex-col items-start gap-0.5 whitespace-normal py-2 text-left">
                <span className="text-[13px] font-medium">{m.libelle}</span>
                <span className="text-[12px] font-normal text-muted-foreground">{m.raison}</span>
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
