// D17 / XS-F23 — deux dates par équipement : « Envers le client » (calculée,
// jamais saisie ici) et « Par le fabricant » (saisie avec sa source, jamais
// déduite de la pose). Vide, elle se lit « À confirmer ».
import { useId, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import savApi from '../../api/savApi'
import { Button, Input } from '../../ui'
import { formatDateFR, frError } from '../../pages/sav/ticketsLogique'
import { useLecture } from './useLecture'

const dateOuAConfirmer = (iso) => (iso ? formatDateFR(iso) : 'À confirmer')

function Signal({ texte }) {
  return (
    <p className="flex items-start gap-2 text-sm">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      <span>{texte}</span>
    </p>
  )
}

function Champ({ libelle, ...props }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {libelle}
      <Input className="min-h-11" {...props} />
    </label>
  )
}

function SaisieFabricant({ equipementId, actuel, onSaisi, onFermer }) {
  const [debut, setDebut] = useState(actuel.fabricant_debut ?? '')
  const [fin, setFin] = useState(actuel.fabricant_fin ?? '')
  const [source, setSource] = useState(actuel.fabricant_source ?? '')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const enregistrer = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    setEnvoi(true)
    setErreur(null)
    try {
      const reponse = await savApi.saisirGarantieFabricant(equipementId,
        { fin, source: source.trim(), ...(debut ? { debut } : {}) })
      onSaisi(reponse.data)
    } catch (err) {
      setErreur(frError(err, 'Garantie du fabricant non enregistrée.'))
      setEnvoi(false)
    }
  }
  return (
    <form onSubmit={enregistrer} noValidate className="flex flex-col gap-2">
      <Champ libelle="Départ (facultatif)" type="date" value={debut}
             onChange={(e) => setDebut(e.target.value)} />
      <Champ libelle="Fin chez le fabricant" type="date" value={fin}
             onChange={(e) => setFin(e.target.value)} />
      <Champ libelle="Source (obligatoire)" maxLength={160} value={source}
             onChange={(e) => setSource(e.target.value)} />
      {erreur && <p className="form-error" role="alert">{erreur}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" className="max-sm:min-h-11" onClick={onFermer}>
          Annuler
        </Button>
        <Button type="submit" variant="outline" size="sm" className="max-sm:min-h-11" loading={envoi}
                disabled={!fin || !source.trim()}>
          Enregistrer la date du fabricant
        </Button>
      </div>
    </form>
  )
}

export default function DeuxGaranties({ equipementId }) {
  const titre = useId()
  const [saisies, setSaisies] = useState(null)
  const [saisie, setSaisie] = useState(false)
  const lecture = useLecture(() => savApi.getDeuxGaranties(equipementId).then((r) => r.data))
  if (lecture.etat === 'panne') {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Les deux garanties n’ont pas pu être lues.</span>
        <Button type="button" size="sm" variant="outline" className="max-sm:min-h-11" onClick={lecture.relancer}>
          Relire les garanties
        </Button>
      </div>
    )
  }
  const donnees = saisies ?? lecture.donnees
  // Rien de servi, rien d'affirmé.
  if (!donnees || !('client_fin' in donnees)) return null
  const { fabricant_debut: debut, fabricant_source: source } = donnees
  const origine = [debut && `Depuis le ${formatDateFR(debut)}`, source].filter(Boolean).join(' · ')
  return (
    <section aria-labelledby={titre} className="flex flex-col gap-2 rounded-lg border border-border p-3">
      <h3 id={titre} className="text-sm font-semibold">Garanties</h3>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Envers le client</dt>
          <dd className="font-medium">{dateOuAConfirmer(donnees.client_fin)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Par le fabricant</dt>
          <dd className="font-medium">{dateOuAConfirmer(donnees.fabricant_fin)}</dd>
          {origine && <dd className="break-words text-xs text-muted-foreground">{origine}</dd>}
        </div>
      </dl>
      {donnees.fabricant_plus_court && <Signal texte="Le fabricant s’arrête avant notre garantie au client." />}
      {donnees.fabricant_fini_client_couvert && (
        <Signal texte="Le fabricant ne couvre plus, alors que le client est encore couvert." />
      )}
      {donnees.peut_modifier && (saisie ? (
        <SaisieFabricant equipementId={equipementId} actuel={donnees} onFermer={() => setSaisie(false)}
                         onSaisi={(d) => { setSaisies(d); setSaisie(false) }} />
      ) : (
        <Button type="button" variant="outline" size="sm" className="self-start max-sm:min-h-11"
                onClick={() => setSaisie(true)}>
          {donnees.fabricant_fin ? 'Corriger la garantie du fabricant' : 'Saisir la garantie du fabricant'}
        </Button>
      ))}
    </section>
  )
}
