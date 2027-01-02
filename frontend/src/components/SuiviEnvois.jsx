// DT-31, DT-32, DT-33 — la liste d'un envoi (`hooks/useEnvois`) : « 3 sur 5 »,
// un état par fichier, « Réessayer » sur ce qui n'est pas parti.
import { Check, CircleAlert, FileText, X } from 'lucide-react'
import { Button, IconButton } from '../ui'
import NomDeFichier from '../ui/NomDeFichier'

const ETATS = {
  attente: () => 'En attente',
  envoi: (l) => (l.avancement ? `Envoi en cours, ${l.avancement} %` : 'Envoi en cours'),
  rate: (l) => l.motif,
}

export default function SuiviEnvois({ envois }) {
  const { lignes, enCours, reessayer, vider } = envois
  if (!lignes.length) return null
  const faits = lignes.filter((l) => l.etat === 'fait').length
  const rejouables = lignes.filter((l) => l.etat === 'rate' && l.rejouable)
  return (
    <section aria-label="Envoi des fichiers" className="grid gap-2 rounded-lg border border-border bg-card p-3 text-sm">
      <div className="flex items-center gap-2">
        {/* Annoncé : le compte avance, et la fin se lit sans regarder. */}
        <p role="status" className="min-w-0 flex-1 font-medium text-foreground">
          {enCours ? 'Envoi' : 'Envoi terminé'} : {faits} sur {lignes.length}
        </p>
        {!enCours && rejouables.length > 1 && (
          <Button type="button" size="sm" variant="outline" onClick={() => reessayer()}>Tout réessayer</Button>
        )}
        {!enCours && <IconButton label="Fermer la liste d'envoi" variant="ghost" onClick={vider}><X /></IconButton>}
      </div>
      {enCours && <p className="font-medium text-warning">Gardez cette page ouverte.</p>}
      <ul className="grid gap-1">
        {faits > 0 && (
          <li className="flex items-center gap-2 text-success">
            <Check className="size-4 shrink-0" aria-hidden="true" />
            {faits > 1 ? `${faits} fichiers envoyés` : '1 fichier envoyé'}
          </li>
        )}
        {lignes.filter((l) => l.etat !== 'fait').map((l) => (
          <li key={l.cle} className="flex items-center gap-2">
            {l.etat === 'rate'
              ? <CircleAlert className="size-4 shrink-0 text-destructive" aria-hidden="true" />
              : <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
            <span className="min-w-0 flex-1">
              <NomDeFichier nom={l.nom} />
              <span role={l.etat === 'rate' ? 'alert' : undefined}
                className={`block text-xs ${l.etat === 'rate' ? 'text-destructive' : 'text-muted-foreground'}`}>
                {ETATS[l.etat](l)}
              </span>
            </span>
            {l.etat === 'rate' && l.rejouable && (
              <Button type="button" size="sm" variant="outline" aria-label={`Réessayer ${l.nom}`}
                onClick={() => reessayer([l.cle])}>Réessayer</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
