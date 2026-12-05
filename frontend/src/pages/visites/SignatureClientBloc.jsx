// AVIS31 (D-VIS-4) — signature FACULTATIVE du client, à la fin de la visite
// guidée (page « Vérifier avant de terminer ») : tracé au doigt (canvas,
// pointer events), nom tapé, « Enregistrer la signature ». Le serveur range le
// PNG et renvoie l'agrégat complet (PACT10) : l'écran remplace son état par
// lui, il ne garde aucune signature « locale » qui ferait croire à un envoi.
// Nouveau fichier car : `VisiteWizardPage.jsx` est déjà long et le canvas est
// autonome.
import { useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import visitesApi from '../../api/visitesApi'
import { Button, Input, Label } from '../../ui'

function dateFr(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR')
}

function messageRefus(err) {
  const erreurs = err?.response?.data?.erreurs
  if (erreurs && typeof erreurs === 'object') {
    const premier = Object.values(erreurs)[0]
    if (premier) return Array.isArray(premier) ? premier.join(' ') : String(premier)
  }
  return 'Signature non enregistrée — réessayez.'
}

export default function SignatureClientBloc({ visite, onEnregistree }) {
  const canvasRef = useRef(null)
  const traceEnCours = useRef(false)
  const [aTrace, setATrace] = useState(false)
  const [nom, setNom] = useState(visite?.client_panel?.lead_nom ?? '')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const signature = visite?.signature ?? null
  const modifiable = !!visite?.modifiable

  const point = (e) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const echelleX = rect.width ? canvas.width / rect.width : 1
    const echelleY = rect.height ? canvas.height / rect.height : 1
    return [(e.clientX - rect.left) * echelleX, (e.clientY - rect.top) * echelleY]
  }
  const contexte = () => canvasRef.current?.getContext?.('2d') ?? null

  const debut = (e) => {
    e.preventDefault()
    traceEnCours.current = true
    canvasRef.current?.setPointerCapture?.(e.pointerId)
    const ctx = contexte()
    if (ctx) {
      const [x, y] = point(e)
      ctx.lineWidth = 2.5
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#0f172a'
      ctx.beginPath()
      ctx.moveTo(x, y)
    }
    setATrace(true)
  }
  const deplacement = (e) => {
    if (!traceEnCours.current) return
    const ctx = contexte()
    if (ctx) {
      const [x, y] = point(e)
      ctx.lineTo(x, y)
      ctx.stroke()
    }
  }
  const fin = () => { traceEnCours.current = false }

  const effacer = () => {
    const canvas = canvasRef.current
    contexte()?.clearRect(0, 0, canvas.width, canvas.height)
    setATrace(false)
    setErreur('')
  }

  const enregistrer = async () => {
    setErreur('')
    setEnvoi(true)
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png')
      const res = await visitesApi.signerVisite(visite.id, { nom: nom.trim(), data_url: dataUrl })
      onEnregistree?.(res.data)
      effacer()
    } catch (err) {
      setErreur(messageRefus(err))
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section
      aria-labelledby="visite-signature-titre" data-testid="visite-signature"
      className="space-y-2 rounded-lg border border-border p-3"
    >
      <h3 id="visite-signature-titre" className="text-sm font-semibold">Signature du client (facultatif)</h3>
      {signature && (
        <p role="status" className="inline-flex items-center gap-1 text-sm" data-testid="visite-signature-enregistree">
          <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />
          Signée par {signature.nom}{signature.signee_le ? ` le ${dateFr(signature.signee_le)}` : ''}
        </p>
      )}
      {/* AVIS58 — la signature enregistrée se VOIT (route `signature-image`),
          le cadre ci-dessous ne sert qu'à en tracer une nouvelle. */}
      {signature?.url && (
        <img
          src={signature.url} alt={`Signature de ${signature.nom || 'le client'}`}
          data-testid="visite-signature-vignette"
          className="h-20 w-auto max-w-full rounded-md border border-border bg-white object-contain"
        />
      )}
      {modifiable && (
        <>
          <p className="text-xs text-muted-foreground">
            {signature ? 'Une nouvelle signature remplacera la précédente.' : 'Le client signe au doigt dans le cadre.'}
          </p>
          <canvas
            ref={canvasRef} width={600} height={200}
            aria-label="Zone de signature du client" role="img"
            data-testid="visite-signature-zone"
            className="h-40 w-full touch-none rounded-md border border-dashed border-border bg-white"
            onPointerDown={debut} onPointerMove={deplacement}
            onPointerUp={fin} onPointerLeave={fin} onPointerCancel={fin}
          />
          <div className="space-y-1">
            <Label htmlFor="visite-signature-nom">Nom du signataire</Label>
            <Input
              id="visite-signature-nom" value={nom} maxLength={120}
              className="min-h-12" onChange={(e) => setNom(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="min-h-12" onClick={effacer} disabled={!aTrace || envoi}>
              Effacer
            </Button>
            <Button
              type="button" className="min-h-12 flex-1" onClick={enregistrer}
              disabled={!aTrace || !nom.trim() || envoi}
            >
              {envoi ? 'Enregistrement…' : 'Enregistrer la signature'}
            </Button>
          </div>
          {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
        </>
      )}
    </section>
  )
}
