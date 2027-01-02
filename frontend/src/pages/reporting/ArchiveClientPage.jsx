import { PageHeader } from '../../ui/PageHeader'
import { useParams } from 'react-router-dom'
import DocumentsArchive from './DocumentsArchive'

// N32 — Page archive documentaire d'un client (route /reporting/archive/client/:id).
export default function ArchiveClientPage() {
  const { id } = useParams()
  return (
    <div className="ui-root page" style={{ maxWidth: 1000 }}>
      <PageHeader title="Archive documentaire — client" />
      <DocumentsArchive kind="client" id={id} />
    </div>
  )
}
