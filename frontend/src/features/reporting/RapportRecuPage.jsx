// Décision de Reda du 02/01/2027, « Require login » — l'écran qu'ouvre le lien
// d'un rapport envoyé par WhatsApp. La connexion est exigée par le routeur, le
// droit de lire CE rapport par le serveur.
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import reportingApi from '../../api/reportingApi'
import { Button, Card, Skeleton } from '../../ui'
import { PageHeader } from '../../ui/PageHeader'
import { downloadBlobInGesture, filenameFromResponse } from '../../utils/downloadBlob'

const INDISPONIBLE = "Ce rapport n'est pas disponible pour votre compte."
const SANS_DROIT = "Votre rôle n'a pas le droit d'exporter un rapport. Demandez-le au directeur."
const PANNE = "Le rapport n'a pas pu être chargé. Réessayez."

// Le fichier est demandé en blob : un refus arrive donc lui aussi en blob.
async function motif(erreur) {
  const reponse = erreur?.response
  if (reponse?.status === 403) return SANS_DROIT
  if (reponse?.status !== 404) return PANNE
  try {
    return JSON.parse(await reponse.data.text()).detail || INDISPONIBLE
  } catch {
    return INDISPONIBLE
  }
}

function Fichier({ id }) {
  const [etat, setEtat] = useState({})
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let actif = true
    reportingApi.rapportRecu(id)
      .then((r) => ({ blob: r.data, nom: filenameFromResponse(r, 'rapport.xlsx') }))
      .catch(async (e) => ({ refus: await motif(e) }))
      .then((suite) => { if (actif) setEtat(suite) })
    return () => { actif = false }
  }, [id, essai])

  if (etat.refus) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-sm text-foreground">{etat.refus}</p>
        {etat.refus === PANNE && (
          <Button type="button" variant="outline" onClick={() => { setEtat({}); setEssai((n) => n + 1) }}>
            Réessayer
          </Button>
        )}
      </div>
    )
  }
  if (!etat.blob) return <Skeleton className="h-10 w-full" aria-label="Chargement du rapport" />
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="break-all text-sm text-foreground">{etat.nom}</p>
      <Button type="button" onClick={() => downloadBlobInGesture().deliver(etat.blob, etat.nom)}>
        Ouvrir le rapport
      </Button>
      <p className="text-xs text-muted-foreground">Il montre ce que votre rôle peut voir.</p>
    </div>
  )
}

export default function RapportRecuPage() {
  const { id } = useParams()
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Rapport reçu" />
      <Card className="p-4"><Fichier key={id} id={id} /></Card>
    </div>
  )
}
