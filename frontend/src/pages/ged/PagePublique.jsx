/* Cadre des pages publiques des documents (partage, dépôt, signature) :
   la société en tête, une carte, et de quoi écrire si rien ne marche. */
import { MessageSquare, TriangleAlert } from 'lucide-react'
import NoIndex from '../../components/NoIndex'
import { waHref } from '../../lib/contactLinks'
import { Button } from '../../ui'

export function PanneReseau({ onReessayer, occupe = false, children }) {
  return (
    <div role="alert" className="grid gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4">
      <p className="flex items-center gap-2 font-semibold">
        <TriangleAlert className="size-5 shrink-0 text-warning" aria-hidden="true" /> Connexion impossible
      </p>
      <p className="text-sm">{children ?? 'Vérifiez votre connexion internet, puis réessayez. Votre lien marche toujours.'}</p>
      <Button type="button" size="lg" onClick={onReessayer} disabled={occupe}>
        {occupe ? 'Un instant…' : 'Réessayer'}
      </Button>
    </div>
  )
}

export function Carte({ children }) {
  return <section className="grid gap-3 rounded-xl border border-border bg-card p-4 shadow-ui-xs">{children}</section>
}

export default function PagePublique({ titre, societe, telephone, children }) {
  const wa = waHref(telephone)
  return (
    <main className="ui-root page-publique mx-auto grid w-full max-w-xl content-start gap-4 px-4 py-6">
      <NoIndex />
      {societe && <p className="text-lg font-bold">{societe}</p>}
      <h1 className="text-xl font-semibold">{titre}</h1>
      {children}
      {wa && (
        <footer className="grid gap-2 pt-4 text-center text-sm text-muted-foreground">
          <p>Ça ne marche pas après plusieurs essais ? Écrivez-nous.</p>
          <Button variant="outline" size="lg" asChild>
            <a href={wa} target="_blank" rel="noopener noreferrer">
              <MessageSquare aria-hidden="true" /> Nous écrire sur WhatsApp
            </a>
          </Button>
        </footer>
      )}
    </main>
  )
}
