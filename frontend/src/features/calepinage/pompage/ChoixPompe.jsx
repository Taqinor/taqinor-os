/* D-ACAL-322 — « Quelle pompe garder ? » : même réponse que pour l'onduleur. Quand la pompe du devis et
   celle du calcul diffèrent, l'écran nomme les DEUX et l'utilisateur tranche ; rien n'est choisi pour lui.
   Garder celle du devis relance le calcul avec elle ; garder celle du calcul ne touche PAS au devis, et
   l'écran le dit. Aucun calcul ici : `onChoisir` renvoie le choix au serveur (`pompe_gardee`). */
const BOUTON = 'min-h-[44px] rounded border border-border px-3 text-sm text-foreground disabled:opacity-60'

function phraseDuChoix({ choix, differe, sansPompe, pompeDevis, pompe }) {
  if (choix === 'devis') {
    if (sansPompe) return 'Vous gardez la pompe du devis, mais elle n’a pas pu être dimensionnée : la raison est écrite sous le résultat.'
    return differe ? 'Vous gardez la pompe du devis : relancez le calcul pour la dimensionner.'
      : 'Le dimensionnement est fait avec la pompe du devis.'
  }
  if (choix === 'calcul') {
    return `Vous gardez la pompe du calcul. Le devis vend toujours « ${pompeDevis.designation} » : pour la changer, modifiez le devis.`
  }
  return `Le devis vend « ${pompeDevis.designation} », le calcul retient « ${pompe.nom} ».`
}

export default function ChoixPompe({ pompeDevis, pompe, choix, enCours, onChoisir }) {
  const differe = pompe != null && pompeDevis != null && pompe.produit !== pompeDevis.produit
  if (!pompeDevis || !(differe || choix === 'devis')) return null
  const bouton = (valeur, libelle) => (
    <button type="button" className={BOUTON} disabled={enCours} data-testid={`cal-pompage-garder-${valeur}`}
      onClick={() => onChoisir(valeur)}>{libelle}</button>
  )
  return (
    <section className="mb-4 space-y-2 rounded-md border border-border p-3 text-sm text-foreground"
      aria-label="Quelle pompe garder ?" data-testid="cal-pompage-choix-pompe">
      <h3 className="font-semibold">Quelle pompe garder ?</h3>
      <p role="status">{phraseDuChoix({ choix, differe, sansPompe: pompe == null, pompeDevis, pompe })}</p>
      <div className="flex flex-wrap gap-2">
        {choix !== 'devis' && bouton('devis', 'Garder la pompe du devis')}
        {choix !== 'calcul' && bouton('calcul', choix === 'devis' ? 'Laisser le calcul choisir' : 'Garder la pompe du calcul')}
      </div>
    </section>
  )
}
