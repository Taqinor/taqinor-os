# Vérification lot17-g — preuves R5 (2026-12-05)

Vérificateur indépendant, lecture seule. Source contrôlée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R5.md`, captures, scripts et `.out` sous `C:/dev/taqinor-pile-revue/tmp/preuves/R5/`, texte des tâches dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, code du worktree. Aucun fichier produit modifié, rien committé.

## Défauts bloquants

1. **ACAL549 — motif de pan vide périmé après un changement de retrait seul (nombre faux visible plus tard).**
   `apps/web/src/scripts/roofPro11/motifPanVide.ts::ecrireMotifsDansDocument` garde `lus[z.id]` quand `panInchange` est vrai ; `::panInchange` ne compare que `vertices, roofType, pitchDeg, facingAzimuthDeg, neededAuto`, `neededPanels` et la pose. Le retrait vient de la racine `setbacksM` (`prefill.ts` vers l.1137), hors comparaison. Preuve R5 : après Ctrl+S, `setbacksM` = 0,8 mais `motifsPansVides` garde 0,50 (observation R5 l.17) ; seul `ACAL549_b.out` (g6, après avoir aussi changé le besoin à 5) contient `retraitM 0.8, largeurUtileM 0`. Le motif est relu par le plan de pose (ACAL550) : un chiffre faux y serait imprimé.
   Correctif minimal : dans `ecrireMotifsDansDocument`, ne garder `lus[z.id]` que si les entrées racine sont aussi inchangées (`setbacksM`, zones d'exclusion, seuil) — ou les inclure dans `panInchange`. Test : changer seulement le retrait, enregistrer, relire le motif.
2. **ACAL549 — « Enregistrer le calepinage » absent après un changement de retrait seul.** `ACAL549_g5_a.png` : retraits 0,8 appliqués, barre « ✓ Enregistré à … », pas de bouton ; contraire à D-ACAL-180 (le bouton paraît après un vrai changement). Cause non localisée en lecture statique (`setbacksM` est sérialisé, l'empreinte de `ToitureDesign.jsx::sceneEstModifiee` devrait changer) : à rejouer au clavier réel avant de conclure. Défaut d'écran constaté, cause NON vérifiée.
3. **ACAL527 — code brut dans la légende.** `backend/django_core/apps/calepinage/services/reprise_visite.py::_ecarts_visite_dessin` (l.210-212) renvoie `pitchSource.mode` brut (« degres ») ; `frontend/src/features/calepinage/atelier/RepriseVisite.jsx::EcartsAvecVisite` l'affiche tel quel (« Pente : degres », capture `ACAL527_03`). Correctif : traduire le mode côté serveur avec les libellés de `SaisiePente.jsx::LIBELLE_SOURCE` (« valeur de départ » existe déjà comme repli), réaligner `test_calx364_reprise_visite.py` l.528.

## Verdicts

| id | verdict | motif |
|---|---|---|
| ACAL458 | COCHABLE | Geste écran complet (convention, import, enregistrement, rechargement, refus ligne illisible et tour incomplet) lu dans le DOM (`ACAL458.out`). Captures 02–06 ne montrent que le haut du panneau (liste lue par innerText). Variantes non jouées (une colonne, Nord) couvertes par `HorizonPanel.test.jsx` l.103/118/125/134 ; « hors domaine » (`horizonFichier.js` l.48-56) sans test nommé trouvé. |
| ACAL948 | COCHABLE | Cas dur monté : « #30 » ne rend que #30, « Calepinage #303 » et « # 303 » rendent #303, écran liste et bibliothèque (`ACAL948_liste_B/C/D`, `_biblio_B`). Écart de traçabilité : `ACAL948.out` cité par la trace n'existe pas (seul `ACAL948_biblio.out`). |
| ACAL527 | COCHABLE AVEC ÉCART | Bandeau « 3 écarts avec la visite » et tableau vus (`ACAL527_01/_03`). Écarts : maquette v2 non comparée (D-ACAL-179 la fait foi) ; cas « non relevé » / aucun écart non joués ; légende « degres » (défaut 3). Aucune décision de `decisions.yml` ne couvre ces écarts. |
| ACAL593 | NON COCHABLE | Ancre, rayon refusé, réouverture : vus. Recentrage posé par `POST recentrer-sur-lead/`, pas par le geste ; les coordonnées de `ACAL593_c.out` sont une chaîne écrite dans `d6.mjs`, pas une mesure. |
| ACAL529 | NON COCHABLE | Calage posé par `PATCH …/photos/10/calage/` (`i2.mjs`), pas par les poignées. Vue et téléchargement vus (`ACAL529_03_vue.png`, `ACAL529_telecharge.png`). Cas « sans calage » / « sans module » non joués à l'écran (tests `photo_site_calage.test.jsx` l.305/311/320 seulement). |
| ACAL549 | NON COCHABLE | Phrase 0,80 vue (`ACAL549_01_note.png`) et à la réouverture, mais défauts 1 et 2. `ACAL549_a.out` est celui du passage à 0,50 (horodatage antérieur à `g4.mjs`, qui a planté avant d'écrire) : il ne prouve pas l'état 0,8. |
| ACAL466 | NON JOUABLE confirmé | Aucune lecture du relief vue. |

## Gestes exacts à rejouer

- **ACAL593 (recentrage)** : bandeau en haut du panneau d'étape, `ToitureDesign.jsx` l.1390-1418, visible seulement si `deriveRepere === 'a_decider'` ; boutons « Recentrer sur le GPS du lead » (`acal-derive-recentrer`) et « Garder ce repère » (`acal-derive-garder`) ; le clic appelle l'API puis recharge la page (l.1121-1137). `repere.py::etat_derive` : écart > 100 m, repère non acquitté ; `automatique` si `pinSource == 'lead'` et devis absent ou brouillon, sinon `a_decider`. Avec `automatique`, `useAtelierBoot.js` l.487-500 recentre seul au démarrage, sans bouton : c'est l'explication probable du « bouton non visible » de R5 (état non capturé, NON vérifié). Rejeu : poser le point à la main (`pinSource` ≠ lead) ou lier un devis envoyé, déplacer le GPS du lead de plus de 100 m, ouvrir l'atelier, cliquer « Recentrer… », vérifier après rechargement liste, point et cercle.
- **ACAL529 (calage)** : Photos du site, tirer les 4 poignées numérotées puis « Enregistrer le calage » (ou importer .jgw/.pgw/.wld), « Voir sur la photo », « Image pour le client », « Télécharger l'image ». Jouer aussi une photo sans calage (« Calez d'abord la photo sur la carte. ») et un calepinage sans module (« Aucun module posé à projeter. »).
- **ACAL466 (champ au sol)** : onglet Terrain, saisir largeur (`cal-terrain-largeurM`), profondeur et module, « Enregistrer le champ » (`ModeTerrain.jsx` l.300) ; le bouton « Lire la pente du relief » (`cal-terrain-relief-lire`) n'est actif que si `persister && pose.dejaEnregistree` (l.285-289) ; puis lire pente, source, « Utiliser cette pente » (l.173) et le refus « La lecture du relief a échoué : saisissez la pente à la main. » (l.123). Exige un repère posé.

## Observations R5

- 527 « degres » : CONFIRMÉE (défaut 3).
- 549 retrait seul sans bouton : CONFIRMÉE à l'écran, cause non localisée (défaut 2) ; `motifsPansVides` périmé : CONFIRMÉE dans le code (défaut 1).
- 549 placement sous « PANNEAUX À POSER » : conforme au texte (« sous le champ Panneaux nécessaires ») — pas un défaut.
- 593 bouton non visible : probablement le recentrage automatique (`etat_derive` = `automatique`) ; non vérifié faute de l'état capturé.

## Non couvert

Aucun test lancé, aucun rejeu en direct ; maquettes v2 non comparées par moi ; cause du défaut 2 non trouvée.
