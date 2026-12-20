import useEstTelephone from '../hooks/useEstTelephone'

/* L5 coque-cadre — route `plein: 'bureau'` d'un module.config : écran plein
   (`WithAtelier`, sans barre latérale ni en-tête de l'ERP) sur bureau, et le
   cadre de l'ERP (`WithLayout`, barre d'onglets du bas) sur téléphone (< 768 px).
   Même mécanisme que `plein: true` ; seule la largeur d'écran tranche. */
export default function CadreBureau({ Atelier, Cadre, children }) {
  const Enveloppe = useEstTelephone() ? Cadre : Atelier
  return <Enveloppe>{children}</Enveloppe>
}
