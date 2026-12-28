# ACAL935 : relecteur F (lot 94)

Front servi : `index-DmZDltba.js` (tête `11b58598fb`), 28/12/2026, à partir de 07:59 UTC. Chromium, 1440 × 900, ERP d'essai. Dossiers à moi : 1207 (pose 12, brouillon 1015 à 10 panneaux, quantité saisie à la main), 1225 (témoin, brouillon 1016).

## Le défaut 1 de la fiche A (resynchronisation confirmée, devis à 10 pour 23, « Devis à jour ») : CORRIGÉ

- Même écart en haut et dans la liste. En-tête : « pose : 12 panneaux · devis : 10 » ; jamais « Devis à jour ». « Prêt à envoyer ? » : « Devis à jour de la conception — Le devis ne suit plus la conception », 7 points à régler. Quatre lectures.
- Mise à jour refusée, deux passages par « Resynchroniser le devis », deux passages par « Quel matériel garder ? » puis « Garder ce choix et mettre à jour ». Message lu : « Ce devis chiffre 10 panneaux, le calepinage en pose 12. La quantité de « Panneau Canadien Solar 715W » a été saisie à la main et la mise à jour ne la remplace pas : corrigez le champ « Quantité » de cette ligne dans le devis, ou la pose. Rien n'a été écrit. » Le bouton de confirmation n'est pas proposé. Devis relu après chaque passage : ligne à 10, total 53 700,00 MAD, inchangés.
- Le même refus par l'API avec la confirmation : 409, code `quantite_a_corriger`. Aucun code interne à l'écran.

## Constats

- **L93F-3 (important)** — le bouton « Régler » placé sous ce refus ouvre `/calepinage/1207?onglet=verdict-electrique` (étape Électrique, « Le raccordement »), où rien ne corrige la quantité. Attendu : le devis, sur la ligne à corriger. Deux passages, captures `L93F-935-guide-p1-regler`, `L93F-935-guide-p2-regler`.
- **L93F-4 (important, constat 2 de la fiche A toujours là)** — la réponse à « Resynchroniser le devis » s'ouvre hors de l'écran, sans défilement : aperçu à y = 999 px et refus à y = 1 428 px en mode guidé, 22 166 px en mode expert, sur un écran de 900 px. À l'écran, rien ne semble se passer. Captures `L93F-935-guide-p2-apercu`, `L93F-935-manuel-p1-apercu`, `L93F-935-arbitrage-p1-20000`.
- **L93F-5 (mineur)** — au-dessus du refus, la carte dit encore « Le devis brouillon sera mis à jour » et « Le devis chiffre : Zone 1 (7) + Zone 2 (5) = 12 modules », alors que le devis en chiffre 10 et que rien ne sera écrit.
- **L93F-6 (mineur)** — variante non retenue : « Resynchroniser le devis », dans la liste, est actif mais ne change rien à l'écran (15 s, deux passages) ; la raison, « Choisissez d'abord une variante retenue. », n'est écrite qu'en petit dans l'en-tête. Captures `L93F-935-variante-avant`, `L93F-935-variante-apres-10000`.

### L93F-7 — moyen — sur un devis ENVOYÉ dont la quantité est saisie à la main, « Resynchroniser le devis » crée une version 2 qui garde l'écart

Dossier 1227, devis 1017 (DEV-202612-0235), tous à moi, envoyé par « Copier le lien de la proposition » (aucun message parti). Pose 12 panneaux, ligne du devis ramenée à 10 à la main.
Gestes : Documents, « Resynchroniser le devis », puis « Créer la version 2 ».
Vu : l'aperçu ne porte aucun changement (53 700,00 → 53 700,00 MAD TTC) et un avertissement « Quantité verrouillée par le vendeur … L'écart de 2 panneau(x) … n'a pas été appliqué — corrigez la quantité à la main ». Le clic est pourtant accepté : version 2 créée (1020, DEV-202612-0236, brouillon) avec les mêmes 10 panneaux et le même total, version 1 devenue inactive. L'en-tête dit toujours « pose : 12 panneaux · devis : 10 ».
Attendu : le même refus que sur un brouillon (« Quantité » nommée), avant de créer une version qui ne corrige rien et qui retire la version remise au client.
Joué une fois : le second essai a rencontré la version 2, un brouillon. Captures `L93F-2025e-resync.png`, `L93F-2025e-v2.png`, `L93F-2025e-v2-echec.png`.

### L93F-8 — important — réaffecter un module à sa propre chaîne fait dire « Bloquant » avec une chaîne d'un module qui n'existe pas

Dossier 1225 (à moi), mode expert, étape Panneaux, « Affectation des chaînes ».
Gestes : choisir un module déjà en chaîne 1, laisser 1 / 1 / 1 (chaîne, entrée MPPT, onduleur), « Affecter la sélection ». Rien n'est enregistré.
Vu : la répartition ne bouge pas (chaîne 1 : 7 modules, chaîne 2 : 5), mais le verdict passe à « Bloquant ». Sous « Chaîne 1 : 7 modules » s'écrit en rouge « Chaîne 1 (pan Zone 1) : 1 module, minimum 4 — sa tension à chaud (Vmp 35,3 V à 70 °C) passe sous le bas de plage MPPT 140,0 V ».
Attendu : verdict inchangé, « À compléter : 4 points (électrique) », et aucune chaîne à 1 module. L'utilisateur croit avoir cassé un câblage qui est bon.
Deux passages, captures `L93F-935-un-module-p1.png`, `L93F-935-un-module-p2.png`.

### L93F-13 — important — un devis tout juste généré est déclaré « ne suit plus la conception », et « Resynchroniser le devis » répond « Rien à changer »

Dossiers 1256 (devis 1023) et 1257 (devis 1024), à moi, front `index-dxBHPzCq.js`. Pose inchangée depuis la génération, simulation à jour, facture d'hiver renseignée (800 MAD).
Gestes : « Générer le devis », étape Documents, « Resynchroniser le devis ».
Vu : « 4 points à régler », dont « Devis à jour de la conception — Le devis ne suit plus la conception ». Après le clic : « Rien à changer : le devis porte déjà cette conception. Rien n'a été écrit. » Le point reste, le bouton aussi. Les deux phrases se contredisent sur le même écran et aucun geste ne règle le point.
Cause lue à l'API (`pret-a-envoyer/`) : « L'économie annuelle n'est pas la même : 5 814 MAD par an au devis, 5 550 pour la conception du calepinage. » L'écran ne montre pas ces deux nombres.
Attendu : la même économie au devis et au calepinage dès la génération ; sinon, un bouton qui corrige l'écart, et les deux nombres écrits.
Trois lectures, deux dossiers. Captures `L93F-13-1256-p1-apres.png`, `L93F-13-1257-p2-apres.png`, `L93F-13-1256-p2-apres.png`.

## Témoin : un brouillon dont la ligne suit la pose se met à jour normalement (dossier 1225, devis 1016)

| Passage | En-tête avant | Aperçu | Après confirmation (200) |
|---|---|---|---|
| 1 | pose : 11 panneaux · devis : 12 | 12 → 11, 57 600 → 55 700 MAD TTC | « Devis à jour », devis relu : 11 panneaux, 55 700,00 |
| 2 | pose : 12 panneaux · devis : 11 | 11 → 12, 55 700 → 57 600 MAD TTC | « Devis à jour », devis relu : 12 panneaux, 57 600,00 |

Captures `L93F-935-temoin-p1-confirme`, `L93F-935-temoin-p2-avant`.
À vérifier, vu en passant : le kit de fixation reste à 12 quand les panneaux passent à 11 ; après la confirmation, le cadre dit encore « La conception 3D porte le devis de 12 à 11 panneaux », alors que c'est fait.

## Constats 2 à 6 de la fiche A

| Constat | État sur cette tête |
|---|---|
| 2. Réponse hors écran | TOUJOURS LÀ (L93F-4). |
| 3. Deux nombres pour « la conception du lead » | Pas revu : un seul nombre sur les écrans joués, « la conception du lead en compte 11 de 715 W », celui du devis. |
| 4. Refus de « Générer le devis » coupé | NON REJOUÉ. |
| 5. « non relu » après la confirmation | Pas revu, deux passages. |
| 6. Le plan de l'aperçu garde l'ancienne pose | Pas revu : après le passage à 11, le plan montre 11 panneaux (5 + 6). |
| Carte « Prêt à envoyer » avec des points à régler | Corrigé : le titre est la question « Prêt à envoyer ? », suivie de « N points à régler (toutes les étapes) ». |

## Clauses

| Clause | Verdict | Mesure |
|---|---|---|
| 1. Le cadre de génération dit « À compléter : N points » | TENUE | 1225 : « À compléter : 7 points (toutes les étapes) », puis « 6 points » au second passage, chaque fois le nombre de « Prêt à envoyer ? ». |
| 2. Le résumé de l'affectation dit les mêmes mots | TENUE | 1225 : « Verdict du serveur : À compléter : 4 points (électrique) », comme le menu « Électrique, 4 à régler ». Deux passages (`L93F-935-affectation-p1.png`). Les deux nombres diffèrent, mais chacun nomme ce qu'il compte. |
| 3. Jamais « indéterminé » ni « conforme » | TENUE | Aucun des deux mots au cadre ni au résumé, quatre lectures. |
| 4. Mot « Bloquant : N » | NON JOUÉE au cadre | Au résumé, « Bloquant » s'affiche sans nombre (L93F-8). Le « fini quand » ne porte que sur « À compléter ». |

## Second passage : la « Preuve en direct » (front `index-dxBHPzCq.js`, tête `ec0893716c`, 28/12/2026, de 09:30 à 10:20 UTC)

REV-F1 n'existe pas dans la copie d'essai (« REV-F1 », « REV F1 », « REV-F », « REVF1 » : 0 résultat).
Équivalent à moi, même description : 1253, 8 modules, sans matériel choisi, et ses copies 1255, 1256, 1257. PVGIS en panne : simulation faite sur un fichier météo synthétique déposé au calepinage.

| Clause | Verdict | Mesure |
|---|---|---|
| 5. Après « Générer le devis », le cadre et le résumé de l'affectation disent la même phrase | NON TENUE à la lettre | Cadre : « À compléter : 3 points (toutes les étapes) » (1256, devis 1023 ; 1257, devis 1024). Résumé : « Verdict du serveur : À compléter : 2 points (électrique) » (1256, 1257). Mêmes mots, deux nombres, chacun avec ce qu'il compte : c'est ce que D-ACAL-378 a voulu. |
| 6. Jamais « indéterminé » ni « conforme » | TENUE | Aucun des deux mots au cadre ni au résumé, 1256 et 1257. |
| 4 (reprise). « Bloquant : N » | TENUE | 1253, mise à la terre non justifiée, « Générer le devis » refusé. Écran : « Bloquant : 1 point du dossier ». Résumé : « Verdict du serveur : Bloquant : 1 point du dossier (électrique) ». Deux passages. |

Captures `L93F-935-copie1256-cadre`, `-resume`, `L93F-935-copie1257-cadre`, `-resume`, `L93F-935-revf1-bloque-p1-resume`, `-p2-resume`.
À vérifier : au premier affichage, le résumé de 1256 et de 1257 a dit « Le compte des points à régler n'a pas pu être lu — Réessayer » ; un clic sur « Réessayer » a donné le compte. Serveur lent à ce moment-là.

Texte de preuve proposé : « Preuve en direct : un calepinage de 8 modules sans matériel choisi : après « Générer le devis », le cadre dit « À compléter : N points (toutes les étapes) » et le résumé de l'affectation « À compléter : M points (électrique) » ; mêmes mots, chaque nombre nomme ce qu'il compte (D-ACAL-378). » Joué tel quel : tenu.

COCHABLE : NON — BLOQUÉE HORS CODE : la preuve demande « la même phrase », D-ACAL-378 veut deux comptes nommés ; texte ci-dessus à faire trancher, aucun code à changer.
