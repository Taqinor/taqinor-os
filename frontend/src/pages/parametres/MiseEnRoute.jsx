// Première mise en route d'une société (Directeur seul) : les huit étapes
// servies par `GET /parametres/mise-en-route/`, à la place de « Il reste à
// régler » tant que les étapes 1 à 6 ne sont ni remplies ni confirmées.
// `profile` relance la lecture après un enregistrement.
import { useCallback, useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { Button, Card, CardContent } from '../../ui'
import { toast } from '../../ui/confirm'
import parametresApi from '../../api/parametresApi'
import { frenchError } from '../../lib/frenchError'
import EchecLecture from './EchecLecture'
import ResteARegler from './ResteARegler'
import useEchecsLecture from './useEchecsLecture'

const FAITES = ['remplie', 'confirmee']

function Etape({ etape, occupe, onOuvrir, onConfirmer }) {
  return (
    <li className="flex flex-col items-start rounded-lg border border-border">
      <Button type="button" variant="ghost"
              onClick={() => onOuvrir(etape.onglet, etape.champ ? `#${etape.champ}` : undefined)}
              className="h-auto min-h-11 w-full flex-col items-start gap-0.5 whitespace-normal py-2 text-left">
        <span className="text-[13px] font-medium">{etape.numero}. {etape.titre}</span>
        <span className="text-[12px] font-normal text-foreground">{etape.detail}</span>
        {etape.imprime && <span className="text-[12px] font-normal text-muted-foreground">{etape.imprime}</span>}
      </Button>
      {etape.confirmer && (
        <Button type="button" variant="link" size="sm" disabled={occupe}
                aria-label={`${etape.confirmer} : ${etape.titre}`}
                className="h-auto min-h-11 px-4 py-1" onClick={() => onConfirmer(etape.cle)}>
          {etape.confirmer}
        </Button>
      )}
    </li>
  )
}

export default function MiseEnRoute({ profile, onOuvrir }) {
  const [liste, setListe] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [echecs, suivre] = useEchecsLecture()
  const lire = useCallback(() => suivre(
    'etapes',
    parametresApi.getMiseEnRoute().then((r) => {
      // Une réponse sans liste est un échec de lecture, jamais « tout est fait ».
      if (!Array.isArray(r?.data?.etapes)) throw new Error('réponse sans liste')
      setListe(r.data)
    }),
  ), [suivre])

  const contenu = JSON.stringify(profile ?? null)
  useEffect(() => { lire() }, [lire, contenu])

  const confirmer = async (cle) => {
    setOccupe(true)
    try {
      const r = await parametresApi.confirmerEtape(cle)
      setListe(r.data)
    } catch (e) {
      toast.error(frenchError(e, "L'étape n'a pas pu être confirmée."))
    } finally {
      setOccupe(false)
    }
  }

  if (echecs.etapes) {
    return <EchecLecture erreur={echecs.etapes} onRetry={lire} precision="Mise en route non lue." />
  }
  if (!liste) return null
  if (liste.terminee) return <ResteARegler profile={profile} onOuvrir={onOuvrir} />
  const faites = liste.etapes.filter((e) => FAITES.includes(e.statut))
  const restantes = liste.etapes.filter((e) => e.statut === 'a_faire')
  const aCompleter = liste.etapes.filter((e) => e.statut === 'a_completer')
  const plusTard = liste.etapes.filter((e) => e.statut === 'a_savoir')
  const ligne = (e) => (
    <Etape key={e.cle} etape={e} occupe={occupe} onOuvrir={onOuvrir} onConfirmer={confirmer} />
  )

  return (
    <Card data-testid="mise-en-route">
      <CardContent className="flex flex-col gap-2 pt-4 sm:pt-5">
        <h3 className="text-sm font-semibold text-foreground">Première mise en route</h3>
        <p role="status" className="text-xs text-muted-foreground">
          {restantes.length === 0 ? 'Il manque encore des mentions obligatoires.'
            : restantes.length === 1 ? 'Il reste 1 étape.' : `Il reste ${restantes.length} étapes.`}
        </p>
        {aCompleter.length > 0 && (
          <>
            <p className="text-xs font-semibold text-destructive">À compléter</p>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">{aCompleter.map(ligne)}</ul>
          </>
        )}
        {restantes.length > 0 && (
          <ol className="m-0 flex list-none flex-col gap-2 p-0">{restantes.map(ligne)}</ol>
        )}
        {plusTard.length > 0 && (
          <>
            <p className="pt-1 text-xs font-medium text-foreground">Cela peut attendre</p>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">{plusTard.map(ligne)}</ul>
          </>
        )}
        {faites.length > 0 && (
          <p className="flex items-start gap-1.5 pt-1 text-xs text-muted-foreground">
            <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>Fait : {faites.map((e) => e.titre).join(', ')}.</span>
          </p>
        )}
      </CardContent>
    </Card>
  )
}
