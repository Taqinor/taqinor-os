# Contrat de sortie — module Reporting (go-deep L5, écrit au tour 0, AVANT tout relecteur)

Règle : une cible absente de ce fichier ne bloque jamais le merge plus tard ; une cible présente se mesure à chaque
tour et se lit dans le registre. Un seuil se RESSERRE (une ligne au journal) ; il ne se relâche jamais pour sortir.
Tous les seuils sont des valeurs de départ, non calibrées. Écrit par une session cloud : AUCUN de ces critères n'a
encore été mesuré sur un écran réel (pas d'instrument ici) ; le bureau les mesure.

En-tête
- Demande, mot pour mot : « Run the L5 campaign of the Reporting module (dashboards, analyses, exports) of TAQINOR
  OS, as far as a cloud session can take it. » — le meilleur sur trois axes jugés à part : fonctions, simplicité, beauté.
- Régime : EXISTANT, lu sur `origin/main@6376250d` ; niveau : L5.
- Écrans dans le périmètre (liste fermée, ordre de `SYNTHESE.md` § 7) : (1) Le regard du matin `/reporting` ;
  (2) Mes chiffres ; (3) Rapports + paquet comptable `/rapports` ; (4) Balance âgée ; (5) Envois programmés + Mes
  rapports. Écrans CENTRAUX : (1) et (2).
- Hors périmètre (signalé, jamais touché) : tout fichier de `apps/ventes` (constats V1-V10, `SYNTHESE.md` § 8) ;
  l'accueil `pages/Dashboard.jsx` ; la cloche `NotificationBell.jsx` et `AFaireAujourdhui.jsx` ; le copilote
  (`apps/agent`) ; le module marketing parqué ; les 14 autres routes de Reporting (inventaire I2), gardées telles
  quelles derrière « Ancien écran ».
- Références nommées : fonctions — Xero (accueil), Pipedrive (objectifs), Sellsy (journaux) ; simplicité — Plausible
  (un seul tableau), Odoo (filtre de période global) ; beauté — Linear (refonte 2024), Stripe (cartes et graphiques) ;
  et les maquettes `maquettes/01…05-*.html`. Pages lues par la session de recherche (texte seulement : AUCUNE image vue) ;
  le jugement par paires se fait contre les MAQUETTES tant que personne n'a ouvert les écrans de référence.
- Appareils et vues : téléphone 390×844 tactile et bureau 1440×900, chacun en clair et en sombre.

## 1. Critères
| id | Axe | Critère | Seuil de sortie | Mesure (qui, comment) |
|---|---|---|---|---|
| K1 | tous | constats S1-S2 ouverts | 0 | registre |
| K2 | tous | constats S3 ouverts par écran | ≤ 3 par écran | registre |
| K3 | tous | corrections contre-vérifiées par un agent NEUF | ≥ 85 % `ok`, 0 `regression` | registre, étape `contre-verification` |
| K4 | tous | rendement du tour par relecteur | ≤ 1/3 de celui du tour 1 | registre, même définition à chaque tour |
| K5 | fonction | les 3 tâches de l'inventaire I3 rejouées de bout en bout (regard du matin du fondateur ; chiffres de la commerciale ; paquet du comptable) | 100 % vertes, 3 essais chacun | specs e2e sur le build assemblé + rejeu sur l'instrument (bureau) |
| K6 | simplicité | gestes par tâche | regard du matin : 0 clic après l'ouverture, 1 écran, 1 date (aujourd'hui : ~11 clics, 5 écrans, 3 dates) ; Mes chiffres : ≤ 2 gestes, aussi au téléphone ; paquet du mois : ≤ 3 gestes | relecteur, gestes comptés |
| K7 | beauté | mesures DOM | ≤ 3 tailles de texte par écran ; 1 seule forme de carte de chiffre (6 aujourd'hui) ; 0 « DH » (tout « MAD ») ; cibles tactiles ≥ 24×24 px ; 0 défilement horizontal à 390 px ; texte ≥ 4,5:1 et traits de graphique ≥ 3:1 en clair et en sombre | le script de mesure des maquettes (`maquettes/`), rejoué tel quel sur l'instrument |
| K8 | beauté | jugement PAR PAIRES écran réel contre sa maquette | ≥ 4 paires sur 5 préférées ou à égalité | 2 relecteurs aveugles, accord rapporté |
| K9 | accessibilité | violations automatiques | 0 avec la version d'axe de la CI | spec a11y ; clavier et zoom 200 % à la main |
| K10 | données | parité avec Ventes | chaque chiffre de devis, facture ou paiement servi par Reporting est ÉGAL à celui du sélecteur de Ventes nommé dans `inventaire/I4-parite-ventes.md`, sur le même jeu de données (28 divergents aujourd'hui, lus dans le code) ; seuil : 0 divergent non décidé | un test de parité par chiffre dans les fichiers de test de reporting ; mesure sur données réelles par le bureau (lecture seule) |
| K11 | données | goldens des chiffres servis | inchangés sauf correction voulue et nommée au journal (déjà nommées : `comparison` sans `from`, tri numérique de la rentabilité, `total` des impayés) | goldens enregistrés sur le commit intact `origin/main@6376250d` |
| K12 | données | un mot = une définition | 1 définition de « CA », 1 de « taux de conversion », 1 de « délai lead → signature » dans tout Reporting (3, 4 et 3 aujourd'hui, I1a) | grep des libellés + test par définition |
| K13 | serveur | critique adverse du diff | 0 bloquant (sécurité, isolation société / compte, portée par rôle, perte de données) | une critique neuve par lot mergé + la finale |
| K14 | fonction | quatre états par bloc (chargement, vide expliqué, erreur avec « Réessayer », rempli) ; jamais 0 affiché pour un échec ; un export raté le dit | 100 % des blocs des 5 écrans | tests de composant + rejeu réseau coupé |
| K15 | fonction | exports | montants en nombres, dates en dates, ICE en texte, période dans le nom et l'en-tête, troncature annoncée — 100 % des exports de Reporting | tests serveur (lot 2) + ouverture du fichier par le bureau |
| K17 | fonction | chiffre = sa liste (F2) | pour chaque chiffre du regard du matin et de Mes chiffres : valeur servie = total de la liste ouverte, au centime | test serveur par chiffre + rejeu |
| K18 | simplicité | téléphone (F23, S14) | à 390×844, le total du mois lisible sans défiler ni toucher, avec son mot ; ordre des blocs identique à toutes les largeurs | script de mesure des maquettes, rejoué sur l'instrument |
| K19 | données | envois (F25) | un même rapport envoyé à deux comptes : le compte limité à soi ne reçoit aucun montant d'un collègue | test serveur |
| K16 | L5 | reste estimé (Chapman) | rapporté seulement | 2 relecteurs sur les écrans centraux |

Critères sans outil ici : K5 à K9, K14 (rejeu) et la mesure réelle de K10 exigent l'instrument du bureau.

## 2. Plafonds
- Tours : k = min(3, floor((90 − u − 10) / c)), u lu par le bureau au départ des tours, c = 21 au départ.
- Vérification finale (un relecteur ciblé + critique du diff serveur) : réserve à part de 10 points.
- Quota à 90 % : committer, pousser, écrire l'état, s'arrêter.
- Disjoncteur par constat : 3 tentatives au plus.
- Arrêt : le premier de « K1-K15 et K17-K19 atteints », « plafond de tours », « plafond de quota ».

## 3. Décisions de produit
Le lot est dans `decisions-a-poser.md` (D1 à D22 ; D14 et D20 sans objet) ; réponses reçues par le bureau le 01/01/2027.

## 4. Journal du contrat (ajout seulement)
- 01/01/2027 — contrat écrit après la recherche (et non avant) : la session cloud n'a eu ni écran ni relecteur ;
  aucun tour de relecture n'a donc commencé avant lui.
- 01/01/2027 — K10 ajouté à la demande du brief (parité avec Ventes) ; K12 ajouté sur l'inventaire I1a.
- 01/01/2027 — K17, K18, K19 ajoutés d'après la recherche « pages lues » (F2, F23, S14, F25). Aucun seuil relâché.
- 01/01/2027 — mesuré en local, pas sur données réelles : K10 exécuté (`parite-executee.md`, divergences = constats V) ; K11 : pas
  de chiffre servi redéfini dans les lots 3 à 6 ; K13 : 0 bloquant restant après correction, contre-vérification par un
  agent neuf encore due ; K15 et K19 prouvés par tests. K1 à K9, K12, K14 (rejeu), K17, K18 : pas atteints ou pas mesurés.
- 01/01/2027 — lot 7, mesuré en local : K17 tenu par les tests serveur (chiffre = total de sa liste) ; K19 étendu (compte borné qui
  modifie le rapport d'un autre : refusé) ; K11 : chiffres changés par D1 à D6 et D22 seulement, goldens mis à jour dans les mêmes
  commits ; K13 : 10 constats d'un agent neuf, 9 corrigés, 1 à trancher (escompte). K1 à K9 et K14 (rejeu) : toujours dus au bureau.
