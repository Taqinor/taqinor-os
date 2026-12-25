import { FormField, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../ui'
import useEstDirecteurSansStore from '../../calepinage/useEstDirecteurSansStore'
import { INSTALLATION_STATUSES, adjacentStatuses, canMoveStatus, canonicalRank, statusLabel } from '../statuses'

/* Champ « Statut » de « Tout le détail » (sorti d'InstallationDetail). L'équipe
   avance ou recule d'un pas depuis le statut STOCKÉ. ACHT1500 (D-CHL5-21) : le
   Directeur se voit aussi proposer les étapes suivantes ; la requête part, le
   serveur refuse le saut en le marquant, et le dialogue commun « Passer outre »
   (lib/passeOutre.js) fait le reste : aucune règle ni dialogue écrits ici.
   Reculer de plus d'un pas reste fermé à tous. */
export default function ChampStatut({ statut, valeur, annule = false, onChange }) {
  const directeur = useEstDirecteurSansStore()
  const rang = canonicalRank(statut)
  const saut = (cle) => directeur && !annule && rang >= 0 && canonicalRank(cle) > rang + 1
  const voisins = adjacentStatuses(statut)
  const offerts = INSTALLATION_STATUSES.filter((cle) => voisins.includes(cle) || saut(cle))
  return (
    <FormField label="Statut" htmlFor="ch-statut">
      <Select value={valeur ?? ''} disabled={annule}
        onValueChange={(v) => { if (v === valeur || v === statut || canMoveStatus(statut, v) || saut(v)) onChange(v) }}>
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
          : directeur
            ? 'L’équipe avance d’une étape à la fois. Vous pouvez en sauter : le serveur vous demandera de confirmer.'
            : 'Le statut n’avance ou ne recule que d’une étape à la fois.'}
      </p>
    </FormField>
  )
}
