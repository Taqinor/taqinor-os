import { FormField, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../ui'
import useEstDirecteurSansStore from '../../calepinage/useEstDirecteurSansStore'
import { INSTALLATION_STATUSES, adjacentStatuses, etapesOffertes, statusLabel } from '../statuses'

/* Champ « Statut » de « Tout le détail » (sorti d'InstallationDetail). L'équipe
   avance ou recule d'un pas depuis le statut STOCKÉ. ACHT1500 (D-CHL5-21) : le
   Directeur se voit proposer toutes les étapes que le serveur lui ouvre, en avant
   comme en arrière (`etapesOffertes`) ; la requête part, le serveur refuse le saut
   en le marquant, et le dialogue commun « Passer outre » (lib/passeOutre.js), motif
   facultatif, fait le reste : aucune règle ni dialogue écrits ici. */
export default function ChampStatut({ statut, valeur, annule = false, servies, onChange }) {
  const directeur = useEstDirecteurSansStore()
  const offerts = etapesOffertes({ statut, annule, etapes_offertes: servies }, directeur)
  const voisines = adjacentStatuses(statut)
  const saute = offerts.some((s) => !voisines.includes(s))
  return (
    <FormField label="Statut" htmlFor="ch-statut">
      <Select value={valeur ?? ''} disabled={annule}
        onValueChange={(v) => { if (v === valeur || v === statut || offerts.includes(v)) onChange(v) }}>
        <SelectTrigger id="ch-statut"><SelectValue /></SelectTrigger>
        <SelectContent>
          {/* Statut hérité éventuel conservé en tête pour ne pas le perdre. */}
          {valeur && !INSTALLATION_STATUSES.includes(valeur) && (
            <SelectItem value={valeur}>{statusLabel(valeur)} (ancien)</SelectItem>
          )}
          {offerts.map((k) => <SelectItem key={k} value={k}>{statusLabel(k)}</SelectItem>)}
        </SelectContent>
      </Select>
      <p className="mt-1 text-xs text-muted-foreground">
        {annule
          ? 'Chantier annulé — réactivez-le pour changer son statut.'
          : saute
            ? 'L’équipe avance d’une étape à la fois. Vous pouvez en sauter ou reculer de plusieurs : le serveur vous demandera de confirmer.'
            : Array.isArray(servies) && !servies.length
              ? 'Aucune autre étape ne vous est ouverte pour ce chantier.'
              : 'Le statut n’avance ou ne recule que d’une étape à la fois.'}
      </p>
    </FormField>
  )
}
