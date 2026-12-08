# Contrat de sortie — questionnaire client (go-deep L5, écrit au tour 0, avant tout relecteur)

En-tête
- Demande, mot pour mot : « i want you to work on my questionaire, the one sent to client to get their answeres […]
  look carefully on the info that is really needed, and of the best way of asking it and of presenting the questions,
  so i want you to enhance my questionnaire in content simplicity of use and more importantly on beauty. and i want
  you to use an L5 for this. »
- Régime : EXISTANT en mode refonte (étrangleur), lu sur `origin/main@5a28fb404` ; niveau L5.
- Écrans dans le périmètre (liste fermée) : la page publique `/questionnaire/<jeton>` — accueil, chaque question du
  parcours particulier, récapitulatif, merci ; parcours pro et agricole (même coque) ; aperçu interne ; lien expiré.
  Écrans CENTRAUX : « équipements » et « facture » du parcours particulier.
- Hors périmètre (signalé, jamais touché) : le dialogue « Envoyer un questionnaire » de l'ERP (sauf libellés de
  sections si le serveur en gagne), le tunnel de devis du site, la page proposition, le moteur de calcul.
- Références nommées : la maquette `maquette.html` (direction choisie par Reda) ; GOV.UK « question pages » pour
  la simplicité ; l'écran actuel (captures `T0`) pour les paires avant / après.
- Appareils et vues : téléphone 390 × 844 tactile (Chromium et WebKit) ; bureau 1440 × 900 ; FR, AR (droite à
  gauche), EN.

## 1. Critères
| id | Axe | Critère | Seuil de sortie | Mesure |
|---|---|---|---|---|
| K1 | tous | constats S1-S2 ouverts | 0 | registre |
| K2 | tous | constats S3 ouverts par écran | ≤ 1 | registre |
| K3 | tous | corrections contre-vérifiées par un relecteur neuf | ≥ 85 % « ok », 0 régression | registre |
| K5 | fonction | parcours critiques (particulier complet, pro complet, agricole complet, reprise après fermeture, aperçu interne, lien expiré) | 3 essais sur 3 verts chacun, Chromium et WebKit | `capture.mjs` étendu en spec contre le faux serveur ; puis une fois contre le vrai serveur local |
| K6 | simplicité | particulier : gestes pour finir avec la facture en main | ≤ 20 touchers, ≤ 2 saisies au clavier obligatoires ; aucune question sans « je ne sais pas » quand elle est technique | relecteur, gestes comptés |
| K7 | beauté (mesures DOM, téléphone) | par écran : 1 question ; ≤ 4 tailles de texte ; toute cible ≥ 44 px ; pas de défilement sur les écrans à cartes (hauteur ≤ 844) ; aucun en-tête ni pied du site, aucune bannière sur la question | 100 % des écrans du parcours particulier ; pro et agricole : ≤ 6 contrôles par écran | `mesures.json` (même script qu'au tour 0 ; départ : 6 tailles, cibles de 20 px, jusqu'à 35 contrôles et 2 877 px de haut) |
| K8 | beauté (paires) | chaque écran contre sa maquette et contre l'écran d'avant | maquette : FIDÈLE ou PROCHE sur tous, FIDÈLE sur les deux centraux ; avant / après : préféré 100 % | 2 relecteurs aveugles, accord rapporté |
| K9 | accessibilité | axe : 0 violation ; clavier seul de bout en bout ; zoom 200 % | 0 | spec a11y + liste manuelle |
| K10 | données | corps envoyés au serveur | même forme qu'au tour 0 pour les colonnes gardées (`posts.jsonl` du faux serveur, golden) ; colonnes neuves nommées : `equip_chauffe_eau_creneau`, `equip_ve_statut`, `batterie_souhaitee` ; une facture « 2 mois » arrive divisée par deux | golden enregistré sur le commit intact |
| K11 | serveur | critique adverse du diff serveur | 0 bloquant | une critique neuve avant le merge |
| K13 | contenu | chaque question posée au particulier est lue par le calculateur ou a une raison commerciale écrite ; chaque donnée du tableau « ce que le calculateur lit » rang 1-7 est demandée | 100 % | table de `conception.md` § 2 relue contre le code par un vérificateur |
| K14 | langues | aucun texte français visible en AR ou EN ; AR en droite à gauche sans débordement | 0 écart | capture par langue de chaque écran |

## 2. Plafonds
- Tours : k = min(3, floor((90 − 33 − 10) / 21)) = 2 dans cette fenêtre hebdomadaire (quota lu à 33 % le 08/12).
- Puis la vérification finale, toujours jouée avant le dernier merge. Quota à 90 % : pousser, écrire l'état, arrêter.
- Disjoncteur par constat : 3 tentatives.

## 3. Décisions de produit — lot posé à Reda le 08/12/2026
| # | Question | Recommandation | Réponse | Coût si faux |
|---|---|---|---|---|
| 1 | Direction visuelle | A « Salle blanche » | **B « Cinéma »** (Reda, 08/12) | reprise des styles de la coque (1 lane) |
| 2 | Photo de facture | en second, sous le montant | le montant d'abord (Reda, 08/12) | un écran à réordonner |
| 3 | Surface et âge du toit pour le particulier | retirés | retirés (Reda, 08/12) | deux questions à remettre |
| 4 | Question batterie | ajoutée | ajoutée (Reda, 08/12) | une question à retirer |

## 4. Journal du contrat (ajout seulement)
- 08/12/2026 — création.
- 08/12/2026 — réponses de Reda au lot de décisions recopiées (aussi dans `docs/claude-memory/questionnaire-client-l5.md`) ; la référence de K8 est la direction B de la maquette.
