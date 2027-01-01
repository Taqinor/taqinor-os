// Lot 7 — les barres de sélection : le lot PDF (T7) de la liste, et « Ranger » de la vue des vieux brouillons
// (D-VENTES-3). Ranger ne supprime rien : le devis reste trouvable par la recherche et par le filtre « Rangés ».
import { Archive, FileText, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Checkbox, toast } from '../../../ui/index.js'
import ventesApi from '../../../api/ventesApi.js'
import { frenchError } from './devisListHelpers.js'

export function BarreLotPdf({ nombre, generer, effacer }) {
  if (!nombre) return null
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2 text-sm">
      <span className="font-medium">{nombre} devis sélectionné(s)</span>
      <Button size="sm" onClick={generer}>
        <FileText /> Générer les PDF
      </Button>
      <Button size="sm" variant="ghost" onClick={effacer}>
        Effacer la sélection
      </Button>
    </div>
  )
}

const brouillonsDe = (n) => `${n} brouillon${n > 1 ? 's' : ''}`

// Le serveur dit ce qu'il n'a pas pu ranger et pourquoi : chaque raison est montrée telle quelle.
function direIgnores(ignores) {
  if (!ignores?.length) return
  toast.warning(
    `${brouillonsDe(ignores.length)} non traité${ignores.length > 1 ? 's' : ''} : ${
      ignores.map((i) => [i.reference, i.raison].filter(Boolean).join(' — ')).join(' ; ')}`,
  )
}

export function BarreBrouillons({ vue, ids, selection, setSelection, relire, enAttente }) {
  const [occupe, setOccupe] = useState(false)
  const ranger = vue === 'vieux'
  // Une recherche ou une autre page cache des cases cochées : on n'envoie que ce que l'on voit.
  const choisis = selection.filter((id) => ids.includes(id))
  const n = choisis.length

  const envoyer = async (lesquels, versRanges, annulable) => {
    setOccupe(true)
    try {
      const { data } = await ventesApi.rangerBrouillons(lesquels, versRanges)
      const faits = data?.ids ?? []
      // « Annuler » peut venir d'une autre vue : sa sélection n'est pas la nôtre.
      if (annulable) setSelection((avant) => avant.filter((id) => !lesquels.includes(id)))
      relire()
      if (faits.length) {
        const s = faits.length > 1 ? 's' : ''
        toast.success(
          versRanges ? `${brouillonsDe(faits.length)} rangé${s}, rien n’est supprimé` : `${brouillonsDe(faits.length)} remis avec les vieux brouillons`,
          annulable ? { duration: 10000, action: { label: 'Annuler', onClick: () => envoyer(faits, !versRanges, false) } } : undefined,
        )
      }
      direIgnores(data?.ignores)
    } catch (err) {
      toast.error(frenchError(err, versRanges ? 'Ces brouillons n’ont pas pu être rangés.' : 'Ces brouillons n’ont pas pu être remis avec les vieux brouillons.'))
    } finally {
      setOccupe(false)
    }
  }

  if (!ids.length) return null
  const tout = ids.every((id) => selection.includes(id))
  const geste = ranger
    ? (n > 1 ? `Ranger les ${n} brouillons` : 'Ranger le brouillon')
    : 'Remettre avec les vieux brouillons'
  return (
    <div className={n ? 'devis-selection devis-selection-active' : 'devis-selection'} role="group"
      aria-label="Brouillons choisis" inert={enAttente}>
      <Checkbox checked={tout} aria-label="Tout cocher sur la page"
        onCheckedChange={() => setSelection(tout ? [] : ids)} />
      <span className="devis-selection-compte" aria-live="polite">
        {n ? `${brouillonsDe(n)} choisi${n > 1 ? 's' : ''}` : 'Aucun brouillon choisi'}
      </span>
      <button type="button" className="devis-selection-tout" onClick={() => setSelection(n ? [] : ids)}>
        {n ? 'Tout décocher' : 'Tout cocher'}
      </button>
      {n > 0 && (
        <Button className="devis-selection-geste" loading={occupe} onClick={() => envoyer(choisis, ranger, true)}>
          {ranger ? <Archive /> : <Undo2 />} {geste}
        </Button>
      )}
    </div>
  )
}
