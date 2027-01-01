// Lot 8 (V-E-10) — le menu « ••• » d'un devis : sous-menus sur ordinateur, feuille du bas sur téléphone, où un groupe
// s'ouvre À LA PLACE de la liste. Le contenu vient de `actionsDevis.js`, la même description partout.
import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react'
import {
  Button, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger,
} from '../../../ui/index.js'
import MenuActionsLigne from '../../../ui/MenuActionsLigne'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import { estDevisExemple } from './devisListHelpers.js'
import { menuDevis } from './actionsDevis.js'
import { Montant } from './CellulesListe.jsx'

const nomMenu = (d) => `Plus d'actions — ${d.reference}`

function Entree({ e }) {
  const Icone = e.icone
  return (
    <>
      <DropdownMenuItem disabled={!!e.desactive} destructive={e.destructif} aria-label={e.aria} onSelect={e.faire}>
        <Icone className="size-4" aria-hidden="true" />
        {e.libelle}
      </DropdownMenuItem>
      {e.raison && (
        <DropdownMenuLabel className="max-w-64 text-xs font-normal text-muted-foreground">{e.raison}</DropdownMenuLabel>
      )}
    </>
  )
}

function MenuBureau({ menu, declencheur }) {
  return (
    <MenuActionsLigne declencheur={declencheur}>
      {menu.tete.map((e) => <Entree key={e.cle} e={e} />)}
      {menu.tete.length > 0 && <DropdownMenuSeparator />}
      {menu.groupes.map((g) => {
        const Icone = g.icone
        return (
          <DropdownMenuSub key={g.cle}>
            <DropdownMenuSubTrigger><Icone className="size-4" aria-hidden="true" />{g.libelle}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent collisionPadding={8}>
              {g.entrees.map((e) => <Entree key={e.cle} e={e} />)}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )
      })}
      {menu.fin.length > 0 && <DropdownMenuSeparator />}
      {menu.fin.map((e) => <Entree key={e.cle} e={e} />)}
    </MenuActionsLigne>
  )
}

function LigneFeuille({ e, choisir }) {
  const Icone = e.icone
  return (
    <li>
      <button type="button" aria-label={e.aria} disabled={!!e.desactive} onClick={() => choisir(e)}
        className={e.destructif ? 'devis-feuille-entree devis-feuille-danger' : 'devis-feuille-entree'}>
        <Icone className="size-5" aria-hidden="true" />
        <span>{e.libelle}{e.raison && <small>{e.raison}</small>}</span>
      </button>
    </li>
  )
}

function MenuTelephone({ d, menu, declencheur }) {
  const [ouvert, setOuvert] = useState(false)
  const [groupe, setGroupe] = useState(null)
  const aFaire = useRef(null)
  const courant = menu.groupes.find((g) => g.cle === groupe)
  const basculer = (o) => { setOuvert(o); if (!o) setGroupe(null) }
  // Le geste part une fois la feuille fermée : elle rend d'abord le focus, un dialogue ouvert par le geste le reprend.
  const choisir = (e) => { aFaire.current = e.faire; basculer(false) }
  return (
    <Sheet open={ouvert} onOpenChange={basculer}>
      <SheetTrigger asChild>{declencheur}</SheetTrigger>
      <SheetContent side="bottom" className="devis-feuille" onCloseAutoFocus={() => {
        const faire = aFaire.current
        aFaire.current = null
        if (faire) setTimeout(faire, 0)
      }}>
        <div className="devis-feuille-tete">
          <div className="min-w-0">
            <SheetTitle className="devis-nom">{d.client_nom ?? d.reference}</SheetTitle>
            <SheetDescription className="devis-reference">{d.reference}</SheetDescription>
          </div>
          <Montant d={d} />
        </div>
        {courant ? (
          <>
            <button type="button" className="devis-feuille-entree devis-feuille-retour" onClick={() => setGroupe(null)}>
              <ChevronLeft className="size-5" aria-hidden="true" /><span>{courant.libelle}</span>
            </button>
            <ul>{courant.entrees.map((e) => <LigneFeuille key={e.cle} e={e} choisir={choisir} />)}</ul>
          </>
        ) : (
          <>
            <ul>{menu.tete.map((e) => <LigneFeuille key={e.cle} e={e} choisir={choisir} />)}</ul>
            <ul>
              {menu.groupes.map((g) => {
                const Icone = g.icone
                return (
                  <li key={g.cle}>
                    <button type="button" className="devis-feuille-entree" onClick={() => setGroupe(g.cle)}>
                      <Icone className="size-5" aria-hidden="true" /><span>{g.libelle}</span>
                      <ChevronRight className="size-5" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
            {menu.fin.length > 0 && <ul>{menu.fin.map((e) => <LigneFeuille key={e.cle} e={e} choisir={choisir} />)}</ul>}
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

export default function MenuDevis({ d, ctx, variante = 'ghost' }) {
  const telephone = useIsMobile()
  const menu = menuDevis(d, { ...ctx, selectionParMenu: telephone && ctx.disposition === 'liste' })
  // La prise en main montre où sont « Voir le PDF » et la réponse du client : dans ce menu.
  const declencheur = (
    <Button size="sm" variant={variante} aria-label={nomMenu(d)}
      data-aide={d.statut === 'envoye' ? ctx.repere?.('geste-noter-decision', false) : undefined}>
      <MoreHorizontal className="size-4" aria-hidden="true" />
    </Button>
  )
  return (
    <span className="devis-plus" data-aide={ctx.repere?.('geste-voir-pdf-devis', estDevisExemple(d))}>
      {telephone ? <MenuTelephone d={d} menu={menu} declencheur={declencheur} />
        : <MenuBureau menu={menu} declencheur={declencheur} />}
    </span>
  )
}
