import { useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { formatDate } from '../../../lib/format'
import { fuseauMaroc } from '../../../lib/dateLocale'
import VoletPieces from '../../../components/VoletPieces'

/* Les documents que compte la pastille « Documents » de la fiche : les deux documents à montants de la vente, que seul le bureau
   ouvre, et les comptes rendus que la page du client propose ; puis (DT-38) les pièces du chantier, jointes et bibliothèque. */
const jour = (d) => (d ? formatDate(d, String(d).length > 10 ? { timeZone: fuseauMaroc(d) } : {}) : null)

const lire = (id) => Promise.allSettled([
  installationsApi.getDocumentsVente(id),
  installationsApi.getSuiviClient(id),
]).then(([vente, suivi]) => ({
  incomplet: [vente, suivi].some((lu) => lu.status === 'rejected'),
  documents: [
    ...[vente, suivi].flatMap((lu) => lu.value?.data?.documents ?? [])
      .map((d) => ({ cle: `chantier-${d.url ?? d.libelle}-${d.date}`, nom: d.libelle, url: d.url, date: d.date })),
  ],
}))

export default function DocumentsDuChantier({ id }) {
  const [etat, setEtat] = useState(null)
  useEffect(() => {
    let vivant = true
    lire(id).then((lu) => { if (vivant) setEtat(lu) })
    return () => { vivant = false }
  }, [id])
  if (!etat) return <p role="status" className="text-sm text-muted-foreground">Chargement des documents…</p>
  return (
    <section aria-label="Documents du chantier" className="flex flex-col gap-1.5 text-sm">
      <h3 className="font-medium">Documents du chantier</h3>
      {etat.documents.length === 0 && !etat.incomplet && <p className="text-muted-foreground">Aucun document pour le moment.</p>}
      <ul className="flex flex-col gap-1">
        {etat.documents.map((d) => (
          <li key={d.cle}>
            {d.url ? <a className="underline" href={d.url} target="_blank" rel="noopener noreferrer">{d.nom}</a> : d.nom}
            <span className="text-muted-foreground">{jour(d.date) ? ` · ${jour(d.date)}` : ''}{d.url ? '' : ' · accès réservé'}</span>
          </li>
        ))}
      </ul>
      {etat.incomplet && <p role="alert" className="text-destructive">Une partie des documents n&apos;a pas pu être lue.</p>}
      <h3 className="mt-3 font-medium">Pièces</h3>
      <VoletPieces model="installations.installation" id={id} />
    </section>
  )
}
