import { useState } from 'react'
import { Link2, Search } from 'lucide-react'
import { ListShell } from '../../../ui/module'
import { Button } from '../../../ui'
import ExternalLink from '../../../ui/ExternalLink'
import NomDeFichier from '../../../ui/NomDeFichier'
import { CARTES_AU_DOIGT } from '../../../components/annonceAnnulable'
import { formatDate } from '../../../lib/format'
import gedApi from '../../../api/gedApi'
import { useDroitGed } from '../droits'
import LierDialog from '../LierDialog'
import useLier from '../useLier'
import { useChargementGed } from './shared.js'

/* DT-54 — les documents que rien ne rattache à une fiche. L'ERP propose trois
   fiches au plus ; un clic relie le document, qui sort de la liste. */

function Fichier({ doc }) {
  return (
    <span className="grid min-w-0">
      {doc.url
        ? <ExternalLink href={doc.url} className="text-left font-medium hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center"><NomDeFichier nom={doc.nom} /></ExternalLink>
        : <NomDeFichier nom={doc.nom} />}
      <span className="text-xs text-muted-foreground">
        {[doc.auteur, formatDate(doc.date)].filter(Boolean).join(' · ')}
      </span>
    </span>
  )
}

function Propositions({ doc, occupe, onRelier, onChercher }) {
  const autre = doc.propositions.length ? 'Une autre fiche' : 'Chercher la fiche'
  return (
    <span className="flex flex-wrap gap-2">
      {doc.propositions.map((fiche) => (
        <Button key={`${fiche.model}-${fiche.id}`} size="sm" variant="outline" disabled={occupe}
          className="h-auto min-h-9 whitespace-normal text-left" aria-label={`Relier ${doc.nom} à ${fiche.libelle}`}
          onClick={() => onRelier(doc, fiche.model, { id: fiche.id, label: fiche.libelle })}>
          <Link2 className="size-4" aria-hidden="true" /> {fiche.libelle}
        </Button>
      ))}
      <Button size="sm" variant="ghost" disabled={occupe} aria-label={`${autre} pour ${doc.nom}`}
        onClick={() => onChercher(doc)}>
        <Search className="size-4" aria-hidden="true" /> {autre}
      </Button>
    </span>
  )
}

export default function AClasserPage() {
  const [lu, setLu] = useState({ total: 0, documents: [] })
  const [aChercher, setAChercher] = useState(null)
  const peutRelier = useDroitGed('ged_gerer')
  const { loading, error, load } = useChargementGed(
    async () => setLu((await gedApi.getDocumentsAClasser()).data), 'Impossible de charger les documents à classer.')
  const [relier, envoi] = useLier(load)
  const { total, documents } = lu

  const colonnes = [
    { id: 'nom', header: 'Document', accessor: (d) => d.nom, cell: (_, d) => <Fichier doc={d} /> },
    ...(peutRelier ? [{
      id: 'fiches', header: 'À quelle fiche le relier ?', accessor: () => '', sortable: false,
      cell: (_, d) => <Propositions doc={d} occupe={envoi} onRelier={relier} onChercher={setAChercher} />,
    }] : []),
  ]
  return (
    <ListShell
      className={CARTES_AU_DOIGT}
      title={loading || error ? 'À classer' : `À classer · ${total}`}
      subtitle="Les documents qui ne sont reliés à aucune fiche. Un clic relie ; le document reste à sa place."
      columns={colonnes}
      rows={documents}
      loading={loading}
      error={error}
      onRetry={load}
      emptyTitle="Rien à classer"
      emptyDescription="Chaque document de la bibliothèque est relié à une fiche."
    >
      {total > documents.length && (
        <p className="text-sm text-muted-foreground">
          Les plus récents sont montrés ({documents.length} sur {total}) ; les suivants arrivent à mesure que vous reliez.
        </p>
      )}
      {aChercher && <LierDialog document={aChercher} onClose={() => { setAChercher(null); load() }} />}
    </ListShell>
  )
}
