// AVIS44 — annotation des photos de visite (à la CompanyCam) : flèches,
// cercles, traits à main levée et texte, au doigt comme à la souris.
//
// L'annotation est une COUCHE vectorielle servie par le serveur
// (`photo.annotation`, `apps/visites/annotation.py`) : l'original de la photo
// n'est jamais retouché. Les coordonnées sont des FRACTIONS de l'image (0..1),
// donc la même couche se pose sur une vignette, l'agrandissement de la revue
// bureau et la vignette du compte rendu PDF. Épaisseur, pointe de flèche et
// taille du texte sont des fractions de la LARGEUR de l'image — mêmes valeurs
// que le dessin serveur du PDF.
//
// Nouveau fichier car : un éditeur partagé par le wizard terrain et la revue
// bureau (deux écrans) — ni l'un ni l'autre n'en est le foyer.
import { useRef, useState } from 'react'
import { Undo2, Trash2 } from 'lucide-react'
import visitesApi from '../../api/visitesApi'
import {
  Button, Input, Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '../../ui'
import { toast } from '../../ui/confirm'
import { apiErrorMessage } from '../../lib/apiError'
import {
  COULEURS_ANNOTATION, OUTILS_ANNOTATION, EPAISSEUR, TAILLE_TEXTE, POINTE_FLECHE,
  MAX_TEXTE, MAX_POINTS_TRAIT, couleurDe, pointNormalise, formeTerminee, pointeFleche,
} from './annotationPhoto'

function Forme({ forme, w, h }) {
  const couleur = couleurDe(forme.couleur)
  const trait = Math.max(2, EPAISSEUR * w)
  const pts = (forme.points ?? []).map(([x, y]) => [x * w, y * h])
  const commun = {
    stroke: couleur, strokeWidth: trait, fill: 'none',
    strokeLinecap: 'round', strokeLinejoin: 'round',
  }
  if (forme.type === 'fleche' && pts.length >= 2) {
    const [a, b] = [pts[0], pts[pts.length - 1]]
    const [g, d] = pointeFleche(a, b, POINTE_FLECHE * w)
    return (
      <g>
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} {...commun} />
        <polyline points={[g, b, d].map((p) => p.join(',')).join(' ')} {...commun} />
      </g>
    )
  }
  if (forme.type === 'cercle' && pts.length >= 2) {
    const [a, b] = [pts[0], pts[pts.length - 1]]
    return (
      <ellipse
        cx={(a[0] + b[0]) / 2} cy={(a[1] + b[1]) / 2}
        rx={Math.abs(b[0] - a[0]) / 2} ry={Math.abs(b[1] - a[1]) / 2} {...commun}
      />
    )
  }
  if (forme.type === 'trait' && pts.length >= 1) {
    return <polyline points={pts.map((p) => p.join(',')).join(' ')} {...commun} />
  }
  if (forme.type === 'texte' && pts.length >= 1 && forme.texte) {
    return (
      <text
        x={pts[0][0]} y={pts[0][1]} fill={couleur} dominantBaseline="hanging"
        fontSize={Math.max(10, TAILLE_TEXTE * w)} fontFamily="sans-serif"
        stroke={forme.couleur === 'noir' ? '#FFFFFF' : '#111111'}
        strokeWidth={Math.max(1, trait / 2)} paintOrder="stroke"
      >
        {forme.texte}
      </text>
    )
  }
  return null
}

// La couche seule, posée sur la boîte de l'image (même rapport de côtés).
export function CoucheAnnotation({ formes, taille }) {
  if (!formes?.length || !taille) return null
  const { w, h } = taille
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true"
      data-testid="couche-annotation"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {formes.map((f, i) => <Forme key={i} forme={f} w={w} h={h} />)}
    </svg>
  )
}

// Une photo de visite avec sa couche d'annotation par-dessus. L'image garde
// son rapport de côtés (jamais rognée) : la couche tombe juste.
export function PhotoAnnotee({ photo, className = '', alt, bloc = false }) {
  const [taille, setTaille] = useState(null)
  const formes = photo?.annotation?.formes ?? []
  return (
    <span className={bloc ? 'relative block leading-none' : 'relative inline-block align-top leading-none'}>
      <img
        src={photo.url} alt={alt ?? photo.filename}
        className={`block ${className}`}
        onLoad={(e) => setTaille({ w: e.currentTarget.naturalWidth || 1, h: e.currentTarget.naturalHeight || 1 })}
      />
      <CoucheAnnotation formes={formes} taille={taille} />
    </span>
  )
}

// L'éditeur plein écran. `lectureSeule` (visite gelée) : la photo et sa couche,
// sans outil. `onEnregistre(agregat)` reçoit l'agrégat rendu par le serveur.
export function PhotoAnnotationEditeur({
  visiteId, photo, titre, lectureSeule = false, onFermer, onEnregistre, onSupprimer,
}) {
  const [formes, setFormes] = useState(() => photo?.annotation?.formes ?? [])
  const [outil, setOutil] = useState('fleche')
  const [couleur, setCouleur] = useState('rouge')
  const [brouillon, setBrouillon] = useState(null)
  const [texteEnAttente, setTexteEnAttente] = useState(null)
  const [texte, setTexte] = useState('')
  const [taille, setTaille] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const [modifie, setModifie] = useState(false)
  const zone = useRef(null)

  const ajouter = (forme) => {
    const propre = formeTerminee(forme)
    if (!propre) return
    setFormes((liste) => [...liste, propre])
    setModifie(true)
  }

  const point = (e) => pointNormalise(e.clientX, e.clientY, zone.current?.getBoundingClientRect())

  const onDown = (e) => {
    if (lectureSeule) return
    e.preventDefault()
    const p = point(e)
    if (outil === 'texte') {
      setTexteEnAttente(p)
      return
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setBrouillon({ type: outil, couleur, points: outil === 'trait' ? [p] : [p, p] })
  }
  const onMove = (e) => {
    if (!brouillon) return
    const p = point(e)
    setBrouillon((b) => (b.type === 'trait'
      ? { ...b, points: b.points.length < MAX_POINTS_TRAIT ? [...b.points, p] : b.points }
      : { ...b, points: [b.points[0], p] }))
  }
  const onUp = () => {
    if (!brouillon) return
    ajouter(brouillon)
    setBrouillon(null)
  }

  const poserTexte = (e) => {
    e.preventDefault()
    if (!texteEnAttente) return
    ajouter({ type: 'texte', couleur, points: [texteEnAttente], texte })
    setTexte('')
    setTexteEnAttente(null)
  }

  const enregistrer = async () => {
    setEnvoi(true)
    try {
      const res = await visitesApi.annoterVisitePhoto(visiteId, photo.id, formes)
      toast.success(formes.length ? 'Annotation enregistrée.' : 'Annotation effacée.')
      setModifie(false)
      onEnregistre?.(res.data)
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Enregistrement de l’annotation impossible. Réessayez avec du réseau.'))
    } finally {
      setEnvoi(false)
    }
  }

  const affichees = brouillon ? [...formes, brouillon] : formes

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !modifie) onFermer() }}>
      {/* T17 — à l'ouverture, le focus va au dialogue lui-même, jamais sur « Supprimer »
          (premier bouton de la feuille) : la touche Entrée ne doit rien supprimer. */}
      <DialogContent
        showClose={false} className="visite-terrain-dialogue max-h-[100dvh] max-w-4xl overflow-y-auto"
        onOpenAutoFocus={(e) => { e.preventDefault(); e.currentTarget.focus() }}
      >
        {/* T17 (K8) — « Supprimer » vit EN HAUT, à côté du titre : loin de « Fermer » et de
            « Enregistrer », pour ne jamais le toucher à la place de l'un d'eux. La confirmation
            nommée reste à l'appelant. */}
        <DialogHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <DialogTitle className="min-w-0">{lectureSeule ? titre : `Annoter — ${titre}`}</DialogTitle>
          {!lectureSeule && onSupprimer && (
            <Button
              type="button" variant="outline" size="sm"
              className="min-h-12 shrink-0 border-destructive text-destructive"
              aria-label={`Supprimer la photo ${photo.filename}`}
              onClick={onSupprimer}
            >
              <Trash2 aria-hidden="true" />Supprimer
            </Button>
          )}
        </DialogHeader>

        <div className="flex justify-center">
          <div
            ref={zone}
            className="relative inline-block select-none"
            style={{ touchAction: lectureSeule ? 'auto' : 'none' }}
            data-testid="zone-annotation"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <img
              src={photo.url_originale ?? photo.url} alt={`${photo.filename} (originale)`} draggable={false}
              className="block max-h-[60vh] max-w-full"
              onLoad={(e) => setTaille({ w: e.currentTarget.naturalWidth || 1, h: e.currentTarget.naturalHeight || 1 })}
            />
            <CoucheAnnotation formes={affichees} taille={taille} />
          </div>
        </div>

        {!lectureSeule && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {outil === 'texte'
                ? 'Touchez la photo là où le texte commence.'
                : 'Glissez sur la photo pour dessiner. L’original est toujours gardé.'}
            </p>

            {texteEnAttente && (
              <form className="flex flex-wrap items-end gap-2" onSubmit={poserTexte} noValidate>
                <Input
                  autoFocus aria-label="Texte à poser sur la photo" value={texte}
                  maxLength={MAX_TEXTE} className="min-h-12 flex-1"
                  onChange={(e) => setTexte(e.target.value)}
                />
                <Button type="submit" className="min-h-12" disabled={!texte.trim()}>Poser le texte</Button>
                <Button type="button" variant="outline" className="min-h-12" onClick={() => setTexteEnAttente(null)}>
                  Annuler
                </Button>
              </form>
            )}

            <div role="group" aria-label="Outil" className="grid grid-cols-4 gap-2">
              {OUTILS_ANNOTATION.map((o) => (
                <Button
                  key={o.code} type="button" variant={outil === o.code ? 'default' : 'outline'}
                  aria-pressed={outil === o.code} className="h-auto min-h-14 min-w-0 flex-col gap-1 px-1 py-2"
                  onClick={() => { setOutil(o.code); setTexteEnAttente(null) }}
                >
                  <o.Icone className="size-5" aria-hidden="true" />
                  {o.libelle}
                </Button>
              ))}
            </div>

            {/* T17 (K8) — une pastille par couleur, sur une seule ligne ; le nom reste lu par
                le lecteur d'écran. */}
            <div role="group" aria-label="Couleur" className="grid grid-cols-5 gap-2">
              {COULEURS_ANNOTATION.map((c) => (
                <Button
                  key={c.code} type="button" variant={couleur === c.code ? 'default' : 'outline'}
                  aria-pressed={couleur === c.code} title={c.libelle} className="min-h-12 min-w-0 px-1"
                  onClick={() => setCouleur(c.code)}
                >
                  <span
                    aria-hidden="true" className="size-7 rounded-full border border-muted-foreground"
                    style={{ backgroundColor: c.valeur }}
                  />
                  <span className="sr-only">{c.libelle}</span>
                </Button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button" variant="outline" className="min-h-12 min-w-0 px-2" disabled={!formes.length}
                onClick={() => { setFormes((l) => l.slice(0, -1)); setModifie(true) }}
              >
                <Undo2 className="size-5" aria-hidden="true" />
                Annuler le dernier
              </Button>
              <Button
                type="button" variant="outline" className="min-h-12 min-w-0 px-2" disabled={!formes.length}
                onClick={() => { setFormes([]); setModifie(true) }}
              >
                <Trash2 className="size-5" aria-hidden="true" />
                Tout effacer
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className="min-h-12" onClick={onFermer}>
            {lectureSeule || !modifie ? 'Fermer' : 'Fermer sans enregistrer'}
          </Button>
          {!lectureSeule && (
            <Button type="button" className="min-h-14" disabled={envoi || !modifie} onClick={enregistrer}>
              {envoi ? 'Enregistrement…' : 'Enregistrer l’annotation'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
