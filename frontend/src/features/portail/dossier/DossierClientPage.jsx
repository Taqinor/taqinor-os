import { useState } from 'react'
import { useParams } from 'react-router-dom'
import portailApi from '../../../api/portailApi'
import NoIndex from '../../../components/NoIndex'
import useDocumentTitle from '../../../hooks/useDocumentTitle'
import { formatDate } from '../../../lib/format'
import { usePagePublique } from '../../../pages/installations/usePagePublique'
import PageBilingue from '../../lien/PageBilingue'
import { useT } from '../../lien/langueLien'
import { Button } from '../../../ui'
import AFaire from './AFaire'
import DevisDossier from './DevisDossier'
import DocumentsDossier from './DocumentsDossier'
import FacturesDossier from './FacturesDossier'

/* PT-24 (D-PP-24) — « Votre dossier » : la page par lien du client, sans compte ni mot de
   passe. Le jeton est l'autorisation ; la page ne montre que ce que le serveur sert. */
const lire = (token) => portailApi.dossier.lire(token)

export default function DossierClientPage() {
  return <PageBilingue><PageDuLien /></PageBilingue>
}

function PageDuLien() {
  const t = useT()
  const { token } = useParams()
  const { etat, data, panne } = usePagePublique(lire, token)
  // Ce que le client vient de faire ne lui est plus demandé, sans recharger la page.
  const [faites, setFaites] = useState([])
  const fait = (type, id) => setFaites((avant) => [...avant, `${type}-${id}`])
  useDocumentTitle(['Votre dossier', data?.societe?.nom].filter(Boolean).join(' · '))

  return (
    <div className="ui-root min-h-dvh w-full bg-background text-foreground">
      <NoIndex />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-6">
        {etat === 'loading' && <p role="status">{t('Chargement…')}</p>}
        {etat === 'invalide' && (
          <div role="alert" className="flex flex-col items-start gap-3">
            <h1 className="text-xl font-semibold">{t(panne ? 'Un souci de notre côté' : 'Ce lien n’est plus valide')}</h1>
            <p className="text-sm">
              {t(panne ? 'Votre lien reste valable. Réessayez dans un instant.'
                : 'Répondez au message qui vous l’a apporté : nous vous en renvoyons un.')}
            </p>
            {panne && <Button onClick={() => window.location.reload()}>{t('Réessayer')}</Button>}
          </div>
        )}
        {etat === 'ok' && (
          <>
            <header>
              <p className="text-sm text-muted-foreground">{data.societe?.nom}</p>
              <h1 className="text-xl font-semibold">{t('Votre dossier')}</h1>
              {data.client_nom && <p className="text-sm">{data.client_nom}</p>}
            </header>
            <AFaire taches={(data.a_faire ?? []).filter((x) => !faites.includes(`${x.type}-${x.id}`))} />
            <DevisDossier token={token} devis={data.devis ?? []} onRepondu={(id) => fait('signer_devis', id)} />
            <FacturesDossier token={token} factures={data.factures ?? []} onAnnonce={(id) => fait('regler_facture', id)} />
            <DocumentsDossier token={token} documents={data.documents ?? []} garanties={data.garanties ?? []} />
            <footer className="border-t border-border pt-4 text-xs text-muted-foreground">
              {t('Ce lien vous est réservé : ne le transmettez pas.')}{' '}
              {t(`Il reste ouvert jusqu’au ${formatDate(data.expire_le)}.`)}
              {data.societe?.telephone && (
                <span className="block">{t('Une question ?')} <a dir="ltr" className="inline-flex min-h-11 items-center underline sm:min-h-0" href={`tel:${data.societe.telephone}`}>{data.societe.telephone}</a></span>
              )}
            </footer>
          </>
        )}
      </main>
    </div>
  )
}
