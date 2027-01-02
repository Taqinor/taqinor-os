// GED14, DT-45 — l'aperçu d'un document : à côté de la liste quand l'écran est
// large, par-dessus sinon. Flèches gauche et droite passent au document voisin
// sans refermer ; Échap referme et rend la main à la liste.
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, EyeOff, History, Loader2, X } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { Button, Dialog, DialogTitle, IconButton } from '../../ui'
import ExternalLink from '../../ui/ExternalLink'
import NomDeFichier from '../../ui/NomDeFichier'
import { useIsMobile } from '../../ui/ResponsiveDialog'
import { useDroitGed } from './droits'
import { toutesLesPages } from './listesGed'
import { CompareVersionsDialog, RedactZonesDialog, SplitDocumentDialog, VersionsDialog } from './VersionsDocument'
import ContenuFenetre from './ContenuFenetre'

/** Sous cette largeur, l'aperçu ne tient pas à côté de la liste. */
const ETROIT = '(max-width: 1279px)'
/* Là où une flèche ou Échap a déjà un sens. */
const AILLEURS = 'input, textarea, select, [contenteditable="true"], [role="menu"], [role="listbox"], [role="tablist"], [role="dialog"]:not([data-apercu])'

/** Versions du document, et celle en vigueur ; `null` tant qu'on lit. */
function useVersions(id) {
  const [versions, setVersions] = useState(null)
  useEffect(() => {
    let vivant = true
    toutesLesPages(gedApi.getVersions, { document: id })
      .then((lues) => { if (vivant) setVersions(lues) })
      .catch(() => { if (vivant) setVersions([]) })
    return () => { vivant = false }
  }, [id])
  // ADOC34 — clé `version` du contrat (jamais `numero`).
  const courante = [...(versions ?? [])].sort((a, b) => (b.version || 0) - (a.version || 0))[0]
  return { versions, courante }
}

function Page({ nom, lecture, src, mime }) {
  if (lecture) {
    return (
      <p role="status" className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Chargement de l'aperçu…
      </p>
    )
  }
  if (!src) return <p className="p-4 text-sm text-muted-foreground">L'aperçu de ce document n'est pas disponible.</p>
  return mime.startsWith('image/')
    ? <img src={src} alt={`Aperçu de ${nom}`} className="max-h-[70vh] w-full rounded border border-border object-contain" />
    : <iframe title={`Aperçu de ${nom}`} src={src} className="h-[70vh] w-full rounded border border-border" />
}

/* AERR174 — une fenêtre fille vit avec SON document : elle part avec lui. */
function Contenu({ document: doc, onClose, onChange }) {
  const peutGerer = useDroitGed('ged_gerer')
  const peutGouverner = useDroitGed('ged_gouvernance')
  const { versions, courante } = useVersions(doc.id)
  const [fille, setFille] = useState(null)
  const src = courante ? gedApi.apercuVersionUrl(courante.id) : null
  const mime = String(courante?.mime || '')
  const isPdf = mime === 'application/pdf'
  const fermer = () => setFille(null)
  const fait = () => { fermer(); onClose(); onChange?.() }
  return (
    <>
      <Page nom={doc.nom} lecture={!versions} src={src} mime={mime} />
      <div className="flex flex-wrap justify-end gap-2">
        {/* XGED10 — scinder ce PDF en segments (nouveaux documents). */}
        {isPdf && peutGerer && <Button size="sm" variant="outline" onClick={() => setFille('scinder')}>Scinder…</Button>}
        {/* XGED17 — comparer ; GED15 — restaurer une version antérieure (non destructif). */}
        {versions?.length > 1 && (
          <>
            <Button size="sm" variant="outline" onClick={() => setFille('comparer')}>Comparer versions…</Button>
            <Button size="sm" variant="outline" onClick={() => setFille('versions')}>
              <History className="size-4" aria-hidden="true" /> Versions…
            </Button>
          </>
        )}
        {/* XGED24 — caviarder une COPIE (PDF uniquement, l'original n'est jamais modifié). */}
        {isPdf && peutGouverner && (
          <Button size="sm" variant="outline" onClick={() => setFille('caviarder')}>
            <EyeOff className="size-4" aria-hidden="true" /> Caviarder…
          </Button>
        )}
        {src && <ExternalLink href={src}><Button size="sm" variant="outline">Ouvrir dans un onglet</Button></ExternalLink>}
      </div>
      {fille === 'caviarder' && <RedactZonesDialog documentId={doc.id} versionId={courante?.id} onClose={fermer} onDone={fait} />}
      {fille === 'scinder' && <SplitDocumentDialog documentId={doc.id} versionId={courante?.id} onClose={fermer} onDone={fait} />}
      {fille === 'comparer' && <CompareVersionsDialog documentId={doc.id} versions={versions} onClose={fermer} />}
      {fille === 'versions' && (
        <VersionsDialog documentId={doc.id} versions={versions} peutGerer={peutGerer} onClose={fermer} onDone={fait} />
      )}
    </>
  )
}

/** Flèches et Échap, où que soit le curseur sur la page (sauf dans une saisie). */
function useClavier({ aller, fermer }) {
  useEffect(() => {
    const auClavier = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.(AILLEURS)) return
      if (e.key === 'Escape' && fermer) fermer()
      else if (e.key === 'ArrowLeft') aller(-1)
      else if (e.key === 'ArrowRight') aller(1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', auClavier)
    return () => window.removeEventListener('keydown', auClavier)
  }, [aller, fermer])
}

/** L'aperçu prend le curseur, puis le rend à ce qui l'a ouvert. */
function useCurseur(cadre, actif) {
  useEffect(() => {
    if (!actif) return undefined
    const ouvreur = document.activeElement
    cadre.current?.focus({ preventScroll: true })
    return () => { if (ouvreur?.isConnected) ouvreur.focus({ preventScroll: true }) }
  }, [cadre, actif])
}

/** `suite` : les documents que l'on parcourt aux flèches ; `onAller(doc)`. */
export default function ApercuDocument({ document: doc, suite, onAller, onClose, onChange }) {
  const etroit = useIsMobile(ETROIT)
  const cadre = useRef(null)
  const rang = suite.findIndex((d) => d.id === doc.id)
  const aller = (pas) => { if (rang >= 0 && suite[rang + pas]) onAller(suite[rang + pas]) }
  useClavier({ aller, fermer: etroit ? null : onClose })
  useCurseur(cadre, !etroit)
  const Titre = etroit ? DialogTitle : 'h2'
  const contenu = (
    <>
      <div className="flex items-center gap-1">
        <Titre className="min-w-0 flex-1 text-base font-semibold"><NomDeFichier nom={doc.nom} /></Titre>
        {rang >= 0 && suite.length > 1 && (
          <>
            <span role="status" className="whitespace-nowrap text-xs text-muted-foreground">{rang + 1} sur {suite.length}</span>
            <IconButton size="sm" variant="ghost" label="Précédent" disabled={rang === 0} onClick={() => aller(-1)}><ChevronLeft /></IconButton>
            <IconButton size="sm" variant="ghost" label="Suivant" disabled={rang === suite.length - 1} onClick={() => aller(1)}><ChevronRight /></IconButton>
          </>
        )}
        <IconButton size="sm" variant="ghost" label="Fermer" onClick={onClose}><X /></IconButton>
      </div>
      <Contenu key={doc.id} document={doc} onClose={onClose} onChange={onChange} />
    </>
  )
  if (etroit) {
    return (
      <Dialog open onOpenChange={(ouvert) => { if (!ouvert) onClose() }}>
        <ContenuFenetre data-apercu showClose={false} aria-describedby={undefined} className="max-w-3xl grid-cols-[minmax(0,1fr)]">{contenu}</ContenuFenetre>
      </Dialog>
    )
  }
  return (
    <div ref={cadre} role="dialog" data-apercu aria-label={`Aperçu de ${doc.nom}`} tabIndex={-1}
      className="sticky top-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-card p-3 focus:outline-none">
      {contenu}
    </div>
  )
}
