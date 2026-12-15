# Relecture adverse — lot25/reprises-o
Tête relue : 1075d1fdfc · base : origin/dev-lot25 bdcd40f2b9 · 15/12/2026 (relecture précédente à d89fefe713)
Suite relue : 4b7c05e731 (K1), 03bfb2335f (A2), b57d2c9f43 (tests M1/M2), 1075d1fdfc (A3) ; 13 fichiers, +197/−25.
La branche est déjà repliée : 1075d1fdfc est un ancêtre de dev-lot25. La critique O est introuvable dans les docs
(documents-2, dev-lot25) : K1, A2 et A3 sont jugés sur les messages de commit.
## Exécuté
- vitest : PretAEnvoyer, PanneauProduction, BandeauProvenanceProduction, EtapeResultats + dossier commun →
  `Test Files 6 passed`, `Tests 388 passed (388)`. eslint sur les 6 fichiers source changés : code 0.
- Python sans base : `manage.py test …test_calx257_kwh_publie.SupposeTest` → `Ran 9 tests … OK`.
- Mutants, tous TUÉS :
  M1 K1, `etatPret` avec `k = 0` → 3 rouges (PretAEnvoyer.test.jsx) ;
  M2 A2, `<Suppose>` sans `expert &&` → 1 rouge ;
  M3 A3, ligne `cible?.lead` retirée de `lienManque` → 1 rouge ;
  M4 A3, toujours « À renseigner » → 4 rouges ;
  M5 A3, cible de l'onduleur remise à `None` (suppositions.py) → FAIL `test_onduleur_choisi_dans_l_atelier…`.
- `git diff d89fefe713 origin/lot25/reprises-o` sur surfacePose.js, useAtelierBoot.js, poseSurfaces.ts, planche.py,
  export_dxf.py, consommation.py, simulation.py, ChargesAjoutees.jsx → 0 ligne : la suite ne touche aucun de B1 à B3.
- Non lancé : test_acal_consommation_proposee (il lui faut une base).
## Verdicts sur les bloquants précédents
- B1 (repère du contour contre repère des tables) : partiel. Non corrigé sur la branche.
  La 3D est corrigée dans dev-lot25, HORS branche (7be9882f56 `volumesTables(…, retour)`, et dd5d4f37b0 pour l'ombrière).
  À dev-lot25, `planche.py::_surfaces_de_pose` et `export_dxf.py::_surfaces_de_pose` mettent toujours `contourM` et
  `engine.tables` dans le même repère, sans rotation : aucun terme d'azimut ni de rotation dans ces deux fonctions.
- B2 (empreinte de simulation et facture du lead) : non-fait. `consommation.py::facture_du_lead_lue` rend toujours None
  quand `_conso_imposee` est vrai (dev-lot25, l.1494). La sonde de la relecture précédente reste valable : code inchangé.
- B3 (libellé « facture du lead » alors que ce sont les kWh déclarés) : non-fait.
  `suppositions.py::supposition_conso_du_lead` garde « consommation tirée de la facture du lead ».
  `ChargesAjoutees.jsx` l.29 garde `facture_lead: 'facture du lead'`. 1075d1fdfc n'ajoute que la cible (lien vers la fiche).
- B4 (L2/L4 absents) : ok dans dev-lot25. 123dad718a, 0bd2332425 et af204a5fdf y sont tous les trois. Sur la branche seule,
  ils restent absents.
- Suite : K1 ok (formule `etatPret` unique pour la liste courte, les groupes et la carte simple). A2 ok. A3 ok.
  `/crm/leads/:id` existe (`crm/module.config.jsx` l.146). La cible de l'onduleur est égale à `CIBLE_MATERIEL` (assertée).
- Compte : ok 4 (K1, A2, A3, B4 dans dev-lot25) · partiel 1 (B1) · non-fait 2 (B2, B3) · régression 0 · faux 0.
## Bloquant
- B1. `planche.py::_surfaces_de_pose` et `export_dxf.py::_surfaces_de_pose` (dev-lot25 bdcd40f2b9).
  Ce qui est faux : sur un champ au sol tracé dont l'azimut n'est pas 180°, les tables sortent du contour sur le plan
  remis au client et dans le DXF. La 3D, elle, est corrigée.
  Preuve : le code n'a aucune rotation. Le contourM est enregistré dans le repère de la carte et les tables dans celui
  des rangées (sonde de la relecture précédente : champ 40×10 à 90°, emprise de la demande [0,-40,10,0], contour [0,0,40,10]).
- B2. Inchangé : la facture ou les kWh du lead pèsent dans le P50 sans entrer dans `empreinte_simulation`.
- B3 (mineur). Inchangé : le libellé « facture du lead » est affiché quand ce sont les kWh déclarés.
## Facultatif
- K1 : le rail (`lecturePretAEnvoyer.js` l.38) compte toujours seulement `a_regler`/`bloquant`. Je n'ai pas vérifié
  qu'il affiche « prêt » sur un contrôle non calculé.
- A3 : `cible.champ: 'facture'` est ignoré par `lienManque`. Le lien ouvre la fiche du lead, sans aller jusqu'au champ.
- Reste de la précédente : l'heure « vers <h> h » d'ACAL2051 (solaire ou locale ?) n'est pas vérifiée.
## Non vérifié
- Rendu réel du PDF et du DXF (B1 est établi par lecture du code, pas par un fichier généré).
- Tests Django avec base : test_acal_consommation_proposee (assertion de la cible ajoutée par 1075d1fdfc), test_acal_resync_parite.
A REPRENDRE:
- B1 planche PDF et DXF : ramener les tables d'un champ au sol tracé dans le repère du contour (même rotation que 7be9882f56)
- B2 empreinte de simulation : suivre la vraie source de la cascade (facture du lead quand la conso « imposée » n'a pas de courbe)
- B3 libellé « kWh déclarés » au lieu de « facture du lead » quand c'est CHAMP_KWH_DECLARE qui sert
