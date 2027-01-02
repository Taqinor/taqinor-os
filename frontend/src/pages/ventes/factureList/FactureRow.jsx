// Une ligne de la liste des factures. Bureau : six colonnes ; à côté d'une fiche
// ouverte : trois ; téléphone : une carte où chaque valeur porte son nom. Les gestes
// vivent dans MenuFacture, l'état et les fonctions viennent de l'écran par `ctx`.
import { Checkbox, StatusPill } from '../../../ui'
import { formatMAD } from '../../../lib/format'
import { dateCourte } from '../triListe.js'
import { precisionStatut, resteAPayer, retenueAPart, statutAffiche, texteRelance, typeFacture } from './vueFactures.js'
import MenuFacture, { ActionDuMoment } from './MenuFacture'

/** « rien » quand tout est réglé ; un brouillon ne réclame encore rien. La retenue de
    garantie, due plus tard, est nommée sous le reste. */
export function Reste({ f, decimals }) {
  if (f.statut === 'brouillon') return <span className="text-muted-foreground">—</span>
  const retenue = retenueAPart(f)
  return (
    <>
      {Number(resteAPayer(f)) === 0
        ? <span className="text-muted-foreground">rien</span>
        : <strong className="font-semibold">{formatMAD(resteAPayer(f), { decimals })}</strong>}
      {retenue > 0 && (
        <span className="block text-xs text-muted-foreground">+ retenue de garantie {formatMAD(retenue, { decimals, withSymbol: false })}</span>
      )}
    </>
  )
}

export function EtatFacture({ f, aujourdhui }) {
  const { cle, libelle } = statutAffiche(f)
  const precision = precisionStatut(f, aujourdhui)
  const relance = texteRelance(f, aujourdhui)
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <StatusPill status={cle} label={libelle} className="font-semibold" />
      {precision && (
        <span className={`text-xs ${cle === 'en_retard' ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>{precision}</span>
      )}
      {relance && <span className="basis-full text-xs text-muted-foreground">{relance}</span>}
    </span>
  )
}

function NomClient({ f, ctx, sous }) {
  return (
    <span className="grid min-w-0 justify-items-start">
      <button type="button" id={`facture-ouvrir-${f.id}`} onClick={() => ctx.ouvrirFacture(f)}
        className="a-imprimer max-w-full truncate rounded text-left font-semibold text-foreground hover:underline focus-ring max-md:min-w-11">
        {f.client_nom || 'Client non renseigné'}
      </button>
      {sous && <span className="max-w-full truncate text-xs text-muted-foreground">{sous}</span>}
    </span>
  )
}

function CaseFacture({ f, ctx }) {
  return (
    <Checkbox checked={ctx.selectedIds.includes(f.id)} onCheckedChange={() => ctx.toggleSelect(f.id)}
      aria-label={`Sélectionner la facture ${f.reference}`} />
  )
}

function CarteTelephone({ f, ctx }) {
  return (
    <td className="!grid w-full grid-cols-1 !gap-1 !py-2 !text-left">
      <span className="flex items-center gap-3">
        {ctx.choixMultiple && <CaseFacture f={f} ctx={ctx} />}
        <NomClient f={f} ctx={ctx} />
        <span className="ml-auto shrink-0 text-right tabular-nums">
          <span className="text-xs text-muted-foreground">Reste </span><Reste f={f} decimals={ctx.decimals} />
        </span>
      </span>
      <span className="flex items-center justify-between gap-3">
        <EtatFacture f={f} aujourdhui={ctx.today} />
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          total {formatMAD(f.total_ttc, { decimals: ctx.decimals, withSymbol: false })}
        </span>
      </span>
      <span className="flex items-center gap-2">
        <span className="mr-auto text-xs text-muted-foreground">{typeFacture(f)}, {f.reference}</span>
        <ActionDuMoment f={f} ctx={ctx} />
        <MenuFacture f={f} ctx={ctx} />
      </span>
    </td>
  )
}

function CellulesBureau({ f, ctx }) {
  return (
    <>
      <td className={`w-10 !pr-0 transition-opacity ${ctx.selectedIds.length ? '' : 'opacity-0 focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100'}`}><CaseFacture f={f} ctx={ctx} /></td>
      <td className="max-w-64"><NomClient f={f} ctx={ctx} sous={f.reference} /></td>
      <td>
        {typeFacture(f)}
        <span className="block text-xs text-muted-foreground">
          {f.statut === 'brouillon' ? 'créée' : 'émise'} le {dateCourte(f.date_emission, ctx.today) || '—'}
        </span>
      </td>
      <td><EtatFacture f={f} aujourdhui={ctx.today} /></td>
      <td className="ta-right whitespace-nowrap !text-muted-foreground">
        {formatMAD(f.total_ttc, { decimals: ctx.decimals, withSymbol: false })}
      </td>
      <td className="ta-right whitespace-nowrap"><Reste f={f} decimals={ctx.decimals} /></td>
      <td className="w-44">
        <span className="flex items-center justify-end gap-1">
          <ActionDuMoment f={f} ctx={ctx} />
          <MenuFacture f={f} ctx={ctx} />
        </span>
      </td>
    </>
  )
}

function CellulesACote({ f, ctx }) {
  return (
    <>
      <td className="max-w-64"><NomClient f={f} ctx={ctx} sous={`${typeFacture(f)}, ${f.reference}`} /></td>
      <td><StatusPill status={statutAffiche(f).cle} label={statutAffiche(f).libelle} className="font-semibold" /></td>
      <td className="ta-right whitespace-nowrap"><Reste f={f} decimals={ctx.decimals} /></td>
    </>
  )
}

export default function FactureRow({ f, ctx }) {
  const ouverte = String(ctx.factureOuverteId ?? '') === String(f.id)
  // Toute la ligne ouvre la fiche, sauf ses boutons ; un clic venu d'un menu ou d'un
  // dialogue posé hors de la ligne (portail) n'est pas un clic sur la ligne.
  const ouvrir = (e) => {
    if (e.currentTarget.contains(e.target) && !e.target.closest('button, a, input, [role="checkbox"]')) ctx.ouvrirFacture(f)
  }
  const Cellules = ctx.telephone ? CarteTelephone : ctx.factureOuverteId ? CellulesACote : CellulesBureau
  return (
    // VX231(a) — ancre du lien ?facture=<id> (depuis les encaissements).
    <tr id={`facture-row-${f.id}`} aria-current={ouverte ? 'true' : undefined} onClick={ouvrir} className={[
      'group cursor-pointer',
      ouverte ? 'bg-info/10 shadow-[inset_3px_0_0_var(--info)]' : '',
    ].filter(Boolean).join(' ')}>
      <Cellules f={f} ctx={ctx} />
    </tr>
  )
}
