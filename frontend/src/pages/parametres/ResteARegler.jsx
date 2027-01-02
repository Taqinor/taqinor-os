// « Il reste à régler » : les réglages vides qui servent aux documents, servis
// par `GET /parametres/reste-a-regler/` (aucune liste ici). Une ligne ouvre son
// onglet puis place le curseur dans le champ ; rien ne s'affiche quand tout est
// réglé. `profile` relance la lecture après un enregistrement.
import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, Button } from '../../ui'
import parametresApi from '../../api/parametresApi'
import EchecLecture from './EchecLecture'
import useEchecsLecture from './useEchecsLecture'

// Au-delà, la liste cacherait le premier champ de la page.
const A_VOIR = 3

export default function ResteARegler({ profile, onOuvrir }) {
  const [manques, setManques] = useState([])
  const [tout, setTout] = useState(false)
  const [echecs, suivre] = useEchecsLecture()
  const lire = useCallback(() => suivre(
    'manques',
    parametresApi.getResteARegler().then((r) => {
      // Une réponse sans liste est un échec de lecture, jamais « tout est réglé ».
      if (!Array.isArray(r?.data?.manques)) throw new Error('réponse sans liste')
      setManques(r.data.manques)
    }),
  ), [suivre])

  // Relu quand le profil change vraiment, pas quand le même profil est relu.
  const contenu = JSON.stringify(profile ?? null)
  useEffect(() => { lire() }, [lire, contenu])

  if (echecs.manques) {
    return (
      <EchecLecture erreur={echecs.manques} onRetry={lire}
                    precision="Réglages à compléter non lus." />
    )
  }
  if (manques.length === 0) return null
  const visibles = tout ? manques : manques.slice(0, A_VOIR)
  const caches = manques.length - visibles.length

  return (
    <Card data-testid="reste-a-regler">
      <CardContent className="flex flex-col gap-2 pt-4 sm:pt-5">
        <span className="text-sm font-semibold text-foreground">Il reste à régler</span>
        <ul className="flex flex-col gap-2">
          {visibles.map((m) => (
            <li key={m.cle}>
              <Button type="button" variant="outline" onClick={() => onOuvrir(m.onglet, `#${m.champ}`)}
                      className="h-auto min-h-11 w-full flex-col items-start gap-0.5 whitespace-normal py-2 text-left">
                <span className="text-[13px] font-medium">{m.libelle}</span>
                <span className="text-[12px] font-normal text-muted-foreground">{m.raison}</span>
              </Button>
            </li>
          ))}
        </ul>
        {caches > 0 && (
          <Button type="button" variant="link" size="sm" className="h-auto min-h-11 self-start p-0 md:min-h-0"
                  onClick={() => setTout(true)}>
            {caches === 1 ? "Voir l'autre réglage" : `Voir les ${caches} autres réglages`}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
