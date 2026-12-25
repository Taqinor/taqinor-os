# Lane K - preuve ACAL (cloud8) - code 235d6c3b2a, pile erp_m1 / :4173

Fichier neuf : /tmp/claude-0/s/596478613946/scratchpad/wm1/frontend/e2e/acceptation/acal21.spec.js (eslint OK ; check_test_determinism ne cite aucune de ses lignes). Rien commite, rien coche, aucun fichier produit modifie.

| Tache | Rejeu des etapes existantes | Parcours P81 | Verdict |
|---|---|---|---|
| ACAL2150 | C7.2150 vert | vert | PROUVEE |
| ACAL2158 | L73.2158 rouge (virgule) | rouge sur la seule clause virgule a l'ecran ; clauses du rapport vertes | DEFAUT |
| ACAL2159 | L73.2159 rouge | rouge | DEFAUT |
| ACAL2160 | DEVIS, OPTIMISER verts ; OPTIMISER-EXPERT rouge | idem | PARTIEL (ecart a la lettre, mode Expert) |
| ACAL2166 | 5 verts ; TRACE telephone rouge | idem | DEFAUT (consigne au telephone) ; autres clauses vertes |
| ACAL2167 | AUTO, NEUF, MAIN verts | 3 verts (apres correction de ma comparaison) | PROUVEE ; 0->17 (D-ACAL-318) non affirme |
| ACAL2173 | BUREAU, P75 (3) verts ; L73.2173-TEL rouge = artefact d'ordre (la variante BUREAU retire la cle d'une simulation du lot partage) | 2 verts | PROUVEE sur cette pile (pas la "pile de revue") |
| ACAL2178 | 3 etapes L73 vertes ; 2 L74 rouges (409 sur entree-electrique, rejoue par l'application) | 3 verts | PROUVEE pour le "fini quand" ; pompe (D-ACAL-322) non jouee |

Lignes Playwright :
- rejeu1 : "6 failed, 15 passed (19.1m)"
- rejeu2 : "1 failed, 5 passed (4.6m)"
- p81 : "5 failed, 16 passed (18.3m)"
- p81b (ACAL2158 + ACAL2167, fichier final) : "1 failed, 4 passed (2.1m)"
Le fichier final n'a pas ete rejoue en entier d'un seul tenant : apres p81, seuls 2158 et 2167 ont ete corriges puis rejoues. Attendu : 4 rouges (2166 telephone, 2159, 2160 Expert, 2158).

Defauts (promis / vu / ou) :
- 2158 : virgule francaise / "POMPE RETENUE - 1.1 KW" / frontend/src/features/calepinage/pompage/PompagePanel.jsx ~776 (pompe.pompe_kw non formate).
- 2159 : aucun angle suppose pour un champ au sol / 20 deg "supposee_pose_reelle" alors que 25 saisi / apps/ventes/domain/inclinaison_residentielle.py::plan_du_devis : "if base: return" passe avant plan_des_surfaces_de_pose.
- 2160 : renvoi "... onglet Terrain (mode Expert)" / deja en Expert, la phrase dit "ouvrez l'etape Toit, onglet « Terrain »" sans "(mode Expert)" ; omission voulue dans le code / atelier/PanneauOptimiser.jsx ~295. A arbitrer.
- 2166 : la consigne du trace ne bouge plus / elle bouge de 6,40625 px au telephone (bureau vert) / atelier/coque/BandeauxCoque.jsx (ECART_COQUE_PX).

Observations hors "fini quand" (copie MODIFIEE d'acal16 qui filtre les 409, sonde2 : "2 failed, 1 passed (14.2m)") :
- apres la mise a jour puis un second Resynchroniser (inchange:true), le devis garde "Calepinage de ce devis a rejouer" (25 871 MAD au devis contre 21 499 puis 21 997) ; domain/concordance_calepinage.py::ecart_d_economie.
- la question reste affichee apres la mise a jour alors que le serveur compte 0 ecart ; elle part apres "J'ai lu" ou un rechargement.
- 2167 : la note d'un pan automatique a differe entre deux passages (exclue de la comparaison, annotee).
- power.larc.nasa.gov refuse (403) par le proxy pendant les runs ; non contacte autrement.

Captures : wm1/docs/audits/acceptation/ACAL/captures/P81-* (planches regardees, aucune blanche). P81-ACAL2178-ouverture.png supprimee (squelettes de chargement ; un rejeu la recree) ; P81-ACAL2178-question.png montre encore un etat de chargement partiel et un toast (contenu affirme lisible).

Arbre wm1 : captures et proces-verbaux ACAL d'avant rejeu restaures (diff nul hors P81-*) ; 4 proces-verbaux et docs/qa-explorer/captures/2026-12-25/ (captures automatiques de mes runs) supprimes. RESTENT modifies 9 jpg suivis dans docs/qa-explorer/captures/2026-12-24/ (ecrases par mon rejeu ; non restaures car git checkout interdit) : a ne pas commiter.

Donnees laissees en base erp_m1 : tiers.Tiers cloud8-B 23, E 1, F 11, K 4 ; crm.Client cloud8-E 1, F 1 ; non supprimes. Aussi un Produit "cloud8-G" (pas le mien). Reglages meteo societe (mode_meteo / fenetre_annees) laisses poses. Recherche limitee aux champs nom/reference/libelle/titre commencant par cloud8 : devis ou objets sans ce champ non verifies.
