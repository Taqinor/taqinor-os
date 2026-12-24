import { REPLI_ROLES } from '../../router/moduleGating'

/* Gardes de LECTURE des écrans du module Chantiers — posées UNE fois, reprises par la
   route, l'entrée de menu et le rail (module.config.jsx, router/index.jsx). Chacune est le
   miroir de la garde de la vue du serveur que l'écran lit en premier, jamais plus large :
   • InterventionViewSet, demandes d'achat : `LectureDuModule` — un code du module ;
   • InstallationViewSet : la même, plus l'octroi `ventes_voir` (OCTROIS_LECTURE,
     apps/roles/permissions_registre.py), que `LectureDeLEtatSeulement`
     (apps/installations/permissions.py) réduit ensuite, pour le Commercial, à la liste, au
     détail et à `materiel/` ; l'Admin Ventes (périmètre `ventes`) garde toutes les lectures.
   /auth/me/ ne sert pas le périmètre : le NOM du rôle système le porte ici. */
const TOUS = ['normal', 'responsable', 'admin']

/** Interventions, écrans du technicien, demandes d'achat. */
export const LECTURE_MODULE = { roles: TOUS, perm: 'installation_voir', permRepliPalier: true }

/** Aujourd'hui, Planning. */
export const LECTURE_CHANTIERS = {
  ...LECTURE_MODULE, permRepliPalier: { nomsDeRole: ['Admin Ventes'] },
}

/** Matériel : le Commercial y lit « à charger », sans montant (D-CHL5-10). */
export const LECTURE_MATERIEL = {
  ...LECTURE_MODULE, permRepliPalier: { octroi: ['ventes_voir'], nomsDeRole: ['Admin Ventes'] },
}

/** Réception (tablette) : mêmes lectures ; le compte hérité garde l'accès qu'il avait. */
export const LECTURE_RECEPTION = {
  ...LECTURE_MODULE, permRepliPalier: { nomsDeRole: ['Admin Ventes'], repli: REPLI_ROLES },
}
