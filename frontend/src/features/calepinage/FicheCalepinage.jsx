import { useEffect, useState } from 'react'
import { messageRefus, refusServeur } from './commun/refusServeur'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import calepinageApi from '../../api/calepinageApi'
import { ecrireOuRetrouver, estDelaiDepasse, MESSAGE_ENREGISTREMENT_EXPIRE } from './delaiReseau'
import { urlFichierCalepinage } from '../../lib/calage/fichierCalepinage'
import { useIsAdmin } from '../../hooks/useHasPermission'
import AssigneePicker from '../../components/AssigneePicker'
import CustomFieldsInput from '../../components/CustomFieldsInput'
import customFieldsApi from '../../api/customFieldsApi'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import SelecteurRattachement from './SelecteurRattachement'
import useUtilisateursAssignables from './useUtilisateursAssignables'
import { dateHeureMaroc } from '../../lib/format'
// CALX344 — les étiquettes libres (records.Tag), lues/posées/retirées par la
// porte `etiquettes/` (CALX343) : un composant à part, monté sous la fiche.
import Etiquettes from './Etiquettes'

/* ============================================================================
   CAL17 (moitié écran) — LA FICHE D'UN CALEPINAGE, en un seul appel.
   ----------------------------------------------------------------------------
   La moitié SERVEUR existe (`views/calepinages.py::detail_calepinage`, forme
   figée par `contract_samples/calepinage_detail.json`, `forme_serveur:
   complete`). Sans cette moitié-ci, l'agrégat serait servi et lu par PERSONNE :
   l'écran afficherait le statut et ignorerait les dix-neuf autres clés — le
   commercial ne saurait ni quelle version il regarde, ni combien de variantes
   attendent d'être simulées, ni qui en est responsable.

   CE COMPOSANT NE CALCULE RIEN. Chaque valeur vient de l'agrégat, telle quelle.
   Le test jumeau PARCOURT les clés du contrat et exige un rendu pour CHACUNE :
   le jour où le serveur en ajoute une, l'écran rougit au lieu de l'ignorer en
   silence pendant des mois.

   DISCIPLINE DU NULL, celle du contrat lui-même : une grandeur NON MESURÉE vaut
   `null`, jamais `0` — publier un zéro ferait lire « aucune version » là où
   rien n'a encore été enregistré. L'écran rend donc « — », et n'écrit JAMAIS un
   chiffre à la place de l'inconnu.
   ========================================================================== */

/** CIQ136 — libellés des assureurs du contrat `calepinage_detail.json`. */
const ASSUREURS = {
  fm_global: 'FM Global',
  apsad: 'APSAD',
  autre: 'Autre assureur',
}

/** R81 — d'où vient l'épingle du site, en mots (`contexte_geographique.source`). Mêmes mots que le rapport du site
 *  (`services/rapport/site.py`). Une provenance que l'écran ne sait pas nommer reste une phrase en clair : jamais le code. */
const PROVENANCES_EPINGLE = {
  lead_roof_point: 'épingle posée par le client',
  lead_gps: 'coordonnées GPS du lead',
}

/** Une valeur du serveur, ou le tiret de l'inconnu. Jamais un zéro de repli. */
function texte(brut) {
  if (brut === null || brut === undefined || brut === '') return '—'
  return String(brut)
}

/** ACAL406 — une valeur de champ personnalisé en mots : Oui/Non, jamais de JSON
 *  (un objet imbriqué devient des lignes « clé : valeur »). */
function rendreValeurChamp(valeur) {
  if (typeof valeur === 'boolean') return valeur ? 'Oui' : 'Non'
  if (valeur !== null && typeof valeur === 'object') {
    return Object.entries(valeur).map(([k, v]) => (
      <div key={k} className="ml-3">{k} : {rendreValeurChamp(v)}</div>
    ))
  }
  return texte(valeur)
}

/** Un horodatage ISO tel que le serveur le sert, en date lisible. */
function moment(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? String(iso) : dateHeureMaroc(d)
}

function Champ({ cle, label, children, large = false }) {
  return (
    <div className={large ? 'col-span-full' : undefined} data-testid={`cal-fiche-${cle}`}>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm text-foreground">{children}</dd>
    </div>
  )
}

/** Une personne de l'agrégat (`{id, nom_complet}`) — ou l'inconnu. */
function personne(p) {
  return texte(p?.nom_complet)
}

/* ============================================================================
   CALX26 — ARCHIVER / RESTAURER, branchés sur les portes QUI EXISTENT.
   ----------------------------------------------------------------------------
   `views/archivage.py` sert `POST archiver/` et `POST restaurer-corbeille/`
   (CAL208, corbeille plateforme `apps.trash`) depuis leur livraison, et AUCUN
   écran ne les appelait : une porte sans consommateur se périme en silence.

   L'ÉTAT ARCHIVÉ vient du design-context de l'atelier (`contexte.archive`,
   reçu en `archiveServie`) : l'agrégat CAL17 n'en publie aucun drapeau. La
   réponse des deux actions devance la relecture demandée à l'atelier
   (`onArchivage`), qui met le reste de l'écran en lecture seule sans
   rechargement de la page.
   ========================================================================== */

/** Le refus du SERVEUR, tel quel, et le champ qu'il NOMME.
 *
 * Les deux actions rendent `{<champ>: "<motif>"}` (400) ou
 * `{detail: "…"}` (404) : on garde le motif mot pour mot et on retombe sur le
 * geste concerné quand le serveur n'a nommé aucun champ. Jamais un
 * « non enregistré » générique (règle fondateur du 08/09/2026).
 */
function refusDuGeste(erreur, geste) {
  // ACAL279 — LE décodeur commun (l'enveloppe `error` n'est jamais un motif).
  return {
    geste,
    message: messageRefus(erreur, "Le serveur n’a rendu aucun motif : rien n’a été modifié."),
  }
}

const LIBELLE_GESTE = { archiver: 'Archiver', restaurer: 'Restaurer' }

/* Après un délai dépassé, « archivé » se relit sur `design-context/` › `raison_lecture_seule` (la phrase du serveur
   commence par « Calepinage archivé ») ; une réponse sans cette clé ne prouve rien. */
const relireArchive = (id) => async () => calepinageApi.calepinages.designContext(id)
const ditArchive = (attendu) => (lu) => typeof lu.raison_lecture_seule === 'string'
  && lu.raison_lecture_seule.startsWith('Calepinage archivé') === attendu

/** Une copie restée sans réponse ne se relit pas et ne se renvoie pas : rien ne dit sûrement si elle existe. */
const COPIE_INCERTAINE = 'Le serveur n’a pas répondu : la copie a peut-être été créée. Vérifiez la liste des calepinages '
  + 'avant de recommencer.'

/* ============================================================================
   CALX33 — RENOMMER UN CALEPINAGE APRÈS SA CRÉATION.
   ----------------------------------------------------------------------------
   `CalepinageNouveau.jsx` posait le nom UNE fois, à la création, et
   `calepinages.update` (fabrique CRUD, CAL33) n'avait AUCUN appelant : un nom
   mal tapé restait mal tapé pour la vie du calepinage.

   LE CHAMP SERVEUR S'APPELLE `titre`, LA CLÉ DE L'AGRÉGAT `nom`. Le détail
   CAL17 publie `nom` (`views/calepinages.py:823` le dérive de `titre`) mais
   le sérialiseur d'écriture (`CalepinageSerializer.Meta.fields`) ne connaît
   que `titre` : le PATCH part donc sur `titre`, et le refus qui revient le
   nomme sous CE nom — on le rend sous le champ « Nom », jamais ailleurs.
   ========================================================================== */

//: Le nom du champ d'ÉCRITURE côté serveur (jamais `nom`, qui est la clé de
//: lecture de l'agrégat).
const CHAMP_NOM = 'titre'

/** Le refus d'un PATCH DRF, ramené au message du champ demandé. */
function refusChamp(erreur, champ) {
  // ACAL279 — le motif DU champ demandé, sinon le motif du refus (commun).
  const { message, champs } = refusServeur(erreur)
  return champs[champ] || message || "Le serveur n’a rendu aucun motif : rien n’a été enregistré."
}

export default function FicheCalepinage({ detail, onRelire, lectureSeule = false, archiveServie = false, onArchivage = null }) {
  // CALX26 — la confirmation en DEUX TEMPS : un premier clic explique ce que
  // l'archivage fait, le second l'exécute. Jamais un archivage au clic seul.
  const [confirmation, setConfirmation] = useState(false)
  // L'état SERVI par l'atelier (`contexte.archive`) fait foi ; le geste fait ici le devance jusqu'à sa relecture.
  const [geste, setGeste] = useState(null)
  if (geste && geste.servi !== archiveServie) setGeste(null)
  const archive = geste ? geste.valeur : archiveServie
  const setArchive = (valeur) => setGeste({ servi: archiveServie, valeur })
  // R92-03 — empreinte et versions sont des champs internes : l'administration seule les lit.
  const interne = useIsAdmin()
  const [enCours, setEnCours] = useState(false)
  const [refus, setRefus] = useState(null)
  // CALX33 — le nom éditable sur place. `nomLocal` reste `null` tant que rien
  // n'a été enregistré : l'écran affiche alors le nom SERVI, jamais une copie.
  const [edition, setEdition] = useState(false)
  const [saisie, setSaisie] = useState('')
  const [nomLocal, setNomLocal] = useState(null)
  const [refusNom, setRefusNom] = useState(null)
  /* CALX42 — le drapeau « modèle ». `null` = INCONNU, et tant qu'il l'est
     aucune bascule n'est proposée : l'agrégat CAL17 ne publie pas ce drapeau
     (il vit sur un `records.Tag`, CAL199), donc l'écran le LIT à la seule
     source qui existe — `GET calepinages/modeles/` — au lieu d'en supposer
     un état. */
  const [estModele, setEstModele] = useState(null)
  const [refusModele, setRefusModele] = useState(null)
  /* CALX35 — la duplication. La boîte de confirmation ÉNUMÈRE ce que la copie
     laisse derrière elle AVANT de dupliquer : OpenSolar publie la même liste
     pour sa duplication de projet, et c'est la seule façon qu'un commercial
     ne découvre pas après coup que l'historique n'a pas suivi. */
  const [confirmationCopie, setConfirmationCopie] = useState(false)
  const [avecVariantes, setAvecVariantes] = useState(true)
  const [refusCopie, setRefusCopie] = useState(null)
  // ACAL188 (D-ACAL-12) — la CIBLE de la copie (lead ou client) ; le refus
  // « créez une variante » (409) s'affiche SOUS le champ lead.
  const [cibleCopie, setCibleCopie] = useState({ lead: null, client: null })
  const [refusCibleCopie, setRefusCibleCopie] = useState(null)
  // ACAL181 — le rattachement (lead, client, responsable) éditable : l'erreur
  // du serveur s'affiche SOUS le champ fautif, et le détail est RELU (aucun
  // état local seul : l'écran affiche ce que le serveur sert).
  const [refusRattachement, setRefusRattachement] = useState(null)
  // ACAL294 — la SAISIE des champs personnalisés (registre `customfields`,
  // module « calepinage ») : `null` = rien touché, la valeur servie fait foi.
  const [champsPerso, setChampsPerso] = useState(null)
  const [refusChampsPerso, setRefusChampsPerso] = useState(null)
  // ACAL406 — libellés des définitions ACTIVES (lecture, même sans droit
  // d'écriture) ; absente ou inactive ⇒ le code est montré.
  const [libellesChamps, setLibellesChamps] = useState({})
  useEffect(() => {
    let vivant = true
    lireToutesLesPages((p) => customFieldsApi.getDefs('calepinage', p)).then((defs) => {
      if (!vivant) return
      setLibellesChamps(Object.fromEntries(
        defs.filter((d) => d.actif).map((d) => [d.code, d.libelle])))
    }).catch(() => {})
    return () => { vivant = false }
  }, [])
  const identifiant = detail?.id ?? null
  const peutModifier = detail?.permissions?.peut_modifier === true
  const naviguer = useNavigate()
  // C108-4 — « Versions N » ouvre l'historique, guidé comme Expert ; les autres paramètres (`?mode=`) restent.
  const [parametres] = useSearchParams()
  const versVersions = new URLSearchParams(parametres)
  versVersions.set('onglet', 'versions')

  useEffect(() => {
    if (!identifiant) return undefined
    const lire = calepinageApi?.calepinages?.modeles
    if (typeof lire !== 'function') return undefined
    let annule = false
    Promise.resolve(lire())
      .then((res) => {
        if (annule) return
        const brut = res?.data
        const liste = Array.isArray(brut) ? brut : (brut?.results ?? [])
        setEstModele(liste.some((ligne) => ligne?.id === identifiant))
      })
      // Drapeau NON LU : il reste inconnu, et aucune bascule n'est offerte.
      .catch(() => { if (!annule) setEstModele(null) })
    return () => { annule = true }
  }, [identifiant])

  const responsables = useUtilisateursAssignables(
    Boolean(identifiant && peutModifier), identifiant, detail?.lead?.id ?? null)

  if (!detail) return null

  const versions = detail.versions ?? {}
  const variantes = detail.variantes ?? {}
  const image = detail.image ?? {}
  const geo = detail.contexte_geographique ?? {}
  const contraintes = detail.contraintes_site ?? {}
  const permissions = detail.permissions ?? {}

  // Les gestes AUTORISÉS, nommés par le serveur. On liste ce qui est permis :
  // une permission refusée n'a pas à être annoncée comme une interdiction.
  // FERMETURE — atelier en lecture seule : la conception ne se modifie pas, aucune variante ne s'y retient.
  const gestes = [
    permissions.peut_modifier && !lectureSeule ? 'modifier' : null,
    permissions.peut_retenir_variante && !lectureSeule ? 'retenir une variante' : null,
    // ACAL120 — « supprimer » n'existe pas (DELETE ⇒ 405) : le geste est
    // ARCHIVER, même prédicat que le serveur.
    permissions.peut_supprimer ? 'archiver' : null,
  ].filter(Boolean)

  // `peut_modifier` EST `calepinage_gerer` côté serveur
  // (`views/calepinages.py::_permissions`) — la permission que les deux
  // actions exigent (`PeutGererCalepinage`). Sans elle, aucun geste d'écriture
  // n'est proposé : une permission refusée ne s'annonce pas en bouton grisé.
  const peutGerer = permissions.peut_modifier === true
  const archivable = permissions.peut_supprimer === true

  /* ACAL294 — enregistre les champs personnalisés par la même porte que le
     reste de la fiche (PATCH du calepinage) ; le refus 400 du serveur (champ
     hors définition, type faux) est rendu SOUS le bloc, jamais avalé. */
  const enregistrerChampsPerso = async () => {
    setEnCours(true)
    setRefusChampsPerso(null)
    try {
      await calepinageApi.calepinages.update(detail.id, { custom_data: champsPerso })
      setChampsPerso(null)
      onRelire?.()
    } catch (erreur) {
      // Un refus par code (`{custom_data: {code: [motif]}}`) NOMME le champ par SON libellé (sinon : le motif seul).
      const parCode = erreur?.response?.data?.custom_data
      setRefusChampsPerso(parCode && typeof parCode === 'object' && !Array.isArray(parCode)
        ? Object.entries(parCode)
          .map(([code, motif]) => `${libellesChamps[code] ? `${libellesChamps[code]} : ` : ''}${[].concat(motif).join(' ')}`).join(' · ')
        : refusChamp(erreur, 'custom_data'))
    } finally {
      setEnCours(false)
    }
  }

  const rattacher = async (champ, valeur) => {
    setEnCours(true)
    setRefusRattachement(null)
    try {
      await calepinageApi.calepinages.update(detail.id, { [champ]: valeur })
      onRelire?.()
    } catch (erreur) {
      const corps = erreur?.response?.data
      setRefusRattachement({
        champ,
        message: refusChamp(erreur, champ),
        existant: corps && typeof corps === 'object'
          ? (corps.calepinage_existant ?? null) : null,
      })
    } finally {
      setEnCours(false)
    }
  }

  const erreurRattachement = (champ) => (
    refusRattachement && refusRattachement.champ === champ ? (
      <span className="mt-1 block text-xs text-destructive" role="alert"
        data-testid={`cal-fiche-${champ}-erreur`}>
        {refusRattachement.message}
        {refusRattachement.existant ? (
          <>
            {' '}
            <Link to={`/calepinage/${refusRattachement.existant}`}
              className="underline" data-testid="cal-fiche-lead-ouvrir-existant">
              Ouvrir l’existant
            </Link>
          </>
        ) : null}
      </span>
    ) : null
  )

  const rattachementEditable = peutGerer && !archive

  const lancerArchivage = async () => {
    if (!confirmation) {
      setRefus(null)
      setConfirmation(true)
      return
    }
    setEnCours(true)
    setRefus(null)
    try {
      await ecrireOuRetrouver(
        async () => calepinageApi.calepinages.archiver(detail.id),
        relireArchive(detail.id), ditArchive(true))
      setConfirmation(false)
      setArchive(true)
      onArchivage?.()
    } catch (erreur) {
      setRefus(estDelaiDepasse(erreur) ? { geste: 'archiver', message: MESSAGE_ENREGISTREMENT_EXPIRE }
        : refusDuGeste(erreur, 'archiver'))
    } finally {
      setEnCours(false)
    }
  }

  const lancerRestauration = async () => {
    setEnCours(true)
    setRefus(null)
    try {
      await ecrireOuRetrouver(
        async () => calepinageApi.calepinages.restaurerCorbeille(detail.id),
        relireArchive(detail.id), ditArchive(false))
      setArchive(false)
      onArchivage?.()
    } catch (erreur) {
      setRefus(estDelaiDepasse(erreur) ? { geste: 'restaurer', message: MESSAGE_ENREGISTREMENT_EXPIRE }
        : refusDuGeste(erreur, 'restaurer'))
    } finally {
      setEnCours(false)
    }
  }

  const nomAffiche = nomLocal === null ? detail.nom : nomLocal

  const ouvrirEdition = () => {
    setRefusNom(null)
    setSaisie(nomAffiche ?? '')
    setEdition(true)
  }

  const enregistrerNom = async () => {
    const propre = (saisie || '').trim()
    // REFUS AVANT ENVOI : un nom vide n'est pas une requête à faire au
    // serveur, c'est une saisie à corriger — et le champ le dit lui-même.
    if (!propre) {
      setRefusNom('Le nom ne peut pas être vide : saisissez-en un, ou annulez.')
      return
    }
    setEnCours(true)
    setRefusNom(null)
    try {
      await ecrireOuRetrouver(
        async () => calepinageApi.calepinages.update(detail.id, { [CHAMP_NOM]: propre }, { silencieuxExpiration: true }),
        async () => calepinageApi.calepinages.get(detail.id),
        (lu) => lu[CHAMP_NOM] === propre,
      )
      setNomLocal(propre)
      setEdition(false)
    } catch (erreur) {
      setRefusNom(estDelaiDepasse(erreur) ? MESSAGE_ENREGISTREMENT_EXPIRE : refusChamp(erreur, CHAMP_NOM))
    } finally {
      setEnCours(false)
    }
  }

  const basculerModele = async () => {
    setEnCours(true)
    setRefusModele(null)
    const porte = estModele
      ? calepinageApi.calepinages.demarquerModele
      : calepinageApi.calepinages.marquerModele
    try {
      await ecrireOuRetrouver(
        async () => porte(detail.id),
        async () => calepinageApi.calepinages.modeles(),
        (lu) => {
          const liste = Array.isArray(lu) ? lu : lu.results
          return Array.isArray(liste) && liste.some((ligne) => ligne?.id === detail.id) === !estModele
        })
      setEstModele(!estModele)
    } catch (erreur) {
      setRefusModele(estDelaiDepasse(erreur) ? MESSAGE_ENREGISTREMENT_EXPIRE : refusChamp(erreur, 'modele'))
    } finally {
      setEnCours(false)
    }
  }

  // ACAL188 — un calepinage OUVERT d'un lead (ni modèle, ni archivé) ne se
  // duplique que vers un AUTRE lead ou client : la même toiture se décline
  // en variante (D-ACAL-12, refus serveur 409 sinon).
  const cibleExigee = Boolean(detail?.lead) && !archive && estModele !== true

  const lancerDuplication = async () => {
    setRefusCopie(null)
    setRefusCibleCopie(null)
    if (cibleExigee && !cibleCopie.lead && !cibleCopie.client) {
      setRefusCibleCopie('Choisissez le lead ou le client de la copie.')
      return
    }
    setEnCours(true)
    try {
      const corps = { avec_variantes: avecVariantes }
      if (cibleCopie.lead) corps.lead = Number(cibleCopie.lead)
      if (cibleCopie.client) corps.client = Number(cibleCopie.client)
      const res = await calepinageApi.calepinages.dupliquer(detail.id, corps, { suppressErrorToast: true })
      const copie = res?.data?.calepinage ?? null
      setConfirmationCopie(false)
      // « Le bouton ouvre la copie » : l'atelier du NOUVEAU calepinage.
      if (copie) naviguer(`/calepinage/${copie}`)
    } catch (erreur) {
      if (!erreur?.response) {
        setRefusCopie(COPIE_INCERTAINE)
      } else if (erreur.response.status === 409 || erreur.response.data?.lead) {
        setRefusCibleCopie(refusChamp(erreur, 'lead'))
      } else {
        setRefusCopie(refusChamp(erreur, 'calepinage'))
      }
    } finally {
      setEnCours(false)
    }
  }

  const styleBouton = 'inline-flex items-center gap-2 border border-brass-400 '
    + 'px-5 py-3 text-base font-bold text-primary-text '
    + 'disabled:cursor-not-allowed disabled:opacity-60'

  return (
    <div data-testid="cal-fiche-bloc">
      {/* LE BANDEAU QUI COUPE LES GESTES D'ÉCRITURE. Tant qu'il est là, le
          seul bouton offert est « Restaurer ». */}
      {archive && (
        <div className="mt-5 border border-brass-400/40 p-3"
          data-testid="cal-fiche-bandeau-archive" role="status">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Calepinage archivé</p>
          <p className="mt-1 text-sm text-foreground">
            Ce calepinage est dans la corbeille : il ne figure plus dans les
            listes et aucune modification n’est possible. La restauration le
            remet à l’identique.
          </p>
        </div>
      )}

      {/* CALX33 — LE BANDEAU QUI NOMME LE CHAMP FAUTIF. Il ne remplace pas le
          message sous le champ : il le double en haut de la fiche, pour qu'un
          refus ne passe jamais inaperçu. */}
      {refusNom && (
        <div className="mt-5 border border-alert-300/40 p-3"
          data-testid="cal-fiche-bandeau-nom" role="alert">
          <p className="text-xs font-semibold uppercase tracking-wide text-destructive">Nom</p>
          <p className="mt-1 text-sm text-destructive">{refusNom}</p>
        </div>
      )}

      {peutGerer && (
        <div className="mt-5 flex flex-wrap items-start gap-3"
          data-testid="cal-fiche-actions">
          {archive ? (
            <button type="button" className={styleBouton} disabled={enCours}
              data-testid="cal-fiche-restaurer" onClick={lancerRestauration}>
              Restaurer
            </button>
          ) : (
            <>
              {/* ACON31 — le serveur sert `peut_supprimer` (LE prédicat
                  d'archivage) : faux ⇒ le bouton est grisé et la raison est
                  dite AVANT le clic, jamais un 409 découvert après confirmation. */}
              <button type="button" className={styleBouton}
                disabled={enCours || !archivable}
                data-testid="cal-fiche-archiver" onClick={lancerArchivage}>
                {confirmation ? 'Confirmer l’archivage' : 'Archiver'}
              </button>
              {!archivable && (
                <p className="basis-full text-xs text-muted-foreground" role="status"
                  data-testid="cal-fiche-archiver-indisponible">
                  {detail.devis
                    ? `Archivage indisponible : le devis ${texte(detail.devis.reference)} lit encore ce `
                      + 'calepinage (devis actif, ou brouillon qui lit son ombrage). Le serveur '
                      + 'refuse l’archivage tant que ce lien tient.'
                    : 'Archivage indisponible : le serveur refuse l’archivage de ce calepinage.'}
                </p>
              )}
              {confirmation && (
                <button type="button" disabled={enCours}
                  className="text-sm text-foreground underline"
                  data-testid="cal-fiche-archiver-annuler"
                  onClick={() => { setConfirmation(false) }}>
                  Annuler
                </button>
              )}
            </>
          )}

          {/* CALX35 — DUPLIQUER, après une confirmation qui ÉNUMÈRE. */}
          {!archive && (
            <button type="button" className={styleBouton} disabled={enCours}
              data-testid="cal-fiche-dupliquer"
              onClick={() => {
                setRefusCopie(null)
                setRefusCibleCopie(null)
                setCibleCopie({ lead: null, client: null })
                setConfirmationCopie(true)
              }}>
              Dupliquer
            </button>
          )}

          {confirmationCopie && !archive && (
            <div className="basis-full border border-brass-400/40 p-3"
              data-testid="cal-fiche-dupliquer-confirmation">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">
                Ce que la copie ne reprend pas
              </p>
              <ul className="mt-1 list-disc pl-5 text-sm text-foreground">
                <li>l’historique des versions (une version d’origine est déposée) ;</li>
                <li>
                  {avecVariantes
                    ? 'les variantes suivent la copie (case cochée ci-dessous), mais aucune n’est retenue et aucune n’emporte sa simulation ;'
                    : 'les variantes ;'}
                </li>
                <li>la simulation et les saisies de site (à relancer sur la copie) ;</li>
                <li>le rendu 3D et l’approbation ;</li>
                <li>le lien vers le devis ;</li>
                <li>le fil d’activité ;</li>
                <li>les pièces produites (exports, documents).</li>
              </ul>
              {/* ACAL117 — la règle de copie unique (services/variantes.CHAMPS_COPIES). */}
              <p className="mt-1 text-xs text-muted-foreground" data-testid="cal-fiche-dupliquer-copie">
                La copie reprend la conception et les postes de pertes ; elle
                démarre avec sa propre version d’origine.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                La copie reste dans votre société.
                {cibleExigee
                  ? ' Ce lead a déjà ce calepinage ouvert : choisissez le lead ou le client de la copie (pour une autre option du même toit, créez une variante).'
                  : ' Sans cible choisie, elle garde le même lead ou client que l’original.'}
              </p>
              <div className="mt-2 text-sm text-foreground" data-testid="cal-fiche-dupliquer-lead">
                <span className="block text-xs">Lead de la copie</span>
                <SelecteurRattachement genre="lead" id="cal-fiche-dupliquer-lead"
                  valeur={cibleCopie.lead} disabled={enCours}
                  invalid={Boolean(refusCibleCopie)}
                  onChange={(id) => {
                    setCibleCopie((c) => ({ ...c, lead: id }))
                    setRefusCibleCopie(null)
                  }} />
                {refusCibleCopie && (
                  <p className="mt-1 text-xs text-destructive" role="alert"
                    data-testid="cal-fiche-dupliquer-erreur-lead">
                    {refusCibleCopie}
                  </p>
                )}
              </div>
              <div className="mt-2 text-sm text-foreground" data-testid="cal-fiche-dupliquer-client">
                <span className="block text-xs">Client de la copie</span>
                <SelecteurRattachement genre="client" id="cal-fiche-dupliquer-client"
                  valeur={cibleCopie.client} disabled={enCours}
                  onChange={(id) => {
                    setCibleCopie((c) => ({ ...c, client: id }))
                    setRefusCibleCopie(null)
                  }} />
              </div>
              <label className="mt-2 flex items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={avecVariantes}
                  disabled={enCours}
                  data-testid="cal-fiche-dupliquer-variantes"
                  onChange={(e) => { setAvecVariantes(e.target.checked) }} />
                Reprendre les variantes
              </label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" className={styleBouton} disabled={enCours}
                  data-testid="cal-fiche-dupliquer-confirmer"
                  onClick={lancerDuplication}>
                  Confirmer la duplication
                </button>
                <button type="button" disabled={enCours}
                  className="text-sm text-foreground underline"
                  data-testid="cal-fiche-dupliquer-annuler"
                  onClick={() => { setConfirmationCopie(false) }}>
                  Annuler
                </button>
              </div>
              {refusCopie && (
                <div className="mt-3 border border-alert-300/40 p-3"
                  data-testid="cal-fiche-dupliquer-erreur">
                  <p className="text-xs font-semibold uppercase tracking-wide text-destructive">Dupliquer</p>
                  <p className="mt-1 text-sm text-destructive" role="alert">
                    {refusCopie}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* CALX42 — LA BASCULE « MODÈLE ». Offerte seulement quand le
              drapeau a été LU (jamais sur un état supposé) et quand le
              calepinage n'est pas archivé. */}
          {!archive && estModele !== null && (
            <button type="button" className={styleBouton} disabled={enCours}
              data-testid="cal-fiche-modele" onClick={basculerModele}>
              {estModele
                ? 'Retirer des modèles'
                : 'Marquer comme modèle'}
            </button>
          )}

          {refusModele && (
            <div className="basis-full border border-alert-300/40 p-3"
              data-testid="cal-fiche-modele-erreur">
              <p className="text-xs font-semibold uppercase tracking-wide text-destructive">Modèle</p>
              <p className="mt-1 text-sm text-destructive" role="alert">
                {refusModele}
              </p>
            </div>
          )}

          {confirmation && !archive && (
            <p className="basis-full text-xs text-muted-foreground" role="status"
              data-testid="cal-fiche-archiver-confirmation">
              L’archivage place ce calepinage dans la corbeille : il sort des
              listes et reste restaurable. Cliquez une seconde fois pour
              confirmer.
            </p>
          )}

          {/* L'ERREUR SOUS LE GESTE FAUTIF, qui le NOMME — jamais ailleurs. */}
          {refus && (
            <div className="basis-full border border-alert-300/40 p-3"
              data-testid="cal-fiche-archivage-erreur">
              <p className="text-xs font-semibold uppercase tracking-wide text-destructive">
                {LIBELLE_GESTE[refus.geste]}
              </p>
              <p className="mt-1 text-sm text-destructive" role="alert">
                {refus.message}
              </p>
            </div>
          )}
        </div>
      )}

      <dl className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-x-6 gap-y-4 border-t border-border pt-5"
        data-testid="cal-fiche-calepinage">
        <Champ cle="reference" label="Référence">{texte(detail.reference)}</Champ>
        {/* CALX33 — le nom, éditable SUR PLACE. Le droit de gérer commande le
            crayon ; un calepinage archivé n'offre plus aucune écriture. */}
        <Champ cle="nom" label="Nom">
          {edition ? (
            <span className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="cal-fiche-nom-champ">
                Nom du calepinage
              </label>
              <input id="cal-fiche-nom-champ" type="text" value={saisie}
                data-testid="cal-fiche-nom-champ" disabled={enCours}
                onChange={(e) => { setSaisie(e.target.value) }}
                className="border border-border bg-transparent px-2 py-1 text-sm text-foreground" />
              <button type="button" disabled={enCours}
                className="text-sm font-semibold text-primary-text underline"
                data-testid="cal-fiche-nom-enregistrer" onClick={enregistrerNom}>
                Enregistrer
              </button>
              <button type="button" disabled={enCours}
                className="text-sm text-foreground underline"
                data-testid="cal-fiche-nom-annuler"
                onClick={() => { setEdition(false); setRefusNom(null) }}>
                Annuler
              </button>
            </span>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <span>{texte(nomAffiche)}</span>
              {peutGerer && !archive && (
                <button type="button" onClick={ouvrirEdition}
                  className="text-sm text-primary-text underline"
                  data-testid="cal-fiche-nom-editer">
                  Renommer
                </button>
              )}
            </span>
          )}
          {/* L'ERREUR SOUS LE CHAMP FAUTIF — le motif du serveur, tel quel. */}
          {refusNom && (
            <span className="mt-1 block text-xs text-destructive" role="alert"
              data-testid="cal-fiche-nom-erreur">
              {refusNom}
            </span>
          )}
        </Champ>
        <Champ cle="statut_libelle" label="Statut">{texte(detail.statut_libelle)}</Champ>
        <Champ cle="responsable" label="Responsable">
          {rattachementEditable ? (
            <span className="inline-flex items-center gap-2">
              <AssigneePicker
                users={responsables}
                value={detail.responsable?.id ?? ''}
                disabled={enCours}
                onChange={(id) => rattacher('responsable', id ?? null)}
              />
              <span>{personne(detail.responsable)}</span>
            </span>
          ) : personne(detail.responsable)}
          {/* T4-X3-016 (lot 8) — confié avant que le menu et le serveur ne le refusent : le serveur
              dit que ce responsable ne peut pas l'ouvrir (le menu, qui ne le propose plus, lit
              « Non assigné ») ; aucune règle de droits n'est changée (D-ACAL-106/126). */}
          {detail.responsable_sans_acces === true && detail.responsable && (
            <span className="mt-1 block text-xs text-destructive" role="status"
              data-testid="cal-fiche-responsable-sans-acces">
              {`${personne(detail.responsable)} est responsable de ce calepinage mais ne peut pas `
                + "l'ouvrir avec ses droits (un technicien n'ouvre que les calepinages des visites "
                + 'qui lui sont assignées). Choisissez un autre responsable.'}
            </span>
          )}
          {erreurRattachement('responsable')}
        </Champ>

        <Champ cle="cree_par" label="Créé par">{personne(detail.cree_par)}</Champ>
        <Champ cle="cree_le" label="Créé le">{moment(detail.cree_le)}</Champ>
        <Champ cle="modifie_le" label="Fiche modifiée le">{moment(detail.modifie_le)}</Champ>

        {/* Rattachement — le lead ET le client peuvent coexister, ou manquer. */}
        <Champ cle="lead" label="Lead">
          {detail.lead?.supprime ? (
            <span data-testid="cal-fiche-lead-corbeille">
              Lead à la corbeille - restaurez-le
              {detail.lead.nom ? ` (${detail.lead.nom})` : ''}
            </span>
          ) : detail.lead
            ? <Link to={`/crm/leads/${detail.lead.id}`} className="underline">
              {texte(detail.lead.nom)}
            </Link>
            : '—'}
          {rattachementEditable && (
            <SelecteurRattachement
              genre="lead"
              id="cal-fiche-lead-selecteur"
              valeur={detail.lead?.id ?? null}
              libelle={detail.lead?.nom ?? ''}
              disabled={enCours}
              invalid={refusRattachement?.champ === 'lead'}
              onChange={(id) => id && rattacher('lead', id)}
            />
          )}
          {erreurRattachement('lead')}
        </Champ>
        <Champ cle="client" label="Client">
          {texte(detail.client?.nom)}
          {rattachementEditable && (
            <SelecteurRattachement
              genre="client"
              id="cal-fiche-client-selecteur"
              valeur={detail.client?.id ?? null}
              libelle={detail.client?.nom ?? ''}
              disabled={enCours}
              invalid={refusRattachement?.champ === 'client'}
              onChange={(id) => id && rattacher('client', id)}
            />
          )}
          {erreurRattachement('client')}
        </Champ>
        <Champ cle="devis" label="Devis">
          {detail.devis
            ? <Link to={`/ventes/devis/${detail.devis.id}/design`} className="underline">
              {texte(detail.devis.reference)}
            </Link>
            : '—'}
        </Champ>

        {/* La conception — présence, empreinte, versions de schéma et de moteur. */}
        <Champ cle="layout_present" label="Conception enregistrée">
          {detail.layout_present ? 'Oui' : 'Non'}
        </Champ>
        {interne && (
          <>
            <Champ cle="layout_hash" label="Empreinte de la conception">
              <code className="text-xs text-foreground">
                {detail.layout_hash ? detail.layout_hash.slice(0, 12) : '—'}
              </code>
            </Champ>
            <Champ cle="layout_schema_version" label="Version du format de la conception">
              {texte(detail.layout_schema_version)}
            </Champ>
            <Champ cle="version_moteur" label="Version du calcul">
              {texte(detail.version_moteur)}
            </Champ>
          </>
        )}

        {/* CAL188/CAL189 — la péremption vient du MÊME helper serveur que la
            fiche devis et que la liste : sans devis lié elle est INCONNUE
            (`null`), et « — » se lit là où un « à jour » inventé mentirait. */}
        {(interne || detail.layout_stale) && (
          <Champ cle="layout_stale" label="Conception à jour">
            {detail.layout_stale == null
              ? '—'
              // ACAL47 — le serveur compare désormais la conception IMPRIMÉE du
              // calepinage au devis : la cause dite est la divergence, et le
              // geste qui la résout est nommé.
              : (detail.layout_stale
                ? 'Non — la conception et le devis divergent : Resynchroniser'
                : 'Oui')}
          </Champ>
        )}
        <Champ cle="layout_nb_panneaux" label="Panneaux posés">
          {detail.layout_nb_panneaux == null
            ? '—'
            : <span className="fig">{detail.layout_nb_panneaux}</span>}
        </Champ>

        <Champ cle="versions" label="Versions">
          {versions.total == null ? '—' : (
            <>
              <Link to={{ search: `?${versVersions}` }} className="font-semibold text-primary-text underline"
                aria-label={`Versions ${versions.total} : voir l'historique`}>
                <span className="fig">{versions.total}</span>
              </Link>
              {versions.courante_id != null && ` · courante #${versions.courante_id}`}
              {versions.derniere_le && ` · pose enregistrée le ${moment(versions.derniere_le)}`}
            </>
          )}
        </Champ>
        <Champ cle="variantes" label="Variantes">
          {variantes.total == null ? '—' : (
            <>
              <span className="fig">{variantes.total}</span>
              {variantes.retenue_id != null
                ? ` · retenue #${variantes.retenue_id}`
                : ' · aucune retenue'}
              {variantes.non_simulees ? ` · ${variantes.non_simulees} à simuler` : ''}
            </>
          )}
        </Champ>

        <Champ cle="image" label="Aperçu">
          {image.url
            ? <a href={urlFichierCalepinage(image.url)} className="underline" target="_blank" rel="noreferrer">
              Voir l’aperçu
            </a>
            : '—'}
        </Champ>

        <Champ cle="contexte_geographique" label="Contexte géographique" large>
          {geo.pin || geo.ville || geo.adresse
            ? [geo.adresse, geo.ville, geo.source && (PROVENANCES_EPINGLE[geo.source]
                ? `provenance : ${PROVENANCES_EPINGLE[geo.source]}` : 'provenance non précisée')]
              .filter(Boolean).join(' · ')
            : '—'}
        </Champ>
        {/* CIQ136 — contraintes de site PAR PROJET (assureur, incendie) :
            vides par défaut (« — »), jamais un préréglage affiché sans que
            l'assureur déclaré soit FM ; chaque règle publiée avec sa source. */}
        <Champ cle="contraintes_site" label="Contraintes de site" large>
          {contraintes.assureur && contraintes.assureur !== 'aucun'
            ? [
              ASSUREURS[contraintes.assureur] || ASSUREURS.autre,
              ...Object.values(contraintes.regles || {}),
              contraintes.source?.document && `source : ${[
                contraintes.source.document, contraintes.source.date,
                contraintes.source.reference,
              ].filter(Boolean).join(', ')}`,
            ].filter(Boolean).join(' · ')
            : '—'}
        </Champ>
        {/* ACAL6 — champs personnalisés servis tels quels (`custom_data`,
            `null` tant que rien n'est saisi) : une ligne « clé : valeur »,
            jamais une valeur inventée. */}
        <Champ cle="custom_data" label="Champs personnalisés">
          {detail.custom_data && Object.keys(detail.custom_data).length > 0
            ? Object.entries(detail.custom_data).map(([cle, valeur]) => (
              <div key={cle}>
                {libellesChamps[cle] ?? cle} : {rendreValeurChamp(valeur)}
              </div>
            ))
            : '—'}
          {/* ACAL294 — la SAISIE, réservée à `calepinage_gerer`, par LE
              composant commun (aucune saisie maison). */}
          {peutGerer && !archive ? (
            <div className="mt-2" data-testid="cal-fiche-custom-data-saisie">
              <CustomFieldsInput
                module="calepinage"
                value={champsPerso ?? detail.custom_data ?? {}}
                onChange={setChampsPerso}
              />
              {champsPerso !== null ? (
                <button
                  type="button"
                  onClick={enregistrerChampsPerso}
                  disabled={enCours}
                  data-testid="cal-fiche-custom-data-enregistrer"
                  className="mt-1 rounded border border-border px-2 py-1 text-xs"
                >
                  Enregistrer les champs personnalisés
                </button>
              ) : null}
              {refusChampsPerso ? (
                <span className="mt-1 block text-xs text-destructive" role="alert"
                  data-testid="cal-fiche-custom_data-erreur">
                  {refusChampsPerso}
                </span>
              ) : null}
            </div>
          ) : null}
        </Champ>
        {/* ACAL915 — les surfaces que le chiffrage peut retenir, servies
            telles quelles (libellé + nombre de modules posés) ; aucune
            surface : « — », jamais « 0 ». */}
        <Champ cle="surfaces_chiffrables" label="Surfaces chiffrables">
          {Array.isArray(detail.surfaces_chiffrables) && detail.surfaces_chiffrables.length > 0
            ? detail.surfaces_chiffrables.map((s) => (
              <div key={s.cle}>
                {texte(s.libelle)}
                {typeof s.modules === 'number' ? ` — ${s.modules} modules` : ''}
              </div>
            ))
            : '—'}
        </Champ>
        <Champ cle="permissions" label="Vous pouvez">
          {gestes.length > 0 ? gestes.join(', ') : 'consulter seulement'}
        </Champ>
      </dl>

      {/* CALX344 — les étiquettes libres : lecture pour tous, pose/retrait
          réservés à `calepinage_gerer` (le MÊME droit que les gestes
          ci-dessus), jamais sur un calepinage archivé. */}
      <Etiquettes calepinageId={detail.id} peutGerer={peutGerer && !archive} />
    </div>
  )
}
