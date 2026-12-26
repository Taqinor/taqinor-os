// C-08 — l'écran porte le nom que le menu lui donne, jamais une copie.
import { moduleNavSections } from '../../../router/moduleRoutes'
import { chemin } from './commun'

export const nomEcran = (g) => moduleNavSections.flatMap((s) => s.items ?? [])
  .find((i) => i.to === chemin(g))?.label ?? g.module
