import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import crmApi from '../../../api/crmApi'
import ventesApi from '../../../api/ventesApi'
import { Button, toast } from '../../../ui'
import { ResponsiveDialog } from '../../../ui/ResponsiveDialog'
import { cn } from '../../../lib/cn'
import { formatMAD } from '../../../lib/format'
import { errorMessageFrom } from '../../../lib/toast'
import { lireToutesLesPages } from '../../../utils/fetchAllPages'
import { ERREUR_DITE_ICI } from './useRelances'
import { corpsRefus } from '../../../pages/ventes/devisList/devisListHelpers'

const JE_NE_SAIS_PAS = 'inconnu'
const PREMIERS = 5

/** Les motifs de la société, les plus utilisés d'abord ; « numéro invalide », « spam »… en dernier. */
const ranger = (motifs) => motifs.filter((m) => !m.archived).sort((a, b) =>
  Number(!!a.est_junk) - Number(!!b.est_junk) || (b.en_usage ?? 0) - (a.en_usage ?? 0))

function Choix({ actif, children, ...props }) {
  return (
    <button
      type="button" role="radio" aria-checked={actif}
      className={cn(
        'focus-ring inline-flex h-12 items-center gap-2 rounded-full border px-4 text-sm font-medium md:h-10',
        actif ? 'border-info bg-info/12 text-info' : 'border-input bg-card text-foreground hover:bg-accent',
      )}
      {...props}
    >
      {actif && <Check className="size-4" aria-hidden="true" />}
      {children}
    </button>
  )
}

/* Ventes L5 (V-F-10, D-VENTES-5) — « Il a dit non » : le refus se note en deux clics,
   avec ou sans motif. Le geste est celui de la liste (`devis/<id>/refuser/`), les motifs
   sont ceux de la société ; « Je ne sais pas » part sans motif. */
function Corps({ devis, onFerme, onRefuse }) {
  const [motifs, setMotifs] = useState([])
  const [panne, setPanne] = useState(false)
  const [motifId, setMotifId] = useState(null)
  const [tous, setTous] = useState(false)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    let vivant = true
    lireToutesLesPages((params) => crmApi.getMotifsPerte(params))
      .then((rows) => { if (vivant) setMotifs(ranger(rows)) })
      .catch(() => { if (vivant) setPanne(true) })
    return () => { vivant = false }
  }, [])

  const noter = async () => {
    setEnvoi(true)
    try {
      // parametres-requete: (aucun — le 3e argument est la config axios : toast coupé, jamais un paramètre de requête)
      await ventesApi.refuserDevis(devis.id, corpsRefus({ motifsPerte: motifs, motifId }), ERREUR_DITE_ICI)
      toast.success(`Refus noté : ${devis.client_nom || devis.reference}.`)
      onFerme()
      onRefuse()
    } catch (err) {
      toast.error(errorMessageFrom(err, "Le refus n'a pas été noté. Réessayez."))
      setEnvoi(false)
    }
  }
  const basculer = (id) => setMotifId((actuel) => (actuel === id ? null : id))

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p id="refus-pourquoi" className="mb-3 text-sm">
          <span className="font-medium">Pourquoi ?</span>{' '}
          <span className="text-muted-foreground">Facultatif.</span>
        </p>
        <div role="radiogroup" aria-labelledby="refus-pourquoi" className="flex flex-wrap gap-2">
          {(tous ? motifs : motifs.slice(0, PREMIERS)).map((m) => (
            <Choix key={m.id} actif={motifId === m.id} onClick={() => basculer(m.id)}>{m.nom}</Choix>
          ))}
          <Choix actif={motifId === JE_NE_SAIS_PAS} onClick={() => basculer(JE_NE_SAIS_PAS)}>
            Je ne sais pas
          </Choix>
        </div>
        {!tous && motifs.length > PREMIERS && (
          <Button className="mt-2 h-12 md:h-10" variant="link" onClick={() => setTous(true)}>Tous les motifs</Button>
        )}
        {panne && (
          <p className="mt-2 text-sm text-muted-foreground">
            Les motifs n&apos;ont pas pu être lus. Le refus peut se noter sans motif.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2 md:flex-row-reverse">
        <Button className="h-12 md:h-10" loading={envoi} onClick={noter}>Noter le refus</Button>
        <Button className="h-12 md:h-10" variant="ghost" onClick={onFerme}>Annuler</Button>
      </div>
    </div>
  )
}

export default function RefusRapideDialog({ devis, onFerme, onRefuse }) {
  return (
    <ResponsiveDialog
      open={!!devis} onOpenChange={(ouvert) => { if (!ouvert) onFerme() }}
      title="Le client a dit non"
      description={devis
        ? `${devis.client_nom || devis.reference}, ${formatMAD(devis.total_ttc, { decimals: 0 })}` : ''}
    >
      {devis && <Corps key={devis.id} devis={devis} onFerme={onFerme} onRefuse={onRefuse} />}
    </ResponsiveDialog>
  )
}
