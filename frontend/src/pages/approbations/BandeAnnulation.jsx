import { useEffect, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Button, Card } from '../../ui'
import { CIBLE_TELEPHONE, cleDe, titreDe } from './mots'

/* La ligne approuvée, tant que rien n'est parti : « Approuvé · Annuler ». Le
   décompte est muet pour le lecteur d'écran (il se répéterait chaque seconde). */

function Decompte({ fin }) {
  const restant = () => Math.max(0, Math.ceil((fin - Date.now()) / 1000))
  const [secondes, setSecondes] = useState(restant)
  useEffect(() => {
    const id = setInterval(() => setSecondes(Math.max(0, Math.ceil((fin - Date.now()) / 1000))), 500)
    return () => clearInterval(id)
  }, [fin])
  return <span aria-hidden="true" className="text-sm text-muted-foreground">encore {secondes} s</span>
}

export default function BandeAnnulation({ r, attente, onAnnuler }) {
  const enAttente = attente.phase === 'attente'
  return (
    <Card data-testid={`approbation-ligne-${cleDe(r)}`} className="bg-muted p-3 sm:p-4">
      <div role="status" className="flex flex-wrap items-center gap-2">
        <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
        <span className="font-semibold">Approuvé ·</span>
        {enAttente ? (
          <>
            <Button
              type="button" size="sm" variant="outline" className={CIBLE_TELEPHONE}
              autoFocus data-annuler onClick={() => onAnnuler(cleDe(r))}
            >
              Annuler
            </Button>
            <Decompte fin={attente.fin} />
          </>
        ) : <span className="text-sm text-muted-foreground">envoi en cours</span>}
        <span className="min-w-0 basis-full text-sm text-muted-foreground">{titreDe(r)}</span>
      </div>
    </Card>
  )
}
