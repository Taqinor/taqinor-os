// Blocs de `FactureForm` : totaux, montant figé et refus d'enregistrement.
import { formatMAD } from '../../lib/format'
import { Button } from '../../ui'

const LIBELLES = {
  client: 'Client', bon_commande: 'Bon de commande', date_echeance: "Date d'échéance",
  date_livraison: 'Date de livraison', taux_tva: 'TVA', remise_globale: 'Remise globale',
  conditions_paiement: 'Conditions de paiement',
  reference_commande_client: 'Référence de commande du client', note: 'Note interne',
  lines: 'Lignes',
}
const dh = (n) => `${formatMAD(n, { withSymbol: false })} DH`

function Rang({ libelle, montant, classe = '' }) {
  return (
    <div className={`flex justify-between py-0.5 ${classe}`}>
      <span className={classe ? undefined : 'text-muted-foreground'}>{libelle}</span>
      <span className="tabular-nums">{montant}</span>
    </div>
  )
}

function RangsTva({ serveur, aff, tva, tvaParTaux }) {
  const taux = Object.keys(tvaParTaux).filter((t) => Number(t) > 0)
  if (serveur || taux.length <= 1) {
    return <Rang libelle={serveur ? 'TVA' : `TVA (${tva}%)`} montant={dh(aff.tva)} />
  }
  return (
    <>
      {taux.sort((a, b) => Number(a) - Number(b)).map((t) => (
        <Rang key={t} libelle={`TVA ${Number(t)} %`} montant={dh(tvaParTaux[t] * Number(t) / 100)} />
      ))}
      <Rang libelle="TVA totale" montant={dh(aff.tva)} />
    </>
  )
}

// `aff` = HT / TVA / TTC à montrer ; `serveur` = ce sont ceux du serveur.
// Un montant figé ne montre aucun chiffre tiré des lignes.
export function TotauxFacture({ serveur, fige, sousTotal, remise, aff, tva, tvaParTaux }) {
  const arrondi = serveur
    ? Math.round((aff.ttc - aff.ht - aff.tva + Number.EPSILON) * 100) / 100 : 0
  return (
    <div className="ml-auto w-full max-w-xs rounded-lg border border-border bg-muted/30 p-3 text-sm">
      {!serveur && (
        <p data-testid="totaux-estimation" className="m-0 mb-1 text-xs font-medium text-warning">
          Estimation — le total définitif est calculé à l&apos;enregistrement
        </p>
      )}
      {!fige && <Rang libelle="Sous-total HT" montant={dh(sousTotal)} />}
      {!fige && remise > 0 && (
        <Rang libelle={`Remise globale (${remise}%)`} classe="text-warning"
              montant={`−${dh(sousTotal * remise / 100)}`} />
      )}
      <div className="flex justify-between py-0.5">
        <span className="text-muted-foreground">Total HT</span>
        <strong className="tabular-nums">{dh(aff.ht)}</strong>
      </div>
      <RangsTva serveur={serveur} aff={aff} tva={tva} tvaParTaux={tvaParTaux} />
      {arrondi !== 0 && <Rang libelle="Arrondi du devis" montant={dh(arrondi)} />}
      <div className="mt-1 flex justify-between border-t border-border pt-1.5 text-base">
        <span className="font-semibold">{serveur ? 'Total TTC' : 'Total TTC (estimation)'}</span>
        <strong className="tabular-nums text-primary">{dh(aff.ttc)}</strong>
      </div>
    </div>
  )
}

export function NoteMontantFige({ facture }) {
  let suite = ''
  if (facture.statut !== 'brouillon') suite = ' Une correction passe par un avoir.'
  else if (facture.cle_tranche) {
    suite = ' Pour le changer : « Modifier le montant » sur cette facture, dans la vente du devis.'
  }
  return (
    <p data-testid="fc-montant-fige" className="m-0 rounded-lg border border-border bg-muted/40 p-3 text-sm">
      Le montant de cette facture est figé (repris de la vente) : les lignes, la TVA et la
      remise ne le changent pas.{suite}
    </p>
  )
}

// Rappel, à côté du bouton, des refus écrits plus haut dans la fenêtre.
export function RefusEnregistrement({ errors }) {
  const autres = Object.entries(errors).filter(([k, v]) => k !== 'submit' && v)
  if (!autres.length && !errors.submit) return null
  return (
    <div role="alert" data-testid="fc-refus"
         className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
      {errors.submit && <p className="m-0">{errors.submit}</p>}
      {autres.length > 0 && (
        <p className="m-0">
          Enregistrement refusé — {autres.map(([k, v]) => `${LIBELLES[k] ?? k} : ${v}`).join(' ; ')}
        </p>
      )}
    </div>
  )
}

// D-CHL5-81 — le devis et la facture ne disent pas le même montant : rien
// n'est enregistré avant le choix. Les montants ne sont écrits que servis.
export function ChoixMontant({ ecart, saving, choisir }) {
  const de = (m) => (m ? ` (${dh(m)})` : '')
  return (
    <div role="alert" data-testid="fc-choix-montant"
         className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
      <p className="m-0 mb-2">{ecart.detail}</p>
      <span className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={saving}
                onClick={() => choisir('facture')}>
          Garder celui de la facture{de(ecart.montant_facture)}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={saving}
                onClick={() => choisir('devis')}>
          Prendre celui du devis{de(ecart.montant_devis)}
        </Button>
      </span>
    </div>
  )
}
