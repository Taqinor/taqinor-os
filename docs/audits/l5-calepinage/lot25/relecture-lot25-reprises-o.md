# Relecture adverse — lot25/reprises-o
Tête relue : d89fefe713 · base : origin/dev-lot25 2909ce1b8b · 2026-12-15
(la branche a avancé depuis : 4b7c05e731 « critique O, K1 » n'est pas relu)
Tâches visées : critique M B1/B2/B3, critique K A1/A2/B2, critique L L1-L4, J1 (champ-trace), ACAL2051, ACAL2073, décision du 15/12
reprises-l (0bd2332425) n'est PAS un ancêtre : 123dad718a (L2) et 0bd2332425 (L4) manquent. J'ai donc relu toute la branche contre dev-lot25 (57 fichiers, +1968/−261).

## Exécuté
- py_compile sur les 11 fichiers Python modifiés : OK. flake8/ruff absents du venv.
- vitest frontend, 13 fichiers de test touchés en un appel : 12 fichiers, 804 tests verts. vitest apps/web, 6 fichiers : 449 tests verts.
- eslint sur les 26 js/jsx/mjs touchés : 0 sortie. apps/web n'a pas de config eslint.
- 5 mutants, tous tués : J1 rotation identité (7 rouges) ; ACAL2073 enregistrement sans tracé (7) ; ACAL2073 demande rectangle (6) ;
  A1 kwcFrais sans pose.kwc (1) ; ACAL2051 phrase sans % (3) ; ACAL2051 part perdue faussée (1).
- Sonde Python sans base (settings dev) pour M-B2, et sonde vitest jetable pour le repère J1 (supprimée ensuite).
- Tests Django avec base NON lancés (pas de Postgres).

## Verdicts par point
- M-B1 ok : resynchronisation.py::resynchroniser_conception et apercu_resynchro.py renvoient inchange=False et le message quand le brouillon est relevé ; BoutonDevis recharge.
- M-B2 partiel : voir B2. M-B3 ok sur le fond (kwh déclarés prioritaires), texte partiellement faux : voir B3.
- K-A1 ok (mutant tué), K-A2 ok, K-B2 ok (repris de la critique L, non rejoué). L1 ok (tests EtapePanneaux verts).
- L2 non-fait ici et L4 non-fait ici (seulement sur reprises-l). L3 (ACAL2075) non-fait.
- J1 : rangées bien orientées dans le moteur, mais régression sur le dessin (voir B1). ACAL2073 ok. ACAL2051 ok. Décision du 15/12 ok à la lecture.

## Bloquant
- B1 (régression J1, jumeaux oubliés). surfacePose.js::documentSurfacePose enregistre contourM dans le repère de la CARTE et engine.tables dans le repère des RANGÉES (tourné).
  Même chose pour useAtelierBoot.js::demanderPlanSurfaceDepuis → poseSurfaces.ts::demanderPlan.
  Trois lecteurs dessinent les deux dans le même repère, sans rotation : planche.py::_surfaces_de_pose (plan PDF), export_dxf.py::_surfaces_de_pose et poseSurfaces.ts::construireChampSolPose/volumesTables (3D).
  Seule la vue 2D de ModeTerrain inverse la rotation.
  Preuve, champ 40×10 à l'azimut 90° : emprise de la demande [0,-40,10,0], contourM enregistré [0,0,40,10]. Pour tout azimut ≠ 180°, les tables sortent du champ sur le plan remis au client.
- B2 (M-B2 partiel). consommation.py::facture_du_lead_lue renvoie None dès que _conso_imposee(document.consumption) est vrai.
  Or construire_contexte passe toujours facture_lead à la cascade, et courbe_charge::_courbe_de_base l'utilise dès que la conso n'a pas de courbe24.
  Sonde : consumption {methode:'appareils', source atelier} → imposee True ET origine facture_lead.
  La facture ou les kWh du lead pèsent donc dans le P50 sans entrer dans simulation.py::empreinte_simulation : une facture modifiée laisse la simulation « à jour ».
  Le front écrit cette forme (consommationSerialisee.ts::courbeDeBase renvoie undefined quand jour=0 et qu'il y a des appareils).
  L'avis « proposées pour la facture du lead (… rien n'a été saisi dans l'atelier) » devient faux dans ce cas.
  À corriger : l'empreinte doit suivre la vraie source de la cascade.
- B3 (mineur, texte faux). Quand les kWh déclarés du lead sont utilisés (CAD166), suppositions.py::supposition_conso_du_lead garde « consommation tirée de la facture du lead ».
  ChargesAjoutees.jsx (origine facture_lead → « facture du lead ») fait de même, alors que le champ affiché est CHAMP_KWH_DECLARE. BandeauProvenanceProduction se contredit.
- B4 (repli). Si cette branche est repliée sans reprises-l, L2 et L4 restent ouverts (123dad718a, 0bd2332425).

## Facultatif
- ACAL2051 : l'heure « vers <h> h » est l'heure de la matrice d'ombrage (solaire ou UTC ?), pas forcément l'heure locale. Non vérifié.
- empreinte_simulation : requêtes en plus à chaque calcul d'empreinte (facture du lead). proposition_facture_du_lead n'attrape que deux exceptions.
- Le hook E2E cal-terrain-calcul-rectangle a été retiré (doc et test d'inventaire mis à jour). Aucun usage restant n'a été vu, mais je n'ai pas cherché hors du frontend.

## Non vérifié
- 4b7c05e731 (nouvelle tête, critique O K1, PretAEnvoyer).
- Tests Django avec base : test_acal_resync_parite, test_acal_consommation_proposee, test_calx257.
- Source de la critique « J1 » introuvable dans docs/audits. J'ai jugé J1 sur ce que disent ses commits.
- Rendu réel du PDF/DXF : B1 est établi par lecture et par sonde de coordonnées, pas par un PDF généré.

A REPRENDRE:
- B1 repère des tables / contour des champs au sol (planche, DXF, 3D)
- B2 empreinte de simulation qui ignore la facture du lead quand la conso est « imposée » sans courbe
- B3 libellé « facture du lead » quand ce sont les kWh déclarés
- B4 L2/L4 : à replier avec reprises-l
