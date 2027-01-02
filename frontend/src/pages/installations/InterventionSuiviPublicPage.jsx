/**
 * WIR264/XFSM7 — Page PUBLIQUE « technicien en route » d'une intervention.
 * Route /intervention/:token — autonome (aucun login, aucun layout ERP).
 *
 * Le jeton existait et l'endpoint aussi, mais AUCUNE page ne les consommait :
 * l'action `lien-client` renvoyait un chemin amputé qui ne menait nulle part.
 * Même patron que TicketSuiviPage (XSAV10/FG86) : le jeton EST l'autorisation,
 * un jeton inconnu/expiré donne un message FRANÇAIS (jamais du JSON brut), et
 * le payload est celui du serveur — aucune donnée interne, aucun coût.
 */
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Check, Clock, ShieldCheck } from 'lucide-react'
import installationsApi from '../../api/installationsApi'
// VX75 — tout horodatage passe par lib/format.js (jamais un toLocaleString nu).
import { dateHeureMaroc, formatNumber } from '../../lib/format'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import PageBilingue from '../../features/lien/PageBilingue'
import { useT } from '../../features/lien/langueLien'
import { useSuivreFocus } from '../../features/lien/useSuivreFocus'
import { usePagePublique } from './usePagePublique'
import SuiviClient from '../../features/installations/client/SuiviClient'
import PanneClient from '../../features/installations/client/PanneClient'
import { titreOnglet } from '../../features/installations/client/titreOnglet'
import { avecHorsLigne, estHorsLigne, PHRASE_HORS_LIGNE, TITRE_HORS_LIGNE } from '../../features/installations/client/horsLigne'

const lireSuivi = avecHorsLigne((token) => installationsApi.getInterventionPubliqueSilencieuse(token))

// `dateHeureMaroc` renvoie « — » sur une valeur vide/illisible : ici on veut
// masquer la ligne, donc on distingue explicitement l'absence.
const fmtHeure = (iso) => {
  if (!iso) return null
  const rendu = dateHeureMaroc(iso)
  return rendu === '—' ? null : rendu
}

export default function InterventionSuiviPublicPage() {
  return <PageBilingue><PageDuLien /></PageBilingue>
}

function PageDuLien() {
  const t = useT()
  const { token } = useParams()
  // fin-ecrans T2-2 — lecture sans toast global : la page dit elle-même la panne.
  const { etat, data, panne, erreur } = usePagePublique(lireSuivi, token)

  // D-CHL5-16 — onglet neutre, sans marque ni « ERP » : chargement, lien refusé, panne,
  // intervention sans suivi. Le suivi servi porte le nom de la société.
  useDocumentTitle(titreOnglet(data?.suivi_client))

  // ACHT1902 — la réponse du client à sa date de pose part avec le jeton du lien ;
  // le serveur rend le nouvel état (`confirmation_client`), rien n'est supposé ici.
  const repondre = (corps) => installationsApi.repondreDatePosePublique(token, corps)
    .then((r) => r?.data?.confirmation_client ?? null)

  if (etat === 'loading') {
    return (
      <main className="chantiers-v2 ch-suivi">
        <EnteteRefus marque={null} />
        <section className="ch-suivi__carte" aria-label={t('Chargement')}><p role="status">{t('Chargement…')}</p></section>
      </main>
    )
  }

  // fin-ecrans T2-7 — la marque n'est affichée que si le serveur la sert avec
  // le refus (`societe.nom`) ; aucun nom n'est inventé côté page.
  const marque = erreur?.societe?.nom || null

  // fin-ecrans T2-2 — serveur injoignable ou 5xx : ce n'est PAS le lien qui est
  // en cause, on le dit simplement et on propose de réessayer.
  if (etat === 'invalide' && panne) {
    const horsLigne = estHorsLigne(erreur) // PC4-06
    return (
      <main className="chantiers-v2 ch-suivi">
        <EnteteRefus marque={marque} />
        <section className="ch-suivi__carte" aria-label={t('Souci passager')}>
          <h1 className="ch-suivi__h2">{t(horsLigne ? TITRE_HORS_LIGNE : 'Un souci de notre côté')}</h1>
          <p role="alert">{t(horsLigne ? PHRASE_HORS_LIGNE : 'Un souci de notre côté, réessayez dans un instant.')}</p>
          <p>{t('Votre lien de suivi reste valable.')}</p>
          <button type="button" className="ch-suivi__reessayer" onClick={() => window.location.reload()}>
            {t('Réessayer')}
          </button>
        </section>
      </main>
    )
  }

  // PT-18 — lien expiré ou inconnu : la même page neutre, et un bouton.
  if (etat === 'invalide') return <LienMort token={token} marque={marque} />

  // ACHT1371 — le suivi du chantier (clé additive `suivi_client`) quand il est servi.
  // ACHT1406 écart 2 — plus de bloc « Votre intervention » (absent de la maquette) :
  // le client ne lit jamais un nom de compte (`technicien_nom` n'est plus affiché
  // ici). Ce que l'intervention du jour apprend (en route, minutes, distance,
  // seulement si le serveur les sert) est dit par la carte du haut.
  if (data?.suivi_client) {
    const enRoute = data.statut === 'en_route'
    const apporte = enRoute || data.eta_minutes != null || data.distance_km != null
    return (
      <SuiviClient suivi={data.suivi_client}
        arrivee={apporte ? { en_route: enRoute, eta_minutes: data.eta_minutes, distance_km: data.distance_km } : null}
        onRepondre={repondre}>
        <PanneClient token={token} suivi={data.suivi_client} />
      </SuiviClient>
    )
  }

  return (
    <main className="chantiers-v2 ch-suivi">
      <EnteteRefus marque={null} />
      <section className="ch-suivi__carte" aria-label="Votre intervention">
        <h1 className="ch-suivi__h2">Votre intervention</h1>
        <InfosIntervention data={data} />
      </section>
    </main>
  )
}

/* PT-18 (maquette Portail-TelLienExpire) — un appui demande un nouveau lien ; aucun
   numéro n'est saisi. La page ne sait pas, et ne dit pas, si le dossier est reconnu. */
function LienMort({ token, marque }) {
  const t = useT()
  const [envoi, setEnvoi] = useState('repos') // repos | encours | envoyee | echec
  const zone = useSuivreFocus(envoi === 'envoyee')

  const demander = async () => {
    setEnvoi('encours')
    try {
      await installationsApi.demanderNouveauLienPublic(token)
      setEnvoi('envoyee')
    } catch {
      setEnvoi('echec')
    }
  }

  return (
    <main className="chantiers-v2 ch-suivi">
      <EnteteRefus marque={marque} />
      <section ref={zone} className="ch-suivi__carte ch-suivi__lien-mort" aria-label={t('Lien expiré')}>
        <span className="ch-suivi__lien-mort-icone">
          {envoi === 'envoyee' ? <Check size={30} aria-hidden="true" /> : <Clock size={30} aria-hidden="true" />}
        </span>
        {envoi === 'envoyee' ? (
          <div role="status" data-suite="" tabIndex={-1}>
            <h1 className="ch-suivi__lien-mort-titre">{t('Merci')}</h1>
            <p>{t('Si ce lien est reconnu, la personne qui suit votre dossier est prévenue et vous renvoie un lien.')}</p>
            <p>{t('Un lien plus récent vous a peut-être déjà été envoyé : regardez vos derniers messages.')}</p>
          </div>
        ) : (
          <>
            <h1 className="ch-suivi__lien-mort-titre">{t("Ce lien n'est plus valide")}</h1>
            <p role="alert">{t('Il est trop ancien ou incomplet. Votre dossier, lui, ne change pas.')}</p>
            <button type="button" className="ch-suivi__confirmer" disabled={envoi === 'encours'} onClick={demander}>
              {t(envoi === 'encours' ? 'Envoi…' : 'Demander un nouveau lien')}
            </button>
            {envoi === 'echec' && (
              <p role="alert">{t("Votre demande n'est pas partie. Réessayez dans un instant.")}</p>
            )}
            <p className="ch-suivi__lien-mort-suite">
              {t('Si votre dossier est reconnu, la personne qui le suit reçoit la demande et vous renvoie un lien.')}
            </p>
          </>
        )}
      </section>
      <p className="ch-suivi__lien-mort-note">
        <ShieldCheck size={20} aria-hidden="true" />
        <span>{t('Le nouveau lien part au numéro déjà noté dans votre dossier. Aucun numéro ne vous est demandé ici.')}</span>
      </p>
      <p className="ch-suivi__lien-mort-suite">{t('Vous pouvez aussi répondre au message qui vous a apporté ce lien.')}</p>
    </main>
  )
}

// En-tête des pages de refus : la marque si le serveur l'a servie, sinon rien.
function EnteteRefus({ marque }) {
  const t = useT()
  return (
    <header className="ch-suivi__entete">
      {marque ? <span className="ch-suivi__marque">{marque}</span> : <span />}
      <span className="ch-suivi__lead">{t('Suivi de votre intervention')}</span>
    </header>
  )
}

function InfosIntervention({ data }) {
  const fenetreDebut = fmtHeure(data?.fenetre_debut)
  const fenetreFin = fmtHeure(data?.fenetre_fin)

  return (
    <>
      <p role="status" data-testid="suivi-statut">
        Statut : <strong>{data?.statut_display ?? data?.statut ?? '—'}</strong>
      </p>

      {data?.technicien_nom && (
        <p>Technicien : {data.technicien_nom}</p>
      )}
      {data?.site_ville && <p>Site : {data.site_ville}</p>}

      {(fenetreDebut || fenetreFin) && (
        <p>
          Créneau prévu : {fenetreDebut ?? '—'}
          {fenetreFin ? ` → ${fenetreFin}` : ''}
        </p>
      )}

      {data?.eta_minutes != null && <LigneArrivee data={data} />}
    </>
  )
}

// Distance à la française (« 4,2 km »), via lib/format.
const km = (v) => `${formatNumber(v, { maxDecimals: 1 })} km`

/* L'ETA et la distance ne sont servies QUE si le serveur a pu les calculer :
   jamais une estimation inventée côté page. */
function LigneArrivee({ data }) {
  if (data?.eta_minutes != null) {
    return (
      <p data-testid="suivi-eta">
        Arrivée estimée dans environ {data.eta_minutes} minutes
        {data?.distance_km != null ? ` (${km(data.distance_km)})` : ''}.
      </p>
    )
  }
  if (data?.distance_km != null) {
    return <p data-testid="suivi-eta">Le technicien est à environ {km(data.distance_km)}.</p>
  }
  if (data?.statut === 'en_route') {
    return <p data-testid="suivi-eta">Le technicien est en route.</p>
  }
  return null
}
