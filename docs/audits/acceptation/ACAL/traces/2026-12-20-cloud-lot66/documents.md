# Lot 66 — preuves en direct (relecteur R, cloud, 2026-12-20)

Pile locale : origin/lot66/assemblage ecd0de8a17, Chromium, demo_admin. WebKit non installable ici. Rien n est coché par cette trace.

## G1 — ACAL1721 (plan DXF : numéro, pan, chaîne par panneau) — relecteur R, lot 66

Pile servie : origin/lot66/assemblage ecd0de8a17 (origin/lot66/fidelite n'existe pas). Front http://localhost:4173, Chromium 1440×900, compte demo_admin.
Bancs : passe 1 = cal 9 « chaine » (matériel désigné, simulé, affectation 1×6 + 2×6) et cal 10 « sansChaine » (aucun matériel, affectation à chaînes nulles) ; passe 2 = cal 11 et cal 12 (mêmes recettes). Bancs posés par l'API = modules SANS emprise (cas connu) ; le geste « Expert → Pente ~22° → Enregistrer le calepinage » leur donne une emprise.
Données : data/g1-p{1,2}-{chaine,sansChaine}-nav.json, data/g1-p{1,2}-*-{tard,juste}.json, DXF lus avec ezdxf 1.4.5 (scripts/lire-dxf.py).

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1721 | c1 — chaque module : bloc MODULE_POSE, attributs PAN / N / CHAINE | PASS (après enregistrement : 12 INSERT MODULE_POSE, PAN « Zone 1 », N, CHAINE 1×6 / 2×6, cal 9) | PASS (cal 11, identique) | data/g1-p1-chaine-apres-ecran.dxf, data/g1-p2-chaine-apres-ecran.dxf |
| ACAL1721 | c1b — nom de bloc | REMPLACÉE (D-ACAL-234 : bloc MODULE_POSE) | REMPLACÉE | — |
| ACAL1721 | c2 — sans chaîne : CHAINE vide et carte « avec son pan » | NON JOUÉE (pas reproductible par l'écran : le banc sans chaîne n'a pas d'emprise, et l'enregistrement lui donne une chaîne automatique ; voir L66R-G1-02) | NON JOUÉE (idem) | data/g1-p1-sansChaine-nav.json |
| ACAL1721 | c2b — la carte ne promet la chaîne que si le fichier la porte (cas connu : modules sans emprise) | FAIL (cal 9 et 10 avant enregistrement : carte « …avec son pan et sa chaîne. », fichier = 12 POINT + 12 TEXT « N1 Pan Sud », aucune chaîne) | FAIL (cal 11 et 12, idem) | captures/ACAL1721-chaine-avant-p1.png, ACAL1721-sansChaine-avant-p2.png ; data/g1-p*-*-avant-ecran.dxf |
| ACAL1721 | c3 — MODULES garde ses polylignes | PASS après enregistrement (12 LWPOLYLINE) ; avant : 12 POINT (cas connu, export_dxf.py:179-180) | PASS (idem) | data/g1-p*-*-apres-ecran.dxf |
| ACAL1721 | c4 — export pur (empreinte du layout inchangée) et re-téléchargement identique | PASS cal 9 (empreinte inchangée ×3, apres = relu) ; cal 10 : empreinte inchangée mais le fichier change ensuite sans geste (L66R-G1-02) | FAIL cal 12 : apres (CHAINE 1×6, 2×6) ≠ relu 20 s plus tard (CHAINE 1×12) sans aucun geste ; cal 11 PASS | data/g1-p2-sansChaine-nav.json (attrs apres / relu) |
| ACAL1721 | c5 — capture de la carte à 1440×900 | PASS (carte lisible, pastille « Prêt · DXF ») | PASS | captures/ACAL1721-*-{avant,apres,relu}-p{1,2}.png |

## Constats

**L66R-G1-01 (S2) — La carte « Plan au format DXF » promet « avec son pan et sa chaîne » sur un fichier qui ne porte aucune chaîne.**
Gestes : calepinage posé (12 modules, sans emprise), étape Documents guidée, lire la carte DXF, « Télécharger ». Vu ×4 (cal 9, 10, 11, 12) : carte « Pour AutoCAD ou un autre logiciel de dessin : chaque panneau numéroté, avec son pan et sa chaîne. Prêt · DXF » ; le DXF téléchargé = MODULES:POINT ×12 + NUMEROS:TEXT ×12 « N1 Pan Sud » … « N12 Pan Sud », aucun bloc, aucun attribut CHAINE. Attendu : « …avec son pan. » (descriptionSansChaine) tant que le fichier sort en POINT/TEXT. Cause lue : la carte décide sur l'affectation seule (frontend/src/features/calepinage/documents/cartesGuide.js `chainesDansLeDxf`, appelé PanneauDocuments.jsx:1083) alors que l'export écrit un TEXT sans chaîne dès que le module n'a pas d'emprise (backend/django_core/apps/calepinage/services/export_dxf.py:296 et 340, POINT ligne 179-180). Le pan du fichier change aussi de nom entre les deux états (« Pan Sud » puis « Zone 1 »).

**L66R-G1-02 (S2) — Juste après « Enregistrer le calepinage », écran et DXF montrent 2 chaînes et « 1 onduleur 5 kW » ; sans aucun geste, la conception devient 1 chaîne de 12 sur « 1 onduleur 10 kW à vérifier », et le DXF change avec elle.**
Gestes (banc sans matériel désigné) : Expert, « ~22° », « Enregistrer le calepinage » → « Enregistré à 20:19 ». Écran : en-tête « 12 panneaux · 8,52 kWc · 1 onduleur 5 kW », carte « Chaîne 1 » (6 bleus) + « Chaîne 2 » (6 orange) (captures/ACAL1721-sansChaine-enregistre-p2-haut.png ; p1 : ACAL1721-sansChaine-enregistre-p1.png). DXF téléchargé aussitôt : CHAINE 1 ×6, 2 ×6. Re-téléchargé ~20 s plus tard sans geste : CHAINE 1 ×12. Rouvert : « 1 onduleur 10 kW à vérifier », une seule étiquette « Chaîne 1 », tous les modules bleus (captures/ACAL1721-sansChaine-juste-p2-haut.png, ACAL1721-sansChaine-tard-p1.png) ; API résultat : Huawei 10 kW triphasé, chainage 1×12. Vu en passe 1 (cal 10) et en passe 2 (cal 12). Attendu : ce que l'écran montre à l'enregistrement est ce qui est publié ; un plan téléchargé juste après l'enregistrement ne doit pas contredire le plan relu une minute après. Un installateur qui garde le premier DXF câble 2 chaînes, l'étude en publie une. Cause non lue (choix d'onduleur côté serveur différent du choix provisoire de l'écran).

**L66R-G1-03 (S3) — Les 12 panneaux sont numérotés 15–18 et 22–29 dans le DXF.**
Après enregistrement (cal 9 à 12), N = 25, 22, 23, 24, 26, 27, 28, 29, 15, 16, 17, 18 : douze panneaux, numéros à trous (1–14, 19–21 absents) ; avant enregistrement le même toit sortait N1…N12. Attendu : 1…12 pour 12 panneaux, ou le même numéro que l'écran. L'installateur qui cherche « le panneau 1 » ne le trouve pas. Numéros pris de `panels[].n` (export_dxf.py `_modules_numerotes`, ~ligne 460). Je n'ai pas vu de numéro de panneau à l'écran pour comparer : la gêne est dans le fichier.

## Pas pu jouer
- c2 sur un vrai bloc MODULE_POSE à CHAINE vide : l'écran ne permet pas d'enregistrer une pose avec emprise sans que l'électrique ne pose une chaîne automatique.
- Le calepinage 1946 de la clause « fini quand » n'existe pas dans cette base (bâtie sans migrations) : bancs équivalents posés.
- Ouverture du DXF dans AutoCAD : lu avec ezdxf seulement.

## À ne pas casser
- Après enregistrement : 12 MODULE_POSE avec PAN / N / CHAINE fidèles à l'affectation publiée (cal 9/11 : 1×6, 2×6, mêmes que l'API), MODULES en 12 LWPOLYLINE.
- Export pur : l'empreinte du layout ne bouge jamais au téléchargement (6/6) ; téléchargement 200–830 ms ; nom proposé `calepinage-<id>-<titre>.dxf`.
- Console propre (seuls les 403 de tuiles cartographiques du banc).

## G2 — ACAL1755 c1 / c3, L62A-G2-03, L62A-G2-05 — relecteur R, lot 66

Pile : origin/lot66/assemblage ecd0de8a17, front :4173, Chromium 1440×900, demo_admin. Météo : série synthétique déposée (PVGIS injoignable).
Pertes de la société renseignées (PUT `calepinage/parametres/` = clés `simulation` de profil_depart.json + mode météo, scripts/pertes-on.json) pour « complet » (cal 13, cal 14). Bancs « incomplet » (météo seule, 7 pertes non renseignées) : cal 15, cal 17. Devis générés depuis « Générer le devis » (confirmation de taille seulement), restés BROUILLON : DEV-202612-0001 à 0004. Aucun « Accepter », aucun envoi. PDF devis rendu par generer-pdf → etat-pdf → telecharger-pdf ; rapport par GET rapport-etude.pdf ; lus avec pdftotext.
Données : data/g2-{complet,incomplet}-p{1,2}.json, -devis.txt, -rapport.txt ; data/g2-remise-complet-p1.json ; data/g2-compte.json.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1755 | c1 — un seul chiffre de production dans le dossier client (devis PDF + rapport d'étude), pertes société renseignées | PASS (cal 13 : devis « 11 531 kWh/an Production estimée » et « 11 531 kWh / an produits » ; rapport « Production annuelle P50 11 531,0 kWh » ; Résultats « 11 531 kWh » ; Expert « Devis : 11 531 kWh/an … écart 0,0 % ») | PASS (cal 14 : mêmes valeurs, DEV-202612-0002) | captures/ACAL1755-c1-devis-p1-complet-p2-1.png, ACAL1755-c1-rapport-P50-complet-p2-03.png, ACAL1755-c1-resultats-apres-complet-p2.png |
| ACAL1755 | c3 — le devis nomme l'autre chiffre et la raison, ou n'en imprime qu'un | PASS (un seul chiffre, 11 531, dans le devis ; aucune autre production) | PASS | data/g2-complet-p{1,2}-devis.txt |
| L62A-G2-03 | « Remettre » le rapport d'étude : « en cours » visible, succès dit, jamais « injoignable » | PASS (cal 13 : « Remise en cours : … jusqu'à 2 minutes. » à 129 ms, « Document remis : v1 est enregistrée. » à 30,9 s, aucun « injoignable ») ; rejoué sur cal 15 : 18,9 s, idem | PASS (cal 14 : 67 ms / 25,7 s ; après 5 s : bouton actif, « Dernière version v1 — 20/12/2026 20:30 · demo_admin — à jour ») ; rejoué cal 17 : 23,5 s, idem | captures/L62A-G2-03-en-cours-complet-p1.png, L62A-G2-03-fin-complet-p1.png, L62A-G2-03-fin5s-complet-p2.png |
| L62A-G2-05 | un seul nombre de pertes manquantes partout | PASS (cal 15 : carte « C'est un plafond : 7 pertes manquantes », liste « 7 à renseigner » (5 lignes + « et 2 autres »), Expert « borne haute — 7 pertes non renseignées » et « partiel — 7 pertes non renseignées », rapport « borne haute — 7 pertes non renseignées » ; « Prêt à envoyer ? » ne compte plus de pertes) | PASS (cal 17 : mêmes 7 partout) | captures/ACAL1755-c1-resultats-incomplet-p1.png, ACAL1755-c1-resultats-expert-incomplet-p{1,2}.png, ACAL1755-c1-rapport-P50-incomplet-p1-03.png |

Endroits relevés pour L62A-G2-05 : carte Résultats guidée, en-tête de la liste « Pour un résultat complet », Résultats Expert (deux phrases), rapport d'étude (synthèse, P50, productible, note). Tous disent 7.

## Constats

**L66R-G2-01 (S2) — Sans les pertes de la société, le dossier client a encore deux chiffres de production, et le devis ne nomme pas l'autre.**
Gestes (cal 15 puis cal 17, météo seule, 7 pertes non renseignées) : Résultats, Documents, « Générer le devis » (confirmation de taille), PDF du devis brouillon, rapport d'étude. Valeurs vues : devis DEV-202612-0003 p.1 « 13 394 kWh/an Production estimée » (captures/ACAL1755-c1-devis-p1-incomplet-p1-1.png) ; rapport p.3 « Production annuelle P50 14 187,8 kWh — borne haute — 7 pertes non renseignées » (captures/ACAL1755-c1-rapport-P50-incomplet-p1-03.png) ; écran Résultats « Production de la conception : 13 394 kWh par an » au-dessus de « 14 188 kWh · au plus » (captures/ACAL1755-c1-resultats-incomplet-p1.png). Le rapport nomme le devis (« Production inscrite au devis DEV-202612-0003 … 13 393,84 », « Écart simulation / devis +5,9 % ») ; le texte du devis ne cite ni l'étude ni 14 188 (grep « étude|simulation » : seule la phrase de méthode « données PVGIS »). Même résultat en passe 2 (DEV-202612-0004). Attendu (D-ACAL-86 `un_seul_chiffre`, decisions.yml:5599) : un seul chiffre partout. C'est le cas par défaut d'une société qui n'a pas encore saisi ses pertes : le client reçoit 13 394 et 14 188. Hors de la condition du brief (pertes renseignées), où c1/c3 passent.

## À vérifier
- Le devis dit « la production solaire de votre site (données PVGIS) » (texte fixe, `quote_engine/etude_restitution.py:190`) alors que le rapport du même calepinage dit « Base d'irradiance : fichier météo déposé ». Sur ce banc PVGIS est injoignable : je ne sais pas d'où le moteur du devis a tiré sa série. À rejouer avec PVGIS joignable.
- Résultat complet (cal 14) : la cascade « Du soleil au réseau » écrit « + 1 étape non comptée », « + 7 étapes non comptées » alors qu'aucune perte ne manque. Probablement les étapes facultatives : non tranché.

## Pas pu jouer
- Le calepinage 1945 de la clause « fini quand » n'existe pas dans cette base (bâtie sans migrations) : bancs équivalents.
- Après un vrai envoi au client (devis « remis ») : interdit ici.
- Après la remise des réglages, cal 15 affiche « Calcul à refaire — Un réglage de la société a changé… Relancer (réglages modifiés) » : c'est le bon comportement ; je n'ai pas relancé (sans météo, le calcul ne peut pas aboutir sur ce banc).

## À ne pas casser
- Pertes renseignées : un seul chiffre (11 531) dans le devis, le rapport, Résultats guidé et Expert ; Expert dit « Devis : 11 531 kWh/an (production imprimée au client) — écart 0,0 % ».
- « Remettre » : message « en cours » immédiat, succès entre 19 et 31 s, version et horodatage affichés, aucun faux « injoignable » (4 remises sur 4).
- Le compte de pertes manquantes est le même (7) à l'écran et dans le rapport.
- Changer un réglage de la société marque le résultat « Calcul à refaire » au lieu de garder un chiffre périmé.

## Réglages société
GET avant : data → reglages-avant.json, 20 127 o, sha256 6cbcf87f9aa47b8a8e8e8c78f6851bb874352dd432d3b8a37b9a0bc29665791c.
Remise (PUT scripts/remise.json, clés `simulation` à null) après les passes « complet » : GET → reglages-apres.json, même sha256. Second cycle (météo seule pour les passes « incomplet ») puis remise : reglages-apres-2.json, même sha256.
