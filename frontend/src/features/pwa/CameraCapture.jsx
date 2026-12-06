// FG385 — Capture photo caméra en direct (au-delà du simple choix de fichier).
// Ouvre la caméra arrière via `getUserMedia` natif (aucune dépendance npm),
// affiche le flux, et fige une image encodée en JPEG remise au parent sous
// forme de `File` via `onCapture(file, geo)`. Le parent la passe ensuite au
// flux d'upload EXISTANT (installationsApi.ajouterPhoto / recordsApi.
// uploadAttachment) — ce composant ne fait AUCUN appel réseau lui-même
// (hormis la géolocalisation navigateur, best-effort).
//
// NTMOB11 — mode `multiple` : affiche une PELLICULE des photos déjà prises
// dans cette session de capture (miniatures locales) et relance la caméra
// après chaque validation au lieu de fermer, jusqu'à ce que l'utilisateur
// tape « Terminé ». Chaque capture déclenche `navigator.geolocation.
// getCurrentPosition` (best-effort, JAMAIS bloquant si refusé/indisponible —
// `geo` vaut alors `null`) et `onCapture(file, geo)` est appelé
// IMMÉDIATEMENT pour CHAQUE photo (jamais un envoi groupé différé : chaque
// photo doit pouvoir partir/se mettre en file dès sa prise, terrain hors-ligne
// compris — cf. l'outbox générique NTMOB1).
//
// Détection de fonctionnalité : si `getUserMedia` manque, un repli français
// invite à utiliser le choix de fichier ; jamais de plantage.
//
// ERR-QAH-VISITES-PHOTOS-CAMERA-BLOQUEE — ce « choix de fichier » n'existait
// PAS : quand la caméra est refusée/indisponible (Permissions-Policy, refus
// utilisateur, navigateur sans getUserMedia), le composant rend désormais un
// VRAI `<input type=file accept=image/* capture=environment>` (appareil photo
// natif du mobile ou galerie) qui alimente le MÊME `onCapture(file, geo)`.
//
// AVPH1 (L5 Visites — photos floues, sombres, illisibles = retour sur site) :
//   - `cadrage` : exemple de cadrage écrit DANS la vue caméra ;
//   - après la prise, contrôle LOCAL du flou (variance du laplacien sur une
//     version réduite) et de l'obscurité (luminance moyenne) : il PROPOSE
//     « Reprendre », il ne bloque jamais (`qualitePhoto.js`) ;
//   - aperçu immédiat « Reprendre » / « Suivante » : `onSuivante` (fourni par
//     le parent) garde la photo puis passe à l'emplacement suivant manquant ;
//   - prise à la définition utile : flux demandé en haute définition, image
//     bornée à PHOTO_GRAND_COTE_MAX (≥ 2000 px gardés quand le capteur les a).
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, RefreshCw, Check, X, ImagePlus } from 'lucide-react'
import { Button } from '../../ui'
import { hapticTap } from '../../lib/haptics'
import useWakeLock from '../../hooks/useWakeLock'
import { attacherFlux } from './flux'
import { RepliNonSupporte } from './RepliNonSupporte'
import {
  PHOTO_GRAND_COTE_MAX, analyserSource, messageQualite, tailleCapture,
} from './qualitePhoto'

// Référence STABLE (appelée au seul montage du bloc) : un re-rendu ne ramène pas l'écran.
const amenerALEcran = (el) => el?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })

function cameraCaptureSupported() {
  return (
    typeof navigator !== 'undefined'
    && !!navigator.mediaDevices
    && typeof navigator.mediaDevices.getUserMedia === 'function'
    && typeof document !== 'undefined'
  )
}

// NTMOB11 — position best-effort au moment du clic photo : ne bloque JAMAIS
// la capture (timeout court, refus/indisponibilité → `null` silencieux, la
// photo reste pleinement utilisable sans géoloc).
function captureGeoBestEffort() {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null); return
    }
    const done = (geo) => resolve(geo)
    navigator.geolocation.getCurrentPosition(
      (pos) => done({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        precision_m: pos.coords.accuracy ?? null,
      }),
      () => done(null),
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 30000 },
    )
  })
}

// Repli fichier (appareil photo natif / galerie) : chaque fichier choisi part
// dans le même `onCapture(file, geo)` que la capture en direct.
function FileFallback({ onFiles, multiple }) {
  const inputRef = useRef(null)
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground">
      <ImagePlus className="size-4" aria-hidden="true" />
      Choisir une photo
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple={multiple}
        className="sr-only"
        data-testid="camera-file-fallback"
        onChange={(e) => {
          const files = Array.from(e.target.files || [])
          if (inputRef.current) inputRef.current.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </label>
  )
}

const ERR = {
  refuse:
    'Accès à la caméra refusé. Autorisez la caméra puis réessayez, ou utilisez '
    + 'le choix de fichier.',
  indisponible: 'Caméra indisponible. Utilisez le choix de fichier.',
}

export default function CameraCapture({
  onCapture,
  onClose,
  filename = 'photo.jpg',
  quality = 0.9,
  className = '',
  // NTMOB11 — capture multi-photos avec pellicule (voir en-tête de fichier).
  multiple = false,
  // AVPH1 — exemple de cadrage montré sur le flux (texte court).
  cadrage = null,
  // AVPH1 — passage à l'emplacement suivant : `onSuivante()` est appelé APRÈS
  // `onCapture` ; `suivant` = libellé de l'emplacement suivant manquant, ou
  // `null` quand il n'en reste aucun (le bouton dit alors « Terminer »).
  onSuivante = null,
  suivant = null,
  // Finale L5 (K6 : une photo en 2 gestes) — en mode `multiple`, une photo que
  // le contrôle local juge bonne est GARDÉE dès la prise (pellicule + caméra
  // relancée) ; une photo sombre ou floue garde son aperçu « Reprendre ».
  gardeDirecte = false,
  // T11 (K8, CompanyCam) — viseur en PLEIN ÉCRAN : image la plus grande possible,
  // consigne en haut (hors du sujet), déclencheur en bas sous le pouce.
  pleinEcran = false,
  // T11 (K8, CompanyCam) — `pellicule={false}` : le parent montre DÉJÀ chaque
  // photo gardée (vignette servie) ; la caméra ne la répète pas en miniature.
  pellicule = true,
}) {
  const [supported] = useState(cameraCaptureSupported)
  const [active, setActive] = useState(false)
  const [error, setError] = useState(null)
  // NTMOB29 — écran maintenu allumé tant que la caméra est ouverte.
  useWakeLock(active)
  const [preview, setPreview] = useState(null) // dataURL de l'aperçu figé
  // AVPH1 — verdict local `{sombre, floue}` de l'aperçu (jamais bloquant).
  const [qualite, setQualite] = useState(null)
  // NTMOB11 — miniatures LOCALES des photos déjà validées cette session
  // (mode `multiple` uniquement) ; jamais relu du serveur, purement visuel.
  const [shots, setShots] = useState([])
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const stoppedRef = useRef(false)
  const blobRef = useRef(null) // Blob de la dernière capture, en attente de validation
  const garderRef = useRef(null) // finale L5 — garde directe d'une bonne photo

  const stopStream = useCallback(() => {
    const stream = streamRef.current
    if (stream) {
      stream.getTracks().forEach((t) => { try { t.stop() } catch (err) { console.warn('CameraCapture.CameraCapture : déjà coupé', err) } })
      streamRef.current = null
    }
    if (videoRef.current) {
      try { videoRef.current.srcObject = null } catch (err) { console.warn('CameraCapture.CameraCapture : ignore', err) }
    }
    setActive(false)
  }, [])

  const start = useCallback(async () => {
    if (!supported) { setError('indisponible'); return }
    setError(null); setPreview(null); setQualite(null); blobRef.current = null
    stoppedRef.current = false
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        // AVPH1 — haute définition DEMANDÉE (`ideal` : jamais un échec si
        // l'appareil ne l'a pas) ; sans cela beaucoup de navigateurs
        // livrent 640×480, illisible pour une plaque de compteur.
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 4032 },
          height: { ideal: 3024 },
        },
        audio: false,
      })
      if (stoppedRef.current) { stream.getTracks().forEach((t) => t.stop()); return }
      streamRef.current = stream
      await attacherFlux(videoRef.current, stream)
      setActive(true)
    } catch (err) {
      setError(err && err.name === 'NotAllowedError' ? 'refuse' : 'indisponible')
      stopStream()
    }
  }, [supported, stopStream])

  // Fige l'image courante du flux dans un canvas → Blob JPEG.
  const snap = useCallback(() => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const canvas = document.createElement('canvas')
    const { width, height } = tailleCapture(video.videoWidth, video.videoHeight, PHOTO_GRAND_COTE_MAX)
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    const mesure = analyserSource(canvas, width, height)
    if (gardeDirecte && multiple && !messageQualite(mesure)) {
      // Bonne photo : gardée sans geste de plus, la caméra reste ouverte.
      canvas.toBlob((blob) => { if (blob) garderRef.current?.(blob) }, 'image/jpeg', quality)
      return
    }
    setQualite(mesure)
    setPreview(canvas.toDataURL('image/jpeg', quality))
    canvas.toBlob((blob) => { blobRef.current = blob }, 'image/jpeg', quality)
    // On fige : coupe le flux caméra tant que l'utilisateur décide.
    stopStream()
  }, [gardeDirecte, multiple, quality, stopStream])

  // Reprend une nouvelle photo (relance le flux).
  const retake = useCallback(() => {
    setPreview(null); setQualite(null); blobRef.current = null; start()
  }, [start])

  // Nom de fichier unique par prise (mode `multiple` : la valeur par défaut
  // partagée collisionnerait sinon entre plusieurs photos de la même étape).
  const nextFilename = useCallback((n) => {
    if (!multiple) return filename
    const dot = filename.lastIndexOf('.')
    const base = dot > 0 ? filename.slice(0, dot) : filename
    const ext = dot > 0 ? filename.slice(dot) : '.jpg'
    return `${base}-${n + 1}${ext}`
  }, [filename, multiple])

  // Libère les URLs objet des miniatures de la pellicule (mode `multiple`).
  const releaseShots = useCallback(() => {
    setShots((prev) => {
      prev.forEach((s) => { try { URL.revokeObjectURL(s.url) } catch (err) { console.warn('CameraCapture.CameraCapture : déjà libéré', err) } })
      return []
    })
  }, [])

  // Valide l'aperçu : capture la géoloc best-effort, construit le File et le
  // remet au flux d'upload existant. En mode `multiple`, ajoute à la
  // pellicule locale et relance la caméra au lieu de fermer. AVPH1 —
  // `versSuivante` : garde la photo puis rend la main au parent, qui ouvre
  // l'emplacement suivant manquant (ou ferme s'il n'en reste aucun).
  const confirm = useCallback(async (versSuivante = false) => {
    const blob = blobRef.current
    if (!blob) return
    const geo = await captureGeoBestEffort()
    const file = new File([blob], nextFilename(shots.length), { type: 'image/jpeg' })
    onCapture?.(file, geo)
    hapticTap()
    setQualite(null)
    if (versSuivante === true && onSuivante) {
      setPreview(null); blobRef.current = null
      stoppedRef.current = true
      stopStream()
      releaseShots()
      onSuivante()
      return
    }
    if (multiple) {
      const thumbUrl = URL.createObjectURL(blob)
      setShots((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, url: thumbUrl }])
      setPreview(null); blobRef.current = null
      start()
      return
    }
    setPreview(null); blobRef.current = null
    onClose?.()
  }, [multiple, nextFilename, onCapture, onClose, onSuivante, releaseShots, shots.length, start, stopStream])

  // Finale L5 — garde directe d'une bonne photo (flux caméra laissé ouvert).
  useEffect(() => {
    garderRef.current = async (blob) => {
      const geo = await captureGeoBestEffort()
      onCapture?.(new File([blob], nextFilename(shots.length), { type: 'image/jpeg' }), geo)
      hapticTap()
      const thumbUrl = URL.createObjectURL(blob)
      setShots((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, url: thumbUrl }])
    }
  }, [nextFilename, onCapture, shots.length])

  // ERR-QAH-VISITES-PHOTOS-CAMERA-BLOQUEE — photos choisies via le repli
  // fichier : même contrat que la capture en direct (géoloc best-effort, un
  // `onCapture` par photo) ; en mode simple on ferme après la première.
  const fromFiles = useCallback(async (files) => {
    for (const file of files) {
      const geo = await captureGeoBestEffort()
      onCapture?.(file, geo)
    }
    hapticTap()
    if (!multiple) onClose?.()
  }, [multiple, onCapture, onClose])

  const close = useCallback(() => {
    stoppedRef.current = true
    stopStream()
    releaseShots()
    onClose?.()
  }, [stopStream, releaseShots, onClose])

  // Démarrage auto + libération de la caméra au démontage. Démarrage déféré
  // pour éviter un setState synchrone dans l'effet.
  useEffect(() => {
    const raf = supported ? requestAnimationFrame(() => start()) : null
    return () => {
      if (raf) cancelAnimationFrame(raf)
      stoppedRef.current = true
      stopStream()
      releaseShots() // NTMOB11 — libère les URLs objet même sans close() explicite.
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- démarrage et libération de la caméra au montage/démontage uniquement; start/stopStream dépendent de la configuration du parent (D-ENF22)
  }, [])

  const avertissement = qualite ? messageQualite(qualite) : null
  // T11 — après une photo gardée d'office, l'écran enchaîne vers la suivante.
  const enchainement = gardeDirecte && multiple && !!onSuivante && shots.length > 0

  if (!supported) {
    return (
      <RepliNonSupporte className={className}>
        <span>
          La prise de photo en direct n’est pas prise en charge sur cet appareil /
          ce navigateur. Utilisez le choix de fichier.
        </span>
        <FileFallback onFiles={fromFiles} multiple={multiple} />
        {onClose && <Button size="sm" variant="ghost" onClick={onClose}>Fermer</Button>}
      </RepliNonSupporte>
    )
  }

  // Plein écran : rendu à la racine du document — dans la page, l'en-tête et les barres
  // basses (autre contexte d'empilement) recouvraient la consigne et le déclencheur.
  const rendu = (
    <div
      data-testid={pleinEcran ? 'camera-plein-ecran' : undefined}
      className={pleinEcran
        ? `fixed inset-0 z-[var(--z-modal)] flex flex-col bg-black pb-[max(0.75rem,env(safe-area-inset-bottom))] ${className}`
        : `flex flex-col gap-2 ${className}`}
    >
      <div className={pleinEcran
        ? 'relative min-h-0 flex-1 overflow-hidden bg-black'
        : 'relative overflow-hidden rounded-xl border border-border bg-black'}>
        {preview ? (
          <img src={preview} alt="Aperçu de la photo"
            className={pleinEcran ? 'h-full w-full object-contain' : 'aspect-video w-full object-contain'} />
        ) : (
          <video ref={videoRef} playsInline muted
            className={pleinEcran ? 'h-full w-full object-cover' : 'aspect-video w-full object-cover'} />
        )}
        {/* T12 (K8 paire 3) — repère de cadrage : la grille des tiers sur le flux, jamais sur l'aperçu. */}
        {pleinEcran && !preview && (
          <div aria-hidden="true" data-testid="camera-grille" className="pointer-events-none absolute inset-0">
            <span className="absolute inset-y-0 left-1/3 w-px bg-white/40" />
            <span className="absolute inset-y-0 left-2/3 w-px bg-white/40" />
            <span className="absolute inset-x-0 top-1/3 h-px bg-white/40" />
            <span className="absolute inset-x-0 top-2/3 h-px bg-white/40" />
          </div>
        )}
        {/* AVPH1 — exemple de cadrage, lisible sur n'importe quel flux
            (blanc sur noir à 85 % : contraste ≥ 7:1 même sur fond blanc). */}
        {cadrage && !preview && (
          <p data-testid="camera-cadrage"
            className={`absolute rounded-lg bg-black/85 px-3 py-2 text-sm font-medium text-white ${pleinEcran ? 'left-2 right-28 top-1 line-clamp-3' : 'inset-x-2 bottom-2'}`}>
            <span className="sr-only">Exemple de cadrage : </span>{cadrage}
          </p>
        )}
        {/* T11 (K8) — fermeture LIBELLÉE (jamais un « × » seul sur le flux). */}
        {onClose && (
          <button type="button" onClick={close} aria-label="Fermer la caméra"
            className="absolute right-1 top-1 inline-flex min-h-12 items-center gap-1 rounded-full bg-black/85 px-3 text-sm font-medium text-white">
            <X className="size-4" aria-hidden="true" /> Fermer
          </button>
        )}
      </div>

      {/* NTMOB11 — pellicule des photos déjà prises cette session (mode
          `multiple`), avant validation finale. Purement visuel (miniatures
          locales), jamais relu du serveur. */}
      {multiple && pellicule && shots.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1" aria-label="Photos déjà prises">
          {shots.map((s) => (
            <img key={s.id} src={s.url} alt="" aria-hidden="true"
              className="size-12 shrink-0 rounded-md border border-border object-cover" />
          ))}
          <span className="shrink-0 text-sm text-muted-foreground">
            {shots.length} photo{shots.length > 1 ? 's' : ''}
          </span>
        </div>
      )}

      {error ? (
        <div className={pleinEcran ? 'flex flex-col gap-2 px-3 pt-3' : 'flex flex-col gap-2'}>
          <div role="alert"
            className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-[12px] text-destructive">
            <span>{ERR[error] || 'Caméra indisponible.'}</span>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={start}>
              Réessayer
            </Button>
          </div>
          <FileFallback onFiles={fromFiles} multiple={multiple} />
        </div>
      ) : preview ? (
        <div className={pleinEcran ? 'flex flex-col gap-2 px-3 pt-3' : 'flex flex-col gap-2'}>
          {/* AVPH1 — contrôle local : propose « Reprendre », ne bloque jamais. */}
          {avertissement && (
            <p role="status" data-testid="camera-qualite"
              className="rounded-lg border-2 border-warning bg-background p-2 text-sm font-medium text-foreground">
              {avertissement}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button className="min-h-12" variant={avertissement ? 'default' : 'outline'} onClick={retake}>
              <RefreshCw className="size-4" aria-hidden="true" /> Reprendre
            </Button>
            {onSuivante ? (
              <Button className="min-h-12" variant={avertissement ? 'outline' : 'default'}
                onClick={() => confirm(true)}>
                <Check className="size-4" aria-hidden="true" />
                {suivant ? `Suivante : ${suivant}` : 'Terminer'}
              </Button>
            ) : (
              <Button className="min-h-12" variant={avertissement ? 'outline' : 'default'}
                onClick={() => confirm(false)}>
                <Check className="size-4" aria-hidden="true" />
                {multiple ? 'Garder et continuer' : 'Utiliser cette photo'}
              </Button>
            )}
            {onSuivante && multiple && (
              <Button className="min-h-12" variant="outline" onClick={() => confirm(false)}>
                <ImagePlus className="size-4" aria-hidden="true" /> Garder et continuer ici
              </Button>
            )}
          </div>
        </div>
      ) : enchainement ? (
        // T11 (K8, CompanyCam) — photo gardée : UNE action principale pleine
        // largeur vers l'emplacement suivant ; reprendre ici reste secondaire.
        <div
          className={pleinEcran ? 'flex flex-col gap-2 px-3 pt-3' : 'flex flex-col gap-2'}
          // La confirmation et l'action « Suivante » sont amenées à l'écran : sous
          // le viseur, elles restaient sous le bas du téléphone après le déclencheur.
          ref={amenerALEcran}
        >
          <p role="status" className={`text-sm font-medium ${pleinEcran ? 'text-white' : 'text-foreground'}`}>
            {shots.length > 1 ? `${shots.length} photos gardées.` : 'Photo gardée.'}
          </p>
          <Button className="min-h-14 w-full" onClick={() => {
            stoppedRef.current = true; stopStream(); releaseShots(); onSuivante()
          }}>
            <Check className="size-4" aria-hidden="true" />
            {suivant ? `Suivante : ${suivant}` : 'Terminer'}
          </Button>
          <Button className="min-h-12 w-full" variant="outline" disabled={!active} onClick={snap}>
            <Camera className="size-4" aria-hidden="true" /> Encore une photo ici
          </Button>
        </div>
      ) : pleinEcran ? (
        // T13 (K8 paire 3, CompanyCam) — barre de prise : dernière photo à gauche,
        // déclencheur rond au centre, rien d'autre. Le flux garde tout le reste de l'écran.
        <div className="grid grid-cols-3 items-center px-4 pt-3" data-testid="camera-barre">
          <div className="flex items-center gap-2 text-sm font-medium text-white">
            {shots.length > 0 && (
              <>
                <img src={shots[shots.length - 1].url} alt="" aria-hidden="true"
                  className="size-12 rounded-md border border-white/60 object-cover" />
                <span>{shots.length}</span>
              </>
            )}
          </div>
          <button
            type="button" disabled={!active} onClick={snap}
            aria-label={multiple && shots.length > 0 ? 'Photo suivante' : 'Prendre la photo'}
            className="mx-auto flex size-[76px] items-center justify-center rounded-full border-4 border-white bg-transparent disabled:opacity-50"
          >
            <span aria-hidden="true" className="size-[58px] rounded-full bg-white" />
          </button>
          <span />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button className={gardeDirecte ? 'min-h-14 w-full' : 'min-h-12'} disabled={!active} onClick={snap}>
            <Camera className="size-4" aria-hidden="true" />
            {multiple && shots.length > 0 ? 'Photo suivante' : 'Prendre la photo'}
          </Button>
          {/* NTMOB11 — validation finale de la pellicule (mode `multiple`). */}
          {multiple && shots.length > 0 && (
            <Button className="min-h-12" variant="secondary" onClick={close}>
              <ImagePlus className="size-4" aria-hidden="true" /> Terminé
            </Button>
          )}
        </div>
      )}
    </div>
  )
  return pleinEcran && typeof document !== 'undefined' ? createPortal(rendu, document.body) : rendu
}
