import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import useResource from '../../../hooks/useResource'
import { downloadBlob, filenameFromResponse } from '../../../utils/downloadBlob'
import { Button, Card, Spinner } from '../../../ui'
import { formatNumber } from '../../../lib/format'
import { OPTIONS_TELECHARGEMENT, erreurDeTelechargement } from '../documents/telechargement'
import ZoneEcriture from '../commun/ZoneEcriture'
import AvisLectureEnEchec from '../commun/AvisLectureEnEchec'
import { refusServeur } from '../commun/refusServeur'

/* ============================================================================
   CALX360 — L'ONGLET « FIXATION » DE L'ATELIER.
   ----------------------------------------------------------------------------
   LE TROU QU'IL BOUCHE. `GET calepinages/<pk>/bom-fixation/` (CALX359,
   contrat CALX335 `contract_samples/calepinage_fixation_bom.json`) composait
   la nomenclature de fixation (rails, pinces, crochets, embouts, lests,
   visserie) mais n'avait AUCUN écran : aucun onglet ne parlait de rail, de
   pince ni de crochet. Ce panneau en est le PREMIER lecteur.

   CHOIX DU SYSTÈME. La porte accepte déjà `?systeme=<id>` (bornée à la
   société) — sans lui, elle applique l'UNIQUE système ACTIF, ou REFUSE en
   nommant pourquoi (catalogue vide, ou plusieurs systèmes actifs sans choix).
   Aucune route ne LISTE le catalogue : l'écran ne fabrique donc AUCUNE liste
   déroulante inventée — un champ SAISI (l'identifiant, tel que la société le
   connaît dans ses réglages) applique l'override, exactement ce que la porte
   sait déjà faire ; le message de refus, recopié tel quel, NOMME les systèmes
   actifs quand plusieurs le sont.

   ACAL82 — LE CHOIX EST PERSISTÉ SUR LE CALEPINAGE. « Appliquer » écrit
   `POST calepinages/<pk>/fixation/ {systeme_id}` (ACAL81, contrat
   `fixation_post`) puis RELIT `bom-fixation/` SANS paramètre : le serveur
   rend le système persisté avec `systeme_source: 'calepinage'`. Aucun état
   d'écran n'est la source de vérité — au rechargement, le champ reprend
   l'identifiant que le SERVEUR dit persisté. Le classeur ne dépend donc
   plus d'aucun paramètre (export.xlsx lit le même choix persisté).
   ACAL560 — LE CHOIX SE FAIT DANS UNE LISTE : les systèmes ACTIFS servis par
   `GET calepinages/systemes-fixation/` (ACAL558, contrat
   `calepinage_systemes_fixation.json`), libellé et fabricant — jamais
   l'identifiant à taper. « Aucun » = `systeme_id: null` (l'unique actif
   s'applique). Liste en erreur : le message, aucun champ texte de repli.

   ZÉRO CHIFFRE INVENTÉ (D-CALX 7) : une ligne dont la quantité vaut `null`
   affiche le `manquant` SERVEUR — jamais un tiret muet, jamais un zéro.

   LE TÉLÉCHARGEMENT DU CLASSEUR n'ouvre AUCUNE seconde porte : CALX359 a
   ajouté la feuille « fixation » au MÊME export général
   (`services/export_tableur.py::exporter_xlsx`, servi par `export.xlsx/`,
   CAL179) déjà inventorié par `GET sorties/` (CALX19, code `tableur_xlsx`).
   Ce panneau lit CET inventaire et télécharge son `endpoint` TEL QUEL —
   jamais un chemin reconstruit à la main.
   ========================================================================== */

const CODE_TABLEUR = 'tableur_xlsx'

/** ACAL1518 — les rôles de composant, en français (vocabulaire contrôlé du serveur, `ComposantFixation.Role`) :
    jamais la clé technique à l'écran. Un rôle inconnu se dit « Autre composant », jamais sa clé. */
const LIBELLES_ROLE = {
  rail: 'Rail',
  pince_milieu: 'Pince de milieu',
  pince_fin: 'Pince de fin',
  crochet: 'Crochet',
  embout: 'Embout',
  lest: 'Lest',
  visserie: 'Visserie',
  echafaudage: 'Échafaudage',
}
const libelleRole = (role) => LIBELLES_ROLE[role] || 'Autre composant'

/** Le corps 400/4xx d'un téléchargement (blob ou JSON), résumé en UNE phrase
    lisible — jamais un plantage muet. */
function resumerRefus(donnee) {
  const { message, champs } = refusServeur({ response: { data: donnee } })
  return Object.values(champs).join(' ') || message || 'Le serveur a refusé le téléchargement.'
}

async function motifDuTelechargement(erreur) {
  if (erreur?.code === 'ECONNABORTED') return (await erreurDeTelechargement(erreur, { delai: true }))[0].message
  const donnees = erreur?.response?.data
  if (typeof Blob !== 'undefined' && donnees instanceof Blob) {
    try {
      return resumerRefus(JSON.parse(await donnees.text()))
    } catch {
      return 'Réponse du serveur illisible.'
    }
  }
  if (donnees) return resumerRefus(donnees)
  return 'Le serveur est resté injoignable.'
}

function LigneNomenclature({ ligne }) {
  const omise = ligne.quantite === null || ligne.quantite === undefined
  return (
    <tr role="row" className="block border-b border-border py-2 last:border-0" data-testid={`calx360-ligne-${ligne.role}`}>
      <td role="cell" className="block py-0.5" data-testid={`calx360-quantite-${ligne.role}`}>
        {omise ? (
          <span className="text-destructive" data-testid={`calx360-manquant-${ligne.role}`}>
            {ligne.manquant}
          </span>
        ) : (
          `${formatNumber(ligne.quantite, { maxDecimals: 2 })} ${ligne.unite || ''}`.trim()
        )}
      </td>
      <th scope="row" role="rowheader" className="block py-0.5 text-left font-normal">{ligne.composant}</th>
      <td role="cell" className="block py-0.5 text-xs text-muted-foreground before:content-[attr(data-etiquette)]" data-etiquette="Rôle : " data-testid={`calx360-role-${ligne.role}`}>
        {libelleRole(ligne.role)}
      </td>
      <td role="cell" className="block py-0.5 text-xs text-muted-foreground before:content-[attr(data-etiquette)]" data-etiquette="Règle appliquée : " data-testid={`calx360-regle-${ligne.role}`}>
        {ligne.regle || '—'}
      </td>
    </tr>
  )
}

export default function Fixation({ calepinageId: idPropose = null }) {
  const { id: idUrl } = useParams()
  const calepinageId = idPropose ?? idUrl ?? null

  // `null` = champ non touché : il affiche alors le choix PERSISTÉ (serveur).
  const [systemeSaisi, setSystemeSaisi] = useState(null)
  const [application, setApplication] = useState({ enCours: false, erreur: null })

  const { data, loading, error, refetch } = useResource(
    () => calepinageApi.calepinages.bomFixation(calepinageId),
    calepinageId,
    {
      select: (reponse) => reponse?.data ?? null,
      enabled: Boolean(calepinageId),
      errorMessage: 'La nomenclature de fixation n’a pas pu être chargée.',
    },
  )

  // L'inventaire des sorties (CALX19) — jamais une seconde source pour le
  // chemin du classeur : l'`endpoint` vient d'ICI, tel quel.
  const { data: inventaire, error: erreurInventaire, refetch: relireInventaire } = useResource(
    () => calepinageApi.calepinages.sorties(calepinageId),
    calepinageId,
    {
      select: (reponse) => reponse?.data ?? null,
      enabled: Boolean(calepinageId),
      errorMessage: 'La liste des documents n’a pas pu être chargée.',
    },
  )

  // ACAL560 — le catalogue de la société, seule source de la liste du choix.
  const { data: catalogue, error: erreurCatalogue, refetch: relireCatalogue } = useResource(
    () => calepinageApi.systemesFixation.liste(),
    calepinageId,
    {
      select: (reponse) => reponse?.data?.systemes ?? [],
      enabled: Boolean(calepinageId),
      errorMessage: 'La liste des systèmes de fixation n’a pas pu être chargée.',
    },
  )

  const [telechargementEnCours, setTelechargementEnCours] = useState(false)
  const [erreurTelechargement, setErreurTelechargement] = useState(null)

  const systemePersiste = data?.systeme_source === 'calepinage' && data?.systeme
    ? String(data.systeme.id) : ''
  const valeurChamp = systemeSaisi ?? systemePersiste
  const actifs = (catalogue || []).filter((s) => s.actif)
  const plusieursActifs = actifs.length > 1
  // Un système persisté puis désactivé reste montré : le choix affiché est
  // toujours celui que le serveur dit persisté.
  const options = systemePersiste && !actifs.some((s) => String(s.id) === systemePersiste)
    ? [...actifs, data.systeme] : actifs

  const appliquerSysteme = async () => {
    if (!calepinageId) return
    const texte = String(valeurChamp).trim()
    setApplication({ enCours: true, erreur: null })
    try {
      await calepinageApi.calepinages.appliquerFixation(
        calepinageId, { systeme_id: texte === '' ? null : texte },
      )
      setSystemeSaisi(null)
      setApplication({ enCours: false, erreur: null })
      await refetch()
    } catch (erreur) {
      setApplication({ enCours: false, erreur: resumerRefus(erreur?.response?.data) })
    }
  }

  const entreeClasseur = (inventaire?.sorties || []).find((s) => s.code === CODE_TABLEUR) || null

  const telecharger = async () => {
    if (!entreeClasseur || !calepinageId) return
    setErreurTelechargement(null)
    setTelechargementEnCours(true)
    try {
      const reponse = await calepinageApi.calepinages.telechargerSortie(entreeClasseur.endpoint, undefined, OPTIONS_TELECHARGEMENT)
      downloadBlob(reponse.data,
        filenameFromResponse(reponse, `fixation-calepinage-${calepinageId}.xlsx`))
    } catch (erreur) {
      setErreurTelechargement(await motifDuTelechargement(erreur))
    } finally {
      setTelechargementEnCours(false)
    }
  }

  // Lot 69 — une relecture (après « Appliquer ») ne masque ni ne vide ce qui est déjà lu.
  if (!data) {
    if (loading) return <Spinner />
    return error
      ? <AvisLectureEnEchec message={error} onReessayer={refetch} testId="calx360-erreur" />
      : null
  }

  const lignes = Array.isArray(data.lignes) ? data.lignes : []
  const refus = Array.isArray(data.refus) ? data.refus : []
  const alertes = Array.isArray(data.alertes) ? data.alertes : []
  /* R69 — nomenclature vide : son premier refus est dit UNE fois, dans la carte « Nomenclature de fixation »
     (`calx360-vide`) ; la liste des refus du système ne le répète pas. */
  const refusDuSysteme = refus
    .map((r, index) => ({ r, index }))
    .filter(({ index }) => !(lignes.length === 0 && index === 0))

  return (
    <div className="min-w-0 max-w-full space-y-4" data-testid="calx360-panneau">
      {error && <AvisLectureEnEchec message={error} perimee onReessayer={refetch} testId="calx360-erreur" />}
      <Card className="min-w-0 max-w-full p-4" data-testid="calx360-systeme">
        <h3 className="text-sm font-semibold">Choix du système</h3>
        {data.systeme ? (
          <p className="mt-1 text-sm" data-testid="calx360-systeme-applique">
            Système appliqué : <strong>{data.systeme.libelle || data.systeme.code}</strong>
            {` (${data.systeme.code})`}
            {/* ACAL566 — retenu sans geste d'après le type de toit du lead. */}
            {data.systeme_source === 'couverture' && (
              <span data-testid="acal566-source-couverture"> (choisi d’après le toit du lead)</span>
            )}
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground" data-testid="calx360-systeme-absent">
            Aucun système n’est appliqué.
          </p>
        )}
        {erreurCatalogue && (
          <AvisLectureEnEchec message={erreurCatalogue} perimee={Boolean(catalogue)} onReessayer={relireCatalogue}
            testId="acal560-erreur-liste" />
        )}
        {catalogue && options.length === 0 && (
          <p className="mt-2 text-xs text-muted-foreground" data-testid="acal560-catalogue-vide">
            Aucun système de fixation n’est saisi.{' '}
            <Link to="/calepinage/reglages/fixation" className="underline">Saisir un système</Link>
          </p>
        )}
        {catalogue && options.length > 0 && (
        <ZoneEcriture>
        <label className="mt-2 flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-end" data-testid="calx360-champ-systeme">
          <span className="text-xs text-muted-foreground">Système à appliquer</span>
          <select
            value={valeurChamp}
            onChange={(e) => setSystemeSaisi(e.target.value)}
            data-testid="acal82-champ-systeme"
            className="min-h-11 w-full min-w-0 max-w-full rounded border sm:w-auto border-input bg-card px-2 text-sm"
          >
            {/* Lot 20 — avec plusieurs systèmes actifs, « le système unique » n'existe pas (le serveur refuse) : l'option vide
                dit la vérité et n'est pas un choix valide. */}
            {plusieursActifs
              ? <option value="" disabled>Choisir un système…</option>
              : <option value="">Aucun (le système unique actif s’applique)</option>}
            {options.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {[s.libelle || s.code, s.fabricant].filter(Boolean).join(' — ')}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            disabled={application.enCours || (plusieursActifs && String(valeurChamp).trim() === '')}
            onClick={appliquerSysteme}
            data-testid="calx360-appliquer-systeme"
          >
            {application.enCours ? 'Application…' : 'Appliquer'}
          </Button>
        </label>
        </ZoneEcriture>
        )}
        {application.erreur && (
          <p role="alert" className="mt-2 text-xs text-destructive" data-testid="acal82-erreur-application">
            {application.erreur}
          </p>
        )}
        {refusDuSysteme.length > 0 && (
          <ul className="mt-2 space-y-1" data-testid="calx360-refus">
            {refusDuSysteme.map(({ r, index }) => (
              <li
                key={r.champ || index}
                className="text-xs text-destructive"
                data-testid={`calx360-refus-${index}`}
              >
                {r.message}
              </li>
            ))}
          </ul>
        )}
        {/* ACAL568 — pose déclarée par le système contre la zone de serrage du module. */}
        {alertes.length > 0 && (
          <ul className="mt-2 space-y-1" data-testid="acal568-alertes">
            {alertes.map((a, index) => (
              <li
                key={a.code || index}
                className={a.gravite === 'alerte' ? 'text-xs text-warning' : 'text-xs text-muted-foreground'}
                data-testid={`acal568-alerte-${a.code}`}
              >
                {a.message}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="min-w-0 max-w-full p-4" data-testid="calx360-nomenclature">
        <h3 className="text-sm font-semibold">Nomenclature de fixation</h3>
        {lignes.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground" data-testid="calx360-vide">
            {refus[0]?.message || 'Aucun composant à afficher.'}
          </p>
        ) : (
          <div className="mt-2 max-w-full">
          {/* ACAL2164 — le panneau fait ~290 px : chaque ligne s'empile (quantité, composant, rôle, règle), rien ne défile ni ne se coupe ;
              l'en-tête reste lu par les lecteurs d'écran. */}
          <table role="table" className="block w-full min-w-0 text-left text-sm" data-testid="calx360-tableau">
            <thead role="rowgroup" className="sr-only">
              <tr role="row" className="text-xs uppercase text-muted-foreground">
                <th scope="col" role="columnheader" className="py-1 pr-2 [overflow-wrap:normal] [word-break:normal]">Quantité</th>
                <th scope="col" role="columnheader" className="py-1 pr-2 [overflow-wrap:normal] [word-break:normal]">Composant</th>
                <th scope="col" role="columnheader" className="py-1 pr-2 [overflow-wrap:normal] [word-break:normal]">Rôle</th>
                <th scope="col" role="columnheader" className="py-1 pr-2 [overflow-wrap:normal] [word-break:normal]">Règle appliquée</th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="block">
              {lignes.map((ligne, index) => (
                <LigneNomenclature key={`${ligne.role}-${index}`} ligne={ligne} />
              ))}
            </tbody>
          </table>
          </div>
        )}
      </Card>

      <Card className="min-w-0 max-w-full p-3" data-testid="calx360-telechargement">
        <h3 className="text-sm font-semibold">Classeur</h3>
        {erreurInventaire && (
          <AvisLectureEnEchec message={erreurInventaire} perimee={Boolean(inventaire)} onReessayer={relireInventaire}
            testId="calx360-erreur-inventaire" />
        )}
        {erreurInventaire && !inventaire ? null : entreeClasseur?.disponible ? (
          <Button
            type="button"
            variant="outline"
            className="h-auto min-h-11 w-full whitespace-normal px-3 py-2 text-center text-sm font-semibold leading-snug"
            disabled={telechargementEnCours}
            onClick={telecharger}
            data-testid="calx360-telecharger"
          >
            {telechargementEnCours ? 'Téléchargement…' : 'Télécharger le classeur (nomenclature incluse)'}
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground" data-testid="calx360-telechargement-indisponible">
            {entreeClasseur?.motif_indisponible || 'Classeur non disponible.'}
          </p>
        )}
        {erreurTelechargement && (
          <p role="alert" className="mt-2 text-xs text-destructive" data-testid="calx360-erreur-telechargement">
            {erreurTelechargement}
          </p>
        )}
      </Card>
    </div>
  )
}
