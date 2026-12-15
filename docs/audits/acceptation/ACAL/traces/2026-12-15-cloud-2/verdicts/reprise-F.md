# Verdicts — REPRISES F (juge neuf, pile N = 1) — 2026-12-15

Sources lues :
- le dossier `/home/user/dossier/<ID>.md` (texte entier de la tâche) ;
- le verdict du premier juge (J1), `/home/user/sortie/verdicts/paquet-1.md` l. 12-13 ;
- les traces de reprise `/home/user/sortie/p1/<ID>-reprise.md` ;
- les JSON `ACAL1240r.json`, `ACAL1240s.json`, `ACAL1328re.json` et `ACAL1328rp.json` ;
- les scripts `zzP7-1240r`, `zzP7-1240s` et `zzP7-1328e`, ainsi que le code de `/home/user/pile`.

Méthode : ce que J1 a vu est repris avec ses mots (« J1 : … »), sans rien lui faire dire de plus. J'ai ouvert chaque capture de reprise citée.

Environnement :
- Le site public Astro est servi sur http://127.0.0.1:4321 (API de la pile 1).
- MapTiler est simulé (403, fond uni vert).
- Le worker maplibre a été servi par le script.
- Ce sont des artefacts, pas des défauts.

Test lancé par moi : `cd /home/user/pile/apps/web && npx vitest run src/scripts/roofPro11/zones.test.ts -t "ACAL1328"` donne « Test Files 1 passed (1) · Tests 8 passed | 130 skipped (138) ».

| Tâche | Verdict de tête | Clauses vues (capture ouverte, valeur lue) | Reste | Captures utiles |
|---|---|---|---|---|
| ACAL1328 | AVEC TEST NOMMÉ | **J1** : en Plan, 4 cotes 12,4 / 8,1 ; après le glissé du coin haut-droit, 17,3 / 11,8 / 12,4 / 8,1 ; aucune cote en 3D ni en présentation (/calepinage/25/client) ; fidélité à Main v2 PROCHE. **Reprise, atelier, cal 42 « P7-cotes »** : `r_3_atelier_avant` montre 12,4 / 8,1 / 8,1 / 12,4 et « Enregistré à 18:54 ». `r_4_atelier_glisse` : 17,1 / 11,5 / 12,4 / 8,1. `r_5_atelier_annule` : 12,4 / 8,1 / 8,1 / 12,4 et « Action annulée. ». **Requêtes** (JSON `ACAL1328re`) : pendant le glissé, un seul GET (cible-factures) ; après « Annuler », `PUT …/calepinages/42/brouillon/` ; aucun POST `layout/`. **Site public** (`r_7_public_toit_ferme` ouverte) : contour doré fermé à 4 coins, aucune cote. La sonde (JSON `ACAL1328rp`) lit les calques bg, rp9-pans-fill, rp9-pans-line, rp9-line, rp9-pts et rp9-pin ; `coteLayer: false`, `coteSource: false` ; aucune requête non-GET. | **« 0 requête d'écriture » : tenue, d'après le texte entier.** La ligne Persistance dit : « n/a — affichage : les cotes sont recalculées des sommets, rien n'est écrit dans le document ». La phrase de preuve vise donc le DOCUMENT, et aucun `layout/` n'est parti. Le `PUT …/brouillon/` est le miroir serveur, par utilisateur, du brouillon local de reprise (`frontend/src/features/calepinage/brouillonServeur.js`, en-tête ACAL400 : « stockage MIROIR … ENVOIE en plus chaque brouillon au serveur »). Il ne vient pas des cotes. Il part parce que l'annulation laisse un document différent de celui ouvert : 0 panneau avant (`r_3`), puis « 27 panneaux · 19,17 kWc » et « Modifications non enregistrées » après (`r_5`). **« Aucune cote sur un pan sans arête » : pas vue à l'écran.** Test : `apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1328 — cotesDesAretes::contour en cours : n − 1 arêtes ; aucun pan sans arête ; arête nulle ignorée` (l. 1899, `cotesDesAretes([ring[0]], true)` vaut `[]`). Je l'ai lancé : vert. | ACAL1328r_3_atelier_avant, ACAL1328r_4_atelier_glisse, ACAL1328r_5_atelier_annule, ACAL1328r_7_public_toit_ferme |
| ACAL1240 | AVEC TEST NOMMÉ | **J1** : rien vu (404 de l'ERP). **Reprise, page publique Astro `/proposition/<jeton>` du devis DEV-DEMO-0002** (statut `envoye` posé par le shell). Layout posé par le shell : zone A `existant:true` (10), zone B (6). **Premier passage**, ligne panneau à 20 (`r_ligne20_1440` ouverte) : « 80 400 MAD », « 11 kWc · 20 panneaux », 16 894 kWh/an. **Second passage**, ligne mise à 6 (objet équivalent : un devis d'extension ne facture que les 6 modules neufs). `r_1440` et `r_390` ouvertes : « 42 000 MAD », « 3,3 kWc · 6 panneaux », 5 068 kWh/an. Le texte de la page (JSON `ACAL1240r`, champ `mentions`) ne contient que « 3,3 kWc · 6 panneaux » aux deux tailles. Ni 16 ni 10 ne sont présentés comme vendus. | **La partie écran ne départage pas.** Le compte du héros vient des LIGNES du devis (`apps/web/src/pages/proposition/[...token].astro` l. 716 `q?.nb_panneaux`), pas du layout. Le premier passage le montre : 20 suit la ligne. **Absence de 3D : ce n'est pas la clé d'imagerie.** La section « Votre toit en 3D » (`#roof3d`) n'est rendue que si `show3d = !!viewerModel` (l. 1812). Ce modèle vient de `parseRoofLayout` du `roof_layout` servi, qui exige au moins 3 sommets `[lng, lat]` par zone (`apps/web/src/lib/proposition.ts` l. 3104-3122). La sonde (JSON `ACAL1240s`) ne trouve ni `[id*=roof]` (`mods: []`) ni canvas. Le layout posé par le shell n'a donc pas été lu par la page. Son contenu n'a pas été gardé : la cause exacte n'est pas vérifiée. De toute façon, le visualiseur web est hors périmètre selon la tâche. **Clause serveur** (`existant` publié, `result.panels` = 6) : aucun artefact de l'API dans la reprise. Test (existe, lu) : `backend/django_core/apps/ventes/tests/test_acal_liste_blanche_3d_publique.py::ListeBlanche3DPublique::test_acal1240_pan_existant_publie_modules_retires_de_result_panels` (l. 196). Il vérifie `existant` [True, None], `result.panels == 6`, et 16 sans `existant` pour un layout sans pan existant (l. 210-218). Non lancé. | ACAL1240r_1440, ACAL1240r_390, ACAL1240r_ligne20_1440 |

## Défauts

Aucun.

## Remarques sur les traces

**ACAL1328**
- La trace de reprise lit « 16,8 / 11,3 » et « 30 panneaux · 21,30 kWc » pour `r_4`. La capture ouverte montre **17,1 / 11,5** et **29 panneaux · 20,59 kWc**. L'écart ne change pas le verdict.
- Hors clause, à regarder sous la tâche qui porte « Annuler » : une annulation rétablit le contour, mais pas la pose automatique faite pendant le glissé. Un document ouvert à 0 panneau reste à 27 panneaux et « non enregistré ». Je l'ai vu sur un objet créé par l'API à 0 panneau ; ce n'est pas joué sur le cal 1.
- Les deux bulles en bas à droite se chevauchent encore (`r_3`, `r_4`), comme J1 l'avait noté.

**ACAL1240**
- Le shell a changé la quantité d'une ligne d'un devis au statut `envoye` : le total est passé de 80 400 à 42 000 MAD. Ce n'est pas un geste du produit, mais DEV-DEMO-0002 de la pile 1 est maintenant modifié. Les autres juges doivent le savoir.
- « result.panels = 6 » reste, comme au premier essai, une affirmation sans trace écrite de la réponse de l'API.
