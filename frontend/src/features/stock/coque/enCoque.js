import { createElement } from 'react'

/* Pose la coque du Stock autour d'un écran chargé à la demande : `lazy(() => import('…').then(enCoque(poser)))`.
   `poser(enfant)` rend la coque avec le module.config, lu au moment du rendu (aucun cycle d'import). */
export const enCoque = (poser) => (module) => ({
  default: (props) => poser(createElement(module.default, props)),
})
