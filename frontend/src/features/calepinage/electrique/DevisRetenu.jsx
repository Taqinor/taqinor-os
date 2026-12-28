import { useEffect, useState } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { insecable } from '../atelier/contexteAtelier'

/* ACAL1952 — le matériel électrique que le devis lié a RETENU (`devis_retenu`, servi par `entree-electrique/`) : ce qui
   sert le calcul quand rien n'est saisi, et les écarts d'une saisie contraire — des informations, la saisie reste
   permise. Une seule composition pour l'onglet Matériel (`acal149-devis-retenu`) ET le panneau de l'étape Électrique
   du parcours guidé (`cal-elec-devis-retenu`) : même phrase, même devis. */
export default function DevisRetenu({ retenu, testId = 'acal149-devis-retenu', className = 'flex flex-col gap-1 text-xs text-muted-foreground', classeEcart = 'text-info', repris = true }) {
  const option = retenu.option === 'avec' ? 'avec batterie' : 'sans batterie'
  const morceaux = [
    retenu.onduleur?.designation,
    retenu.nombre_onduleurs ? `${retenu.nombre_onduleurs} onduleur${retenu.nombre_onduleurs > 1 ? 's' : ''}` : null,
    retenu.longueur_chaine ? `chaînes de ${retenu.longueur_chaine} ${retenu.longueur_chaine === 1 ? 'module' : 'modules'}` : null,
  ].filter(Boolean)
  return (
    <div className={className} data-testid={testId}>
      {/* Lot 90 — `repris` faux : le calcul n'a pas pris l'onduleur du devis ; on dit ce que le devis porte, jamais « repris ». */}
      <p>{`${repris ? 'Repris du devis' : 'Au devis'} ${retenu.reference} (option ${option})${morceaux.length ? ` : ${morceaux.join(' · ')}` : ''}.`}</p>
      {(retenu.ecarts ?? []).map((ecart) => (
        <p key={ecart} className={classeEcart}>{insecable(`Écart avec le devis — ${ecart}`)}</p>
      ))}
    </div>
  )
}

/* P102-04 — sans devis lié, l'écart entre l'onduleur de la carte (ou de la conception du lead) et celui que « Générer le
   devis » prendra : la phrase d'`apercu-devis/` (`ecarts`, champ `onduleur_produit`), la même que « Le devis portera » à
   l'étape Documents. Relue à chaque entrée relue (`entree`) ; une lecture en attente ou en échec n'affirme rien. */
export function EcartOnduleurDuDevis({ id, entree }) {
  const [lu, setLu] = useState({ entree: null, message: null })
  useEffect(() => {
    let vivant = true
    Promise.resolve().then(() => calepinageApi.calepinages.apercuDevis(id)).then(
      (res) => { if (vivant) setLu({ entree, message: (res?.data?.ecarts ?? []).find((e) => e.champ === 'onduleur_produit')?.message ?? null }) },
      () => { if (vivant) setLu({ entree, message: null }) },
    )
    return () => { vivant = false }
  }, [id, entree])
  if (lu.entree !== entree || !lu.message) return null
  return <p role="status" data-testid="p102-onduleur-ecart-devis" className="cel-devis-retenu">{insecable(`Écart avec le devis — ${lu.message}`)}</p>
}
