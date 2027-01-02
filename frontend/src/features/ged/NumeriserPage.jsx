// XGED12 — Capture mobile photo → PDF multi-pages classé en GED.
//
// Écran « Numériser » : prises de photos successives à la caméra (réutilise
// `CameraCapture` — même composant `getUserMedia` que FG385 côté
// interventions), recadrage/rotation CÔTÉ CLIENT via canvas (`capture.js`),
// puis upload multipart de toutes les photos vers `documents/assembler-photos/`
// — l'assemblage en UN SEUL PDF multi-pages se fait CÔTÉ SERVEUR (Pillow, déjà
// pinné). Passe par le MÊME chemin que le téléversement existant (U14) : le
// PDF assemblé devient un Document + version 1 dans le dossier choisi, avec
// les métadonnées saisies sur le terrain (nom/description).
import { useEffect, useMemo, useState } from 'react'
import {
  Camera, Trash2, RotateCw, Loader2, FileText, Upload, X, FileUp,
} from 'lucide-react'
import gedApi from '../../api/gedApi'
import { toutesLesPages, toastSiMuet } from './listesGed'
import { useDirtyGuard } from '../../ui/useDirtyGuard'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
// APX32 (e) — en-tête UNIQUE de l'app (VX28), fin du 4ᵉ idiome.
import EnteteGed from './EnteteGed'
import {
  Card, CardContent, Button, EmptyState, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem, Input, Textarea, toast, FloatingActionButton,
} from '../../ui'
import CameraCapture from '../pwa/CameraCapture.jsx'
import { compressPhotoForUpload } from '../../pages/preferences/prefs'
import { buildFolderTree, flattenVisible } from './tree.js'
import {
  makeCapturedPage, rotatePageInList, removePageFromList, rotateImageBlob,
} from './capture.js'

let nextPageId = 1

const PHOTOS_A_CLASSER = 'Vos photos ne sont pas encore classées : elles seront perdues si vous quittez.'

const compte = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

export default function NumeriserPage() {
  const [cabinets, setCabinets] = useState([])
  const [cabinetId, setCabinetId] = useState(null)
  const [folders, setFolders] = useState([])
  const [folderId, setFolderId] = useState('')

  const [pages, setPages] = useState([]) // [{id, file, rotation}]
  const [cameraOpen, setCameraOpen] = useState(false)
  const [nom, setNom] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  // GED31/WIR249 — scan-lot : N fichiers déjà numérisés (scanner à plat,
  // export d'une autre appli…) → un Document + version 1 PAR fichier (jamais
  // un assemblage, contrairement aux photos caméra ci-dessus). Utilise le
  // MÊME dossier cible (folderId) que le flux caméra.
  const [scanFiles, setScanFiles] = useState([])
  const [scanBusy, setScanBusy] = useState(false)
  // ADOC27 — « un document par séparateur » (page blanche / QR) au lieu
  // d'un document par fichier.
  const [separerLot, setSeparerLot] = useState(false)
  // Ce que le dernier import a refusé : son bilan et la raison de chaque fichier.
  const [refus, setRefus] = useState(null) // { bilan, motifs: Map(fichier → raison) }
  const choisirScans = (files) => { setScanFiles(files); setRefus(null) }

  // Des photos pas encore classées : on demande avant de quitter ou de fermer.
  useDirtyGuard(pages.length > 0, PHOTOS_A_CLASSER)
  useNavigationGuard(pages.length > 0, PHOTOS_A_CLASSER)

  useEffect(() => {
    let alive = true
    toutesLesPages(gedApi.getCabinets)
      .then((list) => {
        if (!alive) return
        setCabinets(list)
        if (list.length) setCabinetId((c) => c ?? list[0].id)
      })
      .catch(() => { if (alive) setError('Impossible de charger les armoires.') })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (cabinetId == null) return
    let alive = true
    toutesLesPages(gedApi.getDossiers, { cabinet: cabinetId })
      .then((list) => { if (alive) setFolders(list) })
      .catch(() => { if (alive) setFolders([]) })
    return () => { alive = false }
  }, [cabinetId])

  const folderOptions = useMemo(() => {
    const tree = buildFolderTree(folders)
    return flattenVisible(tree, new Set(folders.map((f) => f.id)))
  }, [folders])

  // NTMOB12 — compresse AVANT d'ajouter à la liste (respecte la préférence
  // « Qualité photo », Mes préférences) : réduit la consommation data et
  // accélère l'upload final, la rotation (submit) opère sur le fichier déjà
  // compressé sans perte perceptible supplémentaire.
  const addPhoto = async (file) => {
    const compressed = await compressPhotoForUpload(file)
    setPages((prev) => [...prev, makeCapturedPage(nextPageId++, compressed)])
    setCameraOpen(false)
  }

  const rotate = (id) => setPages((prev) => rotatePageInList(prev, id))
  const remove = (id) => setPages((prev) => removePageFromList(prev, id))

  const submit = async (e) => {
    e.preventDefault()
    if (!folderId || pages.length === 0 || busy) return
    setBusy(true)
    try {
      // Applique la rotation choisie côté client (canvas) AVANT l'envoi — le
      // serveur reçoit des photos déjà orientées, il ne fait qu'assembler.
      const photos = await Promise.all(
        pages.map((p) => (p.rotation === 0
          ? Promise.resolve(p.file)
          : rotateImageBlob(p.file, p.rotation))))
      const resp = await gedApi.assemblerPhotos({
        folder: folderId, photos, nom: nom.trim(), description: description.trim(),
      })
      toast.success(
        `PDF de ${pages.length} page${pages.length > 1 ? 's' : ''} classé dans le dossier.`)
      setPages([])
      setNom('')
      setDescription('')
      return resp
    } catch (err) {
      toastSiMuet(err, 'Assemblage impossible.')
    } finally {
      setBusy(false)
    }
  }

  // Les fichiers refusés restent choisis, chacun avec sa raison.
  const apresImport = ({ documents = [], erreurs = [] }) => {
    if (!erreurs.length) {
      toast.success(`${compte(documents.length, 'document')} importé${documents.length > 1 ? 's' : ''}.`)
      choisirScans([])
      return
    }
    const recus = documents.length
      ? `${compte(documents.length, 'document')} importé${documents.length > 1 ? 's' : ''}`
      : 'Aucun document importé'
    const bilan = `${recus}, ${compte(erreurs.length, 'fichier')} refusé${erreurs.length > 1 ? 's' : ''}.`
    // Par rang dans le lot : deux photos peuvent porter le même nom.
    const motifs = new Map(erreurs.map((e) => [scanFiles[e.rang], e.detail]))
    setScanFiles(scanFiles.filter((f) => motifs.has(f)))
    setRefus({ bilan, motifs })
    toast.error(bilan)
  }

  // GED31/WIR249 — soumet le lot de fichiers scannés (chacun devient son
  // propre Document, contrairement à l'assemblage photo ci-dessus). Un
  // fichier au format refusé est listé dans `erreurs` sans bloquer le reste.
  const submitScanLot = async () => {
    if (!folderId || scanFiles.length === 0 || scanBusy) return
    setScanBusy(true)
    try {
      if (separerLot) {
        // ADOC27 — lot séparé : le serveur découpe aux pages séparatrices.
        const res = await gedApi.deposerLotScansSepare({ folder: folderId, files: scanFiles })
        const n = (res?.data?.documents || []).length
        toast.success(`${n} document${n > 1 ? 's' : ''} créé${n > 1 ? 's' : ''}.`)
        choisirScans([])
        return
      }
      const res = await gedApi.scanLot({ folder: folderId, files: scanFiles })
      apresImport(res?.data || {})
    } catch (err) {
      // Tout le lot refusé : le serveur répond 400, avec le détail par fichier.
      if (err?.response?.data?.erreurs?.length) apresImport(err.response.data)
      else toastSiMuet(err, 'Import impossible.')
    } finally {
      setScanBusy(false)
    }
  }

  const hasCabinet = cabinetId != null

  return (
    <div className="page">
      <EnteteGed
        icon={Camera}
        title="Numériser"
        subtitle="Prenez des photos successives à la caméra du téléphone — elles seront assemblées en un seul PDF et classées dans le dossier choisi."
      />

      {error ? (
        <EmptyState title="Erreur" description={error} />
      ) : (
        <>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(240px,340px)_minmax(0,1fr)]">
          <Card>
            <CardContent className="flex flex-col gap-3 p-4">
              <label className="grid gap-1 text-[13px]">
                <span className="text-muted-foreground">Armoire</span>
                <Select value={cabinetId != null ? String(cabinetId) : ''}
                  onValueChange={(v) => { setCabinetId(Number(v)); setFolderId('') }}>
                  <SelectTrigger aria-label="Choisir l'armoire">
                    <SelectValue placeholder="Armoire" />
                  </SelectTrigger>
                  <SelectContent>
                    {cabinets.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.nom}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>

              <label className="grid gap-1 text-[13px]">
                <span className="text-muted-foreground">Dossier de destination</span>
                <Select value={folderId ? String(folderId) : ''}
                  onValueChange={(v) => setFolderId(Number(v))}
                  disabled={!hasCabinet}>
                  <SelectTrigger aria-label="Choisir le dossier">
                    <SelectValue placeholder="Dossier" />
                  </SelectTrigger>
                  <SelectContent>
                    {folderOptions.map((f) => (
                      <SelectItem key={f.id} value={String(f.id)}>
                        {'  '.repeat(f.depth)}{f.nom}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>

              <Input aria-label="Nom du document" className="max-md:min-h-11"
                placeholder="Nom du document (ex. Chantier Casablanca)"
                value={nom} onChange={(e) => setNom(e.target.value)} />
              <Textarea aria-label="Description" rows={2}
                placeholder="Description (facultatif)"
                value={description} onChange={(e) => setDescription(e.target.value)} />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              {cameraOpen ? (
                <CameraCapture
                  onCapture={addPhoto}
                  onClose={() => setCameraOpen(false)}
                  filename={`page-${pages.length + 1}.jpg`}
                />
              ) : (
                <Button onClick={() => setCameraOpen(true)} disabled={!hasCabinet}>
                  <Camera className="size-4" aria-hidden="true" />
                  {pages.length === 0 ? 'Prendre la première photo' : 'Ajouter une photo'}
                </Button>
              )}

              {pages.length === 0 ? (
                <p className="mt-4 text-[13px] text-muted-foreground">
                  Aucune photo pour l'instant. Chaque photo devient une page du
                  PDF final, dans l'ordre de capture.
                </p>
              ) : (
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {pages.map((p, idx) => (
                    <li key={p.id}
                      className="relative overflow-hidden rounded-lg border border-border bg-muted/30">
                      <img
                        src={URL.createObjectURL(p.file)}
                        alt={`Page ${idx + 1}`}
                        style={{ transform: `rotate(${p.rotation}deg)` }}
                        loading="lazy"
                        className="aspect-[3/4] w-full object-cover" />
                      <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[11px] text-white">
                        Page {idx + 1}
                      </span>
                      {/* Sous la photo, un à chaque bord : 44 px au téléphone. */}
                      <div className="relative flex justify-between gap-2 bg-card p-1">
                        <button type="button" title="Pivoter" aria-label={`Pivoter la page ${idx + 1}`}
                          onClick={() => rotate(p.id)}
                          className="inline-flex size-11 items-center justify-center rounded-full border border-border md:size-8">
                          <RotateCw className="size-4" aria-hidden="true" />
                        </button>
                        <button type="button" title="Supprimer" aria-label={`Supprimer la page ${idx + 1}`}
                          onClick={() => remove(p.id)}
                          className="inline-flex size-11 items-center justify-center rounded-full border border-border md:size-8">
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button variant="default" onClick={submit}
                  disabled={!folderId || pages.length === 0 || busy}>
                  {busy
                    ? <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    : <Upload className="size-4" aria-hidden="true" />}
                  Assembler en PDF et classer ({pages.length})
                </Button>
                {pages.length > 0 && !busy && (
                  <Button variant="ghost" onClick={() => setPages([])}>
                    <Trash2 className="size-4" aria-hidden="true" /> Tout effacer
                  </Button>
                )}
              </div>
              {!folderId && pages.length > 0 && (
                <p className="mt-2 flex items-center gap-1 text-[12.5px] text-muted-foreground">
                  <FileText className="size-3.5" aria-hidden="true" />
                  Choisissez un dossier de destination avant d'assembler.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* GED31/WIR249 — scan-lot : import de fichiers déjà numérisés
            (scanner à plat, export…), un Document PAR fichier — pas
            d'assemblage. Utilise le même dossier cible que le flux caméra. */}
        <Card className="mt-4">
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex items-center gap-2">
              <FileUp className="size-4 text-muted-foreground" aria-hidden="true" />
              <h2 className="text-sm font-medium">Importer des fichiers déjà numérisés</h2>
            </div>
            <p className="text-[12.5px] text-muted-foreground">
              Chaque fichier devient son propre document dans le dossier choisi
              ci-dessus. Pour réunir plusieurs pages en un seul PDF, prenez-les
              en photo.
            </p>
            <input type="file" multiple
              aria-label="Fichiers à numériser"
              disabled={!hasCabinet || !folderId}
              onChange={(e) => choisirScans(Array.from(e.target.files || []))}
              className="w-full min-w-0 text-[13px] max-md:min-h-11" />
            <label className="flex items-center max-md:min-h-11 gap-2 text-[12.5px]">
              <input type="checkbox" checked={separerLot}
                onChange={(e) => setSeparerLot(e.target.checked)} />
              Séparer par page blanche ou QR (un document par séparateur, images)
            </label>
            {scanFiles.length > 0 && (
              <ul className="flex flex-col gap-0.5 text-[12.5px] text-muted-foreground [overflow-wrap:anywhere]">
                {scanFiles.map((f, i) => (
                  <li key={`${f.name}-${i}`}>
                    {f.name}
                    {refus?.motifs.get(f) && <span className="block text-destructive">{refus.motifs.get(f)}</span>}
                  </li>
                ))}
              </ul>
            )}
            {refus && <p role="alert" className="text-[13px] text-destructive">{refus.bilan}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="default" onClick={submitScanLot}
                disabled={!folderId || scanFiles.length === 0 || scanBusy}>
                {scanBusy
                  ? <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  : <FileUp className="size-4" aria-hidden="true" />}
                Importer ({scanFiles.length})
              </Button>
              {scanFiles.length > 0 && !scanBusy && (
                <Button variant="ghost" onClick={() => choisirScans([])}>
                  <Trash2 className="size-4" aria-hidden="true" /> Tout effacer
                </Button>
              )}
            </div>
            {!folderId && scanFiles.length > 0 && (
              <p className="flex items-center gap-1 text-[12.5px] text-muted-foreground">
                <FileText className="size-3.5" aria-hidden="true" />
                Choisissez un dossier de destination avant d'importer.
              </p>
            )}
          </CardContent>
        </Card>
        </>
      )}

      {/* VX42 — FAB : le pouce vit dans le tiers bas de l'écran sur le
          terrain. Masqué le temps que la caméra est déjà ouverte ou tant
          qu'aucune armoire n'est choisie. Libellé DISTINCT du bouton inline
          « Prendre la première photo »/« Ajouter une photo » (même action,
          mais un nom accessible différent — deux boutons identiques
          coexistent à l'écran, un test `getByRole` sur l'un ne doit jamais
          matcher les deux). */}
      {hasCabinet && !cameraOpen && (
        <FloatingActionButton
          label="Photo (caméra)"
          icon={<Camera className="size-5" aria-hidden="true" />}
          onClick={() => setCameraOpen(true)} />
      )}
    </div>
  )
}
