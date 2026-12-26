// Planche TelNumero : Youssef, technicien, est au dépôt (A2-ecrans-produits.md, « pour Youssef au dépôt »). Il scanne
// HW6K-2611-0413, libre, alors que Villa Idrissi attend le 0412.
// Ses droits sont ceux du rôle Technicien du serveur (apps/roles/permissions_registre.py::TECHNICIEN_PERMISSIONS) pour les
// modules lus ici : `equipement_voir` ouvre /sav/equipements/, `sav_voir` ouvre /sav/warranty-claims/. Ni prix, ni achats.
import { PERSONNES } from '../base.mjs'
import { reponse as commune } from './Numero.mjs'

const TECHNICIEN = ['installation_voir', 'installation_gerer', 'intervention_gerer', 'equipement_voir', 'sav_voir', 'sav_gerer', 'stock_voir', 'stock_mouvement', 'records_scope_equipe']
const reponse = (chemin, q) => (/^\/auth\/me\/?$/.test(chemin) ? { ...PERSONNES.youssef, permissions: TECHNICIEN } : commune(chemin, q))

export default { url: '/stock/numero?n=HW6K-2611-0413', qui: 'youssef', reponse }
