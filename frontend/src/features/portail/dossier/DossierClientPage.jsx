import { useState } from 'react'
import CoordonneesSociete from '../../lien/CoordonneesSociete'
import { useParams } from 'react-router-dom'
import portailApi from '../../../api/portailApi'
import NoIndex from '../../../components/NoIndex'
import useDocumentTitle from '../../../hooks/useDocumentTitle'
import { formatDate, normalizePhoneE164 } from '../../../lib/format'
import { usePagePublique } from '../../../pages/installations/usePagePublique'
import PageBilingue from '../../lien/PageBilingue'
import { useT } from '../../lien/langueLien'
import LienMort from '../../lien/LienMort'
import { avecHorsLigne, estHorsLigne, PHRASE_HORS_LIGNE, TITRE_HORS_LIGNE } from '../../installations/client/horsLigne'
import PiedContact from '../../installations/client/PiedContact'
import AFaire from './AFaire'
import DevisDossier from './DevisDossier'
import DocumentsDossier from './DocumentsDossier'
import FacturesDossier from './FacturesDossier'
import SuiviDossier from './SuiviDossier'

/* PT-24 (D-PP-24) — « Votre dossier » : la page par lien du client, sans compte ni mot de
   passe. Le jeton est l'autorisation ; la page ne montre que ce que le serveur sert. */
// MAQ-2 — au doigt : chaque bouton de la page fait 48 px et se lit en 15 px.
const CIBLES = 'w-full [--control-h-sm:3rem] [&_[class*=control-h-sm]]:text-[0.9375rem]'

// RES-7 — sans réponse, c'est la connexion du téléphone : la page ne s'accuse pas.
const lire = avecHorsLigne((token) => portailApi.dossier.lire(token))

export default function DossierClientPage() {
  return <PageBilingue><PageDuLien /></PageBilingue>
}

function PageDuLien() {
  const t = useT()
  const { token } = useParams()
  const { etat, data, panne, erreur } = usePagePublique(lire, token)
  // Ce que le client vient de faire ne lui est plus demandé, sans recharger la page.
  const [faites, setFaites] = useState([])
  const fait = (type, id) => setFaites((avant) => [...avant, `${type}-${id}`])
  useDocumentTitle(['Votre dossier', data?.societe?.nom].filter(Boolean).join(' · '))

  return (
    <div className={`ui-root ${CIBLES}`}>
      <NoIndex />
      <main className="chantiers-v2 ch-suivi">
        {etat === 'invalide' && !panne && <LienMort demander={() => portailApi.dossier.demanderNouveauLien(token)} />}
        {etat === 'loading' && <p role="status">{t('Chargement…')}</p>}
        {etat === 'invalide' && panne && (
          <div role="alert" className="ch-suivi__carte mt-4">
            <h1 className="ch-suivi__h2">{t(estHorsLigne(erreur) ? TITRE_HORS_LIGNE : 'Un souci de notre côté')}</h1>
            {estHorsLigne(erreur)
              ? <p>{t(PHRASE_HORS_LIGNE)} {t('Votre lien reste valable.')}</p>
              : <p>{t('Votre lien reste valable. Réessayez dans un instant.')}</p>}
            <button type="button" className="ch-suivi__reessayer" onClick={() => window.location.reload()}>{t('Réessayer')}</button>
          </div>
        )}
        {etat === 'ok' && (
          <>
            <header className="ch-suivi__entete">
              <span className="ch-suivi__marque">{data.societe?.nom}</span>
              <h1 className="ch-suivi__lead">{t('Votre dossier')}</h1>
            </header>
            <AFaire nom={data.client_nom} taches={(data.a_faire ?? []).filter((x) => !faites.includes(`${x.type}-${x.id}`))} />
            <SuiviDossier chantiers={data.chantiers ?? []} />
            <DevisDossier token={token} devis={data.devis ?? []} onRepondu={(id) => fait('signer_devis', id)} />
            <FacturesDossier token={token} factures={data.factures ?? []} onAnnonce={(id) => fait('regler_facture', id)} />
            <DocumentsDossier token={token} documents={data.documents ?? []} garanties={data.garanties ?? []} />
            <div className="ch-suivi__societe">
              {t('Ce lien vous est réservé : ne le transmettez pas.')}{' '}
              {t(`Il reste ouvert jusqu’au ${formatDate(data.expire_le)}.`)}
              <CoordonneesSociete className="pt-2" societe={{ ...data.societe, nom: null }} />
            </div>
            <PiedContact nom={data.societe?.nom} e164={normalizePhoneE164(data.societe?.telephone)} />
          </>
        )}
      </main>
    </div>
  )
}
