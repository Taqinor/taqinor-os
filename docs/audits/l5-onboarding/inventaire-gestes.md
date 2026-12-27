# L5 onboarding — ce que chaque rôle fait vraiment (lu dans le code, 26/12/2026, rien exécuté)

Source : `apps/roles/permissions_registre.py`, les `module.config.jsx`, `core/events/`. « Bus » = un événement existe
déjà et peut cocher le geste ; « à créer » = le fait existe en base mais aucun événement ne le publie.

## Droits
- Commercial : 41 codes (crm 4, ventes 7, visites 3, calepinage 2…). Technicien : 34 (installations 3, sav 4, stock 2,
  visites 2…), aucun droit crm ni ventes, pas de prix de vente.
- Accueil après connexion : `/apps` (bureau et téléphone) ; accueil téléphone du rôle : Commercial `/mobile/commercial`,
  Technicien `/ma-journee`.
- RISQUE à vérifier à l'écran : beaucoup d'entrées de menu n'ont pas de droit, seulement un niveau « normal » ; un
  Technicien pourrait voir des entrées CRM/Ventes que ses droits ne servent pas. Ne jamais tirer les gestes du menu.

## Commercial
| Geste | Écran | Droit | Preuve en base | Bus |
|---|---|---|---|---|
| Ouvrir ma file du jour | `/crm/relances`, `/mobile/commercial` | crm_voir | lecture seule, aucun fait | à créer |
| Appeler et noter le résultat | ligne de relance | crm_modifier | `RelanceEtape.statut=fait`, `LeadActivity` appel | à créer |
| Envoyer le message WhatsApp de l'étape | ligne de relance | crm_modifier | `LeadActivity` whatsapp | à créer |
| Fixer un rappel | ligne de relance | crm_modifier | nouvelle `RelanceEtape` datée | à créer |
| Planifier une visite | dialogue « Visite acceptée » | visites_creer | `VisiteTerrain` | `visite_planifiee` |
| Faire un premier devis | `/ventes/devis/nouveau` | ventes_creer | `Devis` brouillon | à créer |
| Voir son PDF | liste des devis | ventes_pdf | — | `document_pdf_generated` |
| Envoyer le devis | liste des devis | ventes_modifier | `Devis.statut=envoye` | `devis_sent` |
| Enregistrer une visite sur place | `/visites/:id` | visites_modifier | `VisiteTerrain.statut=terminee` | `visite_terminee` |
| Noter la décision du client | devis | ventes_valider | accepté / refusé | `devis_accepted`, `devis_refused` |
| Encaisser un paiement | `/ventes/paiements` | encaisser | paiement | `paiement_enregistre` |

## Technicien
| Geste | Écran | Droit | Preuve en base | Bus |
|---|---|---|---|---|
| Ouvrir Ma journée | `/ma-journee` | intervention_gerer | lecture seule | à créer |
| Cocher le matériel | onglet Prépa | intervention_gerer | `InterventionPreparation` | à créer |
| Pointer l'arrivée | Trajet | intervention_gerer | `Intervention.arrivee_site_le` | à créer |
| Check-list sécurité et signature | Sécurité | intervention_gerer | `SafetyCheckItem.coche` | à créer |
| Prendre les photos | Photos | intervention_gerer | `records.Attachment` + `PhotoChecklistMeta` | à créer |
| Remplir la fiche | Fiche | intervention_gerer | `renseigner-fiche` | à créer |
| Scanner les numéros de série | N° série | intervention_gerer | `ComponentSerial` | à créer |
| Noter la consommation | Conso | intervention_gerer | `ConsommationLigne` | à vérifier |
| Signaler une réserve | Réserves | intervention_gerer | `Reserve` | à créer |
| Signature du client et fin de journée | Signature | intervention_gerer | `signature_client`, `retour_depot_le` | à créer |
| Clôturer | Ma journée | intervention_gerer | statut terminée | `intervention_completed` |
| Traiter un ticket SAV | `/sav` | sav_gerer | ticket résolu | `ticket_resolu` |
| Faire un mouvement de stock | `/stock/mouvements` | stock_mouvement | mouvement | `mouvement_stock_enregistre` |

Un geste fait hors réseau n'est prouvé qu'après l'envoi (`lib/offlineOutbox.js`).

## Ce qui manque pour la conception
- Aucun drapeau « exemple » sur Lead, Devis ni Chantier (seul le calepinage en a un) : un lead d'exercice polluerait
  les vraies données aujourd'hui.
- Aucun centre d'aide « ? » dans la coque ; seulement `/aide/lexique`.
- Ancres : 4 `data-coach` (barre latérale), aucun `data-tour` vivant ; mais des centaines de `data-testid` stables.
- Fiche employé : aucun champ d'accueil ; « changer le mot de passe » éteint par défaut.
