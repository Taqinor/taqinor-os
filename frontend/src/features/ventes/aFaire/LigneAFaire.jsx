import { Check, MessageCircle, MoreHorizontal } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, DropdownMenuItem } from '../../../ui'
import MenuActionsLigne from '../../../ui/MenuActionsLigne'
import { formatMAD } from '../../../lib/format'
import { relanceBloquee } from './textesAFaire'

// Cibles tactiles : 48 px au téléphone, 40 px sur ordinateur.
export const CIBLE = 'h-12 md:h-10'

/** « Relancer », ou « Oui, envoyé » quand un message préparé attend sa confirmation.
    Rien quand le serveur refuserait le message : la ligne dit alors pourquoi. */
export function BoutonRelance({ ligne, genre, relances, enOr }) {
  const loading = relances.occupe === `${genre}-${ligne.id}`
  if (ligne.message_prepare_le) {
    return (
      <Button className={CIBLE} variant={enOr ? 'default' : 'outline'} loading={loading}
        onClick={() => relances.confirmer(genre, ligne)}>
        <Check aria-hidden="true" />Oui, envoyé
      </Button>
    )
  }
  if (ligne.relance_bloquee) return null
  return (
    <Button className={CIBLE} variant="outline" loading={loading} onClick={() => relances.relancer(genre, ligne)}>
      <MessageCircle aria-hidden="true" />Relancer
    </Button>
  )
}

/* Une ligne : tableau sur grand écran, carte en dessous. `extras` = entrées du menu « … ». */
export default function LigneAFaire({
  ligne, pastille, suivi, precision, montant, sousMontant, actions, ouvrir, extras = [],
}) {
  const navigate = useNavigate()
  const nom = ligne.client_nom || ligne.reference
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3 last:border-b-0 xl:min-h-[60px] xl:grid-cols-[216px_minmax(0,1fr)_128px_320px] xl:py-2">
      <div className="min-w-0">
        <div className="truncate text-sm font-medium" title={nom}>{nom}</div>
        <div className="truncate text-[13px] text-muted-foreground">{ligne.reference}</div>
      </div>
      <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 xl:col-span-1 xl:row-start-auto">
        <Badge tone={pastille.ton} className="h-6 gap-2 px-2 text-[13px]">
          <span className="size-2 rounded-full bg-current" aria-hidden="true" />{pastille.texte}
        </Badge>
        <span className={`text-[13px] ${ligne.message_prepare_le ? 'text-foreground' : 'text-muted-foreground'}`}>
          {/* Au téléphone, la question est portée par le bouton « Oui, envoyé » juste dessous. */}
          <span className="hidden md:inline">{suivi}</span>
          <span className="md:hidden">{suivi.replace('. Envoyé ?', '')}</span>
        </span>
        {precision && <span className="text-[13px] text-muted-foreground">{precision}</span>}
        {ligne.ne_plus_contacter && (
          <span className="text-[13px] font-medium text-foreground">A demandé à ne plus être contacté</span>
        )}
        {ligne.relance_bloquee && (
          <span className="text-[13px] text-muted-foreground">{relanceBloquee(ligne.relance_bloquee)}</span>
        )}
      </div>
      <div className="text-right tabular-nums">
        <div className="whitespace-nowrap text-sm font-medium">{formatMAD(montant, { decimals: 0 })}</div>
        {sousMontant && <div className="hidden whitespace-nowrap text-[13px] text-muted-foreground md:block">{sousMontant}</div>}
      </div>
      <div className="col-span-2 flex items-center gap-2 xl:col-span-1 xl:justify-end">
        {actions}
        <span className="ml-auto xl:ml-0">
          <MenuActionsLigne declencheur={(
            <Button variant="ghost" size="icon" className="size-12 md:size-10" aria-label={`Autres actions pour ${nom}`}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
          )}>
            <DropdownMenuItem onSelect={() => navigate(ouvrir.vers)}>{ouvrir.texte}</DropdownMenuItem>
            {extras.map((e) => (
              <DropdownMenuItem key={e.texte} onSelect={e.faire}>{e.texte}</DropdownMenuItem>
            ))}
          </MenuActionsLigne>
        </span>
      </div>
    </li>
  )
}
