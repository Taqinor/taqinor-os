/* QJR653 — le CORPS d'aperçu PDF partagé (chargement, rendu PdfCanvas
   paresseux, repli, recharger), monté par PdfPreviewSheet et par le panneau
   devis du lead. L'état vient de usePdfPreview ; l'appelant ne fournit que le
   message d'échec serveur et les actions de repli propres à son écran. */
import { Suspense, lazy, useState } from 'react'
import { RotateCcw, TriangleAlert } from 'lucide-react'
import { Button, Spinner, EmptyState } from '../../ui'
import { previewView, PREVIEW_VIEW } from './previewPdf'
import usePriseEnMain from '../onboarding/priseEnMain/usePriseEnMain'
import useFonctionAllumee from '../onboarding/priseEnMain/useFonctionAllumee'

// pdfjs est lourd : il ne doit jamais entrer dans le chunk de la liste.
const PdfCanvas = lazy(() => import('./PdfCanvas'))

// A4-17 (K6) — la prise en main se coche sur le PDF AFFICHÉ, jamais sur son rendu serveur.
function PreuveAffichage({ geste }) {
  usePriseEnMain(useFonctionAllumee() ? undefined : null, geste)
  return null
}

export default function PdfPreviewBody({
  // Clé du geste prouvé par l'affichage (un PDF de devis) ; absente pour les autres documents.
  geste,
  blob,
  loading,
  errorKind,
  errorMessage,
  renderFailed,
  onRenderError,
  onReload,
  reloadKey,
  loadingText = 'Préparation de l’aperçu…',
  // Message d'un VRAI échec de génération serveur (4xx/5xx) ; absent → le
  // repli générique affiche le message de l'erreur.
  serverMessage,
  serverActions,
  // T4-X6-017 — un refus qui ne peut pas réussir au même format (le serveur
  // sert l'autre format possible) : pas de « Réessayer » à l'erreur serveur.
  serverReessayable = true,
  fallbackDescription,
  fallbackActions,
}) {
  const [affiche, setAffiche] = useState(null)
  const serverShown = errorKind === 'server' && !!serverMessage
  const view = previewView({
    loading,
    serverError: serverShown,
    blocked: (!!errorKind && !serverShown) || renderFailed || (!loading && !blob),
    hasUrl: !!blob,
  })
  const reessayer = (
    <Button type="button" variant="outline" size="sm" onClick={onReload}>
      <RotateCcw /> Réessayer
    </Button>
  )

  return (
    <>
      {view === PREVIEW_VIEW.LOADING && (
        <p className="ldp-pdf-loading"><Spinner /> {loadingText}</p>
      )}
      {view === PREVIEW_VIEW.ERROR && (
        <EmptyState
          role="alert"
          className="ldp-fallback"
          icon={TriangleAlert}
          title="Aperçu indisponible"
          description={serverMessage}
          action={(
            <div className="ldp-fallback-actions">
              {serverActions}
              {serverReessayable && reessayer}
            </div>
          )}
        />
      )}
      {view === PREVIEW_VIEW.FALLBACK && (
        <EmptyState
          className="p-6"
          title="Aperçu indisponible"
          description={fallbackDescription || errorMessage
            || 'Le rendu de l’aperçu n’a pas abouti — le document reste téléchargeable.'}
          action={(
            <div className="ldp-fallback-stack">
              {fallbackActions && (
                <div className="ldp-fallback-actions">{fallbackActions}</div>
              )}
              {reessayer}
            </div>
          )}
        />
      )}
      {view === PREVIEW_VIEW.PDF && (
        <Suspense fallback={<p className="ldp-pdf-loading"><Spinner /> Chargement de l'aperçu…</p>}>
          <PdfCanvas key={reloadKey} blob={blob} onError={onRenderError} onShown={() => setAffiche(blob)} />
          {geste && affiche === blob && <PreuveAffichage geste={geste} />}
        </Suspense>
      )}
    </>
  )
}
