import { PALIERS_LEGACY, REPLI_ROLES } from '../../router/moduleGating'

/* Gardes de LECTURE des écrans du module Chantiers — posées UNE fois, reprises par la
   route, l'entrée de menu et le rail (module.config.jsx, router/index.jsx). Chacune
   applique la garde de la vue du serveur que l'écran lit en premier, jamais plus large :
   • InterventionViewSet, demandes d'achat : `LectureDuModule` — un code du module ;
   • InstallationViewSet : la même, plus l'octroi `ventes_voir` (OCTROIS_LECTURE,
     apps/roles/permissions_registre.py), que `LectureDeLEtatSeulement`
     (apps/installations/permissions.py) réduit ensuite, pour le Commercial, à la liste, au
     détail et à `materiel/` ; l'Admin Ventes (périmètre `ventes`) garde toutes les lectures.
   /auth/me/ ne sert pas le périmètre : le NOM du rôle système le porte ici.
   Les deux listes ci-dessous sont comparées à leur source : l'octroi par
   scripts/check_choices_declares.py et son test (égalité dans les deux sens), le rôle par
   router/moduleGating.test.js (`SYSTEM_ROLE_PERIMETRES` du registre). */
const TOUS = ['normal', 'responsable', 'admin']

// source-choix: roles.permissions_registre.OCTROIS_LECTURE.installations.InstallationViewSet
export const OCTROI_CHANTIERS = ['ventes_voir']

/** Rôles système de périmètre `ventes` : toutes les lectures des chantiers. */
export const ROLES_PERIMETRE_VENTES = ['Admin Ventes']

/** Interventions, écrans du technicien, demandes d'achat. */
export const LECTURE_MODULE = { roles: TOUS, perm: 'installation_voir', permRepliPalier: true }

/** Paramétrage des kits : la même lecture du module, réservée au palier responsable/admin. */
export const LECTURE_KITS = {
  ...LECTURE_MODULE, roles: PALIERS_LEGACY, permRepliPalier: { dansLePalier: true },
}

/** Aujourd'hui, Planning. */
export const LECTURE_CHANTIERS = {
  ...LECTURE_MODULE, permRepliPalier: { nomsDeRole: ROLES_PERIMETRE_VENTES },
}

/** Matériel : le Commercial y lit « à charger », sans montant (D-CHL5-10). */
export const LECTURE_MATERIEL = {
  ...LECTURE_MODULE, permRepliPalier: { octroi: OCTROI_CHANTIERS, nomsDeRole: ROLES_PERIMETRE_VENTES },
}

/** Réception (tablette) : mêmes lectures ; le compte hérité garde l'accès qu'il avait. */
export const LECTURE_RECEPTION = {
  ...LECTURE_MODULE, permRepliPalier: { nomsDeRole: ROLES_PERIMETRE_VENTES, repli: REPLI_ROLES },
}
