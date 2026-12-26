import CoqueStock from './CoqueStock'

/* Pose la coque du Stock autour d'un écran chargé à la demande : `lazy(() => import('…').then(enCoque(lire)))`.
   `lire` rend le module.config au moment du rendu (le module est alors déjà évalué, aucun cycle). */
export const enCoque = (lire) => (module) => {
  const Ecran = module.default
  return { default: (props) => <CoqueStock config={lire()}><Ecran {...props} /></CoqueStock> }
}
