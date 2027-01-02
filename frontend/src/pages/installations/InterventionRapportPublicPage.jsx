/**
 * WIR264/ZFSM2 — Page PUBLIQUE du compte-rendu d'intervention signé.
 * Route /intervention-rapport/:token — autonome (aucun login, aucun layout
 * ERP), jeton DISTINCT de celui du suivi « en route ».
 *
 * Le jeton et l'endpoint existaient sans aucune page ; l'action `lien-rapport`
 * renvoyait un chemin amputé. Cette page rend le payload servi par le serveur
 * (photos, matériel consommé, réserves, signature) et propose le PDF via le
 * `pdf_url` du MÊME jeton. Aucun coût d'achat, aucune marge : le serveur n'en
 * envoie pas et la page n'en fabrique pas.
 */
import { useParams } from 'react-router-dom'
import installationsApi from '../../api/installationsApi'
// VX75 — toute date passe par lib/format.js (jamais un toLocaleDateString nu).
import { formatDate, normalizePhoneE164 } from '../../lib/format'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import CoordonneesSociete from '../../features/lien/CoordonneesSociete'
import PiedContact from '../../features/installations/client/PiedContact'
import { usePagePublique } from './usePagePublique'
import { avecHorsLigne, estHorsLigne, PHRASE_HORS_LIGNE, TITRE_HORS_LIGNE } from '../../features/installations/client/horsLigne'

const lireRapport = avecHorsLigne((token) => installationsApi.getInterventionRapportPublic(token))

const fmtDate = (iso) => {
  if (!iso) return null
  const rendu = formatDate(iso)
  return rendu === '—' ? null : rendu
}

const PHASES = [
  ['avant', 'Avant'],
  ['pendant', 'Pendant'],
  ['apres', 'Après'],
]

/* Relecture 3, PC3-04 — la page s'affichait nue (classes `ui-root page`, sans style
   hors de la coque) : elle prend la mise en forme de la page de suivi du client
   (`70-suivi-client.css`, chargée par toute l'application). */
function Coquille({ societe = null, children }) {
  // PC3-04 — marque et contact : `societe` { nom, telephone, adresse } du compte rendu, si elle est servie.
  return (
    <main className="chantiers-v2 ch-suivi">
      <header className="ch-suivi__entete">
        {societe?.nom ? <span className="ch-suivi__marque">{societe.nom}</span> : <span />}
        <span className="ch-suivi__lead">Compte rendu d’intervention</span>
      </header>
      {children}
      <CoordonneesSociete societe={{ ...societe, nom: null }} className="ch-suivi__societe" />
      <PiedContact nom={societe?.nom || null} e164={normalizePhoneE164(societe?.telephone)} />
    </main>
  )
}

function Bloc({ titre, testid, niveau = 'h2', children }) {
  const Titre = niveau
  return (
    <section className="ch-suivi__carte" data-testid={testid} aria-label={titre}>
      <Titre className="ch-suivi__h2">{titre}</Titre>
      {children}
    </section>
  )
}

export default function InterventionRapportPublicPage() {
  const { token } = useParams()
  const { etat, data, panne, erreur } = usePagePublique(lireRapport, token)
  // D-CHL5-16 — onglet neutre, sans marque ni « ERP ».
  useDocumentTitle('Compte rendu d’intervention')

  if (etat === 'loading') {
    return <Coquille><section className="ch-suivi__carte" aria-label="Chargement"><p role="status">Chargement…</p></section></Coquille>
  }

  if (etat === 'invalide' && estHorsLigne(erreur)) {
    return <Coquille><Bloc niveau="h1" titre={TITRE_HORS_LIGNE}><p role="alert">{PHRASE_HORS_LIGNE}</p></Bloc></Coquille>
  }

  if (etat === 'invalide') {
    return (
      <Coquille>
        <Bloc niveau="h1" titre={panne ? 'Un souci de notre côté' : 'Ce lien n’est plus valide'}>
          <p role="alert">
            {panne
              ? 'Un souci de notre côté, réessayez dans un instant.'
              : 'Ce lien est introuvable ou a été révoqué — contactez-nous pour en recevoir un nouveau.'}
          </p>
        </Bloc>
      </Coquille>
    )
  }

  const photos = data?.photos ?? {}
  const consommation = data?.consommation ?? []
  const reserves = data?.reserves ?? []
  // ERR-CHT-RAPPORT-PUBLIC-EQUIPE — les intervenants servis (`equipe`, même
  // source que le PDF : `intervention_pdf._equipe_payload`), rendus comme le
  // bloc « Équipe » du compte-rendu PDF.
  const equipe = (data?.equipe ?? []).filter(Boolean)
  const lieu = [data?.chantier_reference, data?.site_ville].filter(Boolean).join(' · ')

  return (
    <Coquille societe={data?.societe}>
      <section className="ch-suivi__une" aria-label="Votre intervention">
        <div className="ch-suivi__une-corps">
          {lieu && <span className="ch-suivi__bonjour">{lieu}</span>}
          <h1 className="ch-suivi__titre">{data?.type_intervention_display ?? 'Votre intervention'}</h1>
          {fmtDate(data?.date_realisee) && (
            <p className="ch-suivi__detail">Réalisée le {fmtDate(data.date_realisee)}</p>
          )}
          {data?.pdf_url && (
            <div className="ch-suivi__reponse">
              <a className="ch-suivi__confirmer" href={data.pdf_url} target="_blank" rel="noreferrer">
                Télécharger le compte rendu (PDF)
              </a>
            </div>
          )}
        </div>
      </section>

      <Bloc titre="Équipe" testid="rapport-equipe">
        <p>{equipe.length > 0 ? equipe.join(', ') : 'Non renseignée.'}</p>
      </Bloc>

      {PHASES.map(([cle, libelle]) => (
        (photos[cle] ?? []).length > 0 && (
          <Bloc key={cle} titre={`Photos — ${libelle}`} testid={`rapport-photos-${cle}`}>
            <ul className="ch-suivi__documents">
              {photos[cle].map((p, i) => (
                <li key={p.url ?? i}>
                  <a className="ch-suivi__document" href={p.url} target="_blank" rel="noreferrer">
                    <span className="ch-suivi__vignette"><img src={p.url} alt="" width="44" height="44" loading="lazy" /></span>
                    <span className="ch-suivi__doc-nom">{p.libelle || 'Photo'}</span>
                    <span className="ch-suivi__ouvrir">Ouvrir</span>
                  </a>
                </li>
              ))}
            </ul>
          </Bloc>
        )
      ))}

      {consommation.length > 0 && (
        <Bloc titre="Matériel posé" testid="rapport-consommation">
          <ul className="ch-suivi__lignes">
            {consommation.map((l, i) => (
              <li key={`${l.designation}-${i}`}><span>{l.designation}</span> <b>{l.quantite_utilisee ?? 0}</b></li>
            ))}
          </ul>
        </Bloc>
      )}

      {reserves.length > 0 && (
        <Bloc titre="Réserves" testid="rapport-reserves">
          <ul className="ch-suivi__lignes">
            {reserves.map((r, i) => (
              <li key={`${r.description}-${i}`}><span>{r.description}</span> <b>{r.statut}</b></li>
            ))}
          </ul>
        </Bloc>
      )}

      {data?.signataire_nom && (
        <Bloc titre="Signature" testid="rapport-signature">
          <p>
            Signé par {data.signataire_nom}
            {fmtDate(data?.signe_le) ? ` le ${fmtDate(data.signe_le)}` : ''}.
          </p>
        </Bloc>
      )}
    </Coquille>
  )
}
