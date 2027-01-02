import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import recordsApi from '../../api/recordsApi'
import { Card, CardHeader, CardTitle, CardContent } from '../../ui'

// TT-64 — `?activite=<id>` (clic au Calendrier) : l'activité demandée, mise en avant en tête d'écran,
// même confiée à un collègue (la liste en dessous ne porte que les miennes).
export default function ActiviteOuverte({ version, columns, liste }) {
  const Liste = liste
  const id = useSearchParams()[0].get('activite')
  const [lue, setLue] = useState(null)
  const bloc = useRef(null)

  useEffect(() => {
    if (!id) return undefined
    let perime = false
    recordsApi.getActivity(id)
      .then((r) => { if (!perime) setLue({ id, activite: r.data }) })
      .catch(() => { if (!perime) setLue({ id, activite: null }) })
    return () => { perime = true }
  }, [id, version])

  const courante = id && lue?.id === id ? lue : null
  useEffect(() => { bloc.current?.scrollIntoView?.({ block: 'nearest' }) }, [courante?.id])

  if (!courante || courante.activite?.done) return null
  if (!courante.activite) {
    return <p className="form-error mb-3" role="alert">Cette activité n’est plus disponible.</p>
  }
  return (
    <div ref={bloc} className="mb-4">
      <Card className="overflow-hidden border-2 border-primary">
        <CardHeader>
          <CardTitle>Activité ouverte depuis le calendrier</CardTitle>
          {courante.activite.assigned_to_nom && (
            <p className="text-sm text-muted-foreground">Confiée à {courante.activite.assigned_to_nom}</p>
          )}
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <Liste aria-label="Activité ouverte" getRowKey={(a) => a.id} columns={columns} rows={[courante.activite]} />
        </CardContent>
      </Card>
    </div>
  )
}
