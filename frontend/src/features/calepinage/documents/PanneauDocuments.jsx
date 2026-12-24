import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import { LECTURE_LENTE } from '../../../api/calepinage/simulation'
import useResource from '../../../hooks/useResource'
import AvisLectureEnEchec from '../commun/AvisLectureEnEchec'
import { downloadBlob, filenameFromResponse } from '../../../utils/downloadBlob'
import { dateHeureMaroc } from '../../../lib/format'
import { Button, Card, Spinner } from '../../../ui'
import { PARAM_ONGLET, ONGLETS } from '../atelier/onglets'
import { useModeExpert } from '../atelier/modeExpert'
import { ecouterDevisGenere } from '../atelier/contexteAtelier'
import EntreeFichierJson from '../commun/EntreeFichierJson'
import {
  MINUTES_DE_DELAI, OPTIONS_TELECHARGEMENT, attendreLeDocument, erreurDeComposition, erreurDeTelechargement,
} from './telechargement'
import Pourquoi from '../commun/Pourquoi'
import { estDelaiDepasse } from '../commun/PretAEnvoyer.helpers'
import { deposerCarteDeChaleur, svgTexteEnPng } from './deposerImage'
import { attendLeCalcul, cartesGuide, chainesDansLeDxf, LIEN_REGLAGE_CO2, MOTIF_SORTIES_ILLISIBLES } from './cartesGuide'
import { ecouterResultat, relireResultatPartage } from '../atelier/simulationFraiche'
import ColonneDocuments, { AvisDeCarte, LienDAvis } from './ColonneDocuments'
import { grouperParPublic, publicDeLaPiece } from './publicDesPieces'
import Attente from './Attente'
import DevisEnvoye from './DevisEnvoye'
import PretAEnvoyer from '../commun/PretAEnvoyer'
import ZoneEcriture, { ZoneSelon } from '../commun/ZoneEcriture'

/* ============================================================================
   CALX320 — LE PANNEAU « DOCUMENTS » BASCULE SUR L'INVENTAIRE `documents/`.
   ----------------------------------------------------------------------------
   CALX19 posait ce panneau sur l'inventaire `sorties/` (planche, plans, note
   de calcul, DXF, tableurs, pack technique — des SORTIES TECHNIQUES, CAL175).
   `sorties/` ne publie qu'une phrase libre par pièce indisponible et ne garde
   AUCUNE version : impossible d'y montrer « ce qui manque » champ par champ
   ou « la dernière version produite ». `documents/` (CALX291, contrat
   `contract_samples/calepinage_documents.json`) est l'inventaire DISTINCT des
   NEUF LIVRABLES du lot 6 (rapport d'étude, rapport d'ombrage, export projet,
   plan de câblage, manuel propriétaire, as-built, dossier de fin de chantier,
   diagramme de pertes, présentation compacte) — chaque pièce y porte
   `manque: [{champ, libelle, ou_saisir}]` (CALX321) et `versions: [...]`
   (CALX322, la plus récente d'abord). C'est CETTE inventaire que ce panneau
   consomme désormais — MÊME FICHIER, MÊME clé d'onglet `documents` (unique
   dans `atelier/onglets.js` — aucun second panneau n'est inscrit ici).

   CE PANNEAU N'INVENTE RIEN. Chaque entrée affichée est EXACTEMENT une pièce
   de l'inventaire servi (`documents()`) : le libellé, le format, si le
   bouton est actif (`disponible`), le motif du serveur ET la liste NOMMÉE de
   ce qui manque — jamais recalculés ni reformulés ici (règle fondateur
   « erreurs = le champ fautif, message exact »). AUCUNE pièce indisponible
   n'est masquée : elle reste affichée, grisée, bouton désactivé, motif et
   manque lisibles.

   LE LIEN VERS L'ONGLET (ACAL223). `manque[].ou_saisir` est une phrase
   FRANÇAISE déjà écrite par le serveur ; `manque[].onglet` est la CLÉ de
   registre (`atelier/onglets.js`) que le serveur NOMME, ou null (geste dans
   l'atelier 3D / Réglages). Seule une clé inscrite devient un lien
   `?onglet=<clé>` ; sinon le texte reste simple. Plus aucune recherche du
   libellé d'un onglet dans la phrase.

   L'EMPREINTE. Le contrat ne publie AUCUNE empreinte par version (seulement
   `numero`/`produit_le`/`produit_par_utilisateur`/`attachment`) — en publier
   une par ligne serait un chiffre inventé (règle fondateur). L'EMPREINTE DE
   LA CONCEPTION (`layout_hash`, publiée UNE fois par l'inventaire) s'affiche
   en tête de panneau, même lecture que `FicheCalepinage.jsx` (`layout_hash
   .slice(0, 12)`, libellé « Empreinte de la conception »).

   LE TÉLÉCHARGEMENT D'UNE VERSION ANTÉRIEURE. `versions[].attachment` n'est
   qu'un IDENTIFIANT numérique (`records.Attachment`), jamais une URL — le
   contrat ne publie pas mieux. Le proxy Django générique des pièces jointes
   (`apps.records`, route DRF déclarée `attachments/<pk>/download/`) est LA
   MÊME convention que sert `AttachmentSerializer.get_url` et que consomme
   déjà `AttachmentsPanel.jsx` (`a.url`) : construire ce chemin à partir de
   l'identifiant n'est pas une devinette, c'est une route STABLE du dépôt.

   IMAGES JOINTES. `images[]` (CALX302) liste les dépôts RÉELLEMENT
   persistés (`{genre, attachment, depose_le}`) — affichées ICI, en plus de
   la confirmation éphémère de LA session courante que CALX302 posait déjà.

   SectionConception (CALX28) et SectionImages (CALX302 ; ACAL225 : un seul
   bouton, la carte de chaleur — le rapport embarque déjà le diagramme de
   pertes serveur) restent HORS inventaire —
   aucune des deux n'était gouvernée par `sorties()`, ni par `documents()`.
   ========================================================================== */

/** La liste des motifs/signalements d'une carte — jamais en tête de panneau. */
/** Le retour VISIBLE d'une remise : version créée (201) ou « déjà remise »
    (200 `deja_remise`, même contenu). Jamais de silence après le clic. */
function retourDeRemise(donnees) {
  const numero = donnees?.numero
  const version = numero ? `v${numero}` : 'la dernière version'
  // DOC-VERSIONS-PLAN — deux « vN » d'un plan de pose se confondent : la date ET l'heure SERVIES de la version les
  // départagent (l'heure d'enregistrement de la pose n'est pas servie). Sans `produit_le`, rien n'est ajouté.
  const quand = donnees?.produit_le ? ` Version du ${dateHeureMaroc(donnees.produit_le)}.` : ''
  return (donnees?.deja_remise
    ? `Déjà remise : ce document est identique à ${version}, aucune nouvelle version n'a été créée.`
    : `Document remis : ${version} est enregistrée.`) + quand
}

const TEXTE_ATTENTE = `Préparation en cours : jusqu'à ${MINUTES_DE_DELAI} minutes.`
const TEXTE_ATTENTE_FOND = 'Préparation en cours.' // DOC-ATTENTE-2 — en arrière-plan : aucun maximum promis

/** L62A-G2-03 — dit à l'écran pendant l'attente : la remise rend le document (jusqu'à deux minutes). */
const REMISE_EN_COURS = `Remise en cours : le document est rendu puis rangé, cela peut prendre jusqu'à ${MINUTES_DE_DELAI} minutes.`

function RetourRemise({ retour, code }) {
  if (!retour) return null
  if (retour === REMISE_EN_COURS) {
    return <Attente texte={retour} role="status" className="mt-2 text-xs text-foreground" data-testid={`cal-doc-remise-retour-${code}`} />
  }
  return (
    <p role="status" className="mt-2 text-xs text-foreground" data-testid={`cal-doc-remise-retour-${code}`}>
      {retour}
    </p>
  )
}

function ErreursSortie({ erreurs }) {
  if (!erreurs?.length) return null
  return (
    <ul
      role="alert"
      className="mt-2 space-y-0.5 text-xs text-destructive"
      data-testid="cal-doc-erreurs"
    >
      {erreurs.map((e) => (
        <li key={`${e.champ}-${e.message}`}>{e.message}</li>
      ))}
    </ul>
  )
}

/** Le proxy Django GÉNÉRIQUE d'une pièce jointe (`apps.records`), MÊME
    convention que `AttachmentSerializer.get_url` / `AttachmentsPanel.jsx`
    (`a.url`) : `documents()` ne publie qu'un IDENTIFIANT numérique par
    version/image (`attachment`), jamais une URL — ce chemin est la SEULE
    façon de le résoudre, une route DRF déclarée et stable, jamais une
    devinette. */
function hrefAttachment(attachmentId) {
  return `/api/django/records/attachments/${attachmentId}/download/`
}

const MESSAGE_INVENTAIRE_ECHEC = 'Inventaire des documents indisponible.'
const MESSAGE_INVENTAIRE_LENT = 'L’inventaire des documents prend plus de temps que prévu.'
const OPTIONS_INVENTAIRE = {
  select: (r) => r.data,
  errorMessage: (err) => (estDelaiDepasse(err) ? MESSAGE_INVENTAIRE_LENT : MESSAGE_INVENTAIRE_ECHEC),
}

/** Un délai dépassé n'est pas un refus : on le dit comme tel, avec « Réessayer » dans les deux cas. */
function ErreurInventaire({ message, onReessayer }) {
  const lent = message === MESSAGE_INVENTAIRE_LENT
  return (
    <div role={lent ? 'status' : 'alert'} data-testid="cal-doc-erreur" data-lent={lent ? 'oui' : undefined}
      className="cdoc-inventaire-attente">
      <span className={lent ? 'font-medium' : 'text-destructive'}>{message}</span>
      <Button type="button" variant="outline" size="sm" data-testid="cal-doc-reessayer" onClick={() => { onReessayer() }}>
        Réessayer
      </Button>
    </div>
  )
}

/** La liste `manque[]` d'un document indisponible — chaque entrée NOMME son
    champ et son libellé ; `ou_saisir` devient un LIEN vers l'onglet du
    registre quand le texte en cite un qui existe réellement (voir
    `ongletCiteDans`), sinon reste un texte simple. */
function ListeManque({ manque, calepinageId, code }) {
  if (!manque?.length) return null
  return (
    <ul className="mt-2 space-y-1 text-xs text-muted-foreground" data-testid={`cal-doc-manque-${code}`}>
      {manque.map((m) => {
        // ACAL14/ACAL223 — le SERVEUR nomme l'onglet (`manque[].onglet`, clé du
        // registre, ou null : geste hors registre) ; plus aucune devinette dans
        // la phrase `ou_saisir`.
        const onglet = ONGLETS.find((o) => o.cle === m.onglet) ?? null
        return (
          <li key={`${code}-${m.champ}`} data-testid={`cal-doc-manque-item-${code}-${m.champ}`}>
            <strong className="text-foreground">{m.libelle}</strong>
            {' — '}
            {onglet ? (
              <Link
                to={`/calepinage/${calepinageId}?${PARAM_ONGLET}=${onglet.cle}`}
                className="underline"
                data-testid={`cal-doc-manque-lien-${code}-${m.champ}`}
              >
                {m.ou_saisir}
              </Link>
            ) : m.ou_saisir}
          </li>
        )
      })}
    </ul>
  )
}

/** Une ligne de version : numéro, date, auteur (quand le serveur le publie),
    et son téléchargement propre (`attachment`, proxy générique). */
function LigneVersion({ code, version, etiquette }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
      data-testid={`cal-doc-version-${code}-${version.numero}`}
    >
      <span>
        {etiquette} v{version.numero} — {dateHeureMaroc(version.produit_le)}
        {version.produit_par_utilisateur?.nom_complet
          ? ` · ${version.produit_par_utilisateur.nom_complet}` : ''}
        {version.perimee === true ? ' — périmée' : version.perimee === false ? ' — à jour' : ''}
      </span>
      <a
        href={hrefAttachment(version.attachment)}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-primary-text underline"
        data-testid={`cal-doc-version-telecharger-${code}-${version.numero}`}
      >
        Télécharger
      </a>
    </div>
  )
}

/** La « dernière version » PUIS les versions antérieures (`versions[]` sert
    déjà la plus récente d'abord, CALX322) — rien tant que la liste est
    vide. */
function VersionsDocument({ versions, code }) {
  if (!versions?.length) return null
  const [derniere, ...anterieures] = versions
  return (
    <div className="mt-2 space-y-1" data-testid={`cal-doc-versions-${code}`}>
      <LigneVersion code={code} version={derniere} etiquette="Dernière version" />
      {anterieures.map((v) => (
        <LigneVersion key={v.numero} code={code} version={v} etiquette="Version antérieure" />
      ))}
    </div>
  )
}

/** Le résultat d'une carte de méthode POST (dossier de fin de chantier) :
    pièces, pages, signalements et lien vers la GED — tels que servis. */
function ResultatPost({ resultat }) {
  if (!resultat) return null
  return (
    <div className="mt-2 text-xs text-foreground" data-testid="cal-doc-post-resultat">
      <p>
        {resultat.nom ? <strong>{resultat.nom}</strong> : 'Dossier composé'}
        {' — '}
        <Link to="/ged" className="underline" data-testid="cal-doc-post-lien-ged">
          Ouvrir dans la GED
        </Link>
      </p>
      {resultat.pieces?.length > 0 && (
        <ul className="mt-1 list-disc pl-4 text-muted-foreground" data-testid="cal-doc-post-pieces">
          {resultat.pieces.map((piece) => (
            <li key={piece.code}>{piece.libelle} — {piece.pages} p.<Pourquoi cle="documents.pages" /></li>
          ))}
        </ul>
      )}
      {resultat.signalements?.length > 0 && (
        <ul className="mt-1 list-disc pl-4 text-muted-foreground" data-testid="cal-doc-post-signalements">
          {resultat.signalements.map((signalement) => (
            <li key={signalement}>{signalement}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** D107-9 — le destinataire d'une pièce de la vue Expert ; rien quand son code n'est pas au registre. */
function PublicDeLaPiece({ code, publics }) {
  const destinataire = publicDeLaPiece(code, publics)
  return destinataire
    ? <p className="text-xs text-muted-foreground" data-testid={`cal-doc-public-${code}`}>{destinataire}</p> : null
}

/** Une carte de document (contrat `calepinage_documents.json`) : libellé,
    format, bouton de téléchargement (actif seulement si `disponible`), le
    motif SOUS le bouton quand il ne l'est pas — suivi de la liste `manque[]`
    NOMMÉE (CALX321) — puis les versions déjà produites (CALX322), qu'il
    soit disponible ou non (une pièce redevenue indisponible garde son
    historique). ACAL223 : sélecteur de langue (cartes `langues` à deux
    entrées), Remettre (versionne), Aperçu HTML, DXF, méthode POST. */
function CarteDocument({
  entree, calepinageId, enCours, enFond, onTelecharger, erreurs,
  langue, onLangue, onRemettre, enRemise, onApercu, onAutreFormat, resultatPost, retourRemise, publics,
}) {
  const estPost = entree.methode === 'POST'
  const langues = entree.langues || []
  return (
    <div
      className="rounded-md border border-border/60 p-3"
      data-testid={`cal-doc-sortie-${entree.code}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-foreground">{entree.libelle}</p>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{entree.format}</p>
          <PublicDeLaPiece code={entree.code} publics={publics} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!entree.disponible}
            loading={enCours}
            onClick={onTelecharger}
            data-testid={`cal-doc-bouton-${entree.code}`}
          >
            {estPost ? 'Composer' : 'Télécharger'}
          </Button>
          {enCours && (
            <Attente texte={enFond ? TEXTE_ATTENTE_FOND : TEXTE_ATTENTE} className="w-full text-xs text-muted-foreground" data-testid="acal769-attente" />
          )}
          {entree.apercu && (
            <Button
              size="sm"
              variant="outline"
              disabled={!entree.disponible}
              onClick={onApercu}
              data-testid={`cal-doc-apercu-${entree.code}`}
            >
              Aperçu
            </Button>
          )}
          {entree.disponible && !estPost && (
            <ZoneEcriture>
            <Button
              size="sm"
              variant="outline"
              loading={enRemise}
              onClick={onRemettre}
              data-testid={`cal-doc-remettre-${entree.code}`}
            >
              Remettre
            </Button>
            </ZoneEcriture>
          )}
          {(entree.autres_formats || []).map((f) => (
            <Button
              key={f.format}
              size="sm"
              variant="outline"
              disabled={!entree.disponible}
              onClick={() => onAutreFormat(f)}
              data-testid={`cal-doc-autre-format-${entree.code}-${f.format}`}
            >
              Télécharger le {f.format.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
      {langues.length > 1 ? (
        <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          Langue du document
          <select
            value={langue}
            onChange={(e) => onLangue(e.target.value)}
            className="rounded border border-border bg-background px-1 py-0.5 text-foreground"
            data-testid={`cal-doc-langue-${entree.code}`}
          >
            {langues.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
          </select>
        </label>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground" data-testid={`cal-doc-langue-fr-seul-${entree.code}`}>
          Ce document n’existe qu’en français.
        </p>
      )}
      {!entree.disponible && (
        <>
          <p
            className="mt-2 text-xs text-muted-foreground"
            data-testid={`cal-doc-motif-${entree.code}`}
          >
            {entree.motif_indisponible}
          </p>
          <ListeManque manque={entree.manque} calepinageId={calepinageId} code={entree.code} />
        </>
      )}
      <VersionsDocument versions={entree.versions} code={entree.code} />
      <ResultatPost resultat={resultatPost} />
      <ErreursSortie erreurs={erreurs} />
      {estPost && erreurs?.length && !enCours ? (
        <Button size="sm" variant="outline" className="mt-2" onClick={onTelecharger}>Réessayer</Button>
      ) : null}
      <RetourRemise retour={retourRemise} code={entree.code} />
    </div>
  )
}

/** CALX28 — l'export/import du document de conception. INDÉPENDANT de
    l'inventaire des documents : deux boutons toujours visibles, jamais
    gouvernés par `disponible`. Un déclencheur `<input type="file">` masqué +
    `ref.click()` — le patron déjà en usage ailleurs dans le dépôt
    (`EntitesPage.jsx`), jamais un second widget d'upload inventé ici. */
function SectionConception({
  enCours, erreurs, confirmation, onExporter, onImporter,
  remplacement, onRemplacer, onAnnulerRemplacement,
}) {
  const entreeFichier = useRef(null)
  return (
    <div className="rounded-md border border-border/60 p-3" data-testid="cal-doc-conception">
      <p className="text-sm font-medium text-foreground">Document de conception</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="outline"
          loading={enCours === 'export'}
          onClick={onExporter}
          data-testid="cal-doc-bouton-export-layout"
        >
          Exporter la conception (JSON)
        </Button>
        <ZoneEcriture>
        <Button
          size="sm"
          variant="outline"
          loading={enCours === 'import'}
          onClick={() => entreeFichier.current?.click()}
          data-testid="cal-doc-bouton-import-layout"
        >
          Importer une conception
        </Button>
        </ZoneEcriture>
        <ZoneEcriture>
        <EntreeFichierJson
          entreeRef={entreeFichier}
          ariaLabel="Importer un document de conception (JSON)"
          testid="cal-doc-fichier-import-layout"
          onChange={(evenement) => {
            const fichier = evenement.target.files?.[0]
            evenement.target.value = '' // même fichier ré-importable deux fois de suite
            if (fichier) onImporter(fichier)
          }}
        />
        </ZoneEcriture>
      </div>
      {confirmation && (
        <p
          role="status"
          className="mt-2 text-xs text-foreground"
          data-testid="cal-doc-conception-confirmation"
        >
          {confirmation}
        </p>
      )}
      {/* T4-X5-009 — un fichier sans toit sur une conception dessinée : le
          serveur n'a RIEN écrit ; le remplacement n'a lieu qu'ici, confirmé. */}
      {remplacement && (
        <ZoneEcriture>
        <div
          role="alert"
          className="mt-2 flex flex-col gap-2 rounded-md border border-warning/50 p-2 text-xs text-foreground"
          data-testid="cal-doc-conception-remplacement"
        >
          <p>{remplacement.message}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              loading={enCours === 'import'}
              onClick={onRemplacer}
              data-testid="cal-doc-bouton-remplacer-toit"
            >
              Remplacer le toit par ce fichier
            </Button>
            <Button size="sm" variant="ghost" onClick={onAnnulerRemplacement}>
              Garder le toit actuel
            </Button>
          </div>
        </div>
        </ZoneEcriture>
      )}
      <ErreursSortie erreurs={erreurs} />
    </div>
  )
}

/** Libellés FRANÇAIS des genres d'image déposables (`GENRES_IMAGE`,
    `services/images_document.py`) — un genre HORS de cette table (ne
    devrait jamais arriver, l'énumération serveur est FERMÉE) s'affiche tel
    quel plutôt que de faire planter la liste. */
const LIBELLE_GENRE_IMAGE = {
  ombrage: 'Carte de chaleur (ombrage)',
}

/** CALX302/CALX320 — les images PRODUITES PAR LE NAVIGATEUR jointes au
    calepinage. Aucun rasteriseur SVG côté serveur (même limite que
    `sorties/planche_png`, CAL175) : la carte de chaleur d'ombrage est rendue
    par l'atelier 3D (`builderApi.renderImageHd(2)`) — sans `builderApi`
    (panneau ouvert hors de la scène 3D), SEUL ce bouton le dit et se
    désactive. ACAL225 : plus de bouton « diagramme de pertes » (le rapport
    embarque le SVG serveur ; `sankey` est refusé en 400). Le genre et l'horodatage du
    DERNIER dépôt réussi de CETTE session s'affichent sous les boutons ; la
    liste `images[]` (persistée, CALX291) s'affiche EN PLUS, en dessous —
    « images jointes visibles » (CALX320). */
function SectionImages({
  builderApi, enCours, erreurs, deposeLe, images,
  onDeposerCarteDeChaleur,
}) {
  return (
    <div className="rounded-md border border-border/60 p-3" data-testid="cal-doc-images">
      <p className="text-sm font-medium text-foreground">Images de l’atelier</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="outline"
          loading={enCours === 'ombrage'}
          disabled={!builderApi}
          onClick={onDeposerCarteDeChaleur}
          data-testid="cal-doc-bouton-joindre-ombrage"
        >
          Joindre la carte de chaleur
        </Button>
      </div>
      {!builderApi && (
        <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-doc-images-outil-absent">
          Outil 3D non ouvert — ouvrez la conception pour joindre une carte de chaleur.
        </p>
      )}
      {deposeLe?.genre === 'ombrage' && (
        <p role="status" className="mt-2 text-xs text-foreground" data-testid="cal-doc-images-confirmation">
          Carte de chaleur jointe ({dateHeureMaroc(deposeLe.deposeLe)}).
        </p>
      )}
      <ErreursSortie erreurs={erreurs} />
      {images?.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground" data-testid="cal-doc-images-jointes">
          {images.map((img) => (
            <li key={`${img.genre}-${img.attachment}`} data-testid={`cal-doc-image-${img.genre}-${img.attachment}`}>
              {LIBELLE_GENRE_IMAGE[img.genre] || img.genre} — {dateHeureMaroc(img.depose_le)}
              {img.perimee === true && (
                <>
                  {' — '}
                  <span
                    className="font-medium text-destructive"
                    data-testid={`cal-doc-image-perimee-${img.genre}-${img.attachment}`}
                  >
                    Périmée (conception modifiée)
                  </span>
                  {' — Rejoindre depuis l’atelier'}
                </>
              )}
              {' — '}
              <a
                href={hrefAttachment(img.attachment)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary-text underline"
              >
                Voir
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** ACAL228 — les cinq PDF du registre de remise (`REGISTRE_REMISE`,
    `views/remise_document.py`) proposent « Remettre » ; les autres sorties
    se téléchargent seulement. */
const SORTIES_REMETTABLES = new Set([
  'planche_pdf', 'plan_pose_pdf', 'plan_toiture_pdf', 'plan_masse_pdf', 'note_calcul_pdf',
])

/** ACAL228 — la seconde section « Plans et exports » : l'inventaire
    `sorties/` (CALX19), DISTINCT de `documents/` (D-ACAL-20). Chaque entrée
    servie est affichée telle quelle (libellé, format, motif) ; l'`endpoint`
    vient de l'entrée, jamais reconstruit. */
function SectionSorties({
  sorties = [], documents = [], rendreDocument, publics,
  enCours, enRemise, erreurs, resultatPack, onTelecharger, onRemettre, onApercu, retoursRemise, carteDxf = null,
}) {
  const [expert] = useModeExpert()
  if (!sorties.length && !documents.length) return null
  const dxf = sorties.find((s) => s.code === 'dxf' && s.endpoint?.includes('export.dxf/'))
  const avecKml = expert && Boolean(dxf)
  // D107-9 — UNE liste, groupée par public : documents et sorties d'un même destinataire côte à côte.
  const groupes = grouperParPublic(
    [...documents.map((d) => d.code), ...sorties.map((s) => s.code), ...(avecKml ? ['kml'] : [])], publics,
  )
  const carteSortie = (sortie) => {
          const pack = sortie.code === 'pack_technique'
          const rendu3d = sortie.code === 'image_3d'
          return (
            <div
              key={sortie.code}
              className="rounded border border-border/40 p-2"
              data-testid={`cal-doc-sorties-carte-${sortie.code}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-foreground">{sortie.libelle}</p>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">{sortie.format}</p>
                  <PublicDeLaPiece code={sortie.code} publics={publics} />
                  {/* Lot 69 (ACAL1721) — la ligne DXF dit ce que dit la carte guidée : même description, même avis
                      (`cartesGuide`, `AvisDeCarte`), au lieu de l'ancienne carte qui taisait « Enregistrez le calepinage… ». */}
                  {sortie.code === 'dxf' && carteDxf ? (
                    <>
                      <p className="cdoc-carte-description">{carteDxf.description}</p>
                      <AvisDeCarte carte={carteDxf} />
                    </>
                  ) : null}
                </div>
                {!rendu3d && (
                  <div className="flex flex-wrap items-center gap-2">
                    {/* ACAL1534 — « Aperçu » des pièces PDF (le même appel que ACAL1193, jamais un second chemin). */}
                    {sortie.format === 'pdf' && !pack && onApercu && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!sortie.disponible}
                        onClick={() => onApercu(sortie)}
                        data-testid={`cal-doc-sorties-apercu-${sortie.code}`}
                      >
                        Aperçu
                      </Button>
                    )}
                    {/* Composer ÉCRIT le dossier ; télécharger ne fait que lire. */}
                    <ZoneSelon ecrit={pack}>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!sortie.disponible}
                      loading={enCours === sortie.code}
                      onClick={() => onTelecharger(sortie)}
                      data-testid={`cal-doc-bouton-${sortie.code}`}
                    >
                      {pack ? 'Composer le dossier technique' : 'Télécharger'}
                    </Button>
                    </ZoneSelon>
                    {sortie.disponible && SORTIES_REMETTABLES.has(sortie.code) && (
                      <ZoneEcriture>
                      <Button
                        size="sm"
                        variant="outline"
                        loading={enRemise === sortie.code}
                        onClick={() => onRemettre(sortie)}
                        data-testid={`cal-doc-remettre-${sortie.code}`}
                      >
                        Remettre
                      </Button>
                      </ZoneEcriture>
                    )}
                  </div>
                )}
              </div>
              {!sortie.disponible && sortie.motif_indisponible && (
                <p
                  className="mt-1 text-xs text-muted-foreground"
                  data-testid={`cal-doc-sorties-motif-${sortie.code}`}
                >
                  {sortie.motif_indisponible}
                </p>
              )}
              {enCours === sortie.code && (
                <Attente texte={TEXTE_ATTENTE} className="mt-1 text-xs text-muted-foreground" data-testid="acal769-attente" />
              )}
              {pack && <ResultatPost resultat={resultatPack} />}
              <ErreursSortie erreurs={erreurs[sortie.code]} />
              <RetourRemise retour={retoursRemise?.[sortie.code]} code={sortie.code} />
            </div>
          )
  }
  // ACAL536 (voir plus bas) : le KML n'est pas servi par l'inventaire, il se range avec son public.
  const ligneKml = () => (
    <>
        {/* ACAL536 — niveau expert : le KML pour Google Earth, par
            `calepinageApi.calepinages.exportKml` (même porte d'approbation que
            le DXF côté serveur) ; sans entrée DXF servie, pas de bouton. */}
        {avecKml && (
          <div key="kml" className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-foreground">Export pour Google Earth (KML)</p>
            <PublicDeLaPiece code="kml" publics={publics} />
            <Button
              size="sm"
              variant="outline"
              disabled={!dxf.disponible}
              loading={enCours === 'kml'}
              onClick={() => onTelecharger({ code: 'kml' })}
              data-testid="cal-doc-bouton-kml"
            >
              Exporter pour Google Earth
            </Button>
            {enCours === 'kml' && <Attente texte={TEXTE_ATTENTE} className="text-xs text-muted-foreground" />}
            <ErreursSortie erreurs={erreurs.kml} />
          </div>
        )}
    </>
  )
  return (
    <div className="rounded-md border border-border/60 p-3" data-testid="cal-doc-sorties">
      <p className="text-sm font-medium text-foreground">Documents par destinataire</p>
      {groupes.map((groupe) => (
        <section key={groupe.cle} className="mt-3 space-y-2" data-testid={`cal-doc-groupe-${groupe.cle}`}>
          {groupe.libelle && <h3 className="text-sm font-semibold text-foreground">{groupe.libelle}</h3>}
          {groupe.codes.map((code) => {
            const document = documents.find((d) => d.code === code)
            if (document) return rendreDocument(document)
            const sortie = sorties.find((s) => s.code === code)
            return sortie ? carteSortie(sortie) : <Fragment key={code}>{ligneKml()}</Fragment>
          })}
        </section>
      ))}
    </div>
  )
}

/* ACAL1193 — `guide` : l'écran Documents GUIDÉ (`ColonneDocuments`, maquette `Documents.dc.html`) ; le
   panneau d'origine ci-dessous en reste la vue Expert (rendue en plus, sous la colonne, en mode
   expert seulement). Mêmes gestes, mêmes helpers, mêmes textes d'erreur dans les deux vues.
   Reprise de 9609fe480 — un AUTRE calepinage est un autre panneau (clé de montage = son identifiant) : `useResource`
   garde sa dernière lecture quand ses paramètres changent, et un échec de lecture de B laissait les cartes de A. */
export function PanneauDocuments(props) {
  const { id: idRoute } = useParams()
  const id = props.calepinageId ?? idRoute
  return <PanneauDocumentsDuCalepinage key={String(id)} {...props} />
}

function PanneauDocumentsDuCalepinage({
  calepinageId, builderApi = null, onRecharger = null, guide = false, enregistreLe = null,
}) {
  const [expert] = useModeExpert()
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute

  const { data, loading, error, refetch } = useResource(
    () => calepinageApi.calepinages.documents(id, LECTURE_LENTE), { id, enregistreLe }, OPTIONS_INVENTAIRE, // J6 : lecture lente
  ) // ACAL942 — relu à chaque enregistrement : les cartes (Schéma, Rapport d'étude…) ne restent pas sur l'inventaire d'avant

  // ACAL228 — l'inventaire `sorties/` (distinct de `documents/`). Une erreur
  // de ce second inventaire n'abat jamais le panneau : la section manque.
  // ACAL1931 — relu à chaque enregistrement (`enregistreLe`) : une conception changée n'est pas lue sur l'inventaire d'avant.
  const { data: inventaireSorties, error: erreurSorties, refetch: relireSorties } = useResource(
    () => calepinageApi.calepinages.sorties(id), { id, enregistreLe },
    { select: (r) => r?.data ?? null },
  )
  // Rejeu 16 — « Générer le devis » (201) calcule le résultat : les cartes se relisent seules (même annonce que l'atelier).
  useEffect(() => ecouterDevisGenere(id, () => { refetch(); relireSorties() }), [id, refetch, relireSorties])
  // L62A ACAL1721 c2b — l'affectation PUBLIÉE (`resultat/`), celle que lit l'export DXF : la carte DXF de l'écran guidé
  // ne promet la chaîne que si le fichier la porte. Lecture partagée (`relireResultatPartage`) et résultats publiés.
  // DOC-DEVIS-ENVOYE — lue aussi en Expert : elle porte le devis que le client a reçu.
  const [resultatServi, setResultatServi] = useState(null)
  const [echecResultat, setEchecResultat] = useState(false) // Lot 69 — une lecture ratée se dit, avec « Réessayer »
  const [relanceResultat, setRelanceResultat] = useState(0)
  useEffect(() => {
    if (!id) return undefined
    let vivant = true
    relireResultatPartage(id)
      .then((rep) => { if (vivant) { setResultatServi(rep?.data ?? null); setEchecResultat(false) } })
      .catch(() => { if (vivant) setEchecResultat(true) })
    const arret = ecouterResultat(id, (r) => { if (vivant && r) { setResultatServi(r); setEchecResultat(false) } })
    return () => { vivant = false; arret() }
  }, [id, enregistreLe, relanceResultat])
  // ACAL2155 — un changement de matériel ne change pas `enregistreLe` : les deux inventaires se relisent quand la fraîcheur
  // servie de la simulation, ou l'état « en recalcul » de la conception, change (sinon une carte reste « Prêt »).
  const empreinteFraicheur = resultatServi
    ? `${resultatServi.simulation_perimee === true}|${resultatServi.conception?.en_recalcul === true}|${resultatServi.simulation_automatique?.en_cours === true}` : null
  const derniereFraicheur = useRef(null)
  useEffect(() => {
    if (empreinteFraicheur === null) return
    if (derniereFraicheur.current !== null && derniereFraicheur.current !== empreinteFraicheur) { refetch(); relireSorties() }
    derniereFraicheur.current = empreinteFraicheur
  }, [empreinteFraicheur, refetch, relireSorties])
  const [enCoursSortie, setEnCoursSortie] = useState(null)
  const [enRemiseSortie, setEnRemiseSortie] = useState(null)
  const [erreursSorties, setErreursSorties] = useState({})
  const [resultatPack, setResultatPack] = useState(null)

  // `code` -> vrai pendant son téléchargement (plusieurs pièces peuvent attendre en même temps).
  const [enCours, setEnCours] = useState({})
  const marquerEnCours = (code, vrai) => setEnCours((precedent) => {
    if ((precedent[code] ?? false) === vrai) return precedent
    const suivant = { ...precedent }
    if (vrai) suivant[code] = vrai // `true`, ou 'fond' : préparation passée en arrière-plan (202)
    else delete suivant[code]
    return suivant
  })
  // Lot 69 — l'Aperçu d'une pièce en vol (code) : « Télécharger » reste occupé tant qu'il n'a pas répondu, et le
  // téléchargement relancé depuis la carte invalide celui qui tardait, POUR LA MÊME PIÈCE (`jetons`, un par code).
  const [apercuEnVol, setApercuEnVol] = useState(null)
  const jetons = useRef({})
  const enVol = useRef({}) // code -> vrai tant que SA requête de téléchargement n'a pas fini : un second geste n'en lance pas une autre
  // Les adresses d'aperçu à révoquer : leurs minuteries sont annulées au démontage (l'adresse est alors révoquée tout de suite).
  const revocations = useRef(new Set())
  useEffect(() => () => {
    for (const { minuterie, url } of revocations.current) { clearTimeout(minuterie); URL.revokeObjectURL(url) }
    revocations.current.clear()
  }, [])
  // ACAL2174 — panneau démonté : l'attente d'un document « en cours » s'arrête.
  const quitte = useRef(false)
  useEffect(() => {
    quitte.current = false
    return () => { quitte.current = true }
  }, [])
  const [erreurs, setErreurs] = useState({})
  // CALX28 — export/import du document de conception : 'export' | 'import' |
  // null, sa liste d'erreurs (`{champ,message}`, `champ` = chemin JSON du
  // premier défaut) et une confirmation de succès.
  const [enCoursConception, setEnCoursConception] = useState(null)
  const [erreurConception, setErreurConception] = useState(null)
  const [confirmationConception, setConfirmationConception] = useState(null)
  const [remplacementConception, setRemplacementConception] = useState(null)
  // CALX302/CALX320 — dépôt d'image : 'ombrage' | null pendant
  // l'appel, ses erreurs (`{champ,message}`) et le dernier dépôt RÉUSSI de
  // cette session (`{genre, deposeLe}`).
  const [enCoursImage, setEnCoursImage] = useState(null)
  const [erreursImage, setErreursImage] = useState(null)
  const [derniereImageDeposee, setDerniereImageDeposee] = useState(null)

  const parCode = useMemo(() => {
    const carte = new Map()
    for (const entree of data?.documents || []) carte.set(entree.code, entree)
    return carte
  }, [data])

  // ACAL223 — langue choisie par carte (état d'écran NON persisté : le défaut
  // est `data.langue` servi), résultat d'une carte POST, remise en cours.
  const [langues, setLangues] = useState({})
  const [resultatsPost, setResultatsPost] = useState({})
  const [enRemise, setEnRemise] = useState(null)
  const [retoursRemise, setRetoursRemise] = useState({})

  /** La langue d'une carte : une carte à deux langues suit le choix puis
      `data.langue` ; une carte française seule vaut toujours `fr`. */
  function langueDe(entree) {
    const admises = entree.langues || []
    if (admises.length < 2) return admises[0] || 'fr'
    if (langues[entree.code]) return langues[entree.code]
    return admises.includes(data?.langue) ? data.langue : admises[0]
  }

  /** `{langue}` transmis seulement aux cartes qui en proposent plusieurs. */
  function paramsDe(entree) {
    return (entree.langues || []).length > 1 ? { langue: langueDe(entree) } : undefined
  }

  /** Le nom de repli d'un fichier sans en-tête lisible : jamais un UUID de blob, jamais un nom sans extension. */
  const nomDeRepli = (code, extension = 'pdf') => `${String(code).replace(/_/g, '-')}-${id}.${extension}`

  /** Lance `geste` (l'appel de l'Aperçu) en marquant la pièce occupée, pour que « Télécharger » attende sa réponse. */
  async function pendantApercu(code, geste) {
    setApercuEnVol(code)
    try {
      return await geste()
    } finally {
      setApercuEnVol((courant) => (courant === code ? null : courant))
    }
  }

  async function telecharger(code) {
    const entree = parCode.get(code)
    if (!entree || enVol.current[code]) return
    enVol.current[code] = true
    const jeton = (jetons.current[code] ?? 0) + 1
    jetons.current[code] = jeton
    const courant = () => jeton === jetons.current[code]
    setErreurs((precedent) => ({ ...precedent, [code]: null }))
    marquerEnCours(code, true)
    try {
      const params = paramsDe(entree)
      if (entree.methode === 'POST') {
        // Le dossier de fin de chantier (seule pièce POST) ne lit aucun
        // `?langue=` : rien n'est transmis en query (D1 — un paramètre non
        // déclaré est refusé par le serveur).
        const reponse = await calepinageApi.calepinages.declencherDocument(entree.endpoint, undefined, OPTIONS_TELECHARGEMENT)
        setResultatsPost((precedent) => ({ ...precedent, [code]: reponse.data }))
      } else {
        // ACAL2174 — « en cours » (202) s'interroge jusqu'au fichier ; l'écran quitté, l'interrogation s'arrête.
        const reponse = await attendreLeDocument(() => (params
          ? calepinageApi.calepinages.telechargerDocument(entree.endpoint, params, OPTIONS_TELECHARGEMENT)
          : calepinageApi.calepinages.telechargerDocument(entree.endpoint, undefined, OPTIONS_TELECHARGEMENT)
        ), { abandon: () => quitte.current, enFond: () => { if (courant()) marquerEnCours(code, 'fond') } })
        // Cette même pièce relancée pendant que celui-ci tardait : seule la réponse du dernier appel livre un fichier.
        if (!courant() || !reponse) return
        downloadBlob(reponse.data, filenameFromResponse(reponse, nomDeRepli(code)))
      }
      await refetch()
    } catch (erreur) {
      if (!courant()) return
      const details = entree.methode === 'POST'
        ? await erreurDeComposition(erreur)
        : await erreurDeTelechargement(erreur, { delai: true })
      setErreurs((precedent) => ({ ...precedent, [code]: details }))
    } finally {
      enVol.current[code] = false
      if (courant()) marquerEnCours(code, false)
    }
  }

  // ACAL223 — l'autre format publié (`autres_formats[]`, ex. le DXF du plan de
  // câblage) : l'endpoint est celui du serveur, tel quel.
  async function telechargerAutreFormat(code, format) {
    setErreurs((precedent) => ({ ...precedent, [code]: null }))
    try {
      const reponse = await calepinageApi.calepinages.telechargerDocument(
        format.endpoint, undefined, OPTIONS_TELECHARGEMENT)
      downloadBlob(reponse.data, filenameFromResponse(reponse, nomDeRepli(code, format.format)))
    } catch (erreur) {
      const details = await erreurDeTelechargement(erreur, { delai: true })
      setErreurs((precedent) => ({ ...precedent, [code]: details }))
    }
  }

  // ACAL223 — l'aperçu HTML exact de la pièce, ouvert dans un nouvel onglet.
  async function apercu(code) {
    const entree = parCode.get(code)
    if (!entree) return
    return pendantApercu(code, () => lireApercu(code, entree))
  }

  async function lireApercu(code, entree) {
    setErreurs((precedent) => ({ ...precedent, [code]: null }))
    try {
      const reponse = await calepinageApi.calepinages.apercuDocument(
        id, code, { langue: langueDe(entree) })
      const url = URL.createObjectURL(new Blob([reponse.data], { type: 'text/html' }))
      window.open(url, '_blank', 'noopener')
    } catch (erreur) {
      const details = await erreurDeTelechargement(erreur)
      setErreurs((precedent) => ({ ...precedent, [code]: details }))
    }
  }

  // ACAL1723 — la carte « Schéma électrique » de l'écran guidé livre le schéma unifilaire dessiné (`sldPdf`) :
  // même état (`enCours`, `erreurs`) et mêmes textes d'erreur que les autres pièces, sous le code de sa carte.
  async function schemaPdf(carte, ouvrir) {
    const code = carte.code
    setErreurs((precedent) => ({ ...precedent, [code]: null }))
    marquerEnCours(code, true)
    // L'onglet s'ouvre TOUT DE SUITE, dans le geste du clic : après l'`await`, un bloqueur de fenêtres le refuserait.
    const onglet = ouvrir ? window.open('', '_blank') : null
    if (onglet) onglet.opener = null
    let url = null
    try {
      const reponse = await calepinageApi.calepinages.sldPdf(id, OPTIONS_TELECHARGEMENT)
      if (ouvrir) {
        url = URL.createObjectURL(new Blob([reponse.data], { type: 'application/pdf' }))
        if (onglet) onglet.location.href = url
        else window.open(url, '_blank', 'noopener') // bloqueur actif : dernier essai, jamais un échec muet
        const aRevoquer = url
        url = null
        const entreeRevocation = { url: aRevoquer, minuterie: null }
        entreeRevocation.minuterie = setTimeout(() => { // le temps que l'onglet lise le PDF
          revocations.current.delete(entreeRevocation)
          URL.revokeObjectURL(aRevoquer)
        }, 60000)
        revocations.current.add(entreeRevocation)
      } else {
        downloadBlob(reponse.data, filenameFromResponse(reponse, `calepinage-${id}-schema-unifilaire.pdf`))
      }
    } catch (erreur) {
      if (url) URL.revokeObjectURL(url)
      onglet?.close()
      const details = await erreurDeTelechargement(erreur, { delai: true })
      setErreurs((precedent) => ({ ...precedent, [code]: details }))
    } finally {
      marquerEnCours(code, false)
    }
  }

  // ACAL223 — la REMISE explicite (POST remettre-document) : crée la version
  // « Dernière version vN » ; l'inventaire est relu ensuite.
  async function remettre(code) {
    const entree = parCode.get(code)
    if (!entree) return
    setErreurs((precedent) => ({ ...precedent, [code]: null }))
    setRetoursRemise((precedent) => ({ ...precedent, [code]: REMISE_EN_COURS }))
    setEnRemise(code)
    try {
      const reponse = await calepinageApi.calepinages.remettreDocument(id, { code, langue: langueDe(entree) },
        OPTIONS_TELECHARGEMENT)
      setRetoursRemise((precedent) => ({ ...precedent, [code]: retourDeRemise(reponse?.data) }))
      await refetch()
    } catch (erreur) {
      setRetoursRemise((precedent) => ({ ...precedent, [code]: null }))
      const details = await erreurDeTelechargement(erreur, { delai: true })
      setErreurs((precedent) => ({ ...precedent, [code]: details }))
    } finally {
      setEnRemise(null)
    }
  }

  // ACAL228 — une sortie de `sorties/` : l'endpoint servi tel quel ; la
  // planche PNG rastérise `planche.svg` ICI (aucun rasteriseur serveur,
  // D-CAL10) ; le dossier technique est un POST qui range en GED.
  async function telechargerSortie(sortie) {
    const code = sortie.code
    setErreursSorties((precedent) => ({ ...precedent, [code]: null }))
    setEnCoursSortie(code)
    try {
      if (code === 'pack_technique') {
        const reponse = await calepinageApi.calepinages.composerPackTechnique(id, OPTIONS_TELECHARGEMENT)
        setResultatPack(reponse.data)
      } else if (code === 'kml') {
        const reponse = await calepinageApi.calepinages.exportKml(id, OPTIONS_TELECHARGEMENT)
        downloadBlob(reponse.data, filenameFromResponse(reponse, nomDeRepli(code, 'kml')))
      } else if (code === 'planche_png') {
        const reponse = await calepinageApi.calepinages.telechargerSortie(
          sortie.endpoint, undefined, OPTIONS_TELECHARGEMENT)
        const png = await svgTexteEnPng(await reponse.data.text())
        downloadBlob(png, `planche-calepinage-${id}.png`)
      } else {
        const reponse = await calepinageApi.calepinages.telechargerSortie(
          sortie.endpoint, undefined, OPTIONS_TELECHARGEMENT)
        downloadBlob(reponse.data, filenameFromResponse(reponse, nomDeRepli(code, sortie.format || 'pdf')))
      }
    } catch (erreur) {
      // R3-20 : plus jamais `erreur.message` brut (« timeout of 20000ms exceeded »).
      const details = (erreur?.response || erreur?.code === 'ECONNABORTED')
        ? await erreurDeTelechargement(erreur, { delai: true })
        : [{ champ: '', message: 'Opération impossible sur ce navigateur.' }]
      setErreursSorties((precedent) => ({ ...precedent, [code]: details }))
    } finally {
      setEnCoursSortie(null)
    }
  }

  // ACAL1193 — « Aperçu » d'une pièce PDF de `sorties/` : le MÊME téléchargement, ouvert dans un onglet.
  async function apercuSortie(sortie) {
    return pendantApercu(sortie.code, () => lireApercuSortie(sortie))
  }

  async function lireApercuSortie(sortie) {
    const code = sortie.code
    setErreursSorties((precedent) => ({ ...precedent, [code]: null }))
    try {
      const reponse = await calepinageApi.calepinages.telechargerSortie(
        sortie.endpoint, undefined, OPTIONS_TELECHARGEMENT)
      window.open(URL.createObjectURL(new Blob([reponse.data], { type: 'application/pdf' })), '_blank', 'noopener')
    } catch (erreur) {
      const details = await erreurDeTelechargement(erreur, { delai: true })
      setErreursSorties((precedent) => ({ ...precedent, [code]: details }))
    }
  }

  async function remettreSortie(sortie) {
    const code = sortie.code
    setErreursSorties((precedent) => ({ ...precedent, [code]: null }))
    setRetoursRemise((precedent) => ({ ...precedent, [code]: REMISE_EN_COURS }))
    setEnRemiseSortie(code)
    try {
      const reponse = await calepinageApi.calepinages.remettreDocument(id, { code }, OPTIONS_TELECHARGEMENT)
      setRetoursRemise((precedent) => ({ ...precedent, [code]: retourDeRemise(reponse?.data) }))
      await refetch()
    } catch (erreur) {
      setRetoursRemise((precedent) => ({ ...precedent, [code]: null }))
      const details = await erreurDeTelechargement(erreur, { delai: true })
      setErreursSorties((precedent) => ({ ...precedent, [code]: details }))
    } finally {
      setEnRemiseSortie(null)
    }
  }

  // CALX28 — exporte `roof_layout` TEL QUEL, en fichier JSON téléchargé (le
  // MÊME helper `downloadBlob` que tous les autres boutons de ce panneau :
  // jamais un second `URL.createObjectURL`).
  async function exporterConception() {
    setErreurConception(null)
    setConfirmationConception(null)
    setEnCoursConception('export')
    try {
      const reponse = await calepinageApi.calepinages.exporterConception(id)
      const contenu = JSON.stringify(reponse.data, null, 2)
      downloadBlob(
        new Blob([contenu], { type: 'application/json' }),
        `conception-calepinage-${id}.json`,
      )
    } catch (erreur) {
      setErreurConception(await erreurDeTelechargement(erreur))
    } finally {
      setEnCoursConception(null)
    }
  }

  // CALX28 — importe un document choisi par l'utilisateur. VALIDATION
  // STRICTE côté SERVEUR (jamais rejouée ici) : un document hors schéma
  // refuse en NOMMANT le CHEMIN JSON du premier défaut (`champ` —
  // `services/io_layout.py::valider_document`, `erreur.absolute_path`),
  // affiché ligne par ligne par `ErreursSortie`. Un JSON illisible (avant
  // même d'atteindre le serveur) l'est tout autant, sous le même régime.
  // AUCUN ÉTAT DE CE PANNEAU N'EST ÉCRASÉ tant que le serveur n'a pas
  // confirmé : sur refus, ni `confirmationConception` ni la sélection de
  // sortie précédente ne bougent.
  async function importerConception(fichier) {
    let document
    try {
      document = JSON.parse(await fichier.text())
    } catch {
      setConfirmationConception(null)
      setRemplacementConception(null)
      setErreurConception([{ champ: '<racine>', message: 'Le fichier n’est pas un JSON valide.' }])
      return
    }
    await envoyerConception(document)
  }

  // T4-X5-009 — `remplacerToit` n'est vrai qu'après le clic explicite
  // « Remplacer le toit par ce fichier » : le serveur refuse (409, rien
  // d'écrit) un document sans toit posé sur une conception qui en a un.
  async function envoyerConception(document, { remplacerToit = false } = {}) {
    setErreurConception(null)
    setConfirmationConception(null)
    setRemplacementConception(null)
    setEnCoursConception('import')
    try {
      const corps = remplacerToit ? { roof_layout: document, remplacer_toit: true } : document
      const reponse = await calepinageApi.calepinages.importerConception(id, corps)
      setConfirmationConception(reponse.data.inchange
        ? 'Conception importée — identique à celle déjà enregistrée (empreinte inchangée).'
        : 'Conception importée et enregistrée.')
      // ACAL23 — la conception SERVEUR vient de changer : la scène 3D la relit
      // (sinon « Enregistrer le calepinage » republierait la copie d'avant).
      if (!reponse.data.inchange && typeof onRecharger === 'function') await onRecharger()
    } catch (erreur) {
      const refus = erreur?.response
      if (refus?.status === 409 && refus.data?.confirmation_requise) {
        setRemplacementConception({ document, message: refus.data.roof_layout })
      } else {
        setErreurConception(await erreurDeTelechargement(erreur))
      }
    } finally {
      setEnCoursConception(null)
    }
  }

  // CALX302 — joint la carte de chaleur ACTIVE de l'atelier 3D. Jamais
  // d'exception non attrapée : `deposerCarteDeChaleur` rend toujours
  // `{ok, motif, erreurs?}`, régime IDENTIQUE aux autres boutons du panneau.
  async function joindreCarteDeChaleur() {
    setErreursImage(null)
    setEnCoursImage('ombrage')
    try {
      const resultat = await deposerCarteDeChaleur(id, builderApi)
      if (resultat.ok) {
        setDerniereImageDeposee({ genre: resultat.genre, deposeLe: resultat.deposeLe })
        await refetch() // ACAL223 — images[] à jour sans recharger la page
      } else {
        setErreursImage(resultat.erreurs || [{ champ: '', message: resultat.motif }])
      }
    } finally {
      setEnCoursImage(null)
    }
  }

  // P93-04 — la carte du schéma livre `schema-unifilaire.pdf/` : quand l'inventaire la dit en attente du calcul,
  // on demande à la source d'Électrique > Voir si le schéma se dessine déjà.
  const schemaEnAttente = guide && attendLeCalcul((data?.documents || []).find((d) => d.code === 'plan_cablage'))
  const [schemaDessine, setSchemaDessine] = useState(null) // `null` : jamais lu
  const [echecSchema, setEchecSchema] = useState(false)
  const [relanceSchema, setRelanceSchema] = useState(0)
  useEffect(() => {
    if (!schemaEnAttente || !id) return undefined
    let vivant = true
    calepinageApi.calepinages.schemaUnifilaire(id)
      .then((rep) => { if (vivant) { setSchemaDessine(Boolean(rep?.data?.svg)); setEchecSchema(false) } })
      .catch(() => { if (vivant) setEchecSchema(true) }) // Lot 69 — l'état déjà lu reste
    return () => { vivant = false }
  }, [schemaEnAttente, id, enregistreLe, relanceSchema])
  // ACAL942 — une relecture (après un enregistrement, une remise…) ne vide jamais la liste déjà lue : l'attente et l'erreur
  // ne remplacent l'écran que tant qu'il n'y a encore RIEN à montrer.
  if (loading && !data) return <Spinner />
  if (error && !data) return <ErreurInventaire message={error} onReessayer={refetch} />

  const documents = data?.documents || []
  // Lot 69 — le serveur dit lui-même si le DXF porte les chaînes (`sorties/` › `dxf_porte_les_chaines`) ; sans la clé,
  // la lecture de l'affectation publiée (`resultat/`, lue à l'écran guidé seulement) reste le repli. Inconnu (`null`) :
  // la vue Expert ne dit rien de plus que la pièce servie.
  const chainesServies = typeof inventaireSorties?.dxf_porte_les_chaines === 'boolean'
    ? inventaireSorties.dxf_porte_les_chaines : (guide ? chainesDansLeDxf(resultatServi) : null)
  const cartes = cartesGuide(documents, inventaireSorties?.sorties,
    {
      sortiesIllisibles: Boolean(erreurSorties) && !inventaireSorties,
      chainesDansLeDxf: chainesServies === true,
      enRecalcul: resultatServi?.conception?.en_recalcul === true,
      simulationEnCours: resultatServi?.simulation_automatique?.en_cours === true,
      causeSansChaine: inventaireSorties?.dxf_sans_chaines_cause ?? null,
      motifSansChaine: inventaireSorties?.dxf_sans_chaines_motif ?? null,
      schemaDessine: schemaEnAttente && schemaDessine === true,
      schemaUnifilaire: data?.schema_unifilaire ?? null, // P94-06
      co2Omis: data?.co2_omis ?? null, // D-ACAL-374
    })
  const carteDxf = chainesServies === null ? null : (cartes.find((c) => c.cle === 'dxf') ?? null)

  // Lot 69 — relecture ratée : le dernier inventaire lu reste à l'écran, dit « pas à jour » ; celui des plans
  // et exports jamais lu se dit aussi, avec « Réessayer » (ses cartes restent, grisées).
  const avisLecture = (
    <>
      {error ? <AvisLectureEnEchec perimee message={error} onReessayer={refetch} testId="cal-doc-perime" /> : null}
      {erreurSorties ? (
        <AvisLectureEnEchec perimee={Boolean(inventaireSorties)} message={MOTIF_SORTIES_ILLISIBLES}
          onReessayer={relireSorties} testId="cal-doc-sorties-illisibles" />
      ) : null}
      {schemaEnAttente && echecSchema ? (
        <AvisLectureEnEchec perimee={schemaDessine !== null} message="Le schéma électrique n’a pas pu être lu."
          onReessayer={() => setRelanceSchema((n) => n + 1)} testId="cal-doc-schema-illisible" />
      ) : null}
      {echecResultat ? (
        <AvisLectureEnEchec perimee={resultatServi !== null} message="Le résultat du calcul n’a pas pu être lu."
          onReessayer={() => setRelanceResultat((n) => n + 1)} testId="cal-doc-resultat-illisible" />
      ) : null}
    </>
  )

  const vueExpert = (
    <Card className="flex flex-col gap-3 p-4" data-testid="cal-doc-panneau">
      <h2 className="text-base font-semibold">Documents</h2>
      {guide ? null : avisLecture}
      {guide ? null : <DevisEnvoye resultat={resultatServi} className="text-sm text-foreground" />}
      {data?.layout_hash && (
        <p className="text-xs text-muted-foreground" data-testid="cal-doc-empreinte">
          Empreinte de la conception : <code>{data.layout_hash.slice(0, 12)}</code>
          {data.version_moteur ? ` · moteur ${data.version_moteur}` : ''}
        </p>
      )}
      {documents.length === 0 && (
        <p className="text-sm text-muted-foreground" data-testid="cal-doc-vide">
          Aucun document disponible pour l’instant.
        </p>
      )}
      {data?.co2_omis?.motif && (
        <p className="text-xs text-muted-foreground" data-testid="cal-doc-co2-omis">
          {data.co2_omis.motif} <LienDAvis lien={LIEN_REGLAGE_CO2} testId="cal-doc-co2-lien" />
        </p>
      )}
      {/* ACAL228 — les inventaires `documents/` et `sorties/` en une liste, groupée par public (D107-9). */}
      <SectionSorties
        sorties={inventaireSorties?.sorties}
        publics={data?.publics}
        documents={documents}
        rendreDocument={(entree) => (
            <CarteDocument
              key={entree.code}
              publics={data?.publics}
              entree={entree}
              calepinageId={id}
              enCours={Boolean(enCours[entree.code])}
              enFond={enCours[entree.code] === 'fond'}
              onTelecharger={() => telecharger(entree.code)}
              erreurs={erreurs[entree.code]}
              langue={langueDe(entree)}
              onLangue={(l) => setLangues((precedent) => ({ ...precedent, [entree.code]: l }))}
              onRemettre={() => remettre(entree.code)}
              enRemise={enRemise === entree.code}
              onApercu={() => apercu(entree.code)}
              onAutreFormat={(format) => telechargerAutreFormat(entree.code, format)}
              resultatPost={resultatsPost[entree.code]}
              retourRemise={retoursRemise[entree.code]}
            />
        )}
        enCours={enCoursSortie}
        enRemise={enRemiseSortie}
        erreurs={erreursSorties}
        retoursRemise={retoursRemise}
        resultatPack={resultatPack}
        onTelecharger={telechargerSortie}
        onRemettre={remettreSortie}
        onApercu={apercuSortie}
        carteDxf={carteDxf}
      />
      {/* CALX28 — HORS inventaire (aucun document ne le déclare) : toujours
          visible, jamais gouverné par `disponible`. */}
      <SectionConception
        enCours={enCoursConception}
        erreurs={erreurConception}
        confirmation={confirmationConception}
        remplacement={remplacementConception}
        onRemplacer={() => envoyerConception(remplacementConception.document, { remplacerToit: true })}
        onAnnulerRemplacement={() => setRemplacementConception(null)}
        onExporter={exporterConception}
        onImporter={importerConception}
      />
      {/* CALX302/CALX320 — HORS inventaire, comme `SectionConception`
          ci-dessus. */}
      <SectionImages
        builderApi={builderApi}
        enCours={enCoursImage}
        erreurs={erreursImage}
        deposeLe={derniereImageDeposee}
        images={data?.images}
        onDeposerCarteDeChaleur={joindreCarteDeChaleur}
      />
    </Card>
  )
  if (!guide) return vueExpert

  const estDocument = (carte) => carte.source === 'document'
  return (
    <>
      {avisLecture}
      <ColonneDocuments
        calepinageId={id}
        cartes={cartes}
        enregistreLe={enregistreLe}
        devisEnvoye={<DevisEnvoye resultat={resultatServi} className="cdoc-sous" />}
        enCoursDe={(c) => (estDocument(c) ? Boolean(enCours[c.code]) : enCoursSortie === c.code)}
        enFondDe={(c) => estDocument(c) && enCours[c.code] === 'fond'}
        apercuEnVolDe={(c) => apercuEnVol === c.code}
        erreursDe={(c) => (estDocument(c) ? erreurs[c.code] : erreursSorties[c.code])}
        publics={data?.publics}
        onTelecharger={(c) => {
          if (c.livre === 'schema_unifilaire') return schemaPdf(c, false) // ACAL1723
          return estDocument(c) ? telecharger(c.code) : telechargerSortie(c.entree)
        }}
        onApercu={(c) => {
          if (c.livre === 'schema_unifilaire') return schemaPdf(c, true) // ACAL1723
          return c.apercu === 'html' ? apercu(c.code) : apercuSortie(c.entree)
        }}
        // ACAL1726 — la première page réelle d'une pièce à aperçu HTML : le MÊME appel que « Aperçu », lu sans erreur affichée.
        chargerHtml={(c) => calepinageApi.calepinages
          .apercuDocument(id, c.code, { langue: langueDe(c.entree) }).then((r) => r.data)}
        // ACAL1726 — la première page du VRAI PDF d'une pièce de `sorties/` : les mêmes octets que « Télécharger » ;
        // R52 — le schéma aussi (les octets de `sldPdf`, ceux de son « Télécharger ») : un refus du serveur laisse le
        // modèle de page, sans erreur à l'écran (l'aperçu n'est qu'un coup d'œil). Le DXF garde le modèle de page.
        chargerPdf={async (c) => {
          if (c.livre === 'schema_unifilaire') return (await calepinageApi.calepinages.sldPdf(id, OPTIONS_TELECHARGEMENT))?.data ?? null
          if (estDocument(c) || c.livre || c.entree?.format !== 'pdf' || !c.entree?.endpoint) return null
          const reponse = await calepinageApi.calepinages.telechargerSortie(c.entree.endpoint, undefined, OPTIONS_TELECHARGEMENT)
          return reponse?.data ?? null
        }}
      />
      {expert ? vueExpert : null}
    </>
  )
}

/* Niveau EXPERT de l'onglet Documents : le panneau d'origine, précédé du même « Prêt à envoyer ? » que
   l'écran guidé (les contrôles ne dépendent pas du niveau). Sans « Générer le devis » : le bouton du rail
   n'est relayé qu'à l'écran guidé. C'est l'export PAR DÉFAUT de ce fichier : le registre `atelier/onglets.js`
   le monte via `P_PanneauDocuments` de `panneauxAtelier.js` (la garde des onglets testés ne lit que
   `export { default as P_X } from`), et son test est le voisin `PanneauDocuments.test.jsx`. Le panneau nu
   reste l'export NOMMÉ `PanneauDocuments` (écran guidé `EtapeDocuments`, qui a son propre « Prêt à envoyer ? »). */
export default function DocumentsExpert({ calepinageId, builderApi, onRecharger, enregistreLe = null }) {
  return (
    <div data-testid="cal-documents-expert" className="space-y-4">
      <PretAEnvoyer calepinageId={calepinageId} testIdCompte="cal-documents-synthese" groupes />
      <PanneauDocuments
        calepinageId={calepinageId}
        builderApi={builderApi}
        onRecharger={onRecharger}
        enregistreLe={enregistreLe}
      />
    </div>
  )
}
