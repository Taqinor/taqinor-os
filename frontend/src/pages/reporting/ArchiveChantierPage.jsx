import { PageHeader } from '../../ui/PageHeader'
import { useParams } from 'react-router-dom'
import DocumentsArchive from './DocumentsArchive'

// N32 — Page archive documentaire d'un chantier
// (route /reporting/archive/chantier/:id).
export default function ArchiveChantierPage() {
  const { id } = useParams()
  return (
    <div className="ui-root page" style={{ maxWidth: 1000 }}>
      <PageHeader title="Archive documentaire — chantier" />
      <DocumentsArchive kind="chantier" id={id} />
    </div>
  )
}
