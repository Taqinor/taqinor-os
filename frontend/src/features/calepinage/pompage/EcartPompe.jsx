/* ACAL2178 (D-ACAL-322) — la pompe du devis et celle du calcul diffèrent : l'utilisateur choisit laquelle garder, comme
   pour l'onduleur (`commun/EcartsDevis.jsx`). Tout est SERVI (`ecart_pompe`) : les deux pompes et la phrase ; rien n'est
   comparé ici. Le choix part avec le calcul (`choix_pompe`), qui dimensionne la pompe gardée. Le devis n'est jamais
   écrit : quand la pompe du calcul est gardée, la phrase servie dit de la remplacer à la main. */
import { useId, useState } from 'react'
import { formatNumber } from '../../../lib/format'

const BOUTON = 'min-h-[44px] rounded-md border border-border px-3 text-sm font-semibold text-foreground disabled:opacity-60'

export function PompeDuDevisGardee({ enCours, onChoisirDeNouveau }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3 text-sm text-foreground">
      <p role="status">Vous gardez la pompe du devis.</p>
      <button type="button" className={BOUTON} disabled={enCours} onClick={onChoisirDeNouveau}>Choisir de nouveau</button>
    </div>
  )
}

export default function EcartPompe({ ecart, enCours, onGarder }) {
  const titre = useId()
  const cle = `${ecart.devis.produit}|${ecart.calepinage.produit}|${ecart.garde ?? ''}`
  const [choisi, setChoisi] = useState({ cle, cote: ecart.garde }) // lié aux deux pompes VUES
  const cote = choisi.cle === cle ? choisi.cote : ecart.garde
  const carte = (valeur, nom, possible) => (
    <label className={`flex min-h-[44px] cursor-pointer items-start gap-2 rounded-md border p-2 ${
      cote === valeur ? 'border-brass-400 bg-warning/10' : 'border-border'}`}>
      <input type="radio" name={titre} className="mt-1" checked={cote === valeur} disabled={enCours || !possible}
        onChange={() => setChoisi({ cle, cote: valeur })} />
      <span>
        <span className="block text-xs text-muted-foreground">{nom}</span>
        <span className="block">{ecart[valeur].designation || 'modèle non précisé'}</span>
        {ecart[valeur].pompe_kw != null && (
          <span className="block text-xs">{`Puissance : ${formatNumber(ecart[valeur].pompe_kw, { maxDecimals: 2 })} kW`}</span>
        )}
      </span>
    </label>
  )
  return (
    <section className="mb-3 space-y-2 rounded-md border border-border p-3 text-sm text-foreground"
      aria-labelledby={`${titre}-titre`}>
      <h3 id={`${titre}-titre`} className="font-semibold">Quelle pompe garder ?</h3>
      <p role="status">{ecart.phrase}</p>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby={`${titre}-titre`}>
        {carte('devis', `Pompe du devis ${ecart.devis.reference}`, true)}
        {carte('calepinage', 'Pompe du calcul', ecart.calepinage_possible)}
      </div>
      <button type="button" className={BOUTON} disabled={enCours || !cote || cote === ecart.garde}
        onClick={() => onGarder({ cote, devis: ecart.devis.produit, calepinage: ecart.calepinage.produit })}>
        Garder ce choix
      </button>
    </section>
  )
}
