// N4 — Checklist d'exécution du chantier (étapes cochables, avancement %).
// N9 — Sur les étapes « capture de série », on peut saisir un produit + n° de
// série qui crée un équipement du parc. La saisie de série ne bloque JAMAIS
// la complétion (cocher reste possible sans série).
// NTMOB11 — capture multi-photos horodatées géotaguées par étape : chaque
// photo passe par le flux d'upload EXISTANT (recordsApi.uploadAttachment,
// cible installations.installation — même galerie que ChantierPhotos.jsx),
// puis ses métadonnées (étape + géoloc/horodatage serveur) via
// installationsApi.ajouterChecklistPhotoMeta.
// J43 — portée sur le système de design (Progress, Checkbox, Input, Spinner).
import { useEffect, useRef, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Camera, CheckCircle2, Circle } from 'lucide-react'
import installationsApi from '../../api/installationsApi'
import recordsApi from '../../api/recordsApi'
import ProduitPicker from '../../components/ProduitPicker'
// APX31 — `Progress` n'est plus consommé directement ici : l'avancement passe
// par le composant partagé `ChecklistProgress` (le même que le panneau SAV).
import { ChecklistProgress, Checkbox, Input, Spinner, Button, toast } from '../../ui'
import { cn } from '../../lib/cn'
import { ecritureOuverte } from '../../features/installations/ecritures'
import { formatDate } from '../../lib/format'
import { heureMaroc } from '../../lib/dateLocale'
import { readCache } from '../../features/offlinesync/readCache'
import { compressPhotoForUpload } from '../preferences/prefs'
import CameraCapture from '../../features/pwa/CameraCapture'
import {
  withOfflineFallback, FIELD_OPS,
} from '../../features/installations/offline/fieldOutbox'
import { usePhotoSecurite } from '../../features/installations/terrain/photoSecurite'
import AvisPhotoSecurite from '../../features/installations/terrain/AvisPhotoSecurite'
import { direRefus, lireCoches, pointsAvecCoches, useSaisiesEnAttente } from '../../features/installations/terrain/saisiesEnAttente'

// Même calcul que le serveur (`completion`), refait seulement quand des coches attendent.
const pourcentage = (items) => (items.length
  ? Math.round((100 * items.filter((it) => it.fait).length) / items.length) : null)

// Verdict P4 n°1 (G2) — la réponse est gardée sur le téléphone ; sans réseau, la copie
// s'ouvre. Les coches pas encore envoyées y sont toujours comptées. Un refus du serveur
// (403, 404) reste un refus : jamais remplacé par une copie.
async function lireChecklist(id) {
  let data = null
  let copieDe = null
  try {
    // Hors ligne, la copie d'emblée : l'appel ne ferait qu'annoncer « Connexion perdue ».
    if (navigator.onLine === false) throw new Error('hors ligne')
    data = (await installationsApi.getChecklist(id)).data
    readCache.put('checklist', id, data).catch(() => undefined)
  } catch (err) {
    const statut = err?.response?.status
    if (statut && statut < 500) return { data: null }
    const copie = await readCache.get('checklist', id).catch(() => null)
    if (!copie) return { data: null }
    data = copie.data
    copieDe = copie.cachedAt
  }
  const coches = await lireCoches(id)
  return { data, copieDe, coches, points: pointsAvecCoches(data.items ?? [], coches) }
}

function PhotosEtape({ item, ouverte, ferme, onOuvrir }) {
  if (ouverte) {
    return (
      <Button type="button" size="sm" variant="ghost" className="min-w-12 shrink-0 gap-1" disabled={ferme}
        aria-label={`Photos — ${item.libelle}`} onClick={onOuvrir}>
        <Camera className="size-4" aria-hidden="true" />
        {item.photos_count > 0 ? item.photos_count : ''}
      </Button>
    )
  }
  return item.photos_count > 0 && (
    <span className="shrink-0 text-xs text-muted-foreground">
      {item.photos_count} photo{item.photos_count > 1 ? 's' : ''}
    </span>
  )
}

export default function ChantierChecklist({
  installationId, installation, produits, series = [], interventionSeries = [], onChanged, intervention,
}) {
  // Droit servi par le serveur : sans lui, l'étape et son état se lisent, sans case ni saisie de série.
  const peutCocher = ecritureOuverte(installation, 'cocher_checklist')
  const Ligne = peutCocher ? 'label' : 'div'
  // La photo est déposée PUIS rattachée à l'étape : il faut les deux droits, sinon un fichier resterait orphelin.
  const peutPhotographier = ecritureOuverte(installation, 'checklist_photo') && ecritureOuverte(installation, 'joindre')
  // Ouverte pendant une intervention, la photo d'étape attend la sécurité signée ; depuis la fiche du bureau, non.
  const securite = usePhotoSecurite(peutPhotographier ? intervention?.id : null)
  const [items, setItems] = useState([])
  const [completion, setCompletion] = useState(null)
  const [loading, setLoading] = useState(true)
  // ACHT71 — un échec de chargement n'est pas une liste vide.
  const [loadError, setLoadError] = useState(false)
  // Verdict P4 n°1 (G2) — heure de la copie gardée affichée faute de réseau.
  const [copieDe, setCopieDe] = useState(null)
  // Saisies de série en attente, par clé d'étape : { produit, numero_serie }
  const [serie, setSerie] = useState({})
  // NTMOB11 — clé de l'étape dont le panneau de capture photo est ouvert
  // (null = fermé). Un seul panneau à la fois, comme la saisie de série.
  const [photoCle, setPhotoCle] = useState(null)
  // Revue chantier 26/10/2026 — refus serveur par étape (affiché sous
  // l'étape ET en toast ; plus jamais avalé en silence).
  const [erreurs, setErreurs] = useState({})
  // N15 / VX227 — n° de série déjà présents sur ce chantier (avertissement de
  // doublon). Le Set UNIT désormais les deux sources : les séries du parc
  // (`series`) ET les relevés saisis côté intervention (`interventionSeries`,
  // F9) — une série saisie côté N9 est détectée en doublon côté F9 et
  // réciproquement, sans jamais fusionner les magasins.
  const seriesSet = new Set(
    [...series, ...interventionSeries]
      .map((s) => String(s || '').trim().toLowerCase())
      .filter(Boolean),
  )
  const isDoublon = (v) => {
    const t = (v || '').trim().toLowerCase()
    return !!t && seriesSet.has(t)
  }

  const demande = useRef(0)
  const load = useCallback(() => {
    const n = ++demande.current
    return lireChecklist(installationId).then(({ data, points, coches, copieDe: gardee }) => {
      if (n !== demande.current) return
      setLoading(false)
      setLoadError(!data)
      if (!data) return
      setItems(points)
      setCompletion(coches.size ? pourcentage(points) : data.completion)
      setCopieDe(gardee)
    })
  }, [installationId])
  useEffect(() => { load() }, [load])
  // Une coche gardée puis refusée par le serveur : la case revient à son état.
  const relire = useCallback((saisies) => {
    setErreurs((prev) => Object.fromEntries(Object.entries(prev).filter(([cle]) => saisies.ops.some((o) => (
      o.serverError && o.cible === `checklist:${installationId}:${cle}`)))))
    return load()
  }, [load, installationId])
  useSaisiesEnAttente(relire)

  const toggle = async (item, fait) => {
    const payload = { cle: item.cle, fait }
    // Sur une étape de capture, joindre l'éventuelle série saisie (optionnel).
    if (fait && item.capture_serie) {
      const s = serie[item.cle]
      if (s?.produit) {
        payload.equipements = [{ produit: s.produit, numero_serie: s.numero_serie || '' }]
      }
    }
    try {
      // N91 — repli hors-ligne : on file le cochage. ACHT71 — l'op porte aussi
      // la série saisie (`equipements`, forme du contrat ACHT40
      // field_sync_cocher_checklist.json) : elle n'est plus perdue hors-ligne.
      const equipements = payload.equipements ?? []
      const r = await withOfflineFallback(
        () => installationsApi.cocherChecklistMuet(installationId, payload),
        FIELD_OPS.COCHER_CHECKLIST,
        { chantier: installationId, cle: item.cle, fait, equipements },
        { refus: { cible: `checklist:${installationId}:${item.cle}`, libelle: item.libelle } })
      if (r.queued) {
        // Reflète l'état localement ; la synchro reposera le serveur au retour.
        const points = items.map((it) => it.cle === item.cle ? { ...it, fait } : it)
        setItems(points)
        setCompletion(pourcentage(points))
        toast.success(equipements.length
          ? 'Hors ligne — coché, série enregistrée à la synchro.'
          : 'Hors ligne — coché, synchro au retour du réseau.')
      } else {
        // ERR117 — `withOfflineFallback` renvoie {queued, data:<réponse axios BRUTE>}.
        setItems(r.data.data?.items ?? [])
        setCompletion(r.data.data?.completion)
        setCopieDe(null)
        readCache.put('checklist', installationId, r.data.data).catch(() => undefined)
      }
      setSerie((prev) => ({ ...prev, [item.cle]: undefined }))
      setErreurs((prev) => ({ ...prev, [item.cle]: undefined }))
      onChanged?.()
    } catch (err) {
      const data = err?.response?.data
      const message = (typeof data?.detail === 'string' && data.detail)
        || (Array.isArray(data?.cle) ? data.cle[0] : null)
        || "Impossible d'enregistrer cette étape. Réessayez."
      setErreurs((prev) => ({ ...prev, [item.cle]: message }))
      if (!await direRefus(`checklist:${installationId}:${item.cle}`, message, err)) setErreurs((prev) => ({ ...prev, [item.cle]: undefined }))
    }
  }

  const setSerieField = (cle, k, v) =>
    setSerie((prev) => ({ ...prev, [cle]: { ...(prev[cle] ?? {}), [k]: v } }))

  // NTMOB11 — une photo capturée pour l'étape `cle` : compression (même
  // pipeline que ChantierPhotos.jsx), upload générique (galerie du chantier),
  // puis pose du contexte étape + géoloc/horodatage serveur. Best-effort : un
  // échec réseau est signalé (toast) mais n'interrompt jamais la session de
  // capture — les photos déjà envoyées restent acquises.
  const capturePhoto = async (cle, file, geo) => {
    try {
      const compressed = await compressPhotoForUpload(file)
      const res = await recordsApi.uploadAttachment(
        'installations.installation', installationId, compressed, 'pendant')
      await installationsApi.ajouterChecklistPhotoMeta(installationId, {
        attachment: res.data.id,
        cle,
        latitude: geo?.latitude,
        longitude: geo?.longitude,
        precision_m: geo?.precision_m,
      })
      setItems((prev) => prev.map((it) => it.cle === cle
        ? { ...it, photos_count: (it.photos_count || 0) + 1 } : it))
    } catch {
      toast.error("Échec de l'envoi d'une photo. Réessayez.")
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {/* APX31 — la barre + le pourcentage sont désormais le composant PARTAGÉ
          `ui/ChecklistProgress`, adopté aussi par le panneau checklist SAV (qui
          n'avait qu'un texte plat). Rendu identique : le pourcentage reste
          celui calculé par le SERVEUR (`completion`), passé tel quel. */}
      {completion != null && (
        <ChecklistProgress percent={completion} show="percent" />
      )}
      {copieDe != null && !loadError && (
        <p role="status" className="text-sm text-muted-foreground">
          Copie gardée sur ce téléphone à {heureMaroc(copieDe)}.{peutCocher && ' Vos coches partiront au retour du réseau.'}
        </p>
      )}
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner /> Chargement…</p>
      ) : loadError ? (
        <p className="flex items-center gap-2 text-sm text-destructive" role="alert">
          Checklist indisponible —
          <Button type="button" size="sm" variant="outline"
                  onClick={() => { setLoading(true); load() }}>
            réessayer
          </Button>
        </p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucune étape modèle.{' '}
          <Link to="/parametres" className="font-medium text-primary underline">
            Configurer les étapes (Paramètres → Chantiers)
          </Link>
          .
        </p>
      ) : (
        <div className="flex flex-col">
          <AvisPhotoSecurite photo={securite} />
          {items.map((item) => {
            // Revue chantier 26/10/2026 — étape à photo obligatoire sans
            // photo : le serveur refuse la coche (409) ; l'écran le dit avant.
            const photoRequise = item.photo_obligatoire && !item.fait
              && !(item.photos_count > 0)
            return (
            <div key={item.id} className="border-b border-border py-2.5 last:border-0">
              <div className="flex min-h-11 items-center gap-3">
                {/* N12 — zones tactiles agrandies pour usage terrain/gants. */}
                <Ligne
                  className={cn('flex min-h-11 flex-1 items-center gap-3',
                    peutCocher && (photoRequise ? 'cursor-not-allowed' : 'cursor-pointer'))}
                  title={peutCocher && photoRequise
                    ? 'Photo requise : ajoutez une photo de cette étape avant de la cocher.'
                    : undefined}
                >
                  {peutCocher ? (
                    <Checkbox
                      className="size-6"
                      checked={!!item.fait}
                      disabled={photoRequise}
                      aria-label={item.libelle}
                      onCheckedChange={(c) => toggle(item, c === true)}
                    />
                  ) : item.fait ? (
                    <CheckCircle2 className="size-5 shrink-0 text-success" role="img" aria-label="Étape faite" />
                  ) : (
                    <Circle className="size-5 shrink-0 text-muted-foreground" role="img" aria-label="Étape à faire" />
                  )}
                  <span className={cn(
                    'text-sm',
                    item.fait ? 'text-muted-foreground line-through' : 'text-foreground',
                  )}>
                    {item.libelle}
                  </span>
                  {photoRequise && (
                    <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
                      Photo requise
                    </span>
                  )}
                  {item.fait && (item.fait_par_nom || item.fait_le) && (
                    <span className="ml-auto text-right text-xs text-muted-foreground">
                      {item.fait_par_nom ? `par ${item.fait_par_nom}` : ''}
                      {item.fait_le ? ` le ${formatDate(item.fait_le)}` : ''}
                    </span>
                  )}
                </Ligne>
                {/* NTMOB11 — capture multi-photos horodatées géotaguées pour
                    cette étape précise (indépendant du cochage). */}
                <PhotosEtape item={item} ouverte={peutPhotographier} ferme={securite.ferme}
                  onOuvrir={() => setPhotoCle((prev) => prev === item.cle ? null : item.cle)} />
              </div>
              {erreurs[item.cle] && (
                <p role="alert" className="ml-9 text-xs text-destructive">
                  {erreurs[item.cle]}
                </p>
              )}
              {/* N9 — saisie optionnelle de série sur les étapes concernées.
                  N12 — empilé pleine largeur sur mobile, deux colonnes en sm+. */}
              {peutCocher && item.capture_serie && !item.fait && (
                <div className="ml-7 mt-1.5 flex flex-col gap-2 sm:grid sm:grid-cols-2">
                  <ProduitPicker produits={produits ?? []}
                                 value={serie[item.cle]?.produit ?? ''}
                                 onChange={(v) => setSerieField(item.cle, 'produit', v)} />
                  <Input className="w-full" placeholder="N° de série (optionnel)"
                         value={serie[item.cle]?.numero_serie ?? ''}
                         onChange={(e) => setSerieField(item.cle, 'numero_serie', e.target.value)} />
                  {isDoublon(serie[item.cle]?.numero_serie) && (
                    <span className="text-xs text-destructive sm:col-span-2">
                      Ce numéro de série existe déjà sur ce chantier.
                    </span>
                  )}
                </div>
              )}
              {/* NTMOB11 — panneau de capture multi-photos, fermé par défaut. */}
              {peutPhotographier && !securite.ferme && photoCle === item.cle && (
                <div className="ml-7 mt-1.5">
                  <CameraCapture
                    multiple
                    filename={`checklist-${item.cle}.jpg`}
                    onCapture={(file, geo) => capturePhoto(item.cle, file, geo)}
                    onClose={() => setPhotoCle(null)}
                  />
                </div>
              )}
            </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
