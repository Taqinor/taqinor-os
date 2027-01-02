// L5 lot 7 — le volet « derrière un chiffre » : les lignes, le total en pied
// (celui du serveur, égal à la carte) et un lien vers le dossier quand la route existe.
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Button, Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, Skeleton } from '../../../ui'
import { formatDate } from '../../../lib/format'
import { useChargementRapport } from '../../../pages/reporting/useChargementRapport'
import { madExact } from './format'
import { lienDossier, useLiens } from './useLiens'

function Lignes({ donnees }) {
  const liens = useLiens()
  const { lignes = [], nombre, montant, base, coupe } = donnees
  if (!lignes.length) return <p className="text-sm text-muted-foreground">Aucune ligne sur cette période.</p>
  return (
    <>
      {coupe != null && (
        <p className="text-xs text-warning-text">
          {`${lignes.length} lignes affichées sur ${coupe}. Le total porte sur toutes.`}
        </p>
      )}
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 font-medium">Dossier</th>
            <th scope="col" className="py-2 text-right font-medium">{base ? `Montant ${base}` : 'Date'}</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const vers = lienDossier(l, liens)
            const nom = l.client || l.reference
            return (
              <tr key={`${l.type}-${l.id}`} className="border-b border-border/60 align-top">
                <td className="py-2 pr-3">
                  {vers ? <Link to={vers} className="text-foreground underline underline-offset-4">{nom}</Link> : nom}
                  <div className="text-xs text-muted-foreground">
                    {[l.type === 'avoir' && 'Avoir', l.reference, l.date && formatDate(l.date)].filter(Boolean).join(' · ')}
                  </div>
                </td>
                <td className="num whitespace-nowrap py-2 text-right">
                  {l.montant != null ? madExact(l.montant) : l.date ? formatDate(l.date) : ''}
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <th scope="row" className="py-2 text-left">{`Total, ${nombre} ligne${nombre > 1 ? 's' : ''}`}</th>
            <td className="num whitespace-nowrap py-2 text-right" data-testid="total-volet">
              {montant != null ? madExact(montant) : nombre}
            </td>
          </tr>
        </tfoot>
      </table>
    </>
  )
}

function DetailChiffre({ chiffre, charger, params }) {
  const demande = useMemo(() => ({ chiffre, ...params }), [chiffre, params])
  const { data, loading, error, recharger } = useChargementRapport(charger, demande)
  if (loading) return <Skeleton className="h-40 w-full" />
  if (error) {
    return (
      <div role="alert">
        <p className="text-sm text-muted-foreground">La liste n&apos;a pas pu être lue.</p>
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={recharger}>Réessayer</Button>
      </div>
    )
  }
  return <Lignes donnees={data} />
}

export default function VoletDetail({ ouvert, onFermer, charger, params }) {
  return (
    <Sheet open={Boolean(ouvert)} onOpenChange={(o) => { if (!o) onFermer() }}>
      {ouvert && (
        <SheetContent className="w-full sm:w-[min(35rem,100%)]">
          <SheetHeader>
            <SheetTitle>{ouvert.titre}</SheetTitle>
            <SheetDescription>{ouvert.precision}</SheetDescription>
          </SheetHeader>
          {/* parametres-requete: chiffre, du, au (« Mes chiffres » ajoute `commercial`, déclaré par sa vue) */}
          <DetailChiffre chiffre={ouvert.chiffre} charger={charger} params={params} />
        </SheetContent>
      )}
    </Sheet>
  )
}
