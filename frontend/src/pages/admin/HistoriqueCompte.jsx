import { useCallback, useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import api from '../../api/axios'
import { Button, EmptyState, Spinner, toast } from '../../ui'
import { ErreurChargementReessayer } from '../../ui/ChargementPage'
import { dateHeureMaroc } from '../../lib/format'
import { frenchError } from '../../lib/frenchError'
import { downloadBlob } from '../../utils/downloadBlob'

function Ligne({ ligne }) {
  return (
    <li className="flex flex-col gap-0.5 border-b border-border py-2.5 text-sm last:border-0">
      <span className="font-medium text-foreground">{ligne.geste}</span>
      {ligne.note
        ? <span className="text-muted-foreground">{ligne.note}</span>
        : !(ligne.apres && ligne.geste.endsWith(ligne.apres)) && ( // « Accès d'urgence terminé » se suffit
          <span className="break-words text-foreground">
            {ligne.avant && ligne.avant !== 'vide' && <span className="text-muted-foreground">{ligne.avant} → </span>}
            <span className="font-medium">{ligne.apres}</span>
          </span>
        )}
      <span className="text-[13px] text-muted-foreground">{dateHeureMaroc(ligne.quand)}, {ligne.qui}</span>
    </li>
  )
}

/** Ce qui a changé sur un compte, du plus récent au plus ancien : qui, quoi, quand.
 *  Serveur : `authentication/views_journal_compte.py` (droit « journal_activite_voir »). */
export default function HistoriqueCompte({ compte }) {
  const [lignes, setLignes] = useState(null)
  const [suite, setSuite] = useState(null)
  const [echec, setEchec] = useState(false)
  const [occupe, setOccupe] = useState(null)
  const adresse = `/users/${compte.id}/journal/`

  const lire = useCallback((debut = 0) => api.get(adresse, { params: { debut }, suppressErrorToast: true })
    .then(({ data }) => {
      setLignes((deja) => (debut ? [...(deja ?? []), ...data.lignes] : data.lignes))
      setSuite(data.suite)
      setEchec(false)
    })
    .catch(() => setEchec(true)), [adresse])
  useEffect(() => { lire() }, [lire])

  const occuper = async (quoi, geste) => {
    setOccupe(quoi)
    await geste()
    setOccupe(null)
  }
  const telecharger = () => occuper('fichier', async () => {
    try {
      const { data } = await api.get(`${adresse}export/`, { responseType: 'blob', suppressErrorToast: true })
      downloadBlob(data, `historique-${compte.username}.csv`)
    } catch (err) {
      toast.error(frenchError(err, "Le fichier n'a pas été préparé. Recommencez dans une minute."))
    }
  })

  if (echec) return <ErreurChargementReessayer error="L'historique n'a pas pu être lu." onRetry={() => lire(lignes ? suite : 0)} />
  if (!lignes) return <Spinner />
  if (lignes.length === 0) return <EmptyState title="Rien n'a encore changé sur ce compte" className="py-6" />
  return (
    <div className="flex flex-col gap-3">
      <Button type="button" size="sm" variant="outline" className="self-start" loading={occupe === 'fichier'} onClick={telecharger}>
        <Download /> Télécharger (Excel)
      </Button>
      <ul className="flex flex-col">{lignes.map((ligne) => <Ligne key={ligne.id} ligne={ligne} />)}</ul>
      {suite != null && (
        <Button type="button" size="sm" variant="outline" loading={occupe === 'suite'} onClick={() => occuper('suite', () => lire(suite))}>
          Voir plus ancien
        </Button>
      )}
    </div>
  )
}
