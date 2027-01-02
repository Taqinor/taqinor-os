/* Cadre des pages publiques des documents (partage, dépôt, signature) :
   la société en tête, une carte, et de quoi écrire si rien ne marche. */
import { Languages, MessageSquare, TriangleAlert } from 'lucide-react'
import NoIndex from '../../components/NoIndex'
import { FRANCAIS, LanguePubliqueContext, useTextes } from '../../features/ged/public/langue'
import { TROP_D_ESSAIS } from '../../features/ged/messageErreur'
import { waHref } from '../../lib/contactLinks'
import { Button } from '../../ui/Button'

export function PanneReseau({ onReessayer, etat = 'panne', occupe = false, children }) {
  const t = useTextes()
  const patienter = etat === 'patienter'
  return (
    <div role="alert" className="grid gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4">
      <p className="flex items-center gap-2 font-semibold">
        <TriangleAlert className="size-5 shrink-0 text-warning" aria-hidden="true" /> {t(patienter ? TROP_D_ESSAIS : 'Connexion impossible')}
      </p>
      {!patienter && (
        <p className="text-sm">{children ?? t('Vérifiez votre connexion internet, puis réessayez. Votre lien marche toujours.')}</p>
      )}
      <Button type="button" size="lg" onClick={onReessayer} disabled={occupe}>
        {t(occupe ? 'Un instant…' : 'Réessayer')}
      </Button>
    </div>
  )
}

/** Le lien ne sert plus : dire pourquoi, et quoi faire. */
export function LienMort({ raison }) {
  const t = useTextes()
  return (
    <div className="grid gap-2">
      <p role="alert" className="page-error">{t(raison)}</p>
      <p className="text-sm">{t("Demandez un nouveau lien à la personne qui vous l'a envoyé.")}</p>
    </div>
  )
}

export function Carte({ children }) {
  return <section className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-ui-xs">{children}</section>
}

/** `langue` : ce que rend `useLanguePublique()` ; sans elle, la page reste en français. */
export default function PagePublique({ titre, societe, telephone, langue = FRANCAIS, children }) {
  const wa = waHref(telephone)
  const { ar, t, basculer } = langue
  return (
    <LanguePubliqueContext.Provider value={langue}>
    <main lang={ar ? 'ar' : 'fr'} dir={ar ? 'rtl' : 'ltr'}
      className="ui-root page-publique mx-auto grid w-full max-w-xl content-start gap-4 px-4 py-6">
      <NoIndex />
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-lg font-bold" dir="auto">{societe}</p>
        {basculer && (
          <Button type="button" variant="ghost" size="lg" lang={ar ? 'fr' : 'ar'} onClick={basculer}>
            <Languages aria-hidden="true" /> {ar ? 'Français' : 'العربية'}
          </Button>
        )}
      </div>
      <h1 className="text-xl font-semibold">{titre}</h1>
      {children}
      {wa && (
        <footer className="grid gap-2 pt-4 text-center text-sm text-muted-foreground">
          <p>{t('Ça ne marche pas après plusieurs essais ? Écrivez-nous.')}</p>
          <Button variant="outline" size="lg" asChild>
            <a href={wa} target="_blank" rel="noopener noreferrer">
              <MessageSquare aria-hidden="true" /> {t('Nous écrire sur WhatsApp')}
            </a>
          </Button>
        </footer>
      )}
    </main>
    </LanguePubliqueContext.Provider>
  )
}
