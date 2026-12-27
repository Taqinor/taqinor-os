/* Les dates du suivi commercial, écrites une seule fois (la règle de fuseau
   reste celle de `lib/dateLocale`). */
import { todayLocalIso } from '../../../lib/dateLocale'

/** « AAAA-MM-JJ » d'aujourd'hui à Casablanca, jamais le jour du poste.
    L'instant est passé explicitement : `todayLocalIso()` sans argument choisirait
    le fuseau par `fuseauMaroc`, ce que les écrans du suivi ne faisaient pas. */
export const aujourdhuiCasa = () => todayLocalIso(new Date())
