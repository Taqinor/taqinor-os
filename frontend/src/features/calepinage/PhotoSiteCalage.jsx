import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import calepinageApi from '../../api/calepinageApi'
import { compterEnAttente, deposerOuMettreEnFile, rejouerFile } from './fileEnvoiPhotos' // ACAL892
import AnciennesEnFile from './releve/AnciennesEnFile'
import { urlFichierCalepinage, crossOriginFichierCalepinage } from '../../lib/calage/fichierCalepinage'
import { ZOOM_INITIAL, poserFondCarte } from '../../lib/calage/fondCarte'
import { retirerCarte } from '../../lib/leaflet/retirerCarte'
import useDocumentCalepinage, { ecrireSection, MESSAGE_ILLISIBLE } from './useDocumentCalepinage'
import AvisLectureEnEchec from './commun/AvisLectureEnEchec'
import {
  Button, Card, FileUpload, Input, Label, Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue, Spinner,
} from '../../ui'
import { dessinerApercuDrape } from '../../lib/calage/apercuDrape'
import { coinsDepuisFichierMonde } from './commun/fichierCalageMonde'
import SelecteurFichier from './commun/SelecteurFichier' // ACAL1443
import { dessinerSurPhoto } from './commun/projectionPhoto'
import { telechargerBlob } from './exportImage' // ACAL897
import { modulesDuDocument } from '@roofpro/modulesGeo'
import { DEFAULT_CENTER, coinsDepuisMarqueurs, positionsInitiales } from './PhotoSiteCalage.helpers'

/* ============================================================================
   CAL53 — CALER LA PHOTO DE SITE (drone/oblique/sol, CAL52) SUR LA CARTE.
   ----------------------------------------------------------------------------
   Constat de la tâche : le drapage par transformation affine existe déjà
   (`roofTextureWarp.js`, VT11) mais n'était câblé que sur la photo de visite
   terrain (`CalageToitPage.jsx`). Ce composant reprend EXACTEMENT le même
   mécanisme — 4 poignées de coins déplaçables sur une carte Leaflet,
   drapage par transformation affine par triangles — pour UNE photo de site
   du module calepinage. AUCUNE reconstruction 3D : un aperçu 2D drapé, rien
   de plus (même limite que VT11).

   LE CALAGE EST PERSISTÉ DANS LE CALEPINAGE (colonne `PhotoSite.calage`,
   posée par CAL52), relu tel quel à la réouverture — jamais recalculé côté
   écran. `PATCH .../photos/<id>/calage/` (CAL53, ce fichier lui donne son
   premier appelant) ne touche QUE cette colonne : aucun statut ne bouge
   (règle #4), et la bascule photo terrain existante (`ToitureDesign.jsx`,
   `rp9-photo-toit-toggle`) n'est PAS modifiée — chemin entièrement séparé.

   LE TRACÉ DE RÉFÉRENCE, quand il existe (`contexte_geographique.outline`,
   CAL15), est dessiné comme un polygone AU-DESSUS du calque drapé — la photo
   reste visible SOUS le tracé, exactement le contraire d'un calque qui
   masquerait le contour déjà connu.
   ========================================================================== */

  // ≈13 m — écart initial des 4 poignées autour du centre.

/* CALX38 — LE DÉPÔT D'UNE PHOTO DE SITE, EN TÊTE DU PANNEAU DE CALAGE.
   ----------------------------------------------------------------------------
   Constat : `calepinageApi.js` expose déjà `ajouterPhoto` (servie par
   `views/photos.py:40-70`) mais AUCUN écran ne l'appelait — ce panneau
   invitait pourtant à « déposer une photo drone/oblique/sol avant de la
   caler », un geste qui n'existait nulle part.

   `genre` ET `prise_le` sont REFUSÉS avant tout envoi, champ pointé — même
   si le serveur, lui, retombe sur `drone` faute de genre : un genre choisi
   EN SILENCE serait une valeur inventée par l'écran, pas une saisie
   (règle « zéro chiffre inventé »). La date de prise de vue, elle, EST
   obligatoire côté serveur aussi (`services/photos.py::_date_saisie`).

   Les 3 genres viennent EXACTEMENT de `PhotoSite.Genre` (models.py) — en
   inventer un quatrième produirait un `genre` que le serveur refuse. */
const GENRES_PHOTO = [
  ['drone', 'Drone'],
  ['oblique', 'Oblique (aérienne)'],
  ['sol', 'Depuis le sol'],
]
const TAILLE_MAX_OCTETS = 15 * 1024 * 1024 // MAX_OCTETS, services/photos.py

/* ACAL67 — l'opacité de départ du fond posé depuis une photo calée (confort de
   dessin, `$defs/underlay.opacite` ; la valeur du curseur de l'aperçu n'en est pas une). */
const OPACITE_FOND = 0.6

/** ACAL203 — le motif d'un 400 de calage (`{calage: "…"}`), tel que le serveur le dit. */
function motifCalage(donnees) {
  const brut = donnees?.calage ?? donnees?.detail
  if (Array.isArray(brut)) return brut.filter(Boolean).join(' ') || null
  if (brut && typeof brut === 'object') return brut.detail || brut.motif || null
  return typeof brut === 'string' && brut ? brut : null
}

function numeroteIcon(n) {
  return L.divIcon({
    html: `<div class="grid size-7 place-items-center rounded-full border-2 border-white bg-primary text-xs font-bold text-primary-foreground shadow">${n}</div>`,
    className: 'cal-photo-calage-pin',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

export default function PhotoSiteCalage({ calepinageId: idPropose, documentVivant = null } = {}) {
  const { id: idUrl } = useParams()
  const calepinageId = idPropose ?? idUrl

  const [photos, setPhotos] = useState([])
  const [contexte, setContexte] = useState(null)
  const [imagerie, setImagerie] = useState(null)
  // ACAL203 — la photo dont une poignée a été déplacée (jamais de calage fabriqué).
  const [toucheeId, setToucheeId] = useState(null)
  const [erreurCalage, setErreurCalage] = useState(null)
  const [fichierMonde, setFichierMonde] = useState(null) // ACAL1443 — le nom du fichier de calage choisi
  const [edition, setEdition] = useState(null) // {genre, prise_le, legende} | null
  const [suppressionDemandee, setSuppressionDemandee] = useState(false)
  const [erreursEdition, setErreursEdition] = useState({})
  const [photoId, setPhotoId] = useState(null)
  const [opacite, setOpacite] = useState(0.85)
  const [enregistrement, setEnregistrement] = useState(false)
  const [message, setMessage] = useState(null)
  const [chargement, setChargement] = useState(true)
  const [echecLecture, setEchecLecture] = useState(false) // Lot 69 — la dernière lecture des photos a échoué
  // ACAL67 — le document (jeton d'écriture + fond actuel) : l'UNIQUE lecture (hook).
  const doc = useDocumentCalepinage(calepinageId)

  // CALX38 — le dépôt d'une photo de site.
  const [genreDepot, setGenreDepot] = useState('')
  const [priseLeDepot, setPriseLeDepot] = useState('')
  const [legendeDepot, setLegendeDepot] = useState('')
  const [erreursDepot, setErreursDepot] = useState({})
  const [depotEnCours, setDepotEnCours] = useState(false)
  const [progressionDepot, setProgressionDepot] = useState(undefined)
  const [enAttente, setEnAttente] = useState(0) // ACAL892 — photos gardées sur l'appareil (file hors ligne)
  const [messageFile, setMessageFile] = useState(null)

  const mapRef = useRef(null)
  const containerRef = useRef(null)
  const markersRef = useRef([])
  const polygonRef = useRef(null)
  const canvasRef = useRef(null)
  const imageRef = useRef(null)
  const surPhotoRef = useRef(null) // ACAL529 — la vue « modules sur la photo »
  const [vueSurPhoto, setVueSurPhoto] = useState(false)
  const [reference, setReference] = useState(null) // ACAL897 — la référence du calepinage, nom du PNG client

  const recharger = useCallback(() => {
    if (!calepinageId) return
    Promise.all([
      Promise.resolve(calepinageApi.calepinages.photos(calepinageId)),
      Promise.resolve(calepinageApi.calepinages.get(calepinageId)),
      // ACAL203 — l'imagerie de la société (meilleur effort : repli OSM).
      Promise.resolve(calepinageApi.parametres?.get?.()).catch(() => null),
    ])
      .then(([resPhotos, resDetail, resParametres]) => {
        const liste = resPhotos?.data?.photos ?? []
        setEchecLecture(false)
        setPhotos(liste)
        setImagerie(resParametres?.data?.imagerie ?? null)
        setContexte(resDetail?.data?.contexte_geographique ?? null)
        setReference(resDetail?.data?.reference ?? null)
        setPhotoId((courant) => (
          courant && liste.some((p) => p.id === courant)
            ? courant
            : (liste[0]?.id ?? null)
        ))
      })
      // Lot 69 — la dernière lecture reste à l'écran, marquée « pas à jour ».
      .catch(() => setEchecLecture(true))
      .finally(() => setChargement(false))
  }, [calepinageId])

  useEffect(() => { recharger() }, [recharger])

  // ACAL892 — les photos gardées partent dans l'ordre au retour du réseau ; le compte se relit dans la file (survit au rechargement).
  const envoyerLaFile = useCallback(() => {
    if (!calepinageId || navigator.onLine === false) return
    rejouerFile(calepinageId).then(({ envoyees, refusees, restantes }) => {
      setEnAttente(restantes)
      if (refusees.length) {
        const motif = Object.values(refusees[0].champs ?? {})[0] ?? refusees[0].message
        setMessageFile(`Photo refusée par le serveur${motif ? ` : ${String(motif).replace(/\.$/, '')}` : ''}.`)
      } else if (envoyees) setMessageFile('Photo envoyée.')
      if (envoyees) recharger()
    }).catch(() => {})
  }, [calepinageId, recharger])
  useEffect(() => {
    if (!calepinageId) return undefined
    compterEnAttente(calepinageId).then(setEnAttente).catch(() => {})
    envoyerLaFile()
    window.addEventListener('online', envoyerLaFile)
    return () => window.removeEventListener('online', envoyerLaFile)
  }, [calepinageId, envoyerLaFile])

  // CALX38 — un genre ou une date absents sont REFUSÉS avant tout envoi (le
  // fichier reste choisi côté navigateur, aucun octet n'est parti).
  const deposerPhoto = (fichiers) => {
    const fichier = fichiers?.[0]
    if (!fichier || !calepinageId) return
    const erreurs = {}
    if (!genreDepot) erreurs.genre = 'Le genre de la photo est obligatoire.'
    if (!priseLeDepot) erreurs.prise_le = 'La date de prise de vue est obligatoire.'
    setErreursDepot(erreurs)
    if (Object.keys(erreurs).length) return

    setDepotEnCours(true)
    setProgressionDepot(20)
    setMessage(null)
    setMessageFile(null)
    setProgressionDepot(60)
    Promise.resolve(deposerOuMettreEnFile(calepinageId, fichier,
      { genre: genreDepot, prise_le: priseLeDepot, legende: legendeDepot }))
      .then(({ enFile, res }) => {
        setProgressionDepot(100)
        setGenreDepot(''); setPriseLeDepot(''); setLegendeDepot(''); setErreursDepot({})
        if (enFile) {
          setMessageFile('Photo gardée sur cet appareil : elle partira dès le retour du réseau.')
          compterEnAttente(calepinageId).then(setEnAttente)
          return
        }
        setMessage('Photo ajoutée : elle est calable ci-dessous.')
        const neuve = res?.data?.photo
        recharger()
        if (neuve?.id) setPhotoId(neuve.id)
      })
      .catch((e) => {
        const donnees = e?.response?.data
        if (donnees && typeof donnees === 'object') setErreursDepot(donnees)
        // ACON13 — le verrou (409) dit son motif sous la clé `photos`.
        setMessage(donnees?.detail || donnees?.photos?.[0] || 'Le dépôt de la photo a échoué.')
      })
      .finally(() => { setDepotEnCours(false); setProgressionDepot(undefined) })
  }

  const photo = photos.find((p) => p.id === photoId) ?? null

  // Redessine l'aperçu drapé en projetant les 4 poignées CARTE → pixels écran.
  const redessiner = useCallback(() => {
    dessinerApercuDrape({
      canvas: canvasRef.current, map: mapRef.current, image: imageRef.current,
      markers: markersRef.current, opacite: opacite,
    })
  }, [opacite])

  // Boot carte (une fois le calepinage/la photo connus) + 4 poignées.
  const demarrerCarte = useEffectEvent(() => {
    if (!photo || mapRef.current || !containerRef.current) return undefined
    const pin = contexte?.pin
    const centre = (pin?.lat != null && pin?.lng != null)
      ? [pin.lat, pin.lng]
      : DEFAULT_CENTER
    // ACAL203 — zoom 19 + tuiles au zoom natif 19 (aucune tuile en 400) ; la tuile
    // du fournisseur d'imagerie de la société quand elle en a réglé un.
    const map = L.map(containerRef.current, { center: centre, zoom: ZOOM_INITIAL })
    poserFondCarte(L, map, imagerie)

    // Le tracé de référence — le calage doit rester visible SOUS lui.
    const outline = contexte?.outline
    if (Array.isArray(outline) && outline.length >= 3) {
      polygonRef.current = L.polygon(outline, {
        color: '#c9a24b', weight: 2, fill: false,
      }).addTo(map)
    }

    const positions = positionsInitiales(photo.calage, centre)
    markersRef.current = positions.map((pos, i) => {
      const marker = L.marker(pos, { draggable: true, icon: numeroteIcon(i + 1) }).addTo(map)
      marker.on('drag', redessiner)
      marker.on('dragend', () => setToucheeId(photo.id))
      return marker
    })
    map.on('move zoom', redessiner)
    mapRef.current = map
    return () => {
      retirerCarte(map)
      mapRef.current = null
      markersRef.current = []
      polygonRef.current = null
    }
  })
  useEffect(() => demarrerCarte(), [photo?.id])

  useEffect(() => { redessiner() }, [photo?.url, opacite, redessiner])

  const enregistrer = () => {
    if (!photo || markersRef.current.length !== 4) return
    setEnregistrement(true)
    setMessage(null)
    setErreurCalage(null)
    const coins = coinsDepuisMarqueurs(markersRef.current)
    Promise.resolve(calepinageApi.calepinages.calerPhoto(calepinageId, photo.id, coins))
      .then(() => {
        setMessage('Calage enregistré.')
        recharger()
      })
      .catch((e) => {
        // ACAL203 — un calage refusé (400 {calage}) dit POURQUOI, sous « Calage ».
        const motif = e?.response?.status === 400 ? motifCalage(e.response.data) : null
        if (motif) setErreurCalage(motif)
        else setMessage('Le calage n’a pas pu être enregistré.')
      })
      .finally(() => setEnregistrement(false))
  }

  // ACAL424 — « Importer le fichier de calage » (.jgw/.pgw/.wld, degrés WGS84) :
  // les 4 coins se posent sur les poignées ; rien n'est enregistré avant le clic
  // « Enregistrer le calage ».
  const importerFichierMonde = async (evenement) => {
    const fichier = evenement.target.files?.[0]
    evenement.target.value = ''
    setFichierMonde(fichier ?? null)
    if (!fichier || markersRef.current.length !== 4) return
    const image = imageRef.current
    const res = coinsDepuisFichierMonde(
      await fichier.text(), image?.naturalWidth, image?.naturalHeight)
    if (res.erreur) { setErreurCalage(res.erreur); return }
    setErreurCalage(null)
    res.coins.forEach((pos, i) => markersRef.current[i].setLatLng(pos))
    setToucheeId(photo.id)
    redessiner()
  }

  // ACAL203 — modifier (genre, date, légende) / supprimer la photo ouverte.
  const ouvrirEdition = () => {
    setErreursEdition({})
    setEdition({
      genre: photo.genre || '',
      prise_le: photo.prise_le || '',
      legende: photo.legende || '',
    })
  }

  const enregistrerEdition = () => {
    if (!photo || !edition) return
    setEnregistrement(true)
    setMessage(null)
    Promise.resolve(calepinageApi.calepinages.modifierPhoto(calepinageId, photo.id, edition))
      .then(() => {
        setEdition(null)
        setErreursEdition({})
        setMessage('Photo modifiée.')
        recharger()
      })
      .catch((e) => {
        const donnees = e?.response?.data
        if (donnees && typeof donnees === 'object') setErreursEdition(donnees)
        if (donnees?.photos?.[0]) setMessage(donnees.photos[0]) // ACON13 — verrou
        else if (!donnees || typeof donnees !== 'object') setMessage('La photo n’a pas pu être modifiée.')
      })
      .finally(() => setEnregistrement(false))
  }

  const supprimerLaPhoto = () => {
    if (!photo) return
    setEnregistrement(true)
    setMessage(null)
    Promise.resolve(calepinageApi.calepinages.supprimerPhoto(calepinageId, photo.id))
      .then(() => {
        setSuppressionDemandee(false)
        setEdition(null)
        setPhotoId(null)
        setMessage('Photo supprimée.')
        recharger()
      })
      .catch((e) => setMessage(e?.response?.data?.detail || e?.response?.data?.photos?.[0]
        || 'La photo n’a pas pu être supprimée.'))
      .finally(() => setEnregistrement(false))
  }

  const effacer = () => {
    if (!photo) return
    setEnregistrement(true)
    setMessage(null)
    Promise.resolve(calepinageApi.calepinages.calerPhoto(calepinageId, photo.id, null))
      .then(() => {
        setMessage('Calage effacé.')
        recharger()
      })
      .catch(() => setMessage('L’effacement du calage a échoué.'))
      .finally(() => setEnregistrement(false))
  }

  // ACAL67 — « Utiliser comme fond de l'atelier » / « Retirer le fond » : le fond est
  // `underlay` (clé racine du document), écrit PAR SECTION puis posé dans l'atelier
  // vivant (`documentVivant.appliquerSection`). Jamais d'écriture du document entier.
  const fondActuel = doc.document?.underlay ?? null
  const fondEstUnePhoto = fondActuel?.kind === 'photo'
  const cettePhotoEstLeFond = fondEstUnePhoto && photo && fondActuel.photoSiteId === photo.id

  const ecrireFond = async (valeur, succes, echec) => {
    if (doc.etat !== 'ok') return
    setEnregistrement(true)
    setMessage(null)
    const res = await ecrireSection({
      calepinageId, cle: 'underlay', valeur, empreinte: doc.empreinte, documentVivant,
    })
    setEnregistrement(false)
    if (res.ok) {
      doc.appliquerSection('underlay', valeur, res.empreinte)
      setMessage(succes)
    } else if (res.conflit) {
      setMessage('La conception a changé ailleurs : elle est relue, recommencez.')
      doc.recharger()
    } else {
      setMessage(res.motif || echec)
    }
  }

  // ACAL529 — carte → photo : les modules du document projetés sur la photo calée (rendu seul, rien n'est écrit).
  const pansModules = modulesDuDocument(doc.document)
  const nbModules = pansModules.reduce((n, pan) => n + pan.quads.length, 0)
  // Des modules sont posés mais le moteur n'a pu les dessiner : on dit pourquoi (motif du moteur), pas « aucun module ».
  const motifsModules = [...new Set(pansModules.map((pan) => pan.motif).filter(Boolean))]
  const coinsCalage = photo?.calage?.coins
  useEffect(() => {
    const image = imageRef.current
    if (vueSurPhoto && surPhotoRef.current && image?.complete && image.naturalWidth && coinsCalage) {
      dessinerSurPhoto(surPhotoRef.current, image, coinsCalage, pansModules)
    }
  })
  // ACAL897 — « Image pour le client » : le même dessin, sans repère interne, avec titre et légende, jamais un prix ; rien n'est rangé.
  const imageClient = () => {
    const image = imageRef.current
    if (!image?.complete || !image.naturalWidth || !coinsCalage) { setMessage('La photo n’est pas encore chargée : réessayez dans un instant.'); return }
    const toile = document.createElement('canvas')
    dessinerSurPhoto(toile, image, coinsCalage, pansModules, { client: true })
    toile.toBlob((blob) => blob && telechargerBlob(blob, `${reference ?? `calepinage-${calepinageId}`}-vos-panneaux.png`), 'image/png')
  }
  const telechargerSurPhoto = () => surPhotoRef.current?.toBlob((blob) => {
    const lien = document.createElement('a')
    lien.href = URL.createObjectURL(blob)
    lien.download = `calepinage-${calepinageId}-sur-photo.png`
    lien.click()
    URL.revokeObjectURL(lien.href)
  }, 'image/png')

  const utiliserCommeFond = () => {
    if (!photo?.calage) return
    ecrireFond(
      { kind: 'photo', photoSiteId: photo.id, opacite: OPACITE_FOND },
      'Photo posée comme fond de l’atelier.',
      'Le fond n’a pas pu être enregistré.',
    )
  }

  const retirerLeFond = () => ecrireFond(
    null,
    'Fond de l’atelier retiré.',
    'Le fond n’a pas pu être retiré.',
  )

  if (chargement) {
    return (
      <div className="page max-w-[900px]" data-testid="cal-photo-calage">
        <Spinner />
      </div>
    )
  }

  return (
    <div className="page max-w-[900px]" data-testid="cal-photo-calage">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">Caler la photo du site</p>

      {/* CALX38 — dépôt d'une photo, EN TÊTE du panneau. */}
      <Card className="mt-3 space-y-3 p-4" data-testid="cal-photo-depot">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Déposer une photo</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="cal-photo-depot-genre">Genre</Label>
            <Select value={genreDepot} onValueChange={setGenreDepot}>
              <SelectTrigger id="cal-photo-depot-genre" data-testid="cal-photo-depot-genre">
                <SelectValue placeholder="Choisir un genre…" />
              </SelectTrigger>
              <SelectContent>
                {GENRES_PHOTO.map(([valeur, libelle]) => (
                  <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {erreursDepot.genre && (
              <p role="alert" className="text-xs text-destructive" data-testid="cal-photo-depot-erreur-genre">
                {erreursDepot.genre}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <Label htmlFor="cal-photo-depot-date">Prise de vue le</Label>
            <Input
              id="cal-photo-depot-date"
              type="date"
              value={priseLeDepot}
              onChange={(e) => setPriseLeDepot(e.target.value)}
              data-testid="cal-photo-depot-date"
            />
            {erreursDepot.prise_le && (
              <p role="alert" className="text-xs text-destructive" data-testid="cal-photo-depot-erreur-date">
                {erreursDepot.prise_le}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="cal-photo-depot-legende">Légende (facultatif)</Label>
          <Input
            id="cal-photo-depot-legende"
            value={legendeDepot}
            onChange={(e) => setLegendeDepot(e.target.value)}
            data-testid="cal-photo-depot-legende"
          />
        </div>

        <FileUpload
          accept="image/png,image/jpeg"
          maxSize={TAILLE_MAX_OCTETS}
          busy={depotEnCours}
          progress={progressionDepot}
          onFiles={deposerPhoto}
          data-testid="cal-photo-depot-fichier"
        />
        {/* Revue ACAL1949 (point 4) — photos gardées avant la règle « une entrée = son utilisateur » : à choisir. */}
        <AnciennesEnFile calepinageId={calepinageId} onApres={() => {
          compterEnAttente(calepinageId).then(setEnAttente).catch(() => {})
          envoyerLaFile()
        }} />
        {(enAttente > 0 || messageFile) && (
          <p role="status" className="text-sm text-foreground" data-testid="acal892-file-attente">
            {messageFile}{enAttente > 0 ? ` ${enAttente} photo${enAttente > 1 ? 's' : ''} en attente d’envoi.` : ''}
          </p>
        )}
        {erreursDepot.photo && (
          <p role="alert" className="text-xs text-destructive" data-testid="cal-photo-depot-erreur-photo">
            {erreursDepot.photo}
          </p>
        )}
      </Card>

      {echecLecture && (
        <Card className="mt-3 flex flex-wrap items-center gap-3 p-4 text-sm text-destructive" role="alert">
          <span>{photos.length
            ? 'Les photos affichées ne sont pas à jour : la relecture a échoué.'
            : 'Les photos n’ont pas pu être lues.'}</span>
          <Button type="button" size="sm" variant="outline" onClick={recharger}>Réessayer</Button>
        </Card>
      )}

      {/* Lot 69 — la conception (fond de l'atelier, modules projetés) n'a pas pu être lue ou relue. */}
      {doc.etat === 'erreur' && (
        <div className="mt-3">
          <AvisLectureEnEchec message={MESSAGE_ILLISIBLE} perimee={doc.perime}
            onReessayer={doc.recharger} testId="cal-photo-calage-lecture" />
        </div>
      )}

      {!echecLecture && photos.length === 0 && (
        <Card className="mt-3 p-4 text-sm text-foreground" data-testid="cal-photo-calage-vide">
          Aucune photo de site n’est encore rattachée à ce calepinage : déposez
          une photo drone/oblique/sol avant de la caler.
        </Card>
      )}

      {photos.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Select
            value={photoId ? String(photoId) : undefined}
            onValueChange={(v) => {
              setPhotoId(Number(v)); setEdition(null); setSuppressionDemandee(false)
              setErreurCalage(null)
            }}
          >
            <SelectTrigger className="w-64" data-testid="cal-photo-calage-select">
              <SelectValue placeholder="Choisir une photo…" />
            </SelectTrigger>
            <SelectContent>
              {photos.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {(p.legende || p.filename)} — {p.genre}
                  {p.calage ? ' (calée)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <label className="flex items-center gap-2 text-xs text-foreground">
            Opacité
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={opacite}
              data-testid="cal-photo-calage-opacite"
              onChange={(e) => setOpacite(Number(e.target.value))}
            />
          </label>
        </div>
      )}

      {photo && (
        <>
          <div className="relative mt-3">
            <div
              ref={containerRef}
              className="h-[60vh] min-h-[360px] w-full rounded-lg border border-border"
              data-testid="cal-photo-calage-carte"
            />
            <canvas
              ref={(node) => { canvasRef.current = node; redessiner() }}
              className="pointer-events-none absolute"
              style={{ zIndex: 300 }}
              data-testid="cal-photo-calage-canvas"
            />
          </div>
          <img
            ref={imageRef}
            src={urlFichierCalepinage(photo.url)}
            alt=""
            hidden
            onLoad={redessiner}
            crossOrigin={crossOriginFichierCalepinage()}
          />

          <p className="mt-2 text-xs text-muted-foreground">
            Déplacez les 4 poignées numérotées pour aligner la photo sur le
            contour réel du toit. Le calage est rechargé tel quel à la
            réouverture de cette photo.
          </p>

          <div className="mt-3">
            <p className="text-xs text-muted-foreground">Importer le fichier de calage (.jgw, .pgw, .wld — degrés WGS84)</p>
            <SelecteurFichier id="cal-photo-calage-monde" testId="cal-photo-calage-monde" accept=".jgw,.pgw,.wld"
              ariaLabel="Fichier de calage (.jgw, .pgw, .wld)" fichier={fichierMonde} onChange={importerFichierMonde} />
          </div>

          <div className="mt-3 flex flex-wrap gap-3">
            <Button type="button" onClick={enregistrer}
              disabled={enregistrement || (!photo.calage && toucheeId !== photo.id)}
              data-testid="cal-photo-calage-enregistrer">
              Enregistrer le calage
            </Button>
            <Button type="button" variant="outline" onClick={ouvrirEdition}
              disabled={enregistrement} data-testid="cal-photo-modifier">
              Modifier la photo
            </Button>
            {!suppressionDemandee ? (
              <Button type="button" variant="ghost" onClick={() => setSuppressionDemandee(true)}
                disabled={enregistrement} data-testid="cal-photo-supprimer">
                Supprimer la photo
              </Button>
            ) : (
              <>
                <Button type="button" variant="destructive" onClick={supprimerLaPhoto}
                  disabled={enregistrement} data-testid="cal-photo-supprimer-confirmer">
                  Confirmer la suppression
                </Button>
                <Button type="button" variant="ghost" onClick={() => setSuppressionDemandee(false)}
                  data-testid="cal-photo-supprimer-annuler">
                  Annuler
                </Button>
              </>
            )}
            {photo.calage && (
              <Button type="button" variant="ghost" onClick={effacer}
                disabled={enregistrement} data-testid="cal-photo-calage-effacer">
                Effacer le calage
              </Button>
            )}
            {photo.calage && !cettePhotoEstLeFond && (
              <Button type="button" variant="outline" onClick={utiliserCommeFond}
                disabled={enregistrement || doc.etat !== 'ok'}>
                Utiliser comme fond de l’atelier
              </Button>
            )}
            {fondEstUnePhoto && (
              <Button type="button" variant="ghost" onClick={retirerLeFond}
                disabled={enregistrement || doc.etat !== 'ok'}>
                Retirer le fond
              </Button>
            )}
          </div>

          {!photo.calage && (
            <p className="mt-2 text-sm text-muted-foreground" data-testid="cal-photo-sur-photo-sans-calage">
              Calez d’abord la photo sur la carte.
            </p>
          )}
          {photo.calage && doc.document && nbModules === 0 && (
            <p className="mt-2 text-sm text-muted-foreground" data-testid="cal-photo-sur-photo-vide">
              {motifsModules.length ? `${motifsModules.join(' ; ')}.`.replace(/^./, (c) => c.toUpperCase()) : 'Aucun module posé à projeter.'}
            </p>
          )}
          {photo.calage && nbModules > 0 && (
            <div className="mt-2" data-testid="cal-photo-sur-photo">
              <Button type="button" variant="outline" onClick={() => setVueSurPhoto((v) => !v)}
                data-testid="cal-photo-sur-photo-bouton">
                {vueSurPhoto ? 'Masquer la vue sur la photo' : 'Voir sur la photo'}
              </Button>
              <Button type="button" variant="outline" onClick={imageClient} className="ml-2"
                data-testid="cal-photo-image-client">
                Image pour le client
              </Button>
              {vueSurPhoto && (
                <>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Les modules sont projetés comme si le toit était plat.
                  </p>
                  <canvas ref={surPhotoRef} className="mt-2 h-auto max-w-full" data-testid="cal-photo-sur-photo-canvas" />
                  <Button type="button" variant="outline" onClick={telechargerSurPhoto}
                    data-testid="cal-photo-sur-photo-telecharger">
                    Télécharger l’image
                  </Button>
                </>
              )}
            </div>
          )}
          {!photo.calage && toucheeId !== photo.id && (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-photo-calage-non-cale">
              Photo non calée : déplacez une poignée pour poser un calage.
            </p>
          )}

          {erreurCalage && (
            <p role="alert" className="mt-2 text-xs text-destructive"
              data-testid="cal-photo-calage-erreur">
              Calage : {erreurCalage}
            </p>
          )}

          {edition && (
            <Card className="mt-3 space-y-3 p-4" data-testid="cal-photo-edition">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <Label htmlFor="cal-photo-edition-genre">Genre</Label>
                  <Select value={edition.genre || undefined}
                    onValueChange={(v) => setEdition({ ...edition, genre: v })}>
                    <SelectTrigger id="cal-photo-edition-genre" data-testid="cal-photo-edition-genre">
                      <SelectValue placeholder="Genre…" />
                    </SelectTrigger>
                    <SelectContent>
                      {GENRES_PHOTO.map(([valeur, libelle]) => (
                        <SelectItem key={valeur} value={valeur}>{libelle}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {erreursEdition.genre && (
                    <p role="alert" className="text-xs text-destructive">{erreursEdition.genre}</p>
                  )}
                </div>
                <div>
                  <Label htmlFor="cal-photo-edition-date">Prise de vue le</Label>
                  <Input id="cal-photo-edition-date" type="date" value={edition.prise_le}
                    data-testid="cal-photo-edition-date"
                    onChange={(e) => setEdition({ ...edition, prise_le: e.target.value })} />
                  {erreursEdition.prise_le && (
                    <p role="alert" className="text-xs text-destructive">{erreursEdition.prise_le}</p>
                  )}
                </div>
              </div>
              <div>
                <Label htmlFor="cal-photo-edition-legende">Légende</Label>
                <Input id="cal-photo-edition-legende" value={edition.legende}
                  data-testid="cal-photo-edition-legende"
                  onChange={(e) => setEdition({ ...edition, legende: e.target.value })} />
              </div>
              {erreursEdition.detail && (
                <p role="alert" className="text-xs text-destructive">{erreursEdition.detail}</p>
              )}
              <div className="flex gap-3">
                <Button type="button" onClick={enregistrerEdition} disabled={enregistrement}
                  data-testid="cal-photo-edition-enregistrer">
                  Enregistrer les modifications
                </Button>
                <Button type="button" variant="ghost" onClick={() => setEdition(null)}>
                  Annuler
                </Button>
              </div>
            </Card>
          )}

          {message && (
            <p className="mt-3 text-sm text-foreground" role="status"
              data-testid="cal-photo-calage-message">{message}</p>
          )}
        </>
      )}
    </div>
  )
}
