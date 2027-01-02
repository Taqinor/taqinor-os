// XSTK2 — Pad de signature tracée (canvas), même esprit que la signature
// client FG69 (`installations.Intervention.signature_client` — data-URL PNG).
// SOLMVP41 — déplacé de `features/logistique/` (sorti du MVP, Groupe SOLMVP)
// vers `features/installations/` : composant GÉNÉRIQUE (aucune dépendance
// logistique) consommé par SignatureLivraisonDialog.jsx (BL, kept — SOLMVP13)
// et SignatureClientPanel.jsx. Produit une donnée (data-URL PNG) au même
// format que `PreuveLivraison.signature_data`. Pointeur souris + tactile via
// Pointer Events (aucune dépendance npm). `onChange(dataUrl|null)` remonte la
// signature courante ; le parent gère l'appel réseau (mêmes conventions que
// `CameraCapture` : ce composant ne fait AUCUN appel réseau).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Eraser } from 'lucide-react'
import { Button } from '../../ui/Button'
import { hapticTap } from '../../lib/haptics'

// `libelles` (facultatif) : { zone, effacer, vide } — les trois textes du
// composant, pour une page qui ne parle pas français (page publique d'un acte
// envoyée en arabe). Sans lui, les textes français ci-dessous.
const LIBELLES = {
  zone: 'Zone de signature — tracez avec la souris ou le doigt',
  effacer: 'Effacer',
  vide: 'Signature vide — tracez dans la zone ci-dessus.',
}

export default function SignaturePad({ onChange, className = '', height = 160, libelles }) {
  const textes = { ...LIBELLES, ...libelles }
  const canvasRef = useRef(null)
  const drawingRef = useRef(false)
  const emptyRef = useRef(true)
  const pretRef = useRef(false)
  const onChangeRef = useRef(onChange)
  const [empty, setEmpty] = useState(true)

  useEffect(() => { onChangeRef.current = onChange })

  const ctx = useCallback(() => canvasRef.current?.getContext('2d') ?? null, [])

  const resize = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ratio = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    const largeur = Math.max(1, Math.round(rect.width * ratio))
    const hauteur = Math.max(1, Math.round(rect.height * ratio))
    // Redimensionner un canvas l'EFFACE. Sur téléphone, `resize` part aussi
    // quand la barre d'adresse se replie au défilement ou que le clavier
    // s'ouvre, sans que le cadre change : on garde alors le tracé.
    if (pretRef.current && canvas.width === largeur && canvas.height === hauteur) return
    canvas.width = largeur
    canvas.height = hauteur
    // Le cadre a vraiment changé (téléphone tourné) : le tracé est perdu, on le
    // dit — jamais un cadre vide à l'écran avec une signature encore retenue.
    if (pretRef.current && !emptyRef.current) {
      emptyRef.current = true
      setEmpty(true)
      onChangeRef.current?.(null)
    }
    pretRef.current = true
    const c = ctx()
    if (c) {
      c.scale(ratio, ratio)
      c.lineWidth = 2
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.strokeStyle = '#111'
    }
  }, [ctx])

  useEffect(() => {
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [resize])

  const point = (e) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const start = (e) => {
    drawingRef.current = true
    const c = ctx()
    const { x, y } = point(e)
    c?.beginPath()
    c?.moveTo(x, y)
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const move = (e) => {
    if (!drawingRef.current) return
    const c = ctx()
    const { x, y } = point(e)
    c?.lineTo(x, y)
    c?.stroke()
    if (emptyRef.current) {
      emptyRef.current = false
      setEmpty(false)
      // VX42 — retour haptique au premier trait tracé (signature capturée).
      hapticTap()
    }
  }

  const end = () => {
    if (!drawingRef.current) return
    drawingRef.current = false
    if (!emptyRef.current) {
      onChange?.(canvasRef.current?.toDataURL('image/png') ?? null)
    }
  }

  const clear = () => {
    const canvas = canvasRef.current
    const c = ctx()
    if (canvas && c) c.clearRect(0, 0, canvas.width, canvas.height)
    emptyRef.current = true
    setEmpty(true)
    onChange?.(null)
  }

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={textes.zone}
        style={{ height, touchAction: 'none' }}
        className="w-full cursor-crosshair rounded-xl border border-border bg-white"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
      />
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={clear} disabled={empty}>
          <Eraser className="size-4" aria-hidden="true" /> {textes.effacer}
        </Button>
        {empty && (
          <span className="text-xs text-muted-foreground">
            {textes.vide}
          </span>
        )}
      </div>
    </div>
  )
}
