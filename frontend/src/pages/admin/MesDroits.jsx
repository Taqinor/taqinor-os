import { useSelector } from 'react-redux'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { Card } from '../../ui'
import { PageHeader } from '../../ui/PageHeader'
import CeQuePeutFaire from './CeQuePeutFaire'

/** TR-62 — « Mes droits » : ouverte à tous, depuis « Mon compte » et la page de refus. */
export default function MesDroits() {
  useDocumentTitle('Mes droits')
  const permissions = useSelector((s) => s.auth?.permissions)
  const roleNom = useSelector((s) => s.auth?.role_nom)
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4">
      <PageHeader title="Mes droits" subtitle="Ce que votre compte voit et fait dans l'application." />
      <Card className="p-4 sm:p-5"><CeQuePeutFaire permissions={permissions ?? []} roleNom={roleNom} moi /></Card>
    </div>
  )
}
