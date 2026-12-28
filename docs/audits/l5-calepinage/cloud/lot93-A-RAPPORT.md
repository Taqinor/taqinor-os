**PARQUÉ, ROUGE : ne pas fusionner.** Lire le point d'arrêt du rapport de `lot93/cloud-a-serveur`. Le texte ci-dessous a été écrit avant la découverte des 31 rouges.

À JUGER : tête de la branche. **Nouveau : la décision « Aligner l'automatique » est construite.** L1 à L5 étaient déjà poussés (`9ac2cd5716`), après ton message. J1-c attend son lot : rien construit.

## « Aligner l'automatique » (D-ACAL-414, suite du 28/12)

Défaut ANTÉRIEUR au lot 93. La composition automatique et le refus « chaîne trop courte » lisent maintenant la température de la pose réelle, comme le contrôle.

| 16 panneaux à plat, onduleur à 140 V, 4 entrées, air à 35 °C | Avant | Après |
|---|---|---|
| Chaînes proposées | 4 + 4 + 4 + 4, mises en alerte par le contrôle | **6 + 5 + 5, conforme** |
| Chaîne de 4 câblée à la main | acceptée, puis en alerte | refusée : minimum 5 panneaux à 102 °C |
| Les mêmes panneaux sur châssis | 4 + 4 + 4 + 4 | inchangé |

- **Dossiers déjà enregistrés :** ils gardent leurs chaînes. Ils passent à la règle quand on change la pose, le module, l'onduleur, l'optimiseur, le nombre d'onduleurs ou la longueur forcée, ou par « Raccorder automatiquement ». Ce bouton ne marque pas un dossier dont les chaînes ne bougeraient pas : sa simulation reste à jour.
- **Jamais un panneau débranché :** si la règle neuve laissait des panneaux hors chaîne (8 panneaux ici : 5 + 3 impossible), l'automatique garde 4 + 4 et l'alerte reste. Une longueur forcée par la personne est aussi gardée.
- **Migration 0048**, une colonne ajoutée, vide pour tout l'existant. À passer sur l'ERP d'essai.
- **Commande `lister_calepinages_chaud_de_pose` :** deux colonnes de plus, `panneaux_par_chaine_recompose` (à lire à côté de `panneaux_par_chaine`) et `alerte_apres_recomposition` (oui / non). Elle n'écrit toujours rien, et ne liste que les dossiers qui passent en alerte.

**Chiffres et devis envoyés ou signés :** à la mise en ligne, aucun chiffre ne change. Quand quelqu'un recompose un dossier, sa simulation est refaite et sa production peut bouger avec les chaînes. Un devis envoyé garde ses chiffres rangés ; un devis signé garde ses chaînes.

**Deux limites :**
- L'onduleur changé seulement sur le devis ne fait pas passer un ancien dossier à la règle, tant que personne ne touche au calepinage.
- Le choix de l'onduleur par le devis juge toujours les chaînes à la température du site. Je n'y ai pas touché.

**Tests :** trois nouveaux, rouges sans la règle. Suite entière : 31 rouges de plus, non résolus.

---

**L1, qui retenait ACAL2148, est corrigé à la cause.** L1, L2 et L93F-20 restent à revoir sur tes dossiers : je n'ai ni 1033, ni 1023, ni 1021 ici.

**Aucun chiffre servi à un client ne change** (PDF du devis, page client, envoyés ou signés). L2 change ce que l'ÉDITEUR affiche, pour qu'il dise le chiffre du PDF.

**Geste du fondateur, à faire avant la mise en production :** voir la liste de J1-a (commande plus bas).

## L1 (L93K-1, ACAL2148) : la tuile qui ne finissait pas

**Cause, ANTÉRIEURE (sur `main` depuis `e945cd8764`, 25/12) : la simulation du calepinage était relue, pas recalculée, 27 fois de trop.** Quand l'option vendue n'a pas la taille de la pose (5 panneaux pour une pose de 8), l'aperçu juge chaque taille sur la production du devis ouvert, et chaque jugement republiait tout le résultat du calepinage. L'aperçu calculait aussi deux dimensionnements de comparaison qu'aucun écran ne lit.

| Un aperçu, 189 produits, ma machine au repos | Avant | Après |
|---|---|---|
| Option à 5 panneaux | 5,2 s · 550 requêtes · 28 lectures du calepinage | **1,9 s · 154 · 2** |
| Option à 8 panneaux | 4,0 s · 259 · 6 | 2,4 s · 209 · 5 |
| Aperçu libre, demandé d'abord | 5,5 s · 308 · 5 | 4,3 s · 258 · 4 |

- **Correctif :** dans un aperçu, qui n'écrit rien, la simulation et la production servie sont lues une fois. Les dimensionnements de comparaison restent dans la version rangée. Le délai de 60 s n'a pas bougé.
- **Chiffres identiques :** la tuile et le tableau disent 7 632 avant et après sur mon dossier d'essai.
- **Non prouvé ici :** le temps sur ta copie chargée. Le même rapport donnerait 30 à 55 s au lieu de 85 à 147 : c'est une estimation, à mesurer sur 1033, 5 ouvertures.

## L2 (L93K-4) : 5 550 à l'éditeur, 5 814 au PDF

**Défaut de l'éditeur seul, ANTÉRIEUR ; le PDF est juste.** Les deux méthodes sont celles de J3, mais ce n'est pas le cas que J3 reporte : ce devis n'a qu'une option, et D-ACAL-324 l'aligne déjà. L'éditeur prenait l'option « sans » d'une conception à DEUX options, qui garde les journées types, parce que son nombre de panneaux et son matériel étaient les mêmes.

- **Correctif :** pour un devis « sans batterie » seul, l'éditeur demande le calcul de ce devis et lit la simulation, comme le PDF.
- **Le même défaut à l'envers, corrigé aussi :** sur un devis à deux options, la tuile « sans batterie » aurait reçu 5 814 alors que son PDF dit 5 538 (ta remarque sur 1033). Elle dit maintenant le chiffre de son document, jusqu'au lot de J3.
- **À rejouer :** 1023, attendu 5 814 et 7,4 ans ; 1033, attendu 5 538 pour « sans ». L'attente avant ce chiffre dit « calcul en cours… ».

## L3 : quatre points

| Point | Origine | Résultat |
|---|---|---|
| L93F-20, devis 1021 | ANTÉRIEUR | Même cause que L1 d'après ta fiche, même correctif. **Non rejoué** |
| L93F-13, devis envoyé à jour | ANTÉRIEUR | « Devis à jour · DEV-… » en haut et en bas, comme sur un brouillon, quand la liste lue en entier ne demande rien. « Resynchroniser » reste en lien et interroge toujours le serveur |
| L93K-2, « Rien à changer » qui reste | ANTÉRIEUR | La phrase s'efface dès que la pose est retouchée, ou enregistrée depuis une autre étape |
| L93K-3, « Devis lié » sur 5 lignes | ANTÉRIEUR | La ligne ne s'affiche plus quand « Devis à jour · DEV-… » dit déjà le numéro |

## L4 (ACAL1834) : Expert, étape Documents

- **« Documents » amène aux documents.** Le bloc de l'étape passe devant les outils du toit et de la pose, comme à l'étape Résultats, et le clic au rail amène aux cartes. ANTÉRIEUR.
- **L'aperçu vient dans la vue** quand on choisit une carte du bas. INTRODUIT par `b2b81cfb6d` (les cartes en Expert).
- **CO₂ :** la phrase et son lien ne sont plus que sur la carte du rapport.
- **« Rendu 3D » :** bouton « Télécharger », ou la raison quand il n'y en a pas. ANTÉRIEUR.
- **Rapport en anglais, page 3 :** 17 phrases fixes traduites (contrôles électriques, écart avec PVGIS, autoconsommation) ; un test les compare à leur source. ANTÉRIEUR. **Reste en français ailleurs dans ce rapport :** le détail mesuré des contrôles électriques et les motifs composés avec des nombres.
- `VERSION_RENDU` passe à 17. Le rapport français ne change pas de texte, mais tout rapport déjà remis se dira « à refaire » une fois. Le PDF du devis et la page client ne sont pas touchés.

## L5 : les quatre tests rouges du lot 94

Tous corrigés sur ma tête par `9f4bc574db`. Cause : `fc2a5cbf69` (ACAL2181) écrit exprès le bouton et le motif du haut en deux morceaux ; seuls les tests étaient en retard.
1. `ToitureDesign.golden`, mode devis : balisage du bouton du haut mis à jour.
2. `ToitureDesign.golden`, mode calepinage : idem.
3. `ToitureDesign.acalReviserLectureSeule`, accepté, franchissable faux : la phrase entière est lue dans le bandeau.
4. Le même, franchissable vrai : idem.

## Effet sur les devis envoyés ou signés, L1 à L5

PDF et page client : rien. À l'écran de l'équipe, un devis envoyé à une option montre dans l'éditeur le chiffre de son PDF, et l'atelier dit « Devis à jour » quand c'est vrai. Aucun chiffre rangé n'est réécrit.

**Tests, L1 à L5 :** chaque correctif a son test, rouge sans lui et vert avec (L93F-20 excepté, couvert par celui de L1). 

- **Serveur :** environ 1 400 tests joués autour de l'aperçu, de la conception et du rapport : tous verts, après deux faux objets de test complétés. Le premier (`test_pvuni_verite_unique_calepinage.py`) venait de L2, sur `377938ca5e` ; il vérifie maintenant aussi le cas à deux options. Le second (`test_classification_parite.py`, un ratio DC/AC) venait de mon commit `f6f08dee5f` (L93F-15). Aucun code de produit touché pour les deux.
- **Écran :** `src/pages/ventes`, `src/features/ventes` et `src/api` : 2 117 verts et les 4 rouges de L5, verts depuis. Tout `calepinage` : 4 604 sur 4 604. Lint et 180 tests d'API verts.
- **Non joué :** Playwright, et la suite serveur entière. La relance de 85 modules autour de J1-a a été coupée sans résultat : n'en tirer aucune conclusion.
- Trois fichiers de test étaient au mur des 2 000 lignes : quelques tests ont changé de fichier, sans changer de contenu (la garde des commandes `lister_*` est dans `test_acal_multi_pans.py`).

## J1-a (D-ACAL-414) : la tension par forte chaleur, à la pose réelle

ANTÉRIEUR au lot 93. La règle lit maintenant la même table que la simulation (D-ACAL-84), avec l'air le plus chaud de l'année type, en plein soleil et sans vent.

| 4 panneaux en série, onduleur à 140 V, air à 35 °C | Avant | Après |
|---|---|---|
| À plat sur la couverture | 142,3 V à 66 °C, conforme | **125,7 V à 102 °C, en alerte** |
| Sur châssis | 142,3 V à 66 °C, conforme | 140,8 V à 69 °C, conforme |

- **Ce qui suit la règle :** la ligne « Tension des chaînes par forte chaleur », le tableau des chaînes et l'alerte du contrôle électrique. Un toit à deux poses juge chaque chaîne à la sienne.
- **Le contrôle de démarrage suit aussi.** Il lit la même tension ; le laisser à 66 °C aurait donné deux tensions pour une chaîne. La liste dit quel seuil est franchi.
- **Ce qui ne bouge pas :** une température saisie à la main, un site sans météo. Une pose sans ligne dans la table prend la fiche du panneau, comme en simulation. La règle reste une alerte, jamais un blocage.
- **Depuis, la composition automatique et le refus « chaîne trop courte » suivent aussi** : voir « Aligner l'automatique », en tête.

**Devis déjà envoyé :** son PDF et sa page client ne changent pas, ils ne lisent pas cette règle. Un rapport d'étude déjà remis reste rangé tel quel ; il se dira « périmé », et le redemander donnera « à vérifier » au lieu de « conforme ». C'est vrai aussi d'un dossier qui reste conforme, car la température écrite change.
**Devis signé :** rien ne change, écran et rapport compris (`garde_ce_qui_est_signe`).

**La liste pour le fondateur, en lecture seule, toutes sociétés :**
```bash
python manage.py lister_calepinages_chaud_de_pose > calepinages_chaud_de_pose.csv
```
- Une ligne par calepinage : pose, panneaux par chaîne, température et tension avant et après, plancher de l'onduleur, seuil franchi, devis et statut. Ni nom de client ni prix.
- Toute écriture est refusée. Le total par société sort sur la sortie d'erreur, avec les « non jugés » : leur météo n'est pas en cache, la liste est alors incomplète. `--reseau` autorise à la demander à PVGIS, en panne le 28/12. `--company-id <id>` : une seule société.
- La commande a besoin du code neuf : à lancer sur l'ERP d'essai avec une copie récente de la base, ou en production sans exposer la version.

**Tests :** rouges avant (2 cas à plat jugés conformes), verts après : 33 sur 33 dans les deux fichiers touchés, dont la liste et le devis signé. Suite complète de `calepinage` : 9 802 joués, 77 constats rouges. Les 66 tests en cause, rejoués seuls sur le code d'avant et sur le mien : un seul venait de moi (un fichier de plus important `ventes`), corrigé ; tous les autres sont rouges aussi sans mon code (pas de stockage de fichiers sur cette machine, et quelques valeurs de référence). `core` et deux fichiers de `ventes` : 3 813 joués, 4 rouges dans `core`, les mêmes sans mon code (base d'essai ancienne, générateur d'application).

## J1-c : le câblage fait à la main n'est pas lu (cause établie, rien corrigé)

**Cause, ANTÉRIEURE :** `chaines.py::_chainage` écrit « panneaux par chaîne » d'après les chaînes automatiques. La simulation (tension d'entrée de l'onduleur, perte dans les câbles continus, rendement de l'onduleur) lit ce nombre. Les contrôles de tension et de courant jugent aussi l'automatique ; seul le ratio DC/AC suit déjà le câblage réel. Le contrôle électrique, lui, lit le câblage à la main : d'où deux réponses.

**Ce qu'il faudrait changer :** ce nombre, lu sur le câblage réel, et les contrôles jugés sur lui. Avec des chaînes inégales, il n'y a plus un nombre unique : l'étape « tension » devrait compter chaîne par chaîne, sinon elle s'omet.

**Effet mesuré**, 8 panneaux câblés 2 × 4 à la main (l'automatique ferait 1 × 8) :

| Onduleur, pose | Production affichée | Après | Contrôle |
|---|---|---|---|
| 200 V, à plat | 11 097 kWh | **0** | conforme → en alerte |
| 200 V, sur châssis | 11 820 kWh | **0** | conforme → en alerte |
| 140 V, à plat | 11 097 kWh | **6 674** (−39,9 %) | conforme → en alerte |
| 140 V, sur châssis | 11 820 kWh | 11 820 | conforme |
| 90 V, les deux | inchangée | inchangée | conforme |

Le « 0 » vient de la règle prudente gardée en J1-b. Seuls les calepinages câblés à la main bougeraient, mais leur production, donc les économies d'un brouillon, baisserait. **Question pour Reda :** corriger pour les brouillons et les nouveaux seulement ?

## ACAL1726 : les trois points à lever

| Point | Résultat |
|---|---|
| 1. Mutant de la pastille | **Levé.** 8 échecs sans la pastille, 113 verts une fois remise |
| 2. Libellés figés de Documents | **28 sur 29, état de la maquette atteint. Pas levé ici :** il manque « Enregistré à », faute de clé de carte sur cette machine. À rejouer chez toi |
| 3. « La première page n'a pas pu être lue » | **Cause trouvée et corrigée** (`ce40a67799`) : lecture coupée à 20 s. ANTÉRIEUR au lot 93 |

**1. Sorties brutes** (`PanneauDocuments.test.jsx`, pastille de la carte retirée de `ColonneDocuments.jsx`) :
```
× ACAL942 : un enregistrement relit `documents/` — la liste reste affichée pendant la relecture, puis la carte se met à jour
× Rejeu 16 : le devis généré (annoncerDevisGenere) relit `documents/` — « Il manque … » devient « Prêt · PDF » sans remontage
× ACAL1726 : chaque carte porte sa pastille « Prêt · PDF » ou « Il manque : … » (le libellé servi)
× N2 : la carte « Schéma électrique » d’un pompage est « sans objet », jamais « Il manque » ni un bouton de téléchargement actif
× une simulation PÉRIMÉE se dit « à relancer », jamais « sans objet » ; un autre motif sans manque : « Pas encore prête »
× ACAL2154 — carte DXF sans chaîne : pastille d’avertissement (pas « Prêt » vert) et bouton « Affecter les chaînes » vers l’affectation
× ACAL1834 — mode Expert : les MÊMES cartes que l’écran guidé, au même état, et la première page suit la langue choisie en Expert
× schéma que l’export refuserait : pas « Prêt », la raison servie, aucun téléchargement
TestingLibraryElementError: Unable to find an element by: [data-testid="cal-docs-pastille-plan_pose"]
Tests  8 failed | 105 passed (113)
--- code remis ---
Test Files  1 passed (1)
     Tests  113 passed (113)
```

**2. Sortie brute du banc**, simulation terminée, 1440 × 900 :
```
✘ ACAL1806: Documents : planche maquette v2 | réel écrite, libellés fixes (1.5m)
  Écran « Documents » : libellé(s) fixe(s) de la maquette v2 absent(s) de l'écran réel
  + Array [ "Enregistré à" ]
etat_atteint: True ; libelles_attendus: 29 ; trouvés: 28
```
- Sans carte, l'atelier ne lit jamais la scène ; `BarreEnregistrement.jsx` garde alors un bouton éteint et n'écrit jamais « Enregistré ». Ce n'est pas l'étape Documents : l'aperçu du DXF et les cartes en Expert n'ont fait perdre aucun libellé.
- **Attention à ce banc :** quand la simulation du banc n'aboutit pas, il sort vert sans avoir jugé les libellés. Mes trois premiers passages étaient de ce genre. Un vert ne vaut que si la légende dit « État atteint ».
- Pour l'atteindre, j'ai dû choisir le mode météo et la fenêtre d'années de la société d'essai, que la base neuve n'a pas.

**3. La première page du rapport**
- L'aperçu du rapport est fabriqué pendant la requête. C'était la seule pièce soumise à la coupure générale de 20 s ; les PDF ont 2 minutes. Coupée, la lecture est dite « n'a pas pu être lue », comme un refus.
- **Ce n'est pas le rendu simultané :** 1, 4 puis 8 rendus à la fois du même rapport répondent tous correctement, de plus en plus lentement (0,6 s, 2 s, 4 s ici ; 4,6 s au tout premier).
- Correction : la première page et « Aperçu » ont maintenant les 2 minutes des autres pièces. Pendant l'attente, l'écran dit que la page se prépare. Test rouge avant, vert après.
- **Pas prouvé :** que tes deux échecs venaient bien de là, faute de la trace réseau. C'est la cause compatible avec un serveur lent et six relectures réussies ensuite. À rejouer sur 752 et 853, serveur chargé.

## K1 à K5 (relecture sur `67c1e7b0d`)

| Point | Cause | Origine | Commit | Preuve |
|---|---|---|---|---|
| K1, L93J-1 : « Aucune batterie disponible » | l'option SANS batterie réclamait une batterie | ANTÉRIEUR (`fe129081cf`, lot 61) | `1e207035c0` | rouge avant avec ta phrase exacte ; les 76 tests du fichier verts après ; `test_conception_lead` : 219 tests verts |
| K2, L93J-2 : tailles non chargées | la même simulation publiée trois fois par requête | ANTÉRIEUR | `e1b3d6b829` | 3 calculs avant, 1 après ; 38 tests du fichier verts, et 168 de `test_offres_tailles` |
| K3, L93F-13 : bouton « Resynchroniser » pour rien | le bouton gardait le verdict lu à l'ouverture, la liste était relue | ANTÉRIEUR | `3987c22dfc` | test rouge avant, vert après ; en-tête et bas de page |
| K4, L93F-20 : « Calcul en cours… » | attente bornée, voir plus bas | sans objet | aucun | lu dans le code, et un test existant sur le délai dépassé |
| K5, D-ACAL-403 dans l'éditeur | la clause dit « sur le devis » : la fiche suffit | sans objet | aucun | clause relue |

### K1 : la batterie n'était pas introuvable
- L'éditeur demande deux calculs quand les tailles diffèrent, un par option. Celui de l'option sans batterie impose l'onduleur réseau de sa ligne. Le serveur l'élargissait aux deux options, puis cherchait une batterie pour cet onduleur réseau, qui n'en accepte aucune : d'où la phrase. Ni le catalogue, ni le prix, ni la batterie du devis n'étaient en cause.
- L'option suit maintenant l'onduleur imposé : réseau, donc sans batterie ; hybride, donc avec.
- **À rejouer :** devis 1033, onglet Simulation : 7 736 MAD/an et 6,1 ans, comme au PDF.

### K2 : où passe le temps
- Mesuré ici sur un petit dossier : 1,08 s sur 1,35 s partait dans la publication du calepinage, faite trois fois. Après : une fois, 152 requêtes au lieu de 348, 1,05 s au total.
- **Je n'ai pas reproduit les 37 à 41 s.** Le gain chez toi dépend du dossier : à mesurer. Aucun délai n'a été monté.
- **À rejouer :** devis 1033, 1034 et 1021, serveur au repos, en notant la durée de la réponse des tailles.

### K3 : « Devis à jour » au lieu de l'invitation
- Un brouillon s'affiche « Devis à jour », avec un lien discret pour resynchroniser, dès que le serveur le dit ou que la liste « Prêt à envoyer ? », lue en entier et à jour, ne demande rien.
- Le bouton reste si un point est à régler, si la liste est à relire, si la pose vient d'être retouchée, ou si le devis est envoyé.
- **À rejouer :** dossier 1256, en haut et en bas ; puis retoucher la pose : le bouton revient.

### K4 : ce qui borne « Calcul en cours… »
- Chaque calcul est coupé à 60 s, après une demi-seconde d'attente. Il peut y en avoir deux à la suite : le calcul libre, puis celui des lignes si les tailles diffèrent. **Au pire environ 2 minutes** ; 22 s ne prouve donc pas un blocage.
- Si rien n'arrive : « Le serveur met plus de temps que prévu à répondre. Réessayez dans un instant. », avec le bouton « Réessayer ». Si un calcul avait déjà réussi, ses chiffres restent, marqués pas à jour avec leur heure.
- **À rejouer :** devis 1021, attendre 2 minutes, lire l'un des deux états.

### K5 : la clause, mot pour mot
« sinon, garde son propre calcul et **le dit sur le devis** (D-ACAL-403) ». La fiche du devis suffit. L'éditeur porte déjà la même phrase, sous les lignes, dans le bloc « Calepinage de ce devis » ; je n'ai rien ajouté dans l'onglet Simulation.

## J2 : la liste sous les cartes, en Expert (`477b46ac8e`, INTRODUIT par `b2b81cfb6d`)

| Pièce | Retiré, car déjà sur la carte | Gardé dans la liste |
|---|---|---|
| Plan de pose | Télécharger, Aperçu, attente, motif, erreur | Remettre, langue, versions, liens de ce qui manque, destinataire |
| Note de calcul | idem | idem |
| Rapport d'étude | idem | idem |
| DXF du plan de pose | la ligne entière | « Usage interne » se lit dans la colonne d'aperçu |
| Plan de câblage | rien : la carte donne le schéma unifilaire, une autre pièce | tout |
| Dossier technique, KML, planche, lestage, tableurs, images, export et import, carte de chaleur | rien | tout |

- Le plan de pose ou la note indisponible n'a plus de ligne : la carte le dit.
- Le cas e2e Expert est joué, dans un vrai ERP d'essai local (base neuve, Chromium), carte DXF comprise :
```
✓ 1 [setup] › e2e/auth.setup.js:9:1 › authenticate (3.5s)
✓ 2 [chromium] › e2e/calepinage-parcours.spec.js:586:1 › CALX386: atelier → simulation → électrique → documents → devis → retour CRM (14.5s)
2 passed (20.1s)
```
- **À jouer :** Expert, Documents : une seule fois « Télécharger » pour ces quatre pièces ; puis la langue, « Remettre » et une version.

## J3 (D-ACAL-416) : « sans batterie » heure par heure, le plan (décidé le 28/12, hors lot 95, rien construit)

1. **Décision :** nouveaux devis et brouillons ; envoyés et signés gardent leurs chiffres.
2. **Garder au calepinage :** la simulation avec batterie range aussi le bilan d'avant batterie (énergie et douze mois), dans un bloc à part de l'autoconsommation.
3. **Le servir :** `batterie_devis.py::_bilan_sans_batterie` rend ce bloc au lieu de rien quand une batterie est simulée.
4. **Dossiers déjà simulés :** sans ce bloc, il faut relancer la simulation ; d'ici là, la colonne garde les journées types et l'écran le dit.
5. **Où le devis le lit :** `bilan_sans_batterie.py` n'écarte plus « étude avec batterie ». Il aligne l'étude « sans » de l'option (`etude_horaire_sans`), jamais celle « avec ».
6. **Mêmes chiffres partout :** l'éditeur, le PDF, la page client et la carte du lead lisent cette étude ; `etudes_lignes.py` et `moteur.py` passent par la même fonction.
7. **Figer à l'envoi :** `envoi.py` range déjà le bilan sous `bilan_sans_batterie_envoi` ; il le ferait aussi pour deux options. Un envoyé se relit sur ce bilan, jamais sur le calepinage.
8. **Envoyés d'avant et signés :** sans bilan rangé, ils gardent les journées types ; la porte des signés reste la même.
9. **Effet attendu :** 5 538 → 5 814 MAD/an « sans » (+5 %) ; gain de la batterie 2 198 → 1 922 (−13 %) ; « avec » inchangé. Chiffres de tes relevés, pas d'une mesure ici.
10. **Tests et liste :** brouillon aligné, envoyé et signé identiques au centime ; puis une liste en lecture seule des brouillons qui changent, avant la production.

## Reste ouvert
- 4 tests d'écran rouges venus de la fusion du lot 94 : corrigés, voir L5.
- Le reste des tests d'écran de `calepinage`, `api` et `ventes` : 6 269 verts.
- **`lot95/etude-ci-panneau-de-trop` n'est pas poussée.** Tu as écrit « oui », mais c'est à Reda que je l'avais demandé : mes règles m'interdisent de pousser une autre branche sans son accord. Elle n'existe que sur cette machine (`f59145ee29`).

Aucun chiffre servi à un client ne change dans ce lot de points (H1, H2, G1 à G4), devis envoyés et signés compris.

## H1 (ACAL1307) : l'aperçu réel du DXF (`05ca3638b2`, `06913c93fa`)

| Clause | Preuve |
|---|---|
| Vignette | Pictogramme de la carte, inchangé : la tâche dit « jamais des images » pour les vignettes. **C'est la grande feuille de la colonne d'aperçu qui devient l'image réelle.** Si « vignette comprise » voulait dire l'image aussi sur la petite carte, dis-le. |
| « Aperçu » | Présent dans la colonne ; ouvre l'image en grand dans un onglet. Le test qui affirmait l'absence est retourné (rouge avant). |
| « Télécharger » | Inchangé. |
| Même tracé que le fichier | L'image est rendue en relisant les octets du fichier téléchargé, avec `ezdxf`, déjà présent. Tests : retirer un calque du fichier le retire de l'image, ajouter un cercle l'ajoute. |
| Même porte que le fichier | Approbation exigée : l'image est refusée (409) comme le fichier. |
| `PanneauDocuments.jsx` ne grossit pas | 1 322 lignes avant, 1 322 après H1, **1 312 après H2**. Code neuf dans `apercuDxf.js` et `services/apercu_dxf.py`. |

- **Fond sombre, voulu :** c'est celui d'un logiciel de dessin. Le jaune et le vert du fichier sont illisibles sur du blanc.
- **Les numéros ne se voient pas sur l'image, parce qu'ils ne se voient pas non plus dans le fichier :** ce sont des attributs invisibles des panneaux. La colonne le dit.
- **Durée du rendu, mesurée ici :** 0,1 s pour 18 panneaux, 0,4 s pour 200, 3 s pour 2 000. Seulement quand on choisit la carte.
- **Contrat :** chaque entrée de `sorties/` porte une clé `apercu`, l'adresse de l'image pour le DXF, `null` ailleurs.
- **Qui a fait grossir le fichier (891 → 1 322) :** aucune tâche seule. Les plus gros ajouts : T4-X5-009 (+46), fidélité aux maquettes (+39 et +20), lot 69 (+30 et +20), ACAL697 (+28), ACAL1723 (+27), D107-9 (+23), le regroupement du niveau Expert au lot 21 (+21).
- **À jouer :** étape Documents, « Plan au format DXF » : l'image du plan apparaît, « Aperçu » l'ouvre, « Télécharger » donne le fichier. Ouvrir le fichier à côté et comparer.

## H2 (ACAL1834) : les mêmes cartes en Expert (`b2b81cfb6d`)

| Clause | Preuve |
|---|---|
| Mêmes cartes | Même composant (`ColonneDocuments`). Le test compare le balisage des cinq cartes en Guidé et en Expert : identique. Rouge avant. |
| Rien ne disparaît | Tableau ci-dessous ; les tests de l'ancien panneau restent ; six tests sont réalignés sur les cartes (ligne DXF, deux « mode Expert », plan de lestage, délai dépassé, gestes permis sur un dossier archivé). |
| Tient à l'écran | L'Expert est un volet de 384 px : l'aperçu passe au-dessus des cartes. Vu à 1440, 820 et 390 px, rien ne déborde. Guidé à 1440 : cartes de 146 et 142 px, comme avant. |
| Cas e2e | Ajouté à `calepinage-parcours.spec.js` : cinq cartes en Expert, image et « Aperçu » du DXF. Joué depuis, vert : sortie dans J2, en tête. |

| L'ancien panneau offrait | Où c'est maintenant |
|---|---|
| Empreinte, version du moteur, motif du CO₂ | même place, sous les cartes |
| Télécharger, Aperçu, langue, Remettre, versions, ce qui manque, DXF du plan de câblage | même place, pièce par pièce |
| Dossier technique, KML, planche PNG, plan de lestage, tableurs | même place |
| Export et import de la conception, carte de chaleur, images jointes | même place |
| Description et avis de la ligne DXF | sur la carte DXF, une seule fois ; phrase entière dans la colonne d'aperçu |
| Devis que le client a reçu | en tête des cartes |

- **Changer la langue du rapport en Expert** change aussi sa première page.
- **Télécharger à deux endroits :** réglé depuis par J2, voir en tête.
- **À jouer :** même dossier en Guidé puis en Expert, cartes côte à côte ; puis la langue, « Remettre » et une version dans la liste du dessous.

## G1 à G4 (relecture sur `2936514677`)

| Point | Déjà réglé après `2936514677` ? | Origine | Commit |
|---|---|---|---|
| G1, L93F-22 : 8 167 au devis, 7 935 ailleurs | non | ANTÉRIEUR (D-ACAL-324 n'a traité que le cas sans batterie) | `2837a7554f` |
| G2, L93F-21 : tuile de l'éditeur | non (`b515097dec` était déjà dans la tête relue, et incomplet) | ANTÉRIEUR | `98c85469fc` |
| G3 : « le devis garde son propre calcul » | **oui, `19c23eb43e`** | ANTÉRIEUR | aucun |
| G4, L93F-11 : 27,88 / 27,89 kWc | non | ANTÉRIEUR | `e31127e5b3` |

### G1 : le juste est 8 167, celui du devis et du PDF
- **Pourquoi deux chiffres :** le devis lit la simulation de batterie du calepinage (D-ACAL-403). La conception du lead, elle, calcule sur un devis en mémoire, jamais enregistré, et la lecture de la batterie écartait tout devis non enregistré. Or la carte du lead, Résultats et la tuile de l'éditeur lisent cette conception.
- **Correction :** la conception lit la même simulation, par la même fonction. Une simulation avec batterie rangée après coup fait relire la conception une fois, comme sans batterie.
- **« Rien à changer » :** la réponse était vraie, le devis était juste. C'est l'écart annoncé par Résultats qui était faux ; il n'a plus de cause.
- **Aucun chiffre client ne change** (PDF, page client, devis envoyés ou signés) : seuls bougent les écrans de l'équipe.
- **À savoir au déploiement :** la version du moteur passe à `moteur-unique-6`. Les conceptions déjà rangées seront donc recalculées à leur prochaine lecture, comme aux changements précédents.
- **À rejouer :** 1029 / 1288, batterie simulée : 8 167 et 6,8 ans aux quatre endroits.

### G2 : la tuile « avec batterie »
Deux causes. Pendant le premier appel, l'écran montrait la conception rangée du lead (8 panneaux) sans la comparer aux lignes. Et les deux options sont demandées ensemble : le délai dépassé de l'une effaçait le refus de l'autre.
- Tant que la taille vendue n'est pas chiffrée : « calcul en cours… » sur l'économie aussi.
- Dès qu'une option est refusée : « Aucune batterie disponible (ou sans prix) dans le catalogue… », sans attendre l'autre.
- Je n'ai pas cherché pourquoi l'autre appel dépasse le délai dans l'ERP d'essai.

### G3 : les mots exacts, pour le rejeu
« Option avec batterie : l’économie vient du calcul du devis, pas d’une simulation de batterie au calepinage. » Quand une simulation existe mais n'a pas pu être lue, le motif est entre parenthèses avant le point, par exemple « (la production du calepinage diffère de celle que l’étude du devis affiche : mettre à jour le devis depuis le calepinage) ».
- **Fiche du devis** (`/ventes/devis/<id>`), bloc du calepinage : `calepinage-origine-batterie`.
- **Éditeur**, bloc du calepinage : `cal-devis-origine-batterie`.
- Absente quand la simulation est lue, sans batterie, hors résidentiel, ou sans calepinage lié. Jamais côté client.

### G4 : 27,89 kWc partout
La somme de deux pentes (21,45 + 6,435) donnait 27,884999… Elle se compte maintenant au watt, comme au serveur. Le test joue les 38 partages possibles de 39 panneaux ; la phrase d'écart disparaît.

### Trouvé en route : une requête de trop, INTRODUITE par `36d6954a51` (L93F-18, à moi)
`test_conception_a_jour_aucun_noyau_appele` : 450 requêtes pour un plafond strict de 450 (449 sur `main`), donc rouge en intégration continue. Le rendu relisait des lignes déjà chargées. Corrigé par `2557a986ed`, plafond inchangé.

### ACAL2147 : la commande de lecture
`docker compose exec django_core python manage.py lister_devis_deux_options_bloc_perime` (option `--company ID`).

## E1 (ACAL1726, L93H-2) : la page 1 du rapport d'étude, entière (`007f2a0a00`) — ANTÉRIEUR

Deux causes : la feuille avait une taille fixe, quelle que soit la hauteur du cadre ; et l'aperçu recevait le rapport entier d'un seul tenant. La feuille se règle maintenant sur la hauteur du cadre, et seule la page de garde est montrée, dans les marges du PDF.

| Cadre | Feuille avant | Feuille après |
|---|---|---|
| 320 × 348 (ton 853) | 304 × 430, 82 px coupés | **246 × 348, 0 coupé** |
| 320 × 404 (ton 752) | 304 × 430, 26 px coupés | **286 × 404, 0 coupé** |
| 320 × 440 | 304 × 430 | 304 × 430 |

- **Même page que le fichier :** j'ai rendu un vrai rapport de 21 pages et posé sa page 1 à côté de l'aperçu. Même contenu, mêmes places à 3 px près. Seule la mention « page 1 / 21 » manque dans l'aperçu.
- **Autres cartes :** un plan en paysage garde exactement sa taille (304 × 215). Une page en portrait, comme la note de calcul (430 dans 422), n'est plus rognée non plus. À 1280, 820 et 390 px, rien ne change.

## E2 (ACAL935, L93F-7) : devis envoyé à quantité saisie

La version suivante d'un devis envoyé était exemptée du refus, exprès, depuis le lot 93 (J1). L'exemption est retirée, à l'aperçu comme à la confirmation. Réponse : 409 `quantite_a_corriger`, la même phrase que sur un brouillon, qui nomme « Quantité ».

- **Le devis envoyé ne bouge pas**, aucune version n'est créée, le calepinage reste lié au devis envoyé : le test compare lignes, total, étude, nombre de devis et lien, avant et après.
- **À l'écran**, plus de bouton « Créer la version 2 » : « Ce devis a déjà été envoyé : il ne change pas, et aucune version ne sera créée. », puis le refus. Le bouton « Corriger la quantité dans le devis » vient de la branche de cloud B et lit le même code.
- **Aussi concerné :** un devis envoyé à deux options, toutes deux sous la pose, est refusé de même (D-ACAL-402).
- **Pas touché :** la publication par l'assistant garde son comportement, sur un envoyé comme sur un brouillon (un avertissement, pas un refus).

## Devis SIGNÉS : avant et après, constat par constat

« Signé » = statut accepté, signature électronique ou non. Une seule porte, `horaire/etude_du_rendu.py::garde_ce_qui_est_signe` : L93F-18 et L93F-19 la lisent toutes les deux.

| Constat | Ce qu'un devis signé affichait | Ce qu'il affiche maintenant |
|---|---|---|
| **L93F-18** | son économie et son retour, au PDF et sur la page du client | **la même chose** : aucune économie retirée |
| **L93F-19** | un seul nombre de production pour « 8 · 5 panneaux » (5 581 dans mon test) | **le même nombre** (`ec34b29933`) ; un devis envoyé non signé passe, lui, à 10 289 · 5 581 |
| **L93F-13** | PDF et page : non concernés | inchangés ; seuls la carte du lead et l'écart du calepinage changent, dans l'ERP |
| **L93F-14** | PDF et page : non concernés | inchangés ; seule la carte du lead change |
| **L93F-16** | PDF et page : non concernés | inchangés ; la fiche du devis gagne une ligne interne, qui répète la production que **son** PDF imprime |

**Preuve.** `test_l93f19_un_devis_signe_reimprime_la_production_unique_qu_il_portait` est rouge sans la porte et vert avec. J'ai aussi rendu le même devis signé, avec les mêmes données rangées, par le code de `main` (`7364782d45`) et par cette branche : données servies, données du PDF et texte du PDF sont identiques. J'ai comparé le texte, pas l'image.

## La commande de lecture, ligne exacte

Sur le serveur, dans `/opt/taqinor-os`, une fois le lot déployé (la commande arrive avec lui) :

```bash
docker compose exec django_core python manage.py lister_devis_deux_options_bloc_perime
```

`--company ID` la limite à une société. Elle lit les devis résidentiels envoyés et acceptés, dans une transaction en lecture seule, ne met rien en file et ne sort aucun nom de client.

## Z6, D2, D3 et D5

- **L93F-15** (`f6f08dee5f`, à prendre avec le commit « tests au mur ») : sans facture, l'éditeur montre la production de la pose simulée. L'économie et le retour restent vides. La carte « Conception » du lead la montre aussi.
- **L93F-20** (`cc2ad51405`, `df8b07f8ec`) : l'éditeur ne réclame plus une facture que la fiche du lead porte déjà. L'image de référence `i-residentiel-etude-horaire.html` est mise à jour à la main : elle avait figé ce défaut (écran interne, pas un PDF).
- **D2 et D3 : rien à prendre chez moi.** Cloud B les a livrés dans `939024d87d` (ses points T4 et T5). J'avais écrit un correctif de D2 avant de le voir ; retiré, jamais poussé. Sur les liens « Remplir … » de D3, B garde « Choisir le panneau » : il n'y a pas de champ à remplir. Sa branche et la mienne se heurtent à la fusion sur trois fichiers : `affichageErp.kwcSimulation.test.ts`, `cadrageToit.test.ts` et son rapport.
- **D5, L93G-22** (`e3fcc39316`) : le dialogue PDF ne propose pas cette case, c'est donc le serveur qui répond. `generer-pdf` refuse (409) une annexe technique demandée sur un document qui ne la porte jamais, et dit quoi faire : « demandez aussi la page « Étude » ». Même refus au format une page et hors résidentiel. Avant, le PDF sortait sans annexe et sans un mot. Un PDF déjà rendu ou renvoyé au client n'est pas touché.

## Le test de l'annexe, rejoué seul (ACAL2060) : vert

Joué sur `19c23eb43e`, avec les seules modifications de L93F-16 non encore enregistrées (fiche du devis, sans lien avec l'annexe). Sortie brute, sans les avertissements de réglages au démarrage :

```
$ python manage.py test apps.ventes.tests.test_regles_calcul_rendu_origine -k test_lot93_l_annexe_ne_deborde_jamais_et_n_oublie_aucune_ligne --keepdb --noinput
  Generating charts...   (six fois)
.
----------------------------------------------------------------------
Ran 1 test in 20.364s

OK
```

## CHIFFRES CLIENT QUI CHANGENT

| Constat | Qui | Avant | Après |
|---|---|---|---|
| **L93F-18** (Z1) | Brouillon à deux tailles, lu entre l'enregistrement et la fin du recalcul (environ 30 s) | économie de repli : 4 575 MAD/an relevés par le relecteur, 8 599 à mon rejeu | celle de la taille vendue : 7 632 à mon rejeu, identique avant et après |
| **L93F-18** | Devis **déjà envoyé** dont l'étude décrit une autre puissance que ses lignes | données servies à l'équipe : économie de repli (4 962 relevés) | **aucune économie ni aucun retour** pour cette option |
| **L93F-18**, même devis | **PDF réimprimé** | je n'ai pas isolé le cas où il imprimait le repli ; celui du relecteur n'imprimait rien | aucune économie, **pour aucune des deux options** (le PDF retire ce bloc d'un seul tenant) |
| **L93F-18**, même devis | **Page du client** | au rejeu, elle ne montrait déjà ni économie annuelle ni retour | rien ; les douze mois de l'option ne partent plus non plus |
| **L93F-19** (Z2) | PDF et page d'un devis à deux tailles dont la production vient du calepinage, **y compris déjà envoyé, à la réimpression** | un seul nombre pour « 8 · 5 panneaux » : 5 581 kWh | **10 289 · 5 581 kWh**. **Un devis signé garde 5 581** |

**Rien n'est réécrit dans un devis envoyé ou signé.** Un devis signé garde aussi son économie au rendu ; et sa production : voir le tableau des signés plus haut.

## Commits, et origine de chaque défaut

| Commit | Point | Origine |
|---|---|---|
| `dfb8a0b21e` | ACAL2147 : retrait du commercial | sans objet |
| `46bda95c1f` **et** `b623f7e280` | ACAL2147 : la partie résidentielle seule. Prends les deux : le premier a une ligne trop longue, corrigée dans le second | sans objet |
| `36d6954a51`, `277a44dbd1` | L93F-18, serveur. À prendre ensemble : le premier dépasse deux murs de taille | **ANTÉRIEUR** |
| `b515097dec` | L93F-18, écran : la tuile et le tableau disent « calcul en cours… » tant que l'aperçu décrit une autre taille | **ANTÉRIEUR** |
| `12127561d4` | L93F-19 | **ANTÉRIEUR** |
| `8a55ce4706`, `bab1ceaa18` | L93F-14 : la carte du lead ne donne ni prix ni retour à une option que le devis ne vend pas, et dit pourquoi. À prendre ensemble (test au mur) | **ANTÉRIEUR** |
| « L93F-13 : la carte du lead et le calepinage… » | L93F-13 : plus de faux « Le devis ne suit plus la conception » | **ANTÉRIEUR** |
| « L93F-17 : la fiche du chantier… » | L93F-17 (Z4) : un lien que le compte ne peut pas ouvrir n'est plus servi ; sans le PDF, un bouton « Voir le plan de pose » ouvre sur place le plan du chantier, sans prix. Droits inchangés, un chantier non affecté reste introuvable. Aucun chiffre client | **ANTÉRIEUR** |
| `19c23eb43e` | ACAL2148 (Z5) : la fiche du devis et l'éditeur disent « Option avec batterie : l'économie vient du calcul du devis, pas d'une simulation de batterie au calepinage », avec le motif quand une simulation existe mais n'a pas pu être lue. Jamais au PDF ni à la page du client | **ANTÉRIEUR** |
| « L93F-16 : la fiche du devis… » | L93F-16 : la fiche du devis lié à un calepinage montre la production du PDF, une par option. L'écran Résultats n'est pas touché | **ANTÉRIEUR** |
| `ec34b29933` | L93F-19 : un devis signé garde sa production unique | sans objet |
| `cc2ad51405`, `df8b07f8ec` | L93F-20 | **ANTÉRIEUR** |
| `f6f08dee5f` | L93F-15 | **ANTÉRIEUR** |
| `e3fcc39316` | D5, L93G-22 | **ANTÉRIEUR** |
| `007f2a0a00` | E1, L93H-2 | **ANTÉRIEUR** |
| « L93F-7 (D-ACAL-402)… » | E2 | **INTRODUIT** par `af7330a908` pour le refus manquant sur un envoyé ; la version 2 à l'identique existait déjà |
| `5065835e53`, `ad979c299d` | D1, ACAL1834 : le plan de pose dessine les panneaux d'un ancien calepinage ; la carte n'est plus « Prête » quand il n'a que des points | sans objet |
| `f71a401a75` | D4, ACAL1726 : l'aperçu attend le plan de pose ; vignettes aux couleurs de chaîne du plan imprimé | sans objet |

« ANTÉRIEUR » : le verdict de l'enquête indépendante, et les lignes en cause sont déjà sur `origin/main`.

**La cause de Z1, établie en rejouant :** l'enregistrement écrit les lignes, puis refait les études hors transaction. Entre les deux, l'étude décrit encore l'installation d'avant, et le moteur servait un forfait à sa place. Un devis envoyé à ce moment gardait l'étude périmée. Le rendu d'un brouillon refait maintenant le calcul en mémoire, et l'envoi le range.

**Preuve :** `test_acal_ecart_devis.py::test_l93f18_une_seule_economie_par_option_stable_et_identique_partout` lit la tuile, le tableau, les données servies, le PDF et la page du client. Les tests `l93f18`, `l93f19` et `l93f14` sont rouges sans leur correctif et verts avec.

## Tes points 2 et 3 : déjà faits dans `36d6954a51`

- **La commande** tourne dans une transaction que la base elle-même met en lecture seule, annulée à la fin. Son test vérifie la ligne sortie, le total et que l'étude du devis n'a pas bougé. Elle lit les devis **résidentiels** envoyés et acceptés, option par option.
- **L'envoi** (`geler_document_engage`) refait les études quand les lignes ont changé depuis. Le test part d'une étude périmée, envoie, et relit la même économie (7 632) partout. Si le recalcul échoue, l'étude reste périmée et aucune économie n'est servie pour cette option.
- **Un devis déjà envoyé** : voir le tableau des chiffres client plus haut.

## L93F-13 : d'où vient l'écart 5 814 / 5 550

**Deux méthodes, pas deux données.** Le devis « Sans batterie » lit la simulation heure par heure du calepinage (D-ACAL-324). La conception du lead compte deux options ; dès qu'une batterie est dans son étude, elle garde ses douze journées moyennes, même pour l'option sans batterie. J'ai reproduit le mécanisme avec d'autres montants (10 533 au devis, 9 688 à la conception) ; je n'ai pas pu relire les dossiers 1256 et 1257.

- **Corrigé :** quand la méthode est le seul écart, le calepinage ne dit plus que le devis ne suit pas, et la carte du lead montre l'économie, l'autoconsommation et la couverture du devis. Une facture qui change reste un écart, dit avec ses deux nombres.
- **Aucun chiffre client ne change**, ni sur un brouillon, ni sur un devis envoyé ou signé.
- **Reste une question pour Reda :** sur un devis à **deux** options, la colonne « sans batterie » garde les journées moyennes (5 538 relevés sur le devis 1022), alors que le même devis à une seule option dit 5 814. L'aligner changerait un chiffre client et réduirait le gain affiché de la batterie. Je n'y ai pas touché.

## La partie commerciale est mise de côté

La note est dans `etude-ci-parquee.md`. **La branche `lot95/etude-ci-panneau-de-trop` n'est PAS poussée** : ma session ne peut pousser que sur `lot93/cloud-a-serveur` sans l'accord de Reda. Rien n'est perdu, les trois commits sont dans l'historique de cette branche.

## Tests

- **E2 :** les sept modules qui touchent la mise à jour d'un devis et la version suivante, 313 sur 313. **E1 :** 113 sur 113 à l'étape Documents.
- **Signés, Z6 et D5 :** `test_acal_ecart_devis` 74 sur 74, `test_chiffrage_conception` 33 sur 33, `test_calx46_calepinage_du_devis` 30 sur 30, `test_selector_calepinage` 15 sur 15, `test_apdf_options_relayees` 8 sur 8. Chaque test neuf est rouge sans son correctif.
- `CarteConceptionDuLeadTest` (ACAL2147) passe de `test_acal_ecart_devis.py`, arrivé au mur des 2 000 lignes, à `test_acal_cible_lead.py`, sans changement.
- **L93F-15 :** `test_conception_lead` 219 sur 219 et `test_pv78_conception_lead` 76 sur 76.
- **Serveur, 2 824 tests liés au devis et au calepinage : 2 822 passent.** Les deux échecs viennent de `test_acal_liste_forme.py`. Le tri par titre échoue aussi sur `main` ici. L'autre attend un numéro à quatre chiffres, et ma base d'essai en est à 12148 ; il passe sur `main` avec une base plus neuve.
- Cette passe a tourné avant `277a44dbd1` ; les 340 tests les plus proches sont repassés après, tous verts.
- **Écran devis :** 1 941 verts sur 1 943 ; les deux rouges venaient de mon changement et de tests trop pressés, corrigés, et leur fichier repasse en entier (29 sur 29). **Calepinage :** 4 585 verts avant ces points.
- `check_forme_code --base origin/main` : vert sur `bab1ceaa18`, comme les autres gardes de la racine.

## À savoir

- **D1 :** le plan de pose d'un dossier déjà envoyé ou signé, réimprimé, montre des rectangles au lieu de points. Le dessin seul change. Non vérifié sur 772, 752 et 981, absents ici.
- **D4 :** la maquette dessine la deuxième chaîne en violet. J'ai gardé la palette du plan imprimé (bleu, orange) ; passer au violet serait une décision à part.

---

## Ancienne tête : étude commerciale (retirée depuis, voir plus haut)

**Réponse sur l'étude commerciale (un panneau de trop), devis envoyés et signés :**

1. **Réimprimer le PDF, ouvrir la fiche ou la page client relit l'étude rangée**, sans repasser par le calcul, pour un devis envoyé comme pour un devis accepté : le chiffre reçu par le client ne bouge pas. Preuve : `test_ciq119_rafraichir_ci.py::test_u5_un_devis_parti_relit_son_etude_rangee_sans_repasser_par_le_calcul`, où l'étude rangée porte exprès 75 613 et où le moteur est interdit d'appel.
2. **Seul un geste d'édition repasse par ce calcul** (corriger sur place un devis envoyé, le réviser en V2) : il refait l'étude, et prendra donc le bon nombre de panneaux. C'était déjà le cas avant ce changement pour tout calcul de l'étude.
3. **Pas de nouveau niveau de règles, à mon avis** : D-ACAL-181 (05/12/2026) supprime les coupures pour toute correction future, et aucune donnée rangée n'est réécrite. À faire relire par ta contre-vérification.

---

## Liste U (déjà prise)

**Liste U faite (U1 à U5). DES CHIFFRES CLIENT CHANGENT** (U5, brouillons et nouveaux devis). Aucune case cochée. Aucun écran ouvert, aucune base réelle lue.

**À reprendre au lot 95, dans cet ordre :** `2fe74cc56b`, `ecae412013`, `68cbaf3ff0`, `edff3a385d`, `f59145ee29`, puis le commit de ce rapport. Les trois premiers vont ensemble : `test_conception_lead.py` redevient identique à `main`.

| Commit | Quoi |
|---|---|
| `2fe74cc56b` | U1 : l'onglet Économie lit la production du document commercial. **Poussé avec une garde rouge, mon erreur** : je n'avais pas lu la sortie avant de pousser. |
| `ecae412013`, `68cbaf3ff0` | U1 : le test de la carte du lead sort du fichier au mur |
| `edff3a385d`, `f59145ee29` | U5 : plus de valeur ré-arrondie, plus de panneau de trop dans l'étude commerciale. Le premier a la garde du mur rouge (`etude_ci.py`, +1), le second la lève : à prendre ensemble. |

**Le test est dans un module existant, pas dans un fichier à part.** Tu demandais un fichier à part : `check_test_placement.py` le refuse sans ligne de plan « Nouveau fichier car : ». Il vit donc dans `calepinage/tests/test_acal_ecart_devis.py`, avec les aides reprises par `_emprunt` ; aucun test de `PoseReelleTests` n'est rejoué.

```
check_forme_code : OK — forme du code conforme (C20).            (68cbaf3ff0, --base origin/main)
check_test_placement : OK — placement des tests conforme (AMET84). (68cbaf3ff0)
Ran 70 tests in 21.391s — OK                                      (test_acal_ecart_devis)
GARDES VERTES                                                     (f59145ee29, les sept gardes, flake8, lint-imports)
```

**Les chiffres client qui changeaient (U5). Les lignes « commercial » sont retirées par `dfb8a0b21e`.**

| Devis en brouillon | Chiffre | Avant | Après |
|---|---|---|---|
| Commercial, 71 × 715 Wc (50,77 kWc) | Production | 75 613 kWh | **74 563 kWh** |
| | Couverture | 26,5 % | **26,2 %** |
| | Économie annuelle TTC | 108 874,45 MAD | **107 447,55 MAD** |
| Résidentiel, 19 × 715 Wc (13,59 kWc) | Production | 15 612 kWh | **15 606 kWh** |

- **Commercial et industriel :** l'étude comptait un panneau de trop quand la puissance, rangée à deux décimales, était arrondie vers le haut. L'écart vaut un panneau : 1,4 % sur 71. Le retour sur investissement suit ; je ne l'ai pas relevé, le cas d'essai n'en rend pas.
- **Résidentiel :** l'écart vaut au plus 0,005 kWc de production, et ne touche que les puissances qui ne tombent pas juste à deux décimales. Avec 710 Wc, rien ne change.
- **Devis envoyés ou signés :** aucune donnée n'est modifiée ; ils gardent la production rangée à l'envoi.
- **Autre cas possible :** un devis dont le toit limite la taille peut gagner un panneau (9 × 715 Wc n'en portait que 8).

## U1 : ACAL2147, clause par clause

Deux clauses : « la production vue par le client est celle du rapport d'étude à tous les endroits », et « la liste des devis dont le chiffre change a été montrée au fondateur ».

| Endroit | Test | Sortie |
|---|---|---|
| Résultats, liste, rapport d'étude, fiche du devis, PDF, page client (résidentiel) | `test_acal_ecart_devis.py::test_acal2147_le_meme_nombre_a_la_fiche_au_devis_au_pdf_a_la_page_et_a_resultats` : 710 Wc complet, 710 incomplet, 715 | OK |
| Carte « Conception » du lead | même fichier, `test_acal2147_la_carte_du_lead_annonce_la_production_du_rapport_d_etude` | OK |
| Commercial et industriel : Résultats, fiche, onglet Économie, PDF, page publique et sa synthèse | `test_ciq119_rafraichir_ci.py::test_acal2147_commercial_et_industriel_le_meme_nombre_partout` | OK |
| Agricole | `test_agr310_renderer_agricole.py::test_acal2147_le_document_agricole_n_imprime_aucune_production` : aucun kWh imprimé, **la ligne ne le vise pas** | OK |
| Un devis signé, accepté ou envoyé ne bouge pas | `test_acal_ombrage_etude_devis.py::test_acal2147_signe_accepte_envoye_ne_bougent_pas` | OK |
| La commande de liste | `test_lot69_liste_des_devis_deux_productions_lecture_seule`, `test_acal2147_change_au_rendu_et_resume` | OK |
| **La liste montrée au fondateur** | Aucun test possible | **À faire** |

**Défaut trouvé et corrigé :** sur un devis commercial ou industriel, l'onglet « Économie » du calepinage affichait la production de la ville (76 330 kWh au lieu de 74 563) et une économie de 80 147 MAD, au lieu des 107 447,55 MAD du document. C'est un écran interne, pas un chiffre client.

**À jouer à l'écran** (compte `anon_admin`), sur deux devis en **brouillon** au calepinage **déjà simulé** (PVGIS est en panne) : un résidentiel à deux options, un commercial.

1. Atelier, étape Résultats : noter la production annuelle. C'est le nombre de référence.
2. Le lire à l'identique dans : la liste des calepinages, le rapport d'étude PDF, la fiche du devis (les deux options), le PDF du devis, la carte « Conception » du lead.
3. Devis commercial : le lire aussi dans l'onglet Économie, et vérifier que l'économie y est celle du PDF.
4. Envoyer une **copie** du devis, ouvrir la page client : même nombre.
5. Montrer à Reda la sortie de `manage.py lister_devis_deux_productions --company-id <id>`, jouée sur les vraies données. Elle est en lecture seule. Je ne l'ai pas lancée.

## U2 : ACAL1254, clause par clause

71 tâches filles sur 72 sont cochées, et les 62 qui demandent une preuve en direct sont couvertes par un procès-verbal. Reste ACAL1253, bloquée par PVGIS : la clause « couvre chaque id **coché** » ne l'exige pas.

| Clause | Preuve | État |
|---|---|---|
| (1) La société B n'atteint aucun calepinage, lead ou devis de A (quatre rôles, toutes les routes) | `test_acal_oracle_inter_societes.py::test_aucun_role_de_b_n_atteint_un_dossier_de_a` | OK. Un rôle sans le droit reçoit 403, mais le même que pour un numéro inexistant. |
| (1) Lien de partage de A lisible par son seul jeton | même fichier, `test_le_lien_de_partage_de_a_se_lit_par_son_seul_jeton` | OK |
| (2) Plan de pose : 200 si affecté, 404 sinon, sans prix ni marge | `tests_cal245_bloc_calepinage.py::PlanPoseRouteTest`, 4 tests | OK |
| (3) F1-027, champ au sol trop serré | `test_api_pose.py::PolitiqueDuSolTest`, `mode_terrain.test.jsx` ; PV `2026-11-23-bfb859c90` (ACAL606, 609) | OK, geste A |
| (3) F1-030, devis zone + terrain | `test_acal_generer_devis_portes.py`, `test_api_detail.py` ; PV `2026-12-05-2a28c75b2` et `2026-12-20-0dd23ff31` (ACAL915, 916, 968) | OK, geste B |
| (3) ACAL945, enregistrer hors ligne | `brouillon.test.mjs`, `ToitureDesign.calepinage.test.jsx` ; PV `2026-11-23-bfb859c90` | OK |
| (3) ACAL948, recherche par numéro | `test_acal_liste_forme.py` ; PV `2026-12-05-2a28c75b2` | OK |
| (3) R6-05, longueur de l'atelier au téléphone | `calepinage-mesures-ecran.spec.js` (ACAL989) ; PV `2026-12-06-702c2e3f5` et `2026-11-22-41cd61bd9` | Geste C |
| (3) R2-09, puces d'aide sous la carte | `mapDraw.test.ts`, bloc « R2-09 / R3-03 » (non rejoué) | Geste D |
| (3) Sommet déplacé au doigt, pincement | `calepinage_tactile.spec.js`, « ACAL988 — gestes de carte au doigt (iPhone) » | Geste E |
| (3) Obstacle posé, panneau touché | même fichier, « CAL107 » (tablette). Il **sélectionne** un panneau, il ne prouve pas le déplacement. | Geste F |
| (3) « Dessiner le toit » sur un vrai iPhone | `IdentityRail.test.jsx`, bloc ACAL1271 | **Geste de Reda** |

Joué aujourd'hui : 144 tests serveur et 345 tests d'écran, tous verts. Les specs Playwright n'ont pas été jouées ici.

**ACAL1024, 1025 et 1056**, citées par la clause F1-030, sont introuvables dans `docs/` hors de cette ligne. Ce que F1-030 décrit est porté par ACAL915, 916 et 968.

**Les gestes** (copie d'essai, société 66)

- **A.** `anon_admin`, onglet Terrain, 30 × 22 m, 25°, 710 Wc, 2 modules par table. Allée vide : pas d'environ 5,9 m, avec « Entraxe calculé contre l'ombre d'hiver ». Allée 0,6 : alerte « Rangées trop serrées » et bouton « Utiliser l'entraxe calculé ».
- **B.** `anon_admin`, un calepinage avec une zone et un champ au sol, Documents. Avant « Générer le devis », la ligne « Le devis chiffre : Zone 1 (…) + Champ au sol 1 (…) = … modules ». Décocher la zone, générer : le devis porte les seuls modules du champ.
- **C.** `anon_commercial`, 390 × 844, ouvrir l'atelier d'un calepinage : il tient dans l'écran, sans défilement de côté.
- **D.** Même taille, commencer un tracé : « Angles droits » et les autres puces sont sous la carte, jamais dessus.
- **E.** `calepinage_tactile.spec.js -g ACAL988` sur la pile de revue. À la main : tirer un coin du doigt (lui seul bouge, la page ne défile pas), écarter deux doigts (la carte zoome).
- **F.** `calepinage_tactile.spec.js -g CAL107`. À la main : poser un obstacle au doigt (son panneau s'ouvre), puis « Personnaliser la disposition », déplacer un panneau, enregistrer, recharger : il est resté à sa place.
- **G.** `anon_tech`, un chantier qui lui est affecté : le plan de pose s'ouvre sans prix ni marge ; l'adresse d'un chantier non affecté répond 404.
- **Reda, sur son iPhone :** fiche d'un lead, « Dessiner le toit » : l'atelier s'ouvre au premier appui.

**Cochable** quand A à G sont au procès-verbal avec `couvre:`. L'iPhone réel fait partie du texte de la ligne : sans lui, la case reste ouverte, ou Reda accepte la réserve déjà écrite pour ACAL1271.

## U3 : la mention d'ACAL890

- **Texte exact :** « [BLOCKED: code livré le 2026-11-21 sur dev-acal-v2 ; preuve en direct due à ACAL1031 (acceptation de la vague 2)] ».
- **Pourquoi elle tient :** la mesure existe (`frontend/e2e/calepinage-perf.limite.json`, 27/12 : 280 ms à 2 000 panneaux, 456 à 5 000, 576 à 10 000, limite retenue 5 000), mais elle vient d'une machine cloud sans carte graphique. La ligne demande un relevé sur la pile locale. Le procès-verbal `2026-12-26-497c21adc` la dit « partielle », et aucun ne la compte PASS.
- **Ce qui la lève :** pile de revue au repos, `calepinage-perf.spec.js -g ACAL890`, les deux cas verts et non sautés (la spec se saute si la charge est inconnue), puis un procès-verbal PASS qui cite ACAL890. Ensuite retirer la mention et cocher.

## U4 : les deux rouges de rendu

**Cause trouvée : ma machine, pas le code.** Son fichier `/etc/matplotlib/matplotlibrc` impose la police Inter, coupe le lissage et change la résolution. Les graphiques du PDF sont donc dessinés avec une autre police. Avec le réglage d'origine de matplotlib, les deux modules sont verts (3 et 5 tests, sur `7364782d45`). Les versions de matplotlib, numpy, Pillow et WeasyPrint sont celles du dépôt. Aucune image régénérée. La section S4 plus bas disait « cause inconnue » : c'est corrigé ici.

| Test | Où en CI | Dernier état lu |
|---|---|---|
| `test_empreintes_html_identiques` | à chaque PR, `ci.yml`, `backend-tests-shard (4)` | ok, 28/12, run 52250246016 |
| `test_render_html_for_identique_au_golden` | **jamais sur une PR** (étiquette `pdf`) ; seulement la nuit, `release-verify.yml`, `backend-full` | ok les 24 et 25/12 ; absent des journaux des 26 et 27/12 |

**À signaler :** `backend-full` a été coupé après environ 6 heures les 25, 26 et 27/12, la limite de GitHub. Les tests étiquetés `pdf` ne sont donc plus tous jugés, ni sur les PR ni la nuit. Le découper en lots réglerait la question ; je n'y ai pas touché.

## U5 : les valeurs ré-arrondies avant le devis

**Balayage :** `test_calx190_autoconsommation.py::MemeValeurDesDeuxCotesTest`, 20 dossiers fabriqués (puissances de panneau et nombres variés), chaque valeur lue au calepinage puis au devis. Contre-épreuve : la correction résidentielle neutralisée, il tombe sur deux dossiers (27 × 585 Wc et 47 × 715 Wc).

| Valeur | Constat |
|---|---|
| Puissance (kWc) | Trois décimales au toit, deux au devis. **Corrigé** : résidentiel, et nombre de panneaux de l'étude commerciale, option « avec batterie » comprise |
| Taille maximale du toit | Arrondie à deux décimales, perdait parfois un panneau. **Corrigé** |
| Production d'une pose dessinée, non simulée | Année ré-arrondie au dixième. **Corrigé** : somme des douze mois |
| Couverture, autoconsommation, injection | Égales des deux côtés |
| Énergie achetée au réseau | Écart de 0,15 kWh par an au plus, somme de valeurs arrondies. Laissé, invisible |
| Économies | Le calepinage ne publie aucun dirham : rien à comparer. Elles suivent la production |
| Plan par défaut, sans toit dessiné | Douze mois arrondis au dixième, la même valeur des deux côtés. Laissé |

L'autoconsommation commerciale ne vient pas du calepinage : le devis la calcule lui-même, heure par heure, par conception.

**Tests voisins :** environ 90 modules joués après les corrections. Tous verts, avec ces réserves :

- `test_acal_liste_forme.py::test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents` : rouge ici **et sur `main`** (`7364782d45`), sans rapport.
- `test_ligne_client_seul_porte_reference_image_modifie_le_client_apercu` : rouge une fois dans le lot en parallèle, vert rejoué seul. Cause non cherchée.
- `test_pv78_conception_lead` : neuf classes sur onze jouées en entier, aucun rouge. **`FicheEtDevisMemeVerdictTests` et `RecommandationSuivieOuChoisieTests` ne sont pas jugées** : plus de 9 minutes sans finir. Le module entier ne finissait pas non plus en 6 minutes sur `main`. Elles tournent encore à l'heure de cette poussée ; la CI les jugera.

---

## Liste S (déjà prise)

**Liste S faite (S1 à S4). UN CHIFFRE CLIENT CHANGE** (S3) : la production annuelle de certains devis en brouillon, d'un kilowattheure environ. Aucune ligne du plan n'est touchée. Aucun écran n'a été ouvert, aucune base réelle n'a été lue.

| Commit | Quoi |
|---|---|
| `03e55d3f29`, `c034577363` | S2, ACAL1254 : deux sociétés, quatre rôles, lien de partage, plan du technicien |
| `4cc9590d38` | S3, ACAL2147 : la preuve de bout en bout, et l'écart d'arrondi qu'elle a trouvé |

**Le chiffre client qui change (S3)**

| | Résultats, liste, rapport d'étude | Fiche du devis, PDF, page client |
|---|---|---|
| Avant | 15 606 kWh | **15 607 kWh** |
| Après | 15 606 kWh | **15 606 kWh** |

- **Qui est touché :** les devis résidentiels en brouillon, sans consommation connue, dont la pose est simulée. L'écart valait au plus 0,05 kWh par kWc installé, plus l'arrondi final. Les économies qui en découlent bougent d'autant.
- **Qui ne l'est pas :** un devis envoyé garde la production rangée à son envoi. Avec une consommation connue, le devis lisait déjà les douze mois exacts.
- **Effet de bord attendu (lu dans le code, pas joué) :** l'étude rangée des brouillons à pose simulée, avec consommation, sera recalculée une fois, parce que son empreinte contient ce nombre. Le résultat ne doit pas changer : il se calcule sur les douze mois.

## S1 : les dix tâches que personne n'avait regardées

Aucune des dix n'est du code serveur à construire. « Couverte » veut dire : la tâche fille est cochée et un procès-verbal d'acceptation PASS la cite. Compté sur le plan de `origin/lot94/fiches-relecteurs`.

| Tâche | Classement |
|---|---|
| ACAL2012 | **Rien à faire** : déjà cochée, couverte par le procès-verbal `2026-12-06-702c2e3f5`. |
| ACAL1951 | **Bloquée, à clore comme remplacée** : la ligne dit « sans objet, ne pas construire » (D-ACAL-255, D-ACAL-397). ACAL2012 et ACAL2025 la remplacent. |
| ACAL1554 | **Déjà construite.** Ses 54 filles sont cochées, les 50 qui demandent une preuve en direct sont couvertes. Manque : une capture par écran à côté de la maquette v2, avec le verdict d'un relecteur neuf. |
| ACAL1449 | **Déjà construite.** 48 filles sur 49, toutes couvertes. Manque ACAL1426 : les images de référence, produites par le workflow manuel `calepinage-visuel-images.yml`. |
| ACAL1254 | **Déjà construite.** 71 filles sur 72, 62 preuves sur 62. Les essais (1) et (2) sont prouvés par test (S2). Manquent : le rejeu au téléphone (F1-027, F1-030, R6-05, gestes au doigt), l'iPhone réel (ACAL1271, geste de Reda) et ACAL1253, **bloquée par PVGIS**. |
| ACAL490 | **Déjà construite.** 97 filles sur 98, 75 preuves sur 75. Manque la relecture d'ACAL384, puis des **gestes de Reda** : déploiement, 30 minutes sur l'appareil, cinq jours d'usage. |
| ACAL1031 | **Déjà construite.** 465 filles sur 471, 366 preuves sur 366. Restent ouvertes 487 (**page publique**), 700, 853, 890, 935 et 1026, plus les mesures K1 à K15 à écrire. |
| ACAL1327 | **Déjà construite en grande partie.** 64 filles sur 72, 54 preuves sur 54. Restent 1286, 1287, 1302, 1307, 1312, 1314, 1346 et 1347, et un verdict FIDÈLE par écran (rejeu à l'écran). |
| ACAL351 | **Déjà construite**, mais c'est la plus grosse preuve manquante. Ses 348 filles sont cochées ; sur 301 preuves en direct, 16 sont couvertes et 285 sont dans la dette gelée. Manque le rejeu à l'écran des scénarios S-A à S-H ; ceux qui demandent une simulation neuve sont **bloqués par PVGIS**. |
| ACAL1287 | **Déjà construite** (`54596fad9c`, `bfc8979349`). Manque : `acal10.spec.js` et `acal.spec.js` verts sur la pile de revue. Cloud B les a joués le 28/12 ; il reste des rouges dus au réseau de sa machine, et deux sans cause établie : `rapport-etude.pdf` en 409, et « Affiner ma consommation » absent. |

Aucune question nouvelle pour le fondateur dans ces dix lignes.

## S2 : ACAL1254, clause par clause

| Clause | Test | Sortie |
|---|---|---|
| (1) Une société B n'ouvre aucun dossier de A : dossiers de calepinage, leads, devis, avec quatre rôles, sur toutes les routes à identifiant et toutes les méthodes | `test_acal_oracle_inter_societes.py::test_aucun_role_de_b_n_atteint_un_dossier_de_a` | OK |
| (1) Le lien de partage de A s'ouvre avec son seul jeton | même fichier, `test_le_lien_de_partage_de_a_se_lit_par_son_seul_jeton` | OK |
| (2) Le technicien affecté lit le plan ; non affecté ou d'une autre société : 404 | `tests_cal245_bloc_calepinage.py::PlanPoseRouteTest`, trois tests existants | OK |
| (2) Son plan ne dit ni prix ni marge | même classe, `test_acal1254_le_plan_dessine_ne_dit_ni_prix_ni_marge_au_technicien` | OK |

- **« Jamais 403 » n'est pas tenu à la lettre.** Un rôle sans le droit reçoit 403. Mais il reçoit le même 403 pour un numéro qui n'existe pas : rien n'est révélé. Le test accepte ce cas et refuse tout autre écart.
- **Ma première version du test ne prouvait rien** (`03e55d3f29`) : elle visait toujours le numéro 1, qui n'existe pas. Je l'ai vu en ouvrant exprès une route à toutes les sociétés, et le test restait vert. Corrigé dans `c034577363` : la même brèche le fait tomber (4 écarts), et un témoin vérifie que A ouvre bien ses dossiers.
- Ces tests portent sur du code déjà en place : ils n'ont pas eu de rouge préalable, hors cette contre-épreuve.

## S3 : ACAL2147, le même nombre partout

`calepinage/tests/test_acal_ecart_devis.py::test_acal2147_le_meme_nombre_a_la_fiche_au_devis_au_pdf_a_la_page_et_a_resultats`, joué avec une simulation complète, puis incomplète (le cas de D-ACAL-310).

| Endroit lu | Avant | Après |
|---|---|---|
| Résultats (`GET resultat/`) | 15 606 | 15 606 |
| Liste des calepinages | 15 606 | 15 606 |
| Rapport d'étude (texte) | 15 606 | 15 606 |
| Fiche du devis, les deux options | 15 607 | 15 606 |
| Données du PDF, les deux options | 15 607 | 15 606 |
| Texte du PDF (la page HTML dont il est tiré) | 15 607 | 15 606 |
| Page client, après l'envoi | 15 607 | 15 606 |

- **Cause :** le calepinage donnait au devis sa production par kWc arrondie au dixième (1 156,9), que le devis remultipliait par 13,49 kWc. ACAL2029 avait retiré cet arrondi des douze mois, pas de l'année. Le contrat partagé écrit déjà « P50 ÷ kWc », sans arrondi.
- **Rouge avant** (`15607 != 15606`, dans les deux cas), **vert après**.
- **Deux assertions existantes alignées** : elles figeaient l'arrondi (`test_acal_ombrage_servi.py`, `test_acal_ombrage_etude_devis.py`).
- **Pas couvert par ce test :** la carte « Conception » du lead (`test_conception_lead.py` la vérifie contre l'étude, pas contre le rapport), et les devis commerciaux et agricoles.

ACAL890 : rien fait, comme demandé.

## S4 : les deux rouges de rendu avec graphique

Rejoués seuls sur `main` (`7364782d45`), sans aucun de mes commits : rouges tous les deux. Je n'ai régénéré aucune image et je n'ai pas trouvé la cause ; je ne sais pas s'ils sont rouges en CI.

**1.** `apps.ventes.tests.test_moteur_golden_legacy.MoteurGoldenLegacyTests.test_render_html_for_identique_au_golden`

```text
  File "backend/django_core/apps/ventes/tests/test_moteur_golden_legacy.py", line 395, in test_render_html_for_identique_au_golden
    self.assertEqual(ecarts, {}, 'HTML de render_html_for changé '
AssertionError: {'etude_production_unique': {'segments_differents': [3]}} != {}
- {'etude_production_unique': {'segments_differents': [3]}}
+ {} : HTML de render_html_for changé (segment 0 = en-tête/CSS)

----------------------------------------------------------------------
Ran 3 tests in 6.980s

FAILED (failures=1)
```

Le segment 3 est l'image du graphique de l'étude : mêmes dimensions, pixels différents.

**2.** `apps.ventes.tests.test_split_devis_solar.RenduHtmlSolarTests.test_empreintes_html_identiques`

```text
-  'residentiel_long': '4720b8662437a3e0f928743ff9f2a04d7a12a8e34e5827b2ec6b9c27542d9016',
-  'residentiel_sans': 'c04026ed198ff6210cbed9a28d1a41d0e26f892bf2c85ba45e99b27cafc615db'}
+  'residentiel_deux': 'a35defa9977a19b33f31528d68f571a2bca8f401b6119537ccf3b29326b5179f',
+  'residentiel_long': 'ca7c0cc418f7c6899a7e2f38117ef9ed3947cc629044045fa204da7e60e8e8f1',
+  'residentiel_sans': '263c1642594fb253f147bd2f6b6939c96d0993b2d8e594e34183bfe1eb395fee'}

----------------------------------------------------------------------
Ran 5 tests in 2.638s

FAILED (failures=1)
```

Seules les trois empreintes résidentielles diffèrent.

## Tests joués

| Série | Sortie |
|---|---|
| `test_acal_oracle_inter_societes` et `tests_cal245_bloc_calepinage` | `Ran 40 tests` OK ; le test des rôles rejoué seul après sa correction : OK |
| 12 modules voisins de S3 (écart, contrats, resynchronisation, cohérence, budget de requêtes, étude copiée) | `Ran 462 tests` : 2 rouges, les deux assertions d'arrondi, alignées ensuite |
| 9 modules voisins de S3 (dont ces deux-là, conception du lead, chiffrage, paliers, C&I, exemples chiffrés, pompage) | `Ran 566 tests` OK |

La suite complète n'a pas été jouée ici : à la CI de la juger.

---

## Liste R (déjà prise)

**Points R1 à R5 faits. Aucun chiffre client ne change, aucune ligne du plan n'est touchée.** Aucun écran n'a été ouvert, aucune base réelle n'a été lue.

| Commit | Quoi |
|---|---|
| `2f5dbf3d2f` | R1 : deux tests, pour les clauses d'ACAL2024 et ACAL2025 qui n'en avaient pas |
| `5e08c83dcc`, `524edc6cca` | R5 : la commande `lister_devis_options_sous_la_pose` (les deux ensemble) |

**Trois choses à savoir :**

1. **Mon tableau I5 était faux sur ACAL2147 et ACAL2148, et le plan aussi.** J'écrivais « pas de code », le plan écrit « RIEN n'est construit ». Les deux sont construites depuis le lot 69, pour les brouillons.
2. **ACAL2148 : une clause n'est pas tenue à la lettre.** Le devis garde son propre calcul de batterie quand le calepinage n'en a pas simulé. Il le dit, mais « ne simule plus de son côté » est faux dans ce cas.
3. **ACAL2060 : je propose le devis 882, pas la copie 1014**, pour la preuve avec batterie (R3).

## R1 : ce qu'un test prouve, clause par clause

Cinq tâches retenues. Les autres lignes ouvertes sont des recettes, des planches jugées à l'écran, ou des tests de bout en bout (cloud B ou la CI). ACAL1720 est notée « sans objet » (D-ACAL-361) : rien à prouver.

Les deux tests ajoutés étaient verts dès l'écriture : ils prouvent du code existant, ils n'ont pas eu de rouge préalable.

**ACAL2025** (`calepinage/tests/test_acal_design_context_devis.py`)

| Clause | Test | Sortie |
|---|---|---|
| Cible et matériel servis sans lire les lignes du devis | `test_cible_et_materiel_sans_lire_les_lignes_du_devis` | OK |
| Liste exacte des lecteurs du devis retenu | `test_lot90_les_lecteurs_du_devis_retenu_sont_ceux_de_la_tache` | OK |
| Exception D-ACAL-362 | `test_lot90_l_onduleur_de_la_conception_ne_lit_pas_le_devis_lie` | OK |
| Changer la quantité du devis (35 → 21) ne bouge que l'écart | `test_lot94_changer_la_quantite_du_devis_ne_bouge_ni_la_cible_ni_le_materiel` (nouveau) | OK |

Votre relecteur F l'a jugée cochable, sous réserve de ces tests verts en CI.

**ACAL2024** (`calepinage/tests/test_conso_couv_auto.py`, sauf mention)

| Clause | Test | Sortie |
|---|---|---|
| Les taux d'un lead viennent de la conception rangée | `test_le_lead_lit_l_option_retenue_de_la_conception`, `test_avec_batterie_les_taux_restent_ceux_de_la_conception_et_le_disent`, `test_acal2024_simulation_sans_consommation_le_service_lit_les_taux_de_la_conception` | OK |
| Sauf résidentiel sans batterie, simulation à jour | `test_sans_batterie_le_bloc_publie_les_taux_de_la_simulation_et_le_dit` | OK |
| La tuile dit la part couverte et sa définition | `EtapeResultats.test.jsx`, cas « D-ACAL-324 / T4-X9-008 » | OK |
| Le verdict de batterie n'appelle pas le bilan | `test_calx188_batterie.py::test_acal793_faits_de_deux_jours_connus` | OK |
| Le bilan n'a que ses deux appelants permis | `test_lot94_le_bilan_propre_n_a_que_deux_appelants` (nouveau) | OK |
| Le plus petit nombre de panneaux se lit dans la simulation rangée | `test_acal2024_le_plus_petit_nombre_se_lit_dans_la_simulation_rangee` | OK |

Même verdict du relecteur F : cochable, sous réserve de la CI.

**ACAL935, ACAL853, ACAL890**

| Tâche et clause | Test | Sortie | Ce qui reste |
|---|---|---|---|
| 935 : « À compléter : N points », au cadre et au résumé | `BoutonDevis.test.jsx` et `AffectationChaines.test.jsx`, cas « ACAL935 » | OK | rien par test ; votre relecteur A l'a jugée cochable |
| 853 : un tracé de 182 modules, même nombre sur les deux cartes, puis la somme de deux pans | `apps/web/tests/estimatorRuntimePro10Pro11.test.ts`, « runtime ACAL853 » | OK | la preuve en direct |
| 853 : les fonctions de calcul derrière | `panStats.test.ts`, `affichageErp.kwcSimulation.test.ts` | OK | |
| 890 : la limite est lue d'un fichier daté, pas tapée | `layoutEditor.test.ts`, « la limite du produit est lue du fichier de mesure daté » : 5 000 modules, fichier du 27/12/2026 | 109 sur 109 | un passage de `calepinage-perf.spec.js -g ACAL890` sur un poste au repos |

Pour 853, les coordonnées de T1-S1-005 n'ont jamais été archivées : le test prend un rectangle qui donne aussi 182 modules.

## R2 : ACAL2147 et ACAL2148

**ACAL2147, la production du rapport d'étude partout**

| Clause | Aujourd'hui | Test |
|---|---|---|
| Un brouillon lit la production du rapport, même incomplète, et le dit | prouvé | `test_acal_ombrage_etude_devis…test_acal2147_brouillon_incomplet_lit_la_production_du_rapport` |
| Un devis envoyé, accepté ou refusé ne bouge pas | prouvé | `…test_acal2147_signe_accepte_envoye_ne_bougent_pas` |
| Les lecteurs de la page client reçoivent la même base | prouvé | `…test_acal999_les_lecteurs_publics_passent_la_base_au_moteur` |
| La liste des devis se tire sans rien écrire | prouvé | `test_acal_ecart_devis…test_lot69_liste_des_devis_deux_productions_lecture_seule` |
| Même nombre à la fiche, au devis, au PDF et à Résultats | **non prouvé de bout en bout** : chaque lecteur est testé, pas les quatre ensemble | écran |
| Liste montrée au fondateur | non prouvable par test | |

**ACAL2148, une seule simulation de batterie** (`ventes/tests/test_etude_horaire.py::BatterieCalculUniqueTest`)

| Clause | Aujourd'hui | Test |
|---|---|---|
| Le devis lit le bilan du calepinage, au kWh près | prouvé | `test_trois_cas_le_devis_lit_le_bilan_entier_du_calepinage` |
| Même taux au devis et au calepinage | prouvé | `test_taux_d_autoconsommation_avec_egal_a_celui_du_calepinage` |
| Envoyé et signé figés | prouvé | `test_portes_brouillon_vivant_envoye_range_signe_fige` |
| « Le moteur du devis ne simule plus de son côté » | **non tenu à la lettre** : sans simulation de batterie au calepinage, le devis garde son calcul et le motif devient une ligne à régler | `test_repli_jamais_muet_motif_juste_et_ligne_a_regler` |
| La liste se tire sans rien écrire (`lister_devis_batterie_unique`) | prouvé | `test_commande_de_controle_lecture_seule` |
| Liste montrée au fondateur | non prouvable par test | |

**Question ouverte d'ACAL2148** : quand le calepinage n'a pas simulé de batterie, le devis garde-t-il son calcul en le disant (ma recommandation), ou n'affiche-t-il aucun chiffre « avec batterie » ?

Au plan, les deux constats « RIEN n'est construit » sont à remplacer par « construit au lot 69, brouillons seulement ; reste la liste à montrer et l'écran ».

## R3 : ACAL2060, ligne réécrite complète

La question de `RETRAIT_COUPURES_LE` est tranchée : D-ACAL-389, « garder le 6 décembre », à condition qu'aucune signature ne tombe entre cette date et la mise en ligne. Ce recomptage sur la vraie base est à vous : `acal_dryrun_coupures_signature` le donne en lecture seule.

> - [ ] ACAL2060 — **Retirer les coupures 4 (schéma électrique de l'annexe) et 7 (ATS, « Compteur SRM ») à l'instant RÉEL de mise en service enregistré par l'ERP ; fini quand (1) le retrait lit un instant posé une seule fois par le premier processus serveur qui sert ce code, (2) aucune date de retrait n'est écrite dans le code pour ces deux coupures, (3) l'annexe d'un devis envoyé non signé porte le dessin actuel et celle d'un devis signé électroniquement avant l'instant garde l'ancien, (4) la question de `RETRAIT_COUPURES_LE` est tranchée dans `docs/audits/decisions.yml`** : Constat : D-ACAL-220 (06/12/2026) ; code livré au lot 22 (`selectors_deploiement.instant_retrait_coupures`, lu par `regles_calcul.schema_electrique_ouvert` et `schema_ats_srm_ouvert`), la constante provisoire `RETRAIT_COUPURES_LOT21_LE` n'existe plus. D-ACAL-389 (27/12/2026) : `RETRAIT_COUPURES_LE` garde le 6 décembre. K1 (28/12/2026) : l'annexe ouverte tient dans la page et sa liste compte les organes du dessin. Given l'instant posé When l'annexe technique est rendue Then un devis envoyé non signé porte le schéma en blocs, « Compteur SRM » et, avec batterie, l'« Inverseur ATS » au dessin et dans la liste ; un devis signé électroniquement avant l'instant garde l'ancien dessin, « Compteur ONEE », sans ATS. Persistance : relire ⇒ identique, l'instant n'est jamais réécrit. Tests : (1) `test_regles_calcul_nouveaux_rendus.py::InstantRetraitCoupuresTests` ; (2) et (3) `test_regles_calcul_rendu_origine.py::test_annexe_avant_et_apres_la_pose_de_l_instant_reel` (instant non posé, puis posé), `test_pv81_proposition_sld.py::test_l_annexe_d_un_devis_signe_garde_le_dessin_signe` ; K1 `test_l_choix_avec_sld.py::test_lot93_la_nomenclature_de_l_annexe_compte_les_organes_du_dessin`, `test_regles_calcul_rendu_origine.py::test_lot93_l_annexe_ne_deborde_jamais_et_n_oublie_aucune_ligne`. Preuve en direct : PA2.3, sur la copie d'essai et le code servi, trois PDF générés par `POST /api/django/ventes/devis/<id>/generer-pdf/` avec `{"include_annexe_technique": true}`, puis téléchargés, page d'annexe lue en image : devis 642 (envoyé, sans batterie) ⇒ « Compteur SRM », pas d'ATS ; devis 882 (envoyé, deux options) ⇒ « Compteur SRM », et pour l'option avec batterie « Inverseur ATS » au dessin, une ligne ATS dans la liste, 4 organes côté réseau, aucune ligne coupée ; devis 607 (signé le 26/11, une batterie) ⇒ ancien dessin, « Compteur ONEE », pas d'ATS. L'état d'avant l'instant ne se rejoue pas en direct : il est prouvé par test. Hors périmètre : la page d'annexe coupée du devis signé 607 (rendu signé inchangé) ; les coupures 3, 11, 12 et 13 ; `RETRAIT_COUPURES_LE`. Files: `backend/django_core/apps/ventes/domain/regles_calcul.py`, `backend/django_core/apps/ventes/selectors_deploiement.py`, `backend/django_core/apps/ventes/quote_engine/artefacts_rendu.py`, `backend/django_core/apps/ventes/annexe_schema.py`, `backend/django_core/apps/ventes/tests/test_regles_calcul_rendu_origine.py`, `backend/django_core/apps/ventes/tests/test_regles_calcul_nouveaux_rendus.py` (SCHEMA) (@atomique: calepinage, devis, moteur) (@lane: transverse/coupures-instant-reel) (@model: opus)

**Avant de jouer** : générer remplace le PDF enregistré du devis sur la copie d'essai. Le relecteur D avait votre accord pour 607 et 642 ; **882 le demande aussi**. L'annexe de 642 et celle de 607 ont été lues par lui avant K1 ; celle de 882 ne l'a jamais été, seulement sa copie 1014.

Tests de cette ligne, avec ceux des coupures : `Ran 207 tests` … `OK` (hors `test_l_choix_avec_sld`, vert dans la passe K1).

## R4 : les rouges d'installation

Rejoués sur `origin/main` propre (`7364782d45`) : `Ran 68 tests` … `FAILED (failures=4, errors=2)`. Les six sont donc rouges sans mon travail.

| Test | Raison | Preuve |
|---|---|---|
| `test_acal_liste_forme…test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents` | ma base trie en C.UTF-8, la CI en en_US.UTF-8 | vert sur une base triée à l'anglaise |
| `test_acal_supprimer_fichier_toiture…test_supprime_l_objet_depose` | mon faux stockage ignorait la suppression | vert une fois corrigé |
| `test_acal_empreinte_imprimee.MigrationRecalculTest` (2) | mes réglages coupent les migrations (`NodeNotFoundError … 0018_acal40_empreinte_imprimee`) | verts une fois les migrations rendues visibles : `Ran 8 tests` … `OK` |
| `test_moteur_golden_legacy…test_render_html_for_identique_au_golden` | une seule image de graphique diffère, l'étude « production et consommation » | **cause exacte non trouvée** |
| `test_split_devis_solar…test_empreintes_html_identiques` | seuls les trois rendus résidentiels diffèrent ; commercial et industriel identiques | **cause exacte non trouvée** |

Pour le graphique : mêmes dimensions (1306 × 406), même longueur de page (62 616), même nombre de pages ; seuls des pixels changent. Les versions de matplotlib, numpy et Pillow sont celles exigées, et couper les instructions AVX n'y change rien. Aucune image de référence n'a été régénérée.

`test_ligne_client_seul_porte_reference_image…`, signalé plus bas, est un septième, dû aux numéros à cinq chiffres de ma base réutilisée.

## R5 : la liste pour le fondateur

```bash
python manage.py lister_devis_options_sous_la_pose --company-id <id> > devis_sous_la_pose.csv
```

| Colonne | Se lit |
|---|---|
| `panneaux_sans`, `panneaux_avec`, `panneaux_poses` | ce que chaque option chiffre, et la pose |
| `manque_sans`, `manque_avec` | panneaux de moins que la pose |
| `deux_options`, `quantite_saisie` | pourquoi la mise à jour ne corrige pas |
| `mise_a_jour`, `motif` | « refusée » ou « possible », et la phrase servie |

Les lignes à deux options « refusée » sont celles que la question du fondateur concerne. Les autres colonnes identifient le devis : société, numéro, référence, date, marché, calepinage.

- **Rien n'est écrit** : lecture seule imposée à la base, une écriture tentée est refusée et dite. Rien en file, pas d'appel météo, ni nom de client ni prix.
- **Non lus** : devis de pompage (leur nombre est donné à la fin), devis liés seulement à une variante.
- **Pas encore lancée** sur des données réelles : deux tests (`test_acal_multi_pans.py::ListeDesOptionsSousLaPoseTest`), `Ran 21 tests` … `OK`.

## Tests de cette liste

| Passe | Résultat |
|---|---|
| R1, preuves existantes | `Ran 128 tests` … `OK` |
| R1, avec les deux nouveaux tests | `Ran 95 tests` … `OK` |
| R1, écran | 383 passés (3 fichiers) ; `apps/web` ACAL853 10 passés ; `layoutEditor` 109 passés |
| R2 | `Ran 423 tests` … `OK` |
| R3 | `Ran 207 tests` … `OK` |
| R5 | `Ran 21 tests` … `OK` |
| Gardes de la racine | vertes sur `524edc6cca` |

---

## Listes J, K et P (déjà prises au lot 94)

**J1 est corrigé au serveur, sur le cas exact de votre fiche.** J2, K1, K3 et P1 faits ; K2, K4 et K5 répondus plus bas. Aucun écran n'a été ouvert.

**Pour le lot 94, à prendre dans cet ordre** :

| Commit | Quoi |
|---|---|
| `5af8edb5e9` | K3, ACAL890 : la charge du poste, mesurée aussi sous Windows |
| `dfe3f875bf` | P1, ACAL1612 : preuve en direct sans numéro de dossier (documents) |
| `af7330a908` | J1, ACAL935 : un devis à 10 panneaux pour 23 posés ne se dit plus « à jour » |
| `100cfb9382` | J2, ACAL935 : étape de la liste, et compte de la conception |
| `661c7967bd`, `7588a7ee56`, `29a40a7ccb`, `36488a0028` | K1, ACAL2060 : l'annexe technique (les quatre ensemble) |

**Ce qui change pour un client** : seulement l'annexe technique du PDF, que seule l'API propose, pour un devis non signé ou signé après le retrait des coupures.

| Annexe technique | Avant | Après |
|---|---|---|
| Devis avec batterie | la liste annonce 3 organes côté réseau, sans ATS | 4 organes, et une ligne « Inverseur de source automatique (ATS) », quantité 1 |
| Liste trop longue pour la page | lignes perdues | une page de plus, comptée dans « Page x / y » |

Aucun prix ne change, aucun devis enregistré n'est modifié.

**À décider** :

1. **Fondateur, J1 : un devis à deux options plus petites que la pose.** Si 10 et 12 panneaux sont voulus pour un toit de 23, le devis reste « pas à jour » et la mise à jour confirmée est refusée, tant qu'aucune option ne vaut 23 ou que la pose n'est pas réduite. C'est ce que demande votre point (c), et ce que disait déjà « Prêt à envoyer ? » après rechargement.
2. **Vous, K1 : le devis signé 607 reste coupé.** Vous demandez que le rendu d'un devis signé ne change pas : je n'y ai pas touché. Le réparer, sans changer le contenu du dessin, demande votre accord.
3. **À confirmer, K1 : l'ATS dans la liste.** Le code du 02/12 dit que l'ATS n'est qu'un dessin, absent de tout bordereau. Je l'ai ajouté à la liste imprimée de l'annexe seulement ; la conception enregistrée et le chiffrage ne le portent pas.

## J1 : cause et correction

**Cause.** Deux règles laissent un devis au-dessous de la pose sans rien écrire :

- un devis à deux options prend la pose pour plafond : la mise à jour n'augmente jamais une option. C'est votre dossier (10 et 12 pour 23) ;
- une quantité saisie à la main n'est jamais remplacée (QJR60, D12). C'est aussi le cas d'une ligne mise à 10 par l'API.

La réponse était donc `lignes_modifiees: 0`. L'en-tête, lui, ne comparait que les empreintes des deux poses, égales, d'où « Devis à jour ». **Le module sorti du catalogue n'y est pour rien** : même défaut avec un module au catalogue.

**Après, sur un brouillon** :

| Situation | Maintenant |
|---|---|
| Deux options sous la pose, ou quantité saisie | En-tête « pas à jour » ; l'aperçu annonce le refus ; la confirmation répond 409 `quantite_a_corriger` et n'écrit rien |
| Écart que rien n'empêche de corriger | La ligne passe au compte de la pose, même si la pose n'a pas bougé |
| Devis envoyé ou accepté | Inchangé |

Phrase servie : « Ce devis chiffre 10 panneaux sans batterie et 12 avec, le calepinage en pose 23. Chaque option a son nombre de panneaux et la mise à jour n'en augmente aucune : corrigez dans le devis le champ « Quantité » de la ligne de panneaux de l'option à suivre, ou la pose. Rien n'a été écrit. »

Pour un brouillon, « Prêt à envoyer ? » lit maintenant le verdict de l'en-tête et donne la même phrase. Un écart de câble, d'article ou de production, déjà dit en haut, y apparaît donc aussi.

**Limites** : l'enregistrement de la pose depuis Ventes garde son avertissement (ACAL100). L'envoi d'un tel brouillon n'est pas bloqué, comme avant.

## J2 : serveur ou écran, constats 2 à 6

| Constat | Où | État |
|---|---|---|
| 2. Réponse au clic hors de l'écran | écran | pour cloud B |
| 3. 10 et 15 panneaux pour « la conception du lead » | serveur | Un défaut de ce type corrigé : le cadre lisait l'option que le devis portera, « Prêt à envoyer ? » l'option retenue. Les deux lisent la première. **Non vérifié sur votre dossier.** Nommer l'option à l'écran reste à faire |
| 4. Refus de « Générer le devis » coupé | écran | pour cloud B ; je n'ai pas vérifié que le serveur sert la phrase entière |
| 5. « non relu » après une mise à jour | écran | état gardé par `commun/lecturePretAEnvoyer.js` tant qu'une relecture n'a pas réussi. Une requête en erreur dans l'onglet réseau serait à me renvoyer |
| 6. Aperçu du plan resté à 24 | non tranché | vu une fois, pas rejoué |
| Carte 743 : « Prêt à envoyer » et « 5 points à régler » | serveur | Corrigé : l'étape demande zéro point à régler. Des cartes passeront de « Prêt à envoyer » à « Brouillon », et les compteurs avec elles |

**Pour cloud B, sur J1** : le lien « Régler » de la carte d'aperçu devrait ouvrir le devis pour `quantite_a_corriger` (`BoutonDevis.jsx`, `refusAnnonce`). La phrase s'affiche déjà.

## K1 à K5

**K1, causes établies.**

- Page coupée : l'ancienne planche fait 1 122 px, soit 841 points ; avec la marge on retrouve vos 876. Plus large que la page, elle élargissait tout, liste comprise. Pour un devis ouvert, elle est ramenée à la colonne.
- Lignes perdues : la page a une hauteur fixe. La liste est maintenant mesurée avant l'impression et passe sur une page de plus si besoin, option par option. La coupe à 22 lignes disparaît pour ces devis.
- Dessin et liste : l'ATS n'était ajouté qu'au dessin. La liste de l'annexe est maintenant tirée du dessin imprimé au-dessus.

J'ai regardé un PDF d'essai de 40 lignes : rien de coupé, « Page 5 / 5 ». Je n'ai pas généré l'annexe de 607 ni de 1014.

**K2, ACAL2060, réécriture proposée** (décision à inscrire, plan non touché) : « Preuve en direct, sur le code servi : l'annexe technique d'un devis envoyé non signé porte le dessin actuel (Compteur SRM, et l'ATS s'il y a une batterie) ; celle d'un devis signé électroniquement avant l'instant garde l'ancien (Compteur ONEE, sans ATS). »

**K3, ACAL890.** `os.loadavg()` rend toujours 0 sous Windows. La charge y est maintenant calculée sur le temps des processeurs de la dernière minute, dans la même unité. Sans donnée, la spec écrit « charge inconnue » et ne juge pas la durée ; la CI juge toujours. Une charge connue, même de 100 %, laisse le verdict : le message la donne. Je n'ai pas de poste Windows : prouvé par un essai simulé, à relire dans votre prochaine sortie. Les 784 ms restent à rejouer au repos.

**K4, ACAL1286, réécriture proposée** (celle du relecteur, relue sur le fichier de base : 34 et 7) : « … la base de mesures de l'étape Toit compte au plus 34 contrôles (limite ratifiée, D-ACAL-291 ; plafond de la maquette v2 : 35) et 7 tailles de texte (D-ACAL-306) ». Aussi : `maquettes/Main.dc.html` devient `maquettes-v2/Main.dc.html`, « six specs » devient « cinq specs » (la ligne n'en nomme que cinq), et la phrase du lot 41 sort. `decisions.yml` confirme : D-ACAL-291, « ratifiées », réponse du fondateur du 19/12. La ligne 177 de `calepinage-decisions-fondateur.md` dit encore « non ratifiées » : elle est périmée, à corriger avec la réécriture.

**K5 : ce n'est pas un calcul serveur.** Une bonne part du gel vient du navigateur : `fineGridMatrixV6` (`apps/web/src/lib/estimatorBrainV6.ts`), qui essaie toutes les poses d'un coup et bloque la page. Mesuré ici au repos, hors navigateur :

| Zone | Panneaux possibles | Comparaison des poses | Pose courante |
|---|---|---|---|
| 20 × 20 m | 56 | 0,3 s | moins de 0,1 s |
| 50 × 50 m | 407 | 1,0 s | moins de 0,1 s |
| 100 × 100 m | 1 702 | 2,6 s | 0,2 s |
| 200 × 200 m | 6 750 | **9,0 s** | 0,7 s |

Je n'ai pas profilé la page elle-même : le reste des 11 à 20 s, et le remplissage, ne sont pas attribués. Appels : `roofPro11/matrix.ts::recomputeMatrix` et `roofPro11/optimizer.ts`. C'est à cloud B : découper ce calcul ou le sortir du fil de la page. Rien n'est corrigé.

**P1, ACAL1612.** La preuve en direct dit « un calepinage à plusieurs pans déjà simulé ». D-ACAL-396 étendue, à confirmer par le fondateur. Je n'ai pas lu `L93F-ACAL1612.md`, absente de la branche à ma lecture ; j'ai pris votre texte. Le « Given » cite encore le calepinage 1898. Tâche non cochée.

## Tests

| Passe | Résultat |
|---|---|
| J1 et J2, suites voisines | 2 626 joués : 2 échecs, 6 erreurs, aucun dû aux corrections (détail dessous) |
| J1 et J2, quatre modules, après écriture finale | `Ran 377 tests` … `OK` |
| Stockage démarré : les 4 erreurs de connexion rejouées | `Ran 91 tests` … `OK` |
| K1, suites de l'annexe et du schéma | `Ran 279 tests` … `OK` (code final) ; `Ran 301 tests` … `OK` avant le dernier déplacement |
| K3 | 13 essais sur 13, eslint vert ; la spec elle-même n'a pas été jouée |
| Gardes de la racine | vertes sur `36488a0028` ; gardes du plan et des décisions vertes |

Rouges restants, tous d'installation ici : `MigrationRecalculTest` (2, migrations coupées), `test_ligne_client_seul_porte_reference_image…` (numéros à cinq chiffres dans ma base réutilisée, rouge aussi sans la correction), `test_tri_titre…` (ordre alphabétique de ma base, déjà signalé). `test_moteur_golden_legacy…identique_au_golden` est rouge aussi sans K1.

Tests ajoutés, rouges avant : `test_api_generer_devis…test_lot93_deux_options_plus_petites_que_la_pose_ne_se_disent_jamais_a_jour`, `…test_lot93_une_quantite_tapee_contre_la_pose_ne_se_dit_jamais_a_jour` ; J2 : `test_api_liste.py`, `test_calx248_verdict_publiable.py` ; K1 : `test_regles_calcul_rendu_origine…test_lot93_l_annexe_ne_deborde_jamais_et_n_oublie_aucune_ligne`, `test_l_choix_avec_sld…test_lot93_la_nomenclature_de_l_annexe_compte_les_organes_du_dessin`. Sans rouge préalable : la planche ramenée à la colonne, et K3.

---

## Réponse courte du 28/12 : gardes `stage-names` sur 8598226bad

**Rien d'autre à corriger derrière `check_date_jour_utc.py`.** `python scripts/ci_guards.py stage-names --jobs 2` sur `8598226bad` : **code de sortie 1**, 200 gardes, 198 vertes, 2 rouges. Les deux rouges, rejouées seules, sont **rouges aussi sur `origin/main` (`3e663f02b6`) chez moi**, avec le même test en échec. Aucune n'est propre à cette tête.

1. « Test des garde-fous des scripts de QA de nuit (QAH11) » (`scripts.tests.test_nightly_qa_scripts`). Cause : `pwsh` n'est pas installé ici (« pwsh introuvable : ce test ne se saute jamais »). Cinq dernières lignes :

```

----------------------------------------------------------------------
Ran 46 tests in 0.123s

FAILED (failures=1, skipped=7)
```

2. « Tests runner de gardes + inverse branchement (ADEP12/21) (ADEP21) » (`scripts.tests.test_ci_guards`), test `test_feuille_neuve_jugee_par_les_tests_de_logique_pure` : `'non jugé' != 'rouge'`. Cause non établie ; même échec sur `origin/main` ici. Cinq dernières lignes :

```

----------------------------------------------------------------------
Ran 47 tests in 100.943s

FAILED (failures=1)
```

Limites : la branche a avancé à `2d2036ee81` pendant la passe (deux commits, un seul fichier de test, `test_qx49_proposal_payload.py`) : je n'ai pas rejoué dessus. Seules les gardes de `ci_guards.py stage-names` ont tourné, pas les autres étapes de ce travail CI. Rien n'a été modifié sur votre branche.

---

**Livré avant J, K et P** (tête `679748538d`). I1 à I5 faits. **À jouer d'abord sur la copie d'essai, avant d'ouvrir un dossier : `comparer_verdicts_liste_resultat`** (I1). Rien n'a été vu à l'écran.

**Nouveau depuis votre dernier assemblage, à prendre dans cet ordre** :

| Commit | Quoi |
|---|---|
| `d25400d528` | I1, ACAL2173 : la commande de lecture seule |
| `a79d957978` | I1, ACAL2173 : une passe de jugement coupée finit son tour |
| `cbeb2621bb` | I4 : tâche ACAL2181 au plan, documents seulement |

**À laisser dehors** : `7dd43470e3` et `369fa48f20`, le correctif des pans de même nom (inchangé).

**À jouer en production dès la fusion, avant de décider du correctif des pans** : `python manage.py compter_pans_meme_nom --company-id <id> > pans_meme_nom.csv`. Lecture seule. Elle interroge PVGIS pour les seuls dossiers touchés.

## I1 à I5

### I1, ACAL2173 : un défaut trouvé et corrigé, pas encore prouvé sur les 67

**La commande** :

```bash
python manage.py comparer_verdicts_liste_resultat --company-id <id> > verdicts.csv
```

- `--ids 515,503,488` limite la lecture à ces dossiers. Une ligne CSV par dossier en désaccord ; la dernière ligne, sur la sortie d'erreur, donne le total et le dossier où la dernière passe s'est arrêtée (gardé 30 jours au plus dans le cache).
- Colonnes : verdict de la liste, verdict de `resultat/`, verdict rangé, partie de l'empreinte qui a changé (pose, matériel, réglages…), version rangée et version du jour, date du calcul, motif dit par le dossier ouvert.
- **À jouer avant d'ouvrir les dossiers** : l'ouverture range le bon verdict et efface le désaccord. Les 67 déjà ouverts par le relecteur ne ressortiront donc pas ; il faut une copie fraîche.
- Rien n'est écrit (toute écriture est refusée pendant la lecture), rien ne part en file, la météo n'est pas appelée.
- **Champ demandé et absent** : la date du verdict rangé. Elle n'est pas enregistrée en base. La colonne `jugement_range` dit à la place « jamais jugée », « jugée sur un autre contenu », ou le verdict rangé sur ce contenu.

**Le défaut corrigé (`a79d957978`).** Une passe de jugement arrêtée par sa durée maximale ne se relançait pas. Les dossiers non atteints gardaient leur ancien verdict jusqu'à l'écriture ou la nuit suivante. Elle remet maintenant en file le reste de son tour, et lui seul ; la nuit, les sociétés non commencées partent aussi. Une passe qui n'avance d'aucun dossier ne se relance pas.

- Ce défaut expliquerait vos 67, tous de numéro ≤ 515 : une passe reprise après 515, puis coupée avant de revenir au début. **Je ne l'ai pas prouvé sur ces dossiers, je ne les ai pas.**
- Écarté à la lecture du code : la passe et l'ouverture lisent la même conception rangée ; seule la mention « conception périmée » diffère, et elle n'entre pas dans l'empreinte.

**Comment lire la sortie** :

| `jugement_range` | Ce que cela veut dire |
|---|---|
| « jamais jugée » ou « jugée sur un autre contenu » | la passe n'est pas arrivée jusque-là : c'est le défaut corrigé, ou un dossier sauté (plus de 30 s, ou en erreur : le journal dit « non jugée ») |
| `simulation_a_jour` | jugée à jour, puis changée sans signal. `champs_differents` dit quoi. Le correctif ne couvre pas ce cas avant la passe suivante : envoyez-moi ces lignes |

**Tests** (`test_calx390_budgets_requetes.py`) : `test_lot93_la_commande_nomme_le_champ_qui_separe_la_liste_du_dossier` et `test_lot93_une_passe_coupee_finit_son_tour_sans_attendre_la_nuit`, ce dernier rouge avant le correctif. Le test des deux nuits coupées (N1) a été ajusté : il suppose maintenant la suite en file perdue. 113 tests verts avec `test_moteur_async` et `test_imports_croises_ventes`. Les suites entières n'ont pas été rejouées depuis.

### I2 : les sept rouges restants

« Nuit du 27/12 » : passage « Release verify (full suite) » 52091236786 sur `main`, travail `backend-full`. Il a été annulé avant sa fin, mais les tests cités y ont été joués. « CI du lot 92 » : passage 52200431153, branche `dev-lot92`.

| Test | Verdict | Preuve ou raison |
|---|---|---|
| `test_quote_engine_snapshot…test_full_format_three_pages` | **rouge sur `main` aussi** | FAIL dans la nuit du 27/12, et dans celle du 26/12 (passage 51928766203) |
| `test_split_devis_solar…test_empreintes_html_identiques` | propre à l'installation | vert dans la CI du lot 92 ; rouge ici sur `main` aussi. Cause précise non cherchée |
| `test_acal_liste_forme…test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents` | propre à l'installation | vert dans la nuit du 27/12 ; l'ordre alphabétique de ma base diffère |
| `test_acal_empreinte_imprimee…test_devis_sans_document_suit_son_calepinage` | propre à l'installation | vert dans la nuit du 27/12 ; mes migrations sont désactivées (`NodeNotFoundError`) |
| `test_acal_empreinte_imprimee…test_migration_recalcule_et_reverse` | propre à l'installation | même raison, même preuve |
| `test_acal_supprimer_fichier_toiture…test_supprime_l_objet_depose` | propre à l'installation | vert dans la CI du lot 92 ; mon faux stockage répond sans supprimer |
| `test_moteur_golden_legacy…test_render_html_for_identique_au_golden` | **non tranché** | rouge ici sur `main` aussi, donc pas de ce lot. Je ne l'ai trouvé ni dans la nuit du 27/12 ni dans la CI du lot 92 : étiqueté `pdf`, il est inscrit dans `scripts/exceptions_permanentes.yml`. L'écart porte sur un seul cas, `etude_production_unique` (page de l'étude, dont le graphe est comparé pixel par pixel) : police locale possible, non vérifié |

### I3 : la garde rouge, cause trouvée

Garde « Tests runner de gardes + inverse branchement (ADEP12/21) (ADEP21) », commande `python -m unittest scripts.tests.test_ci_guards -v`. Test : `TestControleBranche.test_feuille_neuve_jugee_par_les_tests_de_logique_pure`.

```
AssertionError: 'non jugé' != 'rouge'
Joué : 1 fichiers changés, 2 gardes, 2 fichiers de test frontend.
NON JUGÉ (1) : node:test interrompu (code 1, node-test.log)
```

- **Cause** : `scripts/controle_branche.py` (`CAS_NODE`, l. 74) attend l'attribut `file="…"` dans le rapport junit de node. Le node installé ici, v22.24.0, ne l'écrit pas : constaté sur un test échoué fait exprès. Aucun rouge n'est alors reconnu.
- **Dans la CI** : ce test est vert (passage 52213787227, `stage-names`). Propre à l'installation, rien à corriger pour ce lot.
- **À savoir** : sur un poste au même node, le contrôle local dit « non jugé » au lieu de « rouge » pour un test node:test cassé. Il ne dit jamais « vert ». Je n'y ai pas touché.

### I4 : ACAL2181 inscrite

Dans `docs/plans/PLAN_AUDIT_CALEPINAGE.md`, à la suite d'ACAL2177. ACAL2179 est libre aussi, mais ACAL2180 est déjà cité par un test (`lectureUnique.test.jsx`) sans tâche au plan : j'ai pris le numéro d'après. Le test rouge demandé est un test de bout en bout, car jsdom ne mesure aucune position. Gardes du plan vertes.

### I5 : tâches encore ouvertes, ce qu'un test seul peut prouver

**Aucune tâche serveur ouverte ne peut être cochée sur un test seul aujourd'hui.** Tableau incomplet : ACAL853, 890, 935, 2024 et 2025 y manquaient, voir R1 en tête.

| Tâche | Ce qu'un test prouve déjà | Ce qui manque |
|---|---|---|
| ACAL2173 | aucune lecture de liste ne met un calcul en file, nombre de requêtes borné, péremption jugée sans composer de devis | la page de 50 lignes sous 5 s sur la pile de revue, et les 67 |
| ACAL2149 | la commande liste les devis sans rien écrire (`test_acal_ecart_devis.py`) | la liste montrée à Reda : le « fini quand » le demande |
| ACAL1917 | la part servie à une taille donnée (`test_conso_couv_auto.py`) | le rejeu à l'écran, au retour de PVGIS |
| ACAL2147, ACAL2148 | **corrigé le 28/12 : construites au lot 69, voir R2 en tête** | la liste montrée au fondateur, et l'écran |
| ACAL464 | rien, pas de code | deux champs de fiche module à créer dans le stock |

ACAL1346, 1347, 1426, 2170 et 2181 se prouvent par un test de bout en bout, côté écran : c'est pour cloud B ou la CI. ACAL351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028 et 2029 sont des recettes en direct : aucun test ne les remplace. ACAL487 attend sa page hôte et ACAL1286 se joue sur la pile.

# Lot 93, cloud A (serveur) : rapport

Branche `lot93/cloud-a-serveur`, avec `lot92/correctif-recursion` fusionnée. Aucun réglage de production modifié, aucune case cochée.

**Chiffres servis à un client.** Aucun devis envoyé ou signé ne change. Deux effets sur les NOUVELLES révisions seulement :

- U4 : le kit d'un toit incliné à panneaux affleurants reste au devis.
- P2 : une ligne « Rails de montage », « Support… » ou « Fixation… » vendue sous un article sans rôle part quand la version vend déjà la structure ou le kit. Le total baisse du prix de cette ligne (test : 700 MAD HT). La fenêtre « ce qui change » le dit.
- C3 : « Fixation et pose des panneaux » reste au devis si la version ne vend pas la main-d'œuvre à part. Avant, la ligne partait et la pose n'était plus vendue (test : 700 MAD HT).
- F1, seulement si le correctif est pris : la production d'un dossier à deux pans de même nom change (test : 61,4 devient 107,5 kWh). Sa simulation passe « périmée » et se refait. Un devis envoyé garde ses chiffres rangés, mais je ne l'ai pas prouvé dossier par dossier : c'est ce que la liste doit montrer.

**À faire une fois après la mise en ligne** (détail : `docs/audits/l5-calepinage/lot93/apres-deploiement.md`) : `juger_simulations_rangees --company-id <id>` (à blanc), puis `--appliquer`. Sans elle, la liste garde ses anciens verdicts jusqu'à la passe de nuit de 3 h 40 (P1).

## G1 à G3 (fiches du relecteur à l'écran)

**G1, ACAL2173 : corrigé (f2f4ca5eb1).**

- **Cause des 8 dossiers à jour dits « à refaire »** : la liste compare aussi trois valeurs rangées (nombre de panneaux, kWc, empreinte de pose). Cette comparaison l'emportait sur le verdict complet, pourtant rangé « à jour » à l'ouverture.
- **Maintenant** : le verdict rangé l'emporte tant que rien n'a été écrit depuis. Une pose redessinée, une saisie, un réglage ou une version du calcul changés après lui rendent toujours la ligne périmée. Aucun calcul de plus à la lecture de la liste.
- **Test** : `test_calx390_budgets_requetes.py::…test_lot93_liste_et_resultat_rendent_le_meme_verdict`. Six dossiers ouverts puis relus dans la liste : intact, autre kWc, autre nombre de panneaux, autre empreinte de pose, autre version, autre empreinte ; puis deux écritures après le verdict. Rouge d'abord sur deux des trois comparaisons (panneaux, empreinte de pose). Le cas « autre kWc » était déjà vert dans l'essai : il ne prouve pas le défaut.
- **Limite** : la fiche ne dit pas laquelle des trois valeurs diffère sur vos 8 dossiers, et je n'ai pas ces dossiers. À revoir à l'écran sur 743 et 907.

**Les 67 périmés dits bons : voir I1 en tête, qui remplace ce paragraphe.** Ils portent tous un numéro ≤ 515. La commande commence par le plus petit numéro ; interrompue, elle aurait laissé les plus GRANDS. La passe en file, elle, reprend après le dernier dossier vu : c'est ce qu'on verrait si elle en était à 515 du tour précédent et n'avait pas fini le nouveau quand la liste a été lue. Une ligne jamais jugée dit « non vérifiée » avec sa date, jamais « à jour ».

À faire pour trancher, sur la copie : relancer `juger_simulations_rangees --company-id <id>` sans `--appliquer`. Elle doit annoncer 0 verdict à ranger. Si elle en liste, ou si son journal dit « non jugée », envoyez-moi ces numéros.

**G2, ACAL1612 : corrigé (fdc8acfd76).** À plusieurs pans, la bande dit la raison servie : « Production sur la durée : la fiche du module ne porte pas sa dégradation. »

- L'autre point de la fiche est corrigé aussi : « Année 1 : — » devient la production du pan ouvert (« Année 1 ~5 109 kWh/an (simulation) »).
- Si la fiche du module porte sa dégradation, la projection est celle du site entier ; la phrase le dit : « Dans la durée, tous les pans : Année 25… ». Ce texte est de moi.
- Test : `affichageErp.kwcSimulation.test.ts`, « G2 (ACAL1612) », rouge sans chacune des deux corrections. Non vu à l'écran.

**G3, ACAL1720** : texte proposé plus bas, dans un commit à part. Le plan n'est pas touché.

### G3 : réécriture proposée d'ACAL1720 (rien d'appliqué au plan, attend la réponse de Reda)

Titre et « fini quand » :

> ACAL1720 — **Numéroter à nouveau un pan entièrement repavé sans jamais déplacer un numéro engagé (D-ACAL-361) ; fini quand, à l'écran et sur le plan de pose, un pan qu'aucune chaîne ne référence est numéroté de 1 à N après « Le plus de panneaux », qu'un pan câblé garde ses numéros engagés et donne aux panneaux nouveaux les numéros suivants, et que chaque pan porte autant de numéros que de panneaux**

« Then », à la place de « les modules sont numérotés 1…78 sur la feuille et dans le document (`panels[].n`) » :

> sans chaîne sur ce pan, les modules sont numérotés de 1 à N sur la feuille et dans le document (`panels[].n`) ; avec une chaîne, les numéros engagés restent à leur place et la numérotation peut commencer après 1, sans trou ni doublon dans la pose neuve ; retirer un module à la main laisse son numéro vacant

« Choix tranché », à la place de « un repavage COMPLET remet l'historique à zéro » :

> un repavage complet ne remet la numérotation à 1 que sur un pan qu'aucune chaîne ne référence (D-ACAL-361)

Mention d'état, à la place de la mention BLOCKED actuelle :

> [BLOCKED: code livré ; preuve en direct due sur un pan non câblé (1…N) et sur le PDF ; D-ACAL-361 à confirmer par Reda]

- **Code et tests en place** : `numerotation.ts::repartirSiReposeSansChaine` ; `numerotation.test.ts`, « Lot 69 — re-pose entière », rejoué vert. Rien à construire si Reda confirme.
- **Reste non joué** (fiche `L93C-ACAL1720.md`) : le pan sans chaîne à l'écran, et le PDF.
- **À dire à Reda avec la question** : la numérotation est propre à chaque pan. Sur le dossier 1137, les numéros 9, 10 et 11 existent sur les deux pans.
- **S'il préfère 1 à N partout** : il faudra, dans le même changement, vider ou signaler les chaînes posées à la main sur le pan repavé. Sans cela, elles s'appliquent en silence à d'autres panneaux ; c'est pourquoi ce correctif a été retiré du lot 7.

## G4 à G6 (contrôle clause par clause)

**G4, ACAL2025 : fait (36c85e1923, 4d7d25d7c3).** La recherche confirme vos deux noms et en trouve un troisième : `devis_retenu.py::_devis_envoye_lie`, qui nomme le devis envoyé dans le bloc `conception`. Les trois sont dans le texte de la tâche, au titre et au « Then ».

- `bloc_production_devis`, `bloc_couverture_devis` et `_devis_envoye_lie` lisent par `_devis_recu_du_calepinage`, qui choisit le devis reçu. Aucun ne choisit la cible ni le matériel.
- Test : `test_acal_design_context_devis.py::…test_lot90_les_lecteurs_du_devis_retenu_sont_ceux_de_la_tache`, étendu. Il lit tout le backend Django (avant : le calepinage seul) et fige 13 lecteurs. Vérifié : un lecteur ajouté sous un nom d'import différent le fait rougir.
- Limite : un appel dont le nom serait construit à l'exécution lui échapperait.

**G5, ACAL2025 : fait (4d7d25d7c3).** Le numéro de dossier est remplacé par « un calepinage de la copie anonymisée lié à un devis envoyé », avec ce qu'il faut noter avant, le geste, et ce qui doit rester identique après. J'ai prévu le cas où le devis envoyé refuse la modification : le geste se fait alors sur un brouillon lié à une copie. Même remplacement dans la preuve d'ACAL2024.

Vous m'aviez interdit `docs/plans/` ; j'y ai touché pour ces deux lignes seulement, à votre demande. Aucune case cochée, mentions BLOCKED laissées telles quelles.

**G6, ACAL2024 : oui, un test suffit pour la dernière clause, il est écrit (f89d507728).** `test_conso_couv_auto.py::…test_acal2024_le_plus_petit_nombre_se_lit_dans_la_simulation_rangee` :

- une vraie simulation est faite et rangée, avec 48 heures de météo fixées dans l'essai (PVGIS n'est pas appelé) ;
- l'objectif de couverture est demandé à 5, 15 et 25 % ; le nombre rendu est comparé à un calcul refait dans l'essai, heure par heure, sur la série rangée ;
- aucune lecture météo ni simulation de plus pendant la recherche ;
- il rougit si la recherche rend un panneau de trop, ou si elle lit une production différente de la série rangée.

Il était vert dès l'écriture : le code était bon, il manquait la preuve. Il appelle le service, pas le bouton : le parcours « Optimiser » à l'écran reste non joué. Avec les quatre clauses tenues dans votre fiche, ACAL2024 me paraît cochable, à vous de juger.

## ACAL890 et ACAL1219, clause par clause

**ACAL890 : cochable sur les tests**, sauf la « preuve en direct » de la mention BLOCKED (due à ACAL1031), qui est à vous de lever.

| Clause du plan | Preuve |
|---|---|
| « Mesurer UNE fois la fluidité de l'atelier à trois tailles (2 000, 5 000, 10 000 modules) et committer la limite mesurée » | `layoutEditor.test.ts`, « la limite du produit est lue du fichier de mesure daté » : les trois tailles ont leurs passes dans `calepinage-perf.limite.json` (e940cd4f39) |
| « fini quand la limite est un nombre lu d'un fichier daté » | même test : la limite du produit égale `limite_modules`, le fichier porte une date et un commit |
| « et non tapé » | même test : la limite est la plus grande taille mesurée sous le seuil de 500 ms (5 000). Un nombre retouché le fait rougir |
| « hors `CAL_PERF_ECRIRE` la spec échoue si une taille déjà mesurée devient plus lente (INP) que sa trace committée » (« Then ») | `calepinage-perf.spec.js`, « ACAL890: trois tailles » : lu, **pas rejoué** ici |

À savoir : la mesure du 27/12 vient d'un conteneur sans carte graphique, comme le dit le fichier.

**ACAL1219 : cochable sur les tests** ; la mention BLOCKED « sans objet » est à retirer. Mon essai faisait double avec celui du lot 90, je l'ai retiré.

| Clause du plan | Preuve |
|---|---|
| « fini quand le recalage de la facture est dit à l'écran du générateur » | `DevisGeneratorPaybackMoteur.test.jsx`, « ACAL1219 » : 900 MAD, la carte dit 831,61 MAD ; hors saut, rien. Rejoué vert |
| « et que le PDF n'en imprime rien (D-AMOT-12) » | `test_dimensionnement_exemples.py::…test_lot90_acal1219_le_pdf_ne_dit_rien_d_une_facture_recalee` : ni le mot, ni les deux montants. Rejoué vert. Il couvre le document résidentiel complet, pas le format une page |

Le titre et le « Given / Then » de la tâche demandent encore l'inverse (une ligne au PDF) : à réécrire si vous cochez.

## Critique du lot 93 : C1, C2 et les trois points optionnels

**C1, mauvais lead au devis (b8f5f4203f).** Tant que la recherche charge, Entrée et Tab ne choisissent rien.

- Le correctif est dans `ui/Combobox.jsx` ; tous les champs à recherche serveur passent par lui : lead, client et tiers payeur du générateur, liste et rattachement des calepinages, bibliothèque, conversion d'un lead, fiche client, SAV (tickets, alarmes, problèmes), recherche d'entreprise.
- Test rouge d'abord, joué sur les champs Lead ET Client de la vraie carte : « Karim » puis Entrée, puis Tab, avant la réponse. `ui/Selectors.test.jsx`, « C1 ».
- `MultiSelect` a la même faiblesse, mais aucun écran ne s'en sert avec une recherche serveur : non touché.
- Après une recherche en ERREUR, la liste d'avant reste affichée (choix voulu, R11-21) et Entrée y choisit encore la ligne surlignée. Non changé.

**C2, garde rouge (7f53c289f0).** `_tour_depuis` est privée. Toutes les gardes ont été rejouées : voir « Gardes de `ci_guards.py` » plus bas. Elles ont trouvé deux rouges de plus, corrigés (aaf9f7ee11) :

- « un seul moteur » : ma commande F1 appelait la simulation directement ; elle passe par `simuler_a_blanc`, qui existait déjà ;
- « fetchAllPages » : l'exception de `usePersistanceDevis.js` ne servait plus depuis G1 ; retirée.

**Un rouge de moi dans la PR, corrigé (48a8646534).** 14 tests de `DevisGeneratorEditBlocs.test.jsx` échouaient depuis e94c45258a (« Auto-remplir » ne remplit rien sans catalogue) : ils montaient l'écran avec un catalogue vide. L'essai fournit maintenant des articles ; l'écran n'a pas changé.

**Optionnels.**

| Point | Résultat |
|---|---|
| « Fixation et pose des panneaux » | Défaut confirmé et corrigé (3fe69ed209) : la ligne partait même quand la version ne vendait aucune main-d'œuvre. Elle part seulement si la structure ET l'installation sont déjà vendues. Test rouge d'abord, les deux cas |
| Palette `STOPS_LEGENDE` | Retirée, avec `stops_atelier` du contrat (a752ba67c8). Cloud B demandait de l'aligner : plus rien à aligner |
| « Facture hiver / été » dans le PDF client | Il en reste une forme : « Estimation — deux factures (hiver/été) », sous le graphe mensuel (`i18n_labels.py`, `res_estimation_deux_factures`), aussi en anglais et en arabe, et sur la page publique. Elle décrit la source du calcul, ce n'est pas l'ancien nom du champ. Je n'y ai pas touché |

## F1 à F5

**F1, pans de même nom.** La simulation range la production de chaque pan sous son nom : à nom égal, le dernier pan remplace les autres.

- **Commande** `compter_pans_meme_nom` (1a9c7827a2, aaf9f7ee11). Une ligne par dossier ou variante : numéros, statut du devis, signé ou non, production servie, production rejouée telle quelle, production corrigée, écart. L'écart compare les deux rejeux, donc il ne mesure que l'effet du nom. Ni nom de client, ni nom de pan.
- **Preuve de lecture seule** : aucune requête d'écriture, aucune tâche en file, aucune relance de conception, y compris sur un lead jamais calculé (`test_acal_multi_pans.py::PansDeMemeNomTest`).
- **Correctif** (7dd43470e3, 369fa48f20) : à la lecture, le second « Zone 1 » devient « Zone 1 (2) ». Le document enregistré n'est pas modifié et un dossier sans doublon garde la même empreinte. Test rouge d'abord : 61,4 au lieu de 107,5 kWh.
- **Effet à connaître** : l'étude électrique et ses schémas montreront « Zone 1 (2) » pour ces dossiers.

**F2, modifications non enregistrées (1b0dec94ca).** La carte du pan dit « enregistrez pour recalculer », avec un pan comme avec plusieurs. La maquette n'a pas de phrase pour ce cas. Test rouge d'abord. **Hors des fichiers donnés** : trois lignes dans `pages/ventes/ToitureDesign.jsx`, sans lesquelles l'information n'atteint pas l'outil.

**F3, `L92P-ACAL1917.md` relue.** Il manquait un point d'E2, corrigé (f15d2d36a4) : 15 panneaux de 715 W valaient 10,72 kWc sur une carte et 10,73 sur l'autre. Un arrondi de calcul (10,7249…) ; les deux disent 10,73. « Ce pan » est déjà dit depuis E2. **Reste non prouvé** : la clause 4, le % de consommation après rechargement sur un dossier simulé. PVGIS est fermée sur l'ERP d'essai ; aucun test ne remplace ce passage à l'écran.

**F4, mes six rouges** (sur 10591a2fdb, 22 550 tests). À comparer à la CI de la PR n° 1798, que je n'ai pas lue.

| Test | Raison ici | Aussi rouge sur `main` ici |
|---|---|---|
| `ventes…test_moteur_golden_legacy.MoteurGoldenLegacyTests.test_render_html_for_identique_au_golden` | le HTML de référence diffère au segment 3 ; cause exacte non trouvée | oui |
| `ventes…test_split_devis_solar.RenduHtmlSolarTests.test_empreintes_html_identiques` | empreintes du même HTML ; cause exacte non trouvée | oui |
| `calepinage…test_acal_liste_forme.TriParTitreAfficheTest.test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents` | ordre alphabétique de ma base (C.UTF-8), cause probable | oui |
| `calepinage…test_acal_empreinte_imprimee.MigrationRecalculTest.test_devis_sans_document_suit_son_calepinage` | migrations désactivées dans mon installation | non rejoué |
| `calepinage…test_acal_empreinte_imprimee.MigrationRecalculTest.test_migration_recalcule_et_reverse` | même raison | non rejoué |
| `ventes…test_acal_supprimer_fichier_toiture.SupprimerFichierToitureTest.test_supprime_l_objet_depose` | mon faux stockage de fichiers ne supprime pas l'objet | non rejoué |

**F5, un test seul suffit-il au « fini quand » ?**

| Tâche | Réponse |
|---|---|
| ACAL890 | **Oui, écrit** (924be9016f, e940cd4f39). Clause par clause plus haut |
| ACAL1219 | **Oui, déjà là** (la tâche est dans `PLAN_AUDIT_MOTEUR.md`). Clause par clause plus haut |
| ACAL2060 (code) | **Oui, déjà là** : `InstantRetraitCoupuresTests` (posé une seule fois) et `test_annexe_avant_et_apres_la_pose_de_l_instant_reel` (aucune date dans le code), rejoués verts. Le comptage en production reste à montrer |
| ACAL1426 | Non : il faut les 8 images de référence, faites sur la machine de la CI. Elles n'existent pas dans le dépôt |
| ACAL384 | Non : mêmes images, à relire à l'œil |
| ACAL1286 | Non : six essais de bout en bout à passer sur la pile. Et la ligne du plan demande 33 contrôles et 6 tailles de texte, alors que la base ratifiée est 34 et 7 (D-ACAL-291, D-ACAL-306) : texte à réécrire |
| ACAL2147 | Non : elle attend que Reda ait vu la liste |

## E1, E2, E3 (liste du 28/12)

Cloud B avait déjà fait l'essentiel d'E1 et d'E2, réuni dans `dev-lot93` (70b26893b1, 2e4ff48674). J'ai fusionné `dev-lot93`, vérifié clause par clause et ajouté ce qui manquait.

**E1, ACAL853 (4a396b8c64).** Clause : « deux pans ⇒ le Total est la somme des zones, la zone active y entre avec le kWh de sa carte ».

| Demandé | État |
|---|---|
| la carte lit `par_pan` pour la zone active | fait par cloud B |
| somme des zones = total au kWh près | test ajouté (8 300,3 + 3 800,1 et 12 100,4) |
| `p50_kwh` vide ⇒ « simulation à refaire » | manquait : la carte disait « — » ; fait, test rouge puis vert |

- Si la case a déjà une raison plus précise, elle reste. Tant que le serveur n'a pas répondu, « — » reste.
- Modifications non enregistrées : fait depuis, voir F2.
- La première clause (les 182 modules de T1-S1-005) n'a pas été rejouée ici.

**E2, ACAL1917 (b600c16416, puis 59cde503a7).** Les deux cartes et « Pose actuelle » disent « ce pan » dès qu'un autre pan porte des panneaux. « Le plus de panneaux » dit le site entier, sans mention, quand le serveur donne ce total. La maquette ne montre qu'un seul pan et n'écrit aucune portée : la règle « ce pan » vient de votre consigne. J'ai ajouté le test de « Couvrir la facture », qui n'en avait pas ; il est rouge sans la mention. `L92P-ACAL1917.md` relue depuis : voir F3.

**E3, ACAL2148 : question à poser à Reda.**

> Quand le calepinage n'a pas simulé de batterie, d'où vient le chiffre « avec batterie » du devis ?
> A. Le devis garde son propre calcul, et le dit. Les 215 brouillons concernés (sur 218 avec batterie, copie du 26/12) gardent leur chiffre ; il passe à celui du calepinage dès que la batterie y est simulée.
> B. Le calepinage seul. Ces 215 brouillons n'ont plus de chiffre « avec batterie » tant que leur calepinage n'est pas simulé avec cette batterie.
> Dans les deux cas, les devis envoyés ou signés ne changent pas.
> Recommandation : A, car B vide 215 brouillons d'un coup ; le « fini quand » d'ACAL2148 dirait alors « lit le calepinage dès qu'il a un bilan de batterie ».

**Contrôles E1 et E2** : outil du toit 61 fichiers, 2 746 tests ; atelier 40 fichiers, 1 711 tests, puis `EtapeToit.toitVide` rejoué avec le test ajouté, 32 ; lint du frontend et types du site verts. Rien n'a été regardé à l'écran.

## G1, générateur de devis : recherche au serveur (b740bd114e)

| Lectures leads + clients | Avant | Après |
|---|---|---|
| Ouverture vierge | toutes les pages (45 relevées sur l'essai) | 0 |
| `?client=` | toutes les pages, plus le client | 1 |
| `?lead=` avec client lié et e-mail | toutes les pages | 10 au plus, borné par le test |
| Une recherche | déjà au serveur pour le client, rien pour le lead | 1 par saisie arrêtée (200 ms), 20 résultats |

Comptes « après » relevés par les tests, pas encore sur la pile d'essai.

**Ce qui se servait de la liste entière, et ce qui le sert maintenant** (`generator/hooks/useFichesLeadClient.js`) :

| Usage | Désormais |
|---|---|
| Choix du lead, choix du client, organisme financeur | recherche `?search=` de la liste, bornée à la société |
| Lead de `?lead=`, client de `?client=`, brouillon local restauré, client lié au lead | lecture par identifiant |
| « Client existant, même e-mail » | recherche sur cet e-mail |
| Lead ou client refusé à l'enregistrement | la fiche refusée sort du choix ; plus de rechargement complet |

- **« Chargement… » sans fin** : la fonction de recherche était recréée à chaque rendu, et le champ relançait sa recherche à chaque fois. Elle est maintenant stable.
- **Échec** : la liste affichée reste, avec « Réessayer » ; même chose pour une fiche lue par identifiant (« Lecture impossible : le lead. »). Une panne n'est plus dite « Lead introuvable ».
- **Tests** : `DevisGenerator.selecteurAncien.test.jsx` (lead hors de la première page, échec d'une recherche, échec du lead d'arrivée, nombre de lectures). `src/pages/ventes src/features/ventes src/ui src/pages/crm` : 292 fichiers, 3 105 tests, tous verts après reprise de fcdc136b47.
- **21 instantanés relus écart par écart.** Attendus : le champ lead et l'organisme financeur sont devenus des champs de recherche, les numéros des champs suivants avancent d'un, les lectures par pages disparaissent. Un seul geste change vraiment, « lead/client » : l'ancien double ne renvoyait aucun client exploitable, donc le geste n'en choisissait aucun ; il en choisit un, d'où le profil du site et les prix de ce client en plus.
- **Vu, non corrigé** : choisir un client sans lead lit deux fois son profil de site (`useLeadClientEcran.js:162` et `:173`), déjà le cas avant.

## R1 et R2, jugement de l'onduleur sur la page du devis (2fec7e4703, 34b44ed2ef)

| `calepinage_du_devis`, onduleur à 3,5 % | Avant | Après |
|---|---|---|
| Calculs du résultat | 12 | 2 |
| Durée | 0,47 s | 0,13 s |
| Requêtes SQL | 187 | 59 |

- **Vos 30 calculs** : ils viennent d'un banc à doubles (30 relectures). Rejoué dans le test : 30 relectures donnent 2 calculs. Sur la vraie page : 12 sans la mémoire, 2 avec, à une comme à deux options.
- **Cause** : l'ombrage et le productible sont relus par plusieurs chemins, chacun sur sa propre lecture du calepinage. La mémoire existante ne reconnaît que le même objet, donc ne servait jamais.
- **Correctif** : `publication_unique.py::une_publication_par_dossier`, ouverte par `ecart_avec_onduleur` seulement. Même identifiant, mêmes champs, même contexte de lecture ; une publication abrégée n'en sert jamais une complète ; chaque relecture reçoit sa copie ; tout est relâché à la sortie.
- **Tests** (`test_acal_ecart_devis.py`) : `test_lot93_la_page_du_devis_calcule_le_resultat_trois_fois_au_plus` (réponse identique octet pour octet avec et sans la mémoire), `…_la_memoire_de_l_appel_ne_sert_ni_partiel_ni_dossier_change`.
- **R2** : six lectures laissent passer `RecursionError` ; `…_une_boucle_traverse_les_lectures_du_cycle`, un cas par site. Conséquence voulue : une boucle future donnera une erreur visible au lieu d'une page sans fin.
- `Ran 68 tests, OK` sur ce module.

## Récursion ventes ↔ calepinage

- **Déjà en production.** Lu par `git show origin/main:<fichier>`, chaque maillon y est : `calepinage/services/electrique.py:2052` (`cles_ecart_devis`), `ecart_devis.py:114` (`devis_lie_et_pose`), `equipements.py:262` (`ecart_du_devis_lie`), `ventes/domain/choix_article.py:141` (`bloc_frais`), `ecretage_onduleur.py:173` (`empreinte_entrees_du_devis`), `entrees.py:380` (`perte_ombrage_du_devis`), `ventes/horaire/ombrage.py:52` (`ombrage_servi`) et `productible_pose.py:228` (`productible_pose_servi`), `calepinage/selectors.py:1332` et `selectors_devis.py:180` (`resultat_servi`), qui revient au premier. Le lot 92 l'aggrave : son jugement des simulations passe par ce chemin pour chaque dossier simulé.
- **Pourquoi elle ne finit pas** : les lectures traversées avalent `RecursionError` et passent à la suivante, donc l'arbre repart à chaque niveau.
- **Correctif** : une seule publication croisée par calepinage à la fois ; la relecture du même calepinage se fait avec `publication_croisee=False`. L'enveloppe vit dans `calepinage/services/publication_unique.py`, car `electrique.py` ne doit plus grossir.
- **Second chemin vu par le détecteur**, fini à deux niveaux : résultat → conception → options → onduleur du devis → câblage de la pose → résultat. La même garde le couvre.

| Exigence | Preuve |
|---|---|
| Reproduit la boucle, rouge puis vert | `test_acal_ecart_devis.py::EcartDevisTest::test_lot92_l_onduleur_du_devis_juge_ne_relit_pas_le_resultat_sans_fin` (en base ; sans la garde, arrêt à la 41e lecture) et `…::test_lot92_une_publication_croisee_par_calepinage_a_la_fois` (sans rendu) |
| Aucun chiffre servi ne change, phrase d'écrêtage servie | Même test : « écrête 12,3 % » servie ; ombrage et productible lus par le devis égaux avant et après |
| Un dossier ne tient jamais la tâche | `juger` abandonne un dossier au bout de 30 s et passe au suivant ; `test_api_liste.py::FraicheurListeEtResultatTest::test_lot92_un_dossier_sans_fin_ne_tient_pas_la_tache`. Limite : l'alarme ne se pose que dans le fil principal (Celery « prefork », commandes) |
| F1 | `calcul_en_cours` était déjà attendu ; la différence est `refus_objet`, « Facture mensuelle (MAD/mois) », voulue par W1. Test mis à jour |
| F2 | `getattr(devis, 'roof_layout', None)` dans `brouillons.py` ; test inchangé |
| Suites entières | Voir « Contrôle » |

## W0 et S5, mémoire des processus

Mesuré sur la base d'essai par le vrai serveur gunicorn, `--preload`, 1 processus et 4 fils (Mo).

| Étape | Total | Processus | dont propre |
|---|---|---|---|
| Départ | 311 | 288 | 29 |
| Leads par 200 | 525 | 372 | 243 |
| Devis par 200 | non noté | 422 | 296 |
| PDF | non noté | 691 | 550 |
| Fin du second tour des mêmes routes | non noté | 705 | 564 |

- **Pas de fuite vue** : palier au second tour. Ce qui grossit : la première grande page, puis les moteurs PDF chargés dans chaque processus. Rien n'est rendu au système.
- **Correctif, 728604ff37** : le maître charge les moteurs PDF, puis `gc.freeze()` sort son code des visites du ramasse-miettes, qui le recopiait dans chaque processus. Essai court comparable : part propre finale **493 → 389**, total 782 → 719 ; après la première page de leads, 236 → 111 (gel seul). Mesuré avec un essai équivalent piloté par variable, pas remesuré sur le commit. Test : `core/tests/test_health.py::…::test_lot93_la_memoire_du_maitre_reste_partagee`.
- **Recyclage, à appliquer par vous** (`docker-compose.prod.yml`, l. 135-136), décidé par le fondateur le 03/11 (D-JPB-4), toujours à zéro dans le dépôt :

```diff
-      --max-requests ${GUNICORN_MAX_REQUESTS:-0}
-      --max-requests-jitter ${GUNICORN_MAX_REQUESTS_JITTER:-0}"
+      --max-requests ${GUNICORN_MAX_REQUESTS:-300}
+      --max-requests-jitter ${GUNICORN_MAX_REQUESTS_JITTER:-60}"
```

- **Pile d'essai** : deux processus à environ 600 Mo dépassent son plafond de 1,1 Go. Il lui faut `--preload`, ou un seul processus, ou plus de mémoire.
- **Caches des lots 90 et 91** : aucun ajouté sans borne. Un ancien l'était (séries météo rangées) : borné à 2 000 (19dae0e6b7).
- **Était-ce la boucle ? Oui pour la croissance sans fin, non pour le poids de départ.** Mesuré dans un seul processus, sur le dossier du test qui bouclait :

| | Durée | Calculs | Mémoire avant → après |
|---|---|---|---|
| Avec la garde, 3 lectures | 0,1 s chacune | 4 | 360 → 361 Mo |
| Sans la garde, 1re lecture | coupée à 150 s | 6 901 | 361 → 446 Mo |
| Sans la garde, 2e lecture | coupée à 150 s | 6 625 | 446 → 520 Mo |

  Chaque lecture qui boucle ajoutait donc 74 à 85 Mo en 150 s, jamais rendus, un cœur occupé et des dizaines de Mo de journal. Le poids de départ et celui des moteurs PDF (tableaux ci-dessus) ont été mesurés sans boucle : le correctif 728604ff37 et le recyclage restent utiles. Le lien avec les 2,87 Go de production reste une déduction : rien n'y a été mesuré.
- Non mesuré : vignettes (404 dans la base d'essai). Vu une fois, non étudié : une erreur 500 sur la liste des produits (1 sur 200).

## W1, U1, U3, U4

- **W1** (e86a7bee3d) : le refus cite « Facture mensuelle (MAD/mois) » ou « Facture Hiver (MAD/mois) » selon la case (fondateur 27/12/2026, L5F-198). La facture de deux mois, qui a un autre libellé à l'écran, n'est pas couverte.
- **U4** (d939a6b6a6) : le kit d'un toit incliné suit les panneaux à la révision. En pompage et C&I, la structure ne change pas, mais c'est dit : « la quantité reste à 12 alors que les panneaux passent de 12 à 16, à vérifier ».
- **U3** : « Coffret DC 2 strings » part avec l'ancien matériel. L'article « asfsa » reste : dans le doute, la ligne reste.
- **U1** : borne du cache des séries, ci-dessus.

## À rejouer

Parcours écrits d'après le code et les fiches de preuve des lots 90 et 92. **Je ne les ai pas joués** : je n'ai pas la copie anonymisée. `…/` = `/api/django/calepinage/calepinages/`. « Résultat » = `GET …/<id>/resultat/`.

Dossiers, d'après ces fiches : 853 et 984 simulés (984 incomplet) ; 992 simulé, devis 834 envoyé ; 737 lié à un devis brouillon ; rien de précis sur 925 et 763. À vérifier d'abord sur chacun : « Résultat » rend `simule: true` et `simulation_perimee: false`.

| Tâche | Fini quand (texte actuel) | Parcours | Conclusion |
|---|---|---|---|
| **ACAL2024** | taux lus de la conception rangée, sauf sans batterie avec simulation à jour ; tuile « De la consommation » = part couverte par la pose simulée, avec sa définition ; verdict de batterie sans `bilan_autoconsommation` ; plus petit nombre de panneaux lu dans la simulation rangée | 1. « Résultat » de 737 : lire `autoconsommation.energie`, `taux_couverture`, `part_consommation`, `part_definition`. 2. Étape Résultats : la tuile = `part_consommation` si servie, sinon `taux_couverture`. 3. `POST …/737/balayage/` avec `{"objectif": {"critere": "couverture", "cible_pct": 50}}`, puis suivre `moteur/resultat/<job_id>/` | Tenue si tuile = `autoconsomme_kwh` ÷ `consommation_kwh` (« 100 % » dès 99,5 %), si `part_consommation` vient avec `part_definition`, et si le balayage rend un nombre sans relancer de simulation. Le verdict de batterie se prouve par `test_calx188_batterie.py`, pas à l'écran |
| **ACAL1612** | « Dans la durée » sans taux que la simulation n'a pas servi, et qui dit pourquoi il se tait ; à puissance égale, « Production estimée » = P50 suivi de « · simulation » | 853 puis 984, mode Expert, étapes Toit, Panneaux, Résultats, 1440 × 900. Comparer à `production.total.p50_kwh` | Déjà vu au lot 92 : 853 « 12 288 kWh/an · simulation », aucun taux. Sur 984 la mention lue était « (borne haute …) » : juger la seconde clause sur 853 |
| **ACAL2025** | deux fonctions supprimées ; lecteurs de `conception_retenue_du_devis` limités à la liste ; seule exception, l'onduleur du devis lié | Clauses de code : `test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest`. À l'écran, sur VOTRE copie d'un dossier avec devis brouillon : noter `cible` (`GET …/<id>/design-context/`) et `materiel` (`GET …/<id>/entree-electrique/`) ; ajouter 2 panneaux à la ligne du devis ; relire ; recharger l'atelier | Tenue si `cible` et le module n'ont pas bougé. L'onduleur ne bouge que si la conception n'en désigne aucun |
| **ACAL2173** | page de 50 lignes en moins de 5 s ; aucune mise en file par la lecture | Après `juger_simulations_rangees --appliquer` : `GET …/?page_size=50&page=n`, pages 1, 5, 12, trois fois. Noter la longueur de la file Celery avant et après. Puis la liste à 1440 × 900 et 390 × 844 | Vitesse déjà tenue au lot 92 (1,3 s au pire). Reste : la file ne grandit pas, et une ligne marquée périmée l'est aussi une fois ouverte |
| **ACAL935** | « À compléter : N points » au cadre et au résumé ; jamais « indéterminé » ni « conforme ». D-ACAL-378 : deux comptes, chacun nommé | Dossier « à compléter » (984 avait 2 points électriques au lot 92) : cadre « Générer le devis » (`cal-devis-indetermine`), puis Panneaux, Expert, « Affectation des chaînes » (`cal234-verdict-etat`) | Tenue si le cadre dit « N points (toutes les étapes) » et le résumé « N points (électrique) ». Deux nombres différents sont voulus |
| **ACAL1219** | recalage de la facture dit à l'écran du générateur ; rien au PDF | Lead résidentiel, hiver 900 MAD, été 1 300 (2386, devis 995). 1. `GET /api/django/ventes/devis/995/etude-params/` : `etude_horaire.detail_consommation.montants_dans_un_saut` doit être rempli, sinon le silence du PDF ne prouve rien. 2. Générateur sur ce lead, carte « Aperçu de la Simulation ». 3. `/proposal` du devis | Tenue si l'écran dit « Facture d'hiver déclarée 900 MAD : ce montant tombe entre deux tranches du tarif … » et si le PDF ne le dit pas. Le générateur est resté sur « Chargement des données » au lot 92 : attendre la fin |
| **ACAL2149** | la commande imprime les devis touchés sans rien écrire ; **la liste est montrée au fondateur** | Sur la copie : `python manage.py lister_devis_deux_productions --company-id <id> > devis.csv 2> resume.txt`. Relever la file Celery avant et après | 1re clause jouable. **Non cochable sans que Reda ait vu la liste.** Le 26/12 la copie rendait 9 lignes sans aucun chiffre futur, faute de simulations : rejouer après simulation |
| **ACAL2060** | retrait à un instant posé une fois par le déploiement ; aucune date écrite pour les coupures 4 et 7 ; question de `RETRAIT_COUPURES_LE` posée | `python manage.py acal_dryrun_coupures_signature --company <id>`, avant et après un redémarrage du serveur. PDF avec annexe technique d'un devis envoyé non signé | Tenue si « instant réel du retrait » est posé et ne change pas au redémarrage, et si le devis non signé prend le schéma actuel. Question déjà répondue (D-ACAL-389), qui demande un comptage **en production** |
| **ACAL487** | réglage de l'heure et du mois qui déplace le soleil et les ombres ; chiffres inchangés | **Impossible sur l'ERP d'essai seul** : la page publique est le site Astro (`apps/web`). Le servir contre l'API d'essai, ouvrir le lien d'un devis avec toit 3D, bouger le mois puis l'heure, à 390 × 844 et 1440 × 900 | Tenue si les ombres bougent et si aucun chiffre ne change |
| **ACAL2147** | production vue par le client = celle du rapport d'étude partout ; **liste montrée au fondateur avant la construction** | Devis brouillon d'un dossier simulé (737) : production annuelle à Résultats, au rapport d'étude, au devis, au PDF et à la page client. Puis 992, devis 834 envoyé | 1re clause tenue si les cinq chiffres sont égaux et si le devis 834 garde le sien (12 668 kWh). **La 2de ne peut plus l'être telle qu'écrite** : le code est déjà là |
| **ACAL2148** | le moteur du devis ne simule plus l'option batterie et lit le calepinage ; **liste montrée au fondateur** | `python manage.py lister_devis_batterie_unique --company <id>`. Puis un brouillon dont `etude_horaire.batterie_servie` existe (`etude-params/`) : comparer autoconsommation et économies « avec batterie » au devis, à la page client et à l'atelier | Le 26/12, 215 brouillons sur 218 disaient « le calepinage ne sert aucun bilan de batterie » : ils gardent le calcul du devis. **Sans un calepinage simulé avec batterie, il n'y a rien à comparer** |

**ACAL2147 et 2148, ce qui reste à construire après la liste : rien pour 2147.** Livré au lot 69 (75a725afe6). Pour 2148 (8b8a4a01a4 et suite), une réserve : quand le calepinage n'a pas de bilan de batterie utilisable, le devis garde son propre calcul et le motif est rangé dans l'étude. La lettre du « fini quand » (« ne simule plus de son côté ») n'est donc pas tenue dans ce cas. Je ne retire pas ce repli : le devis n'aurait plus aucun chiffre « avec batterie », et c'est à Reda d'en décider. J'ai corrigé les sources de D-ACAL-310 et 311, qui disaient encore « rien construit ».

**Pour l'objectif de 10 coches**, les plus proches : ACAL1612, 2173, 935, 2025, 2024 et 1219. Avec ACAL2170 et 464, cela fait 8. ACAL2060 serait la 9e : ses trois clauses sont tenues par le code et les tests, il manque le PDF regardé ; à vous de dire si le comptage en production demandé par D-ACAL-389 bloque la coche. La 10e ne peut pas venir de cette liste sans le site public (ACAL487) ou sans Reda (ACAL2149) ; à chercher sinon du côté des écrans de cloud B. ACAL2147, 2148 et 2149 attendent que Reda ait vu la liste.

## Réponses du fondateur du 28/12, inscrites (90db741d4d)

Documents seuls ; aucune tâche cochée. Gardes `check_decisions`, `check_acceptation`, `check_ancres_taches`, `check_taches_cablage`, `check_plan_taches_mixtes`, `check_ownership` : vertes.

| Point | Où | Fait |
|---|---|---|
| Textes d'ACAL2024, 1612, 2025 | D-ACAL-396 | Réécrits comme proposé plus bas |
| ACAL1951 | D-ACAL-397 | Fermée sans coche : « BLOCKED: sans objet — … remplacée par … ; ne pas construire », comme ASAV72 et AFAC35 ; « remplacée, non prouvée à l'écran » y est écrit |
| ACAL1806 et 1839, test utilisateur | D-ACAL-398 | Clause retirée ; ce qui reste dû est écrit dans l'état de la tâche |
| ACAL1809 | D-ACAL-328 | Confirmée |
| ACAL1917 | D-ACAL-393 | Confirmée ; note sur la tâche, qui reste ouverte |
| Révision, ligne en double | D-ACAL-399 | Rien à construire |
| Écrans « à la maquette » | D-ACAL-400 | FIDÈLE seulement ; les huit lignes ne sont pas touchées |

**Ajouté ensuite (95bca3183f)** : test utilisateur retiré aussi d'ACAL1726 et 1834 à 1838, extension notée « à confirmer » dans D-ACAL-398 ; écart admis avec une conception à batterie dans la preuve d'ACAL2024.

## N1, passe de nuit des verdicts (013c55cbf1)

- **Avant** : coupée à 25 minutes, elle repartait du premier dossier ; les derniers n'étaient jamais rejugés.
- **Maintenant** : elle reprend après le dernier dossier vu, et fait le tour. Les premiers traités sont donc ceux vus il y a le plus longtemps. Un dossier trop long ou illisible compte comme vu, sinon il reviendrait en tête chaque nuit.
- **Plusieurs sociétés** : chaque nuit commence par la société d'après, pour qu'une grosse société ne prive pas les autres.
- **« Jamais jugés d'abord »** : pas de passage en tête séparé. Un dossier qui échoue à chaque fois resterait « jamais jugé » et prendrait la place des autres toutes les nuits. Le tour les atteint tous.
- **Aucune migration** : le repère est gardé en cache 30 jours. Cache vidé, la passe repart du premier, une fois.
- **Limite** : si un tour demande plus de 50 minutes, il faut plus de deux nuits.
- **Test** : `test_calx390_budgets_requetes.py::LignesLuesUneFoisTest::test_lot93_deux_nuits_coupees_couvrent_tous_les_dossiers`, rouge sans la reprise. Module entier : voir « Contrôle ».

## R1, le cas à 30 calculs du vérificateur (47192fad37)

`ecart_avec_onduleur` appelé directement, onduleur jugé à 3,5 % : **2 calculs, 12 sans la mémoire, même phrase**. Même compte par la page du devis. Les 30 venaient d'un banc à doubles : 30 lectures y donnent 2 calculs, l'un partiel, l'autre complet. Tests : `test_acal_ecart_devis.py::EcartDevisTest::test_lot93_la_page_du_devis_calcule_le_resultat_trois_fois_au_plus` et `…_la_memoire_de_l_appel_ne_sert_ni_partiel_ni_dossier_change`.

## ACAL1253 et ACAL1606 : ce qui se prouve sans réseau, et le reste

Rejoués le 28/12 avec `test_acal_ecart_devis` : Ran 187 tests, OK. Rien à écrire de plus hors réseau.

| Tâche | Prouvé sur une réponse enregistrée | Clause qui exige un appel réel |
|---|---|---|
| ACAL1253 | Copie relue : même onduleur, marqué « repris de l'original » ; original et copie simulés sur la même météo : même P50 (`test_acal_regle_de_copie.py`, `…test_acal1253_relire_la_copie_…` et `…test_lot90_la_copie_reprend_…`) | « la copie du calepinage 9 simule avec son onduleur et ne gagne plus 1,9 % » : ce dossier-là, une vraie simulation |
| ACAL1606 | La perte envoyée exclut les étapes que PVGIS modélise (`test_la_perte_envoyee_exclut_iam_et_thermique`) ; le poste principal est nommé (`test_au_dela_de_la_tolerance_…`, `test_acal1606_…`) | « la tuile du calepinage 1898 n'affiche plus + 17,3 % » : une vraie simulation et l'écran |

La phrase « à pertes système égales » d'ACAL1606 est périmée : ACAL1933 l'a remplacée.

## Tri des tâches ouvertes, côté serveur

55 tâches ACAL ouvertes dans `docs/plans` (`dev-lot92`, 28/12), dont 12 avec des fichiers serveur. **Aucune n'attend de code ou de test que je puisse écrire maintenant** : je n'en marque donc aucune OUI.

| Tâche | Ce qui manque encore | Faisable par moi maintenant |
|---|---|---|
| ACAL464 | rien ; vous la cochez | NON |
| ACAL1219 | décision déjà prise (écran seulement) ; ligne à fermer | NON |
| ACAL1253 | preuve à l'écran, météo réelle | NON |
| ACAL1606 | preuve à l'écran, météo réelle ; phrase du plan à réécrire | NON |
| ACAL1951 | remplacée par ACAL2012 et ACAL2025 (D-ACAL-255) ; ligne à fermer | NON |
| ACAL2024 | décision sur le texte, puis preuve à l'écran | NON |
| ACAL2025 | décision sur le texte, puis preuve à l'écran | NON |
| ACAL2060 | geste en production : `acal_dryrun_coupures_signature` ; PDF à regarder | NON |
| ACAL2147 | geste en production (la liste d'ACAL2149), puis accord du fondateur ; preuve à l'écran. Le code est écrit (lot 69) : la mention « rien n'est construit » est périmée | NON |
| ACAL2148 | même chose, avec `lister_devis_batterie_unique --company <id>` | NON |
| ACAL2149 | geste en production, liste à montrer au fondateur | NON |
| ACAL2173 | rien d'après moi : page de 50 lignes en 1,3 s au pire (`lot92/preuves/L92J-ACAL2173.md`), aucune mise en file (`test_une_page_de_50_lignes_tient_le_plafond_sans_composer_ni_mettre_en_file`, rejoué vert). À vous de cocher | NON |

**ACAL2147 et ACAL2148, à savoir** : le plan demande la liste « avant la construction », mais le code est déjà dans le dépôt et ne concerne que les brouillons. C'est donc un contrôle après coup.

Les 43 autres n'ont aucun fichier serveur : ACAL351, 384, 487, 490, 700, 853, 890, 935, 1031, 1254, 1286, 1287, 1302, 1307, 1312, 1314, 1327, 1346, 1347, 1426, 1449, 1554, 1612, 1673, 1720, 1726, 1757, 1806, 1809, 1833 à 1839, 1841, 1917, 1975, 2028, 2029, 2088, 2170.

## S3, S4 et tâches du plan

Rejoué ensemble avant la fusion de la récursion : **Ran 396 tests, OK**. « En direct » : seul un essai à l'écran peut le prouver.

| Tâche | Clause | Preuve | Manque |
|---|---|---|---|
| ACAL2149 | Lister en lecture seule | `lister_devis_deux_productions --company-id <id>` ; `test_acal_ecart_devis.py::EcartDevisTest::test_lot69_liste_des_devis_deux_productions_lecture_seule` ; base d'essai : 0 ligne | Passage en production et liste montrée au fondateur ; ACAL2147 et ACAL2148 l'attendent |
| ACAL2170 | Écran | CI de 0766a52ae3, job 161378517222 : `calepinage-mesures-hauteurs.spec.js:102:1` « ✓ … Lot 69 (a) … (23.5s) » | Rien |
| ACAL464 | Rendement à 200 W/m² égal à pvlib | `test_calx162_niveau_irradiance.py::test_acal464_rendement_a_200_egale_singlediode_de_pvlib` | Interrupteur éteint par défaut (D-ACAL-305) ; mention GATED périmée |
| ACAL464 | Fiche incomplète : chaque champ manquant nommé | `…fiche_incomplete_nomme_chaque_champ_manquant` | |
| ACAL2024 | Verdict batterie sans second bilan | `test_calx188_batterie.py::test_acal793_faits_de_deux_jours_connus` | En direct (ACAL2029) |
| ACAL2024 | Plus petit nombre de panneaux lu dans la simulation rangée | `test_conso_couv_auto.py::test_acal835_balayer_objectif_lit_la_simulation_stockee` | |
| ACAL2025 | La conception ne lit pas les lignes du devis | `test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest`, 3 tests | En direct |
| ACAL2060 | Compter en lecture seule | `acal_dryrun_coupures_signature` ; base d'essai : 41 non signés, 0 cas limite ; `test_acal_dryrun_inclinaison_20.py` et modules voisins, 97 OK | Comptage en production, PDF en direct |
| ACAL487 | Heure et mois déplacent soleil et ombres, aucun chiffre calculé | `apps/web/tests/propositionViewerFull.test.ts`, 89 verts | Écran public en direct ; mention GATED périmée |
| ACAL1253 | La copie relue donne le même onduleur et la même production | `test_acal_regle_de_copie.py` : `RegleDeCopieTest::test_acal1253_…` et `OnduleurReprisCheminReelTest::test_lot90_la_copie_reprend_…` | En direct, PVGIS en panne |
| ACAL1606 | Pertes envoyées sans doublon, poste principal nommé | `test_calx195_validation.py` : `test_la_perte_envoyee_exclut_iam_et_thermique`, `test_au_dela_de_la_tolerance_le_poste_principal_est_nomme`, `test_acal1606_…` | En direct ; phrase de la tuile remplacée par ACAL1933 |
| ACAL1286 | | | Un passage de nuit vert |
| ACAL1346 | | | Safari (ACAL988) |
| ACAL1347 | | 184 ms mesurées contre 216 à 240 | Une décision |
| ACAL384, 1426 | | Le contrôle visuel du 27/12 a réussi | Aucune image de référence rangée |
| ACAL1917 | | D-ACAL-393 | La partie PVGIS, source en panne |
| ACAL351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028, 2029 | Essai en direct | Aucun test ne peut les prouver | L'essai |

### Clauses mot pour mot, relues le 28/12

| Tâche | « Fini quand » du plan | Verdict |
|---|---|---|
| ACAL2149 | « `manage.py lister_devis_deux_productions --company-id <id>` imprime les devis touchés sans rien écrire et que la liste est montrée au fondateur » | 1re moitié tenue : `test_acal_ecart_devis.py::EcartDevisTest::test_lot69_liste_des_devis_deux_productions_lecture_seule` (aucune écriture, aucune tâche en file). 2de moitié : la liste de production reste à montrer |
| ACAL2170 | « un spec e2e vert mesure que le graphique garde sa hauteur et que les noms de mois restent au-dessus du pied » | Tenue : `calepinage-mesures-hauteurs.spec.js`, « Lot 69 (a) », vert en CI (job 161378517222). Le `test.fixme` cité par le plan n'existe plus |
| ACAL464 | « sur une fiche complète, le rendement relatif à 200 W/m² égale celui de `pvlib.pvsystem.singlediode` appelé dans le test, et que toute fiche incomplète omet l'étape en nommant chaque champ manquant » | Tenue par les deux tests ci-dessus. Les deux champs existent dans `apps/stock` : la mention GATED est périmée |
| ACAL2025 | « `conception_retenue_du_devis` n'est lu que par `ecart_devis`, `selectors_calepinage.py` et les lectures du devis REÇU par le client […], jamais comme source du calepinage, seule exception : `devis_apercu.onduleur_du_calepinage_lie` » | Tenue sur le fond, pas à la lettre : trois lecteurs de plus, texte proposé ci-dessous |
| ACAL2060 | « le retrait lit un instant posé une fois par le déploiement, qu'aucune date de retrait n'est écrite dans le code pour ces deux coupures et que la question de `RETRAIT_COUPURES_LE` est posée à l'orchestrateur avec sa cause lue » | Code tenu : `regles_calcul.py::instant_retrait_coupures_schema`. Comptage : `acal_dryrun_coupures_signature`, en lecture seule ; à jouer en production (D-ACAL-389) |
| ACAL487 | « la visionneuse expose un réglage de l'heure et du mois qui déplace le soleil et les ombres, les chiffres affichés restant ceux que la page reçoit déjà du devis » | Tenue par `propositionViewerFull.test.ts` ; reste l'essai sur la page publique |

**Les trois lecteurs d'ACAL2025** ne choisissent rien pour le calepinage, je les garde :

- `selectors.py::_module_du_devis` juge un devis avec le module de CE devis, si aucun n'est désigné.
- `presentation_compacte.py::_production_du_devis_lie` imprime la production du devis lié, sous sa référence.
- `lister_devis_deux_productions.py::_lignes_du_devis` est la commande de liste d'ACAL2149.

La liste des lecteurs est figée par `test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest::test_lot90_les_lecteurs_du_devis_retenu_sont_ceux_de_la_tache` : un lecteur de plus le fait rougir.

### Lignes du plan à réécrire (texte exact proposé, à trancher)

**ACAL2024**, titre et « fini quand » :

> ACAL2024 — **Retirer le second bilan d'autoconsommation du calepinage sur le chemin lead ; fini quand, pour un calepinage de lead, les taux servis viennent de la conception rangée, sauf résidentiel sans batterie dont la simulation horaire est à jour (D-ACAL-324) ; que la tuile « De la consommation » dit la part de la consommation couverte par la pose simulée, avec sa définition, et peut donc différer du taux d'une conception avec batterie ; que le verdict de batterie n'appelle pas `bilan_autoconsommation` ; et que le plus petit nombre de panneaux se lit dans la simulation rangée**

Dans « When… Then… », remplacer « les valeurs viennent du bilan de la conception, aucun appel de `bilan_autoconsommation` n'a lieu pour ce calepinage » par « les taux viennent de la conception ou, sans batterie, de la simulation à jour ; `bilan_autoconsommation` n'est appelé que par cette simulation (`etapes/autoconsommation.py`, `cible_couverture.py`) ». Retirer de la mention BLOCKED les « deux clauses ARRÊTÉES » : elles sont livrées, reste la preuve en direct (ACAL2029).

- **Pourquoi** : la tuile divise les kWh solaires consommés sur place par les kWh consommés, tous deux de la simulation rangée (`suppositions.py::avec_part_de_la_consommation`). Elle montre « 100 % » dès 99,5 %. Je n'ai pas rejoué le dossier où vous lisez 100 %.

**ACAL1612**, titre et « fini quand » :

> ACAL1612 — **Retirer la dégradation inventée de la colonne de l'atelier et faire du total celui de la simulation ; fini quand le bloc « Dans la durée » n'affiche aucun taux annuel que la simulation n'a pas servi et dit pourquoi il se tait, et que, avec une simulation à jour de la même puissance, « Production estimée » montre le P50 de la simulation suivi de « · simulation »**

Dans « Then », retirer « le total dit « estimation de l'atelier » avec […] « simulation : 5 131 kWh/an (écart − 15 %) » ».

- **Pourquoi** : aucun écart ne peut s'afficher, le total EST le chiffre de la simulation. Vu à l'écran sur 853 et 984 (`lot92/preuves/L92M-ACAL1612.md`), qui propose la même réécriture.
- **Tests déjà en place** : `zones.test.ts`, « ACAL1612 — bande sans taux inventé ; Total qui nomme la simulation », et `affichageErp.kwcSimulation.test.ts`. Pas rejoués aujourd'hui.

**ACAL2025** : après « état « reçu » de `pret_a_envoyer`) », ajouter « , et par les trois lecteurs qui jugent ou nomment le devis lui-même (`selectors::_module_du_devis`, `presentation_compacte::_production_du_devis_lie`, la commande `lister_devis_deux_productions`) ».

## Point 1, tests rouges ou instables

| Test | Verdict |
|---|---|
| `test_quote_engine_snapshot.TestQuoteEngineGoldenSnapshots.test_full_format_three_pages` | **Toujours rouge sur `main`** dans la passe de nuit (runs 52091236786, 51928766203 et sept autres), invisible car le travail est annulé. **Image refaite puis annulée** (68ae239c78) : voir « Image du PDF » |
| `test_moteur_golden_legacy…test_render_html_for_identique_au_golden` | Propre à mon installation : « ok » dans la passe de nuit (run 51766913902) ; ici rouge même au commit qui a posé la référence |
| `test_split_devis_solar.RenduHtmlSolarTests.test_empreintes_html_identiques` | Propre à mon installation : « ok » en CI (job 161336660622) ; même constat |
| `test_calx155_appels_pvgis…test_lot64_memes_appels_memes_chiffres…` | Rouge à chaque fois qu'il est joué seul : caches de températures partagés. Corrigé (c2bb74b67c, 9e5aee852b), module 58 OK |
| « ACON51 — géométrie + SVG d'un 4 × 500 » | Autre rouge de la passe de nuit sur `main` (run 52091236786), non traité |

## Image du PDF : commit annulé (68ae239c78)

Test : `apps.ventes.tests.test_quote_engine_snapshot.TestQuoteEngineGoldenSnapshots.test_full_format_three_pages`, page 3 du devis résidentiel (`residentiel_full_p3.png`, 893 × 1263 points). **Un des quatre écarts ne vient d'aucun commit, donc j'ai annulé l'image.**

| Ce qui a changé | Cause |
|---|---|
| « Prochaines étapes » : la visite technique, « Gratuite, sans engagement », passe avant la signature | f135522915, 03/12/2026, voulu par le fondateur |
| « barème ONEE/SRM » devient « barème national de référence » | ad518d8463, 26/11/2026, ACAL1221 (D-AMOT-10) |
| Le logo TAQINOR disparaît du centre du QR code | 0a34874414, 24/10/2026, APDF102 : le logo de la société, jamais celui de TAQINOR ; la société du test n'en a pas (lu dans le code) |
| La flèche de « Signez en ligne → » a une autre forme | **Aucun commit trouvé.** La police de secours de ma machine la dessine autrement. Avec les seules polices de l'image de production, je ne retrouve pas non plus celle de la CI |

- **Mesure** : 18,40 % des points diffèrent ici ; la CI relève 18,37 % (passes de nuit du 20 au 24/12) ; seuil 2 %. Les trois premières causes sont donc réelles aussi en CI.
- **Zones** (lignes de l'image, écarts nets) : 243 à 368, les deux cartes ; 385 à 472, bas des cartes et note de calcul ; 589 à 814, « Bon pour accord » ; 917 à 1038, bandeau et QR code ; 1111 à 1140, pied. Sous la ligne 385, tout descend de 8 à 9 points parce que la première étape tient sur deux lignes.
- **À faire** : `python manage.py update_pdf_baselines` dans l'image de la CI (`docs/TESTING.md`), pas chez moi. D'ici là, ce test reste rouge la nuit.

## Révision : devis envoyé ou signé, et montant annoncé (f9c150d96b)

- **Le devis envoyé ou signé ne bouge pas** : `test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests::test_lot93_le_devis_envoye_ou_signe_reste_tel_quel_quand_sa_revision_retire_une_ligne`. Statuts « envoyé » et « accepté » : lignes, prix, totaux, dates, étude et pose identiques avant et après ; la ligne « Rails de montage » ne manque qu'à la nouvelle version, un brouillon.
- **Le montant est annoncé avant d'ouvrir** : `reviserDevis.test.jsx`, « lot 93 (P2) ». La fenêtre dit « Retirée : Rails de montage », son motif, « Prix unitaire HT : 700,00 MAD » et « Total TTC : 53 400,00 → 52 600,00 MAD » (chiffres du test) ; rien ne s'ouvre avant la réponse.
- **Limite** : cette fenêtre vient APRÈS la création du brouillon. « Rester ici » n'ouvre pas la version mais ne la supprime pas. Un devis accepté pose d'abord une autre question, avant toute création, qui ne donne pas le montant. L'annoncer avant de créer demanderait un essai à blanc de la révision : à décider.

## ACAL853 : le serveur donne déjà un kWh par zone

Oui, rien à ajouter au serveur. **Pour cloud B** : `GET resultat/`, `production.par_pan[]` = `{pan, modules, kwc, p50_kwh, …}`. `pan` est le NOM de la zone (son `id` seulement si elle n'a pas de nom) : corrigé le 28/12, j'avais écrit l'inverse. La clé stable est dans `pose.pans[].cle`.

- **Somme des zones = total**, au dixième de kWh : `test_calx181_agregats.py::TableauxCoherentsTest::test_les_pans_somment_le_total` (deux pans posés, un vide), rejoué vert.
- `p50_kwh` est vide tant que la simulation n'est pas à jour ou que la météo ne couvre pas douze mois : l'écran doit alors le dire, pas calculer.
- L'étape Résultats montre déjà ce tableau (« Par pan », `PanneauProduction.jsx`). La carte Recommandation le lit aussi depuis le lot 93 (voir E1).
- La clause de la tâche ne demande pas un kWh par zone, mais « le Total est la somme des zones ».

## W2, libellé de la facture

**Fait** (2946a8a068). `libelle_champ_lead(champ, lead)` : case « été différent » cochée, « Facture Hiver (MAD/mois) » et « Facture Été (MAD/mois) » ; sinon « Facture mensuelle (MAD/mois) ». `societe.py::objet_du_refus` et `service.py::libelle_champ` lui passent le lead.

- **Test des deux cas sur les deux fonctions** : `test_pv78_conception_lead.py::…test_lot93_la_facture_porte_le_nom_du_champ_affiche_par_la_fiche`.
- **Contrat `conception_lead.json`** : aucune commande ne le régénère, c'est un texte écrit et jugé par `test_conception_lead.py`. Une ligne changée à la main.
- **« Facture été »** : aligné en « Facture Été » dans `domain/suppositions_ci.py` et `domain/creation_auto_residentiel.py`. Lu dans le code : ce sont des avis au vendeur, aucun texte du PDF client ne change.
- **Références du CRM (e)** : pas de commit, rien n'a bougé. Leur libellé vient de `crm/activity.py::TRACKED_FIELDS`, que je n'ai pas touché ; il changera avec la branche du CRM. `tests_scission_golden` : 19 tests, un seul rouge, propre à mon installation (migrations désactivées). `panneau_appel.py` et `leads_meta.py` : non touchés.
- **Conflit à prévoir** : la version de `l5-crm-fiche/s30b-nom-facture` appelle `activity.libelle_champ`, qui n'existe que sur cette branche ; la mienne s'en passe. À la fusion du CRM, garder la leur.
- **Non couvert** : « montant pour 2 mois » n'est pas enregistré sur le lead, donc ne peut pas être suivi.
- **Contrats d'import** : 22 tenus, 0 rompu.

## P1 à P6

| Point | État | Commit et preuve |
|---|---|---|
| P1 | Fait, sans changement de code | `d21e325351` n'est pas de moi : il range la tâche dans la file planifiée, que le même serveur lisait déjà. Ce qui corrige vos 34 et 3, c'est le jugement rangé, joué une fois par la commande ci-dessus. Que ce soit bien la cause de vos 37 dossiers n'est pas prouvé. Test : `test_calx390_budgets_requetes.py::…test_lot93_dix_dossiers_la_reprise_rend_a_la_liste_le_verdict_du_dossier_ouvert` (7adc31f008), vert dès sa première exécution : quatre périmés, deux jugés à tort, deux à jour, deux jamais simulés |
| P1, vignettes | Pas de nouvelle mesure | Déjà bornées au lot 92 (640 px, gardées 7 jours). L92J : réponse en 0,6 à 1,3 s, vignettes environ 10 ms après, le reste est le démarrage de l'ERP. Vos 5 à 20 s sous charge ne sont pas reproduites ici |
| P2 | Fait | a69df502a2. **C'est un double**, à retirer d'office (D-ACAL-387). La ligne restait parce que son article n'a pas de rôle, et « montage » la faisait prendre pour de la pose, d'où « Installation ». Recomposée : elle part, dite avec le kit. Gardée (quantité tapée à la main, ou version copiée) : l'avis nomme la structure. Tests : `test_err_qjr570_ligne_composee.py::…test_lot93_une_fixation_sans_role_fait_double_avec_le_kit_jamais_avec_la_pose`, `…test_lot93_une_structure_en_remplace_une_autre`. Le passage de 10 à 12 n'est pas reproduit |
| P3 | Fait | e94c45258a. Catalogue non lu : aucune ligne, motif sous le bouton, « Réessayer ». Vaut pour les trois marchés. `DevisGeneratorGoldenGestes.test.jsx`, « lot 93 (P3) », 14 tests verts |
| P4 | Clause à réécrire | Voir ci-dessus |
| P5, fenêtre | Cause trouvée dans le code, corrigée | 9a729c5601. Au-delà de 2 minutes sans réponse, l'écran relit le devis pendant 3 minutes au plus, soit vos 5 minutes ; la version relue ne dit pas ce qui a changé, donc pas de fenêtre. La même demande est maintenant renvoyée sous la même clé et rend la réponse perdue. Tests : `reviserDevis.test.jsx` « lot 93 (P5) », `test_acal_devis_revise_evenement.py::…test_lot93_la_meme_demande_renvoyee_…`. La durée de la révision elle-même ne change pas |
| P5, dossier 737 | Écarté par la lecture du code | Voulu (T4-X5-004) : quand le devis lié est un brouillon, le dossier cite aussi le dernier devis REÇU par le client, lié ou non (`devis_retenu.py::_devis_recu_du_calepinage`). Test existant dans `test_acal_design_context_devis.py`. Le dossier 737 lui-même n'est pas dans ma base |
| P6 | Rien à faire | D-AMOT-12 (fondateur, 26/11/2026) : le recalage se dit à l'écran seulement, rien au PDF. Garde : `test_dimensionnement_exemples.py::…test_lot90_acal1219_le_pdf_ne_dit_rien_d_une_facture_recalee` |

Aussi corrigé : 57a13e5e6d, mon correctif R1 ajoutait un 26e fichier de `ventes` lisant le calepinage (plafond 25, `test_imports_croises_ventes`).

## Pour cloud B

- « Facture hiver / été » écrit à l'ancienne dans `SiteProfilePage.jsx` et dans la donnée d'essai de `PretAEnvoyer.test.jsx:1244`.

- Écran « Variante » : porter l'attente de 20 s à 120 s (3 variantes : 2,3 à 4,2 s ici, 37 à 98 s relevées sur l'essai, non reproduites).
- `cascade.plages.total` vaut toujours `null`.

## Contrôle

- Gardes vertes sur les deux branches, `check_tests_source_regex` compris.
- **Suites entières sur a600bbedce** (22 539 tests, quatre parts) : 5 776 (2 échecs, 2 erreurs), 5 421 (OK), 5 544 (1 échec), 5 798 (4 échecs). Les neuf rouges :

| Rouge | Cause |
|---|---|
| `test_full_format_three_pages` | rouge sur `main` aussi ; reste rouge, image à refaire dans la CI (voir « Image du PDF ») |
| `test_aucune_hausse` | de moi (R1), corrigé par 57a13e5e6d, module rejoué vert |
| `test_render_html_for_identique_au_golden`, `test_empreintes_html_identiques` | propres à mon installation (point 1) |
| `test_supprime_l_objet_depose`, `MigrationRecalculTest` (2 erreurs), `test_tri_titre_suit_le_nom_affiche…` | propres à mon installation : faux stockage de fichiers, migrations désactivées, ordre alphabétique de la base |
| `test_rapport_bloc_schema_natif` | la suite a passé minuit entre deux rendus (27/12 et 28/12) ; vert rejoué |

- **Sur 10591a2fdb** : `apps.crm` entière, 6 128 tests, un seul rouge (`test_aucune_migration_en_attente`, migrations désactivées dans mon installation). Modules de W2 : `test_conception_lead` 219 OK ; `test_pv78_conception_lead`, la classe rouge au premier passage (j'avais modifié un fichier pendant l'exécution) rejouée seule : 19 OK.
- **Depuis 10591a2fdb**, modules rejoués verts : `test_calx390_budgets_requetes` (51 tests, N1 compris), `test_acal_ecart_devis`, `test_calx195_validation`, `test_acal_regle_de_copie` (187 ensemble).
- **Suites entières `apps.ventes` et `apps.calepinage` sur 10591a2fdb, finies** : 5 777 (1 échec, 2 erreurs), 5 805 (2 échecs), 5 423 (OK), 5 545 (1 échec). Les six rouges sont déjà dans le tableau ci-dessus comme propres à mon installation. Trois rejoués seuls sur `origin/main` (cccf3be69b) y échouent aussi : `test_render_html_for_identique_au_golden`, `test_empreintes_html_identiques`, `test_tri_titre_suit_le_nom_affiche…`.
- **Suites entières `apps.ventes` et `apps.calepinage` sur `369fa48f20`, finies** : 5 777 (2 échecs, 2 erreurs), 5 812 (3 échecs), 5 424 (1 échec), 5 545 (1 échec). Les neuf rouges :

| Rouge | Cause |
|---|---|
| `test_le_code_de_rendu_ne_change_pas_sans_la_version` | de moi (a752ba67c8), corrigé par 6919a8fe4d |
| `test_aucune_hausse` (imports croisés) | de moi (1a9c7827a2), corrigé par a1f40f1f2d |
| `test_full_format_three_pages` | rouge sur `main` aussi (voir « Image du PDF ») |
| `test_render_html_for_identique_au_golden`, `test_empreintes_html_identiques`, `test_tri_titre_suit_le_nom_affiche…` | rouges sur `main` aussi dans mon installation |
| `MigrationRecalculTest` (2 erreurs) | migrations désactivées dans mon installation |
| `test_supprime_l_objet_depose` | mon faux stockage de fichiers répond « supprimé » sans supprimer |

- **Après `369fa48f20`**, les suites entières ne sont pas rejouées, seulement les modules touchés : liste et verdicts (223 tests), empreinte, couverture, lecteurs, imports croisés, pans de même nom : verts. Rien n'a été regardé à l'écran.

## Gardes de `ci_guards.py`

Jouées sur `a1f40f1f2d`, la dernière tête de code (après elle, seul ce rapport change) : 259 gardes, 2 rouges, aucune de moi.

- **QAH11, un test sur sa série** : `pwsh introuvable`, PowerShell n'est pas installé ici.
- **ADEP12/21, un test sur sa série** : `test_feuille_neuve_jugee_par_les_tests_de_logique_pure` répond « non jugé » au lieu de « rouge », car `node --test` finit sans rapport lisible ici. Cause non trouvée. Le test et le script qu'il juge sont identiques à `main`. À lire dans votre CI.

Le premier passage, sur `6919a8fe4d`, avait trouvé un vrai rouge de moi (ancres d'ACAL2173), corrigé par `440b40edd2`.

**`backend-lint-fast`, 59 gardes**

| Garde | État | Dernière ligne |
|---|---|---|
| Byte-compile on prod Python (catches 3.11-only SyntaxErrors, incl. in flake8-noqa files) | OK | (aucune sortie) |
| Lint imports (import-linter contracts — M3) | OK | Contracts: 22 kept, 0 broken. |
| Test the CRM no-foreign-views import contract (ALEA41) | OK | Ran 2 tests : OK |
| Check on_delete completeness/justification (YDATA1/3) | OK | check_on_delete: OK — no violation found. |
| Check financial-target on_delete sweep (YDATA2) | OK | check_on_delete: OK — no violation found. |
| Check multi-tenant company-FK completeness (YDATA4) | OK | check_company_fk: OK — every business model is company-scoped (directly, transitively, or exempted). |
| Test the company-FK checker itself (ATST41) | OK | Ran 3 tests : OK |
| Check money fields are DecimalField (YDATA6) | OK | check_money_fields: OK. |
| Check money DecimalField max_digits/decimal_places (YDATA7) | OK | check_money_fields: OK. |
| Check money rounding convention — no new round() on money (YDATA8/QJR4) | OK | check_money_rounding: OK (bloquant -- tous les sites sont dans la base). |
| Test the money-rounding checker itself (QJR4) | OK | Ran 21 tests : OK |
| Check statut read_only on state-machine models (AUD515) | OK | check_machine_etats_statut_readonly: OK — aucun « statut » writable sur un modele gouverne. |
| Check binaires de sous-processus <-> paquets de l'image de prod (ADEP1) | OK | check_binaires_image : OK (chaque binaire de sous-processus a son paquet) |
| Test the state-machine statut checker on Meta.exclude (ASEC46) | OK | Ran 2 tests : OK |
| Tests de la garde binaires/image (ADEP1) | OK | Ran 4 tests : OK |
| Test the state-machine statut checker itself (AUD515) | OK | Ran 11 tests : OK |
| Check override-registry write sites — no unregistered override write (QJR6) | OK | check_override_registry: OK (bloquant -- tous les sites sont dans la base). |
| Test allowlists sans ligne morte (fichier absent, ADEP26) | OK | Ran 4 tests : OK |
| Check lecture de devis sans version en vigueur (is_active, ACRM51) | OK | check_version_en_vigueur : OK — toute lecture « devis accepté / envoyé » du périmètre passe par la version en vigueur. |
| Test the version-en-vigueur checker itself (ACRM51) | OK | Ran 8 tests : OK |
| Check for naive datetime / DateField timestamps (YDATA10/11) | OK | check_naive_datetime: OK. |
| Test the override-registry checker itself (QJR6) | OK | Ran 54 tests : OK |
| Check actions crm multi-ecritures atomiques (ACRM54) | OK | check_actions_atomiques : OK — chaque @action crm à écritures multiples est atomique (ou listée avec sa raison). |
| Test the actions-atomiques checker itself (ACRM54) | OK | Ran 9 tests : OK |
| Check exports non bornes (should_async_export, APRF28) | OK | check_exports_bornes : OK — 35 export(s) listé(s) en exception datée, aucun nouveau non borné. |
| Check lecture d IP hors primitive (ip_de_requete, ADOC79) | OK | check_ip_primitive : OK — aucune lecture d'IP hors de la primitive (1 lecteur(s) historique(s) gelé(s)). |
| Check Celery task signatures — no new unsafe task signature (YDATA14) | OK | check_celery_tasks: OK. |
| Check scheduled management commands (AUD231) | OK | check_commandes_planifiees: OK. |
| Test the scheduled-commands checker itself (AUD231) | OK | Ran 11 tests : OK |
| Test the exports-bornes checker itself (APRF28) | OK | Ran 12 tests : OK |
| Mono-devise MAD — montant+devise ensemble, registre a jour, 0 constat (YDATA22/ENF13) | OK | check_money_monodevise --check: document a jour. |
| Invariants DB — 0 ecart CheckConstraint, registre a jour (YDATA19/ENF13) | OK | check_db_invariants: docs/db-invariants-gap.md OK (à jour, 0 écart). |
| Check get_or_create/update_or_create — no new unguarded call (YDATA15) | OK | check_get_or_create: OK. |
| Test the read-modify-write checker itself (YDATA16) | OK | Ran 18 tests : OK |
| Lint backend (flake8) | OK | (aucune sortie) |
| Test the IP-primitive checker itself (ADOC79) | OK | Ran 10 tests : OK |
| Check fan-outs beat scopés aux sociétés actives (AUD415) | OK | check_beat_active_companies : OK — tout fan-out beat passe par active_companies() (allowlist respectée). |
| Test the beat-active-companies checker itself (AUD415) | OK | Ran 44 tests : OK |
| Check unique constraints are tenant-scoped (YDATA18) | OK | check_unique_scoping: OK — every business unique is company-scoped or allowlisted. |
| Test the unique-scoping checker itself (YDATA18) | OK | Ran 13 tests : OK |
| Check migration safety — 3-step constraints + name drift (YDATA20) | OK | check_migration_safety: OK — no unsafe migration outside the allowlist. |
| Test the migration-safety checker itself (YDATA20) | OK | Ran 8 tests : OK |
| Check read-modify-write locking on shared counters (YDATA16) | OK | check_read_modify_write: OK — no unlocked read-modify-write outside the allowlist. |
| Test the tenant-isolation checker itself (YDATA21) | OK | Ran 22 tests : OK |
| Check viewset tenant base vs model scope (AUD834) | OK | check_viewset_model_scope : OK — 306 vue(s) a base tenant, chacune sur un modele porteur de company ou scopee autrement (0 bypass documente(s)). |
| Check multi-tenant view isolation (YDATA21) | OK | check_tenant_isolation: OK — every business view is company-scoped or allowlisted. |
| Check MouvementStock passe par son service unique (AUD223) | OK | check_mouvement_stock_service : OK — aucune création directe de MouvementStock hors du service (allowlist respectée). |
| Test the viewset-model-scope checker itself (AUD834) | OK | Ran 15 tests : OK |
| Test the MouvementStock-service checker itself (AUD223) | OK | Ran 17 tests : OK |
| Test the tier-only write-route checker itself (ADRG79) | OK | Ran 5 tests : OK |
| Check cross-app FK serializer scoping (AUD601) | OK | check_fk_scoping: OK — 471 FK cross-app écrivables, toutes validées même-société ou allowlistées. |
| Check write routes are never guarded by the tier alone (ADRG79) | OK | check_palier_seul : OK (550 routes en dette gelée). |
| Check reglages lus declares (ADEP20) | OK | check_settings_declares: OK — 0 clé(s) non déclarée(s) gelée(s), aucune nouvelle. |
| Test the FK-scoping checker itself (AUD601) | OK | Ran 25 tests : OK |
| Check @action permissions are never silently overridden (AUD421) | OK | check_action_permission_override : OK — aucun get_permissions() à branchement brut n'affaiblit une @action déclarée (allowlist respectée). |
| Test the liens client absolus (AFAC94) checker itself | OK | Ran 7 tests : OK |
| Check liens client absolus (AFAC94) | OK | check_liens_client_absolus: OK — 1 lien(s) relatif(s) gelé(s), aucun nouveau. |
| Test the action-permission checker itself (AUD421) | OK | Ran 18 tests : OK |
| Test the reglages lus declares (ADEP20) checker itself | OK | Ran 6 tests : OK |

**`stage-names`, 200 gardes**

| Garde | État | Dernière ligne |
|---|---|---|
| Tests de la garde des ancres d aide (PEM8) | OK | Ran 5 tests : OK |
| Check ancres d aide de la prise en main : ancres et chemins reels (PEM8) | OK | check_ancres_aide : 24 geste(s), 0 défaut(s). |
| Garde mojibake du guide utilisateur : aucune ligne Ã/â€/Â, UTF-8 valide (ACAL334) | OK | Ran 7 tests : OK |
| Tests des crochets api-fuzz : le fuzzeur ne se verrouille jamais dehors (ENF1b) | OK | ENF11 ids de chemin : 0 opérations avec id réel, 3 sans inventaire, 0 avec id aléatoire conservé |
| Tests nginx : X-Forwarded-Proto amont relaye seulement depuis un pair de confiance (ASEC52) | OK | Ran 3 tests : OK |
| Tests nginx : login de l admin Django en login_limit (ASEC47) | OK | Ran 4 tests : OK |
| Tests nginx : no-store sur l API seulement, en-tetes de securite herites (ADEP5) | OK | Ran 17 tests : OK |
| Tests Caddy : IP Cloudflare crue seulement avec le secret de relais du Worker (ADEP103) | OK | Ran 14 tests : OK |
| Tests de l installation du serveur (unites systemd versionnees, ADCG96) | OK | Ran 4 tests : OK |
| Check date du jour en UTC : plus de nouveau toISOString().slice(0, 10) (ADEV73) | OK | check_date_jour_utc : OK |
| Tests de la garde date du jour UTC (ADEV73) | OK | Ran 7 tests : OK |
| Check fetchAllPages sans taille de page (page_size, APRF29) | OK | check_fetchallpages_taille_page : OK (56 appel(s) en exception datée) |
| Test the fetchallpages-taille-page checker itself (APRF29) | OK | Ran 9 tests : OK |
| Check echeances reglementaires du moteur (AMOT74 : rouge 30 j avant chaque fin de validite) | OK | check_echeances_reglementaires : OK (3 echeance(s) surveillee(s), fenetre 30 j, au 2026-12-28) |
| Tests de la garde echeances reglementaires (AMOT74) | OK | Ran 12 tests : OK |
| Check garde de contact : touche / wa.me / e-mail passent par peut_contacter (ACRM50) | OK | check_garde_contact : OK |
| Tests symboles du moteur sans lecteur (AMOT75) | OK | Ran 7 tests : OK |
| Check repli TVA : plus de taux_tva or <non nul> dans ventes (AMOT73) | OK | check_taux_tva_repli : OK |
| Tests de la garde repli TVA (AMOT73) | OK | Ran 7 tests : OK |
| Tests check_money_fields : cles d exception par contenu (ADEP25) | OK | Ran 4 tests : OK |
| Tests de la garde determinisme des tests (ADEP24) | OK | Ran 9 tests : OK |
| Tests celery tasks (ADEP21) | OK | Ran 9 tests : OK |
| Tests garde CVE HIGH/CRITICAL (ENF12) | OK | Ran 6 tests : OK |
| Tests gardes CVE de dependency-audit.yml bloquantes (pipefail, ADCG62) | OK | Ran 2 tests : OK |
| Tests garde score de mutation (ENF12) | OK | Ran 5 tests : OK |
| Tests budgets Lighthouse (ENF12) | OK | Ran 5 tests : OK |
| Tests exceptions permanentes signees (ENF14) | OK | Ran 5 tests : OK |
| Tests de la sequence de deploy unique (auto-deploy.sh au banc, ADCG1) | OK | Ran 29 tests : OK |
| Tests fk scoping m2m (ADEP21) | OK | Ran 5 tests : OK |
| Tests db invariants (ADEP21) | OK | Ran 13 tests : OK |
| Tests on_delete (ADEP21) | OK | Ran 7 tests : OK |
| Tests stage names (ADEP21) | OK | Ran 12 tests : OK |
| Tests money monodevise (ADEP21) | OK | Ran 13 tests : OK |
| Tests check_naive_datetime : cles d exception par contenu (ADEP25) | OK | Ran 6 tests : OK |
| Tests extraction i18n (ADEP21) | OK | Ran 16 tests : OK |
| Tests plan_lanes append-only (ADEP21) | OK | Ran 15 tests : OK (skipped=3) |
| Tests litteraux de stages (ADEP21) | OK | Ran 14 tests : OK |
| Tests plan_progress (ADEP21) | OK | Ran 18 tests : OK |
| Check filtre de chemins ci.yml : lectures croisees frontend (ADEP13) | OK | check_filtre_chemins_ci : OK |
| Tests plan_lanes (ADEP21) | OK | Ran 112 tests : OK |
| Tests de la garde filtre de chemins (ADEP13) | OK | Ran 6 tests : OK |
| Tests des bases gelees de check_platform (ADCG77) | OK | Ran 2 tests : OK |
| Test the market-mode parity checker itself (QJR231) | OK | Ran 18 tests : OK |
| Check market-mode enumeration parity (QJR231) | OK | [check_modes_marche] OK : les six sites sont en parité avec ['agricole', 'commercial', 'industriel', 'residentiel'] (backend/django_core/apps/ventes/contracts/modes_march |
| Platform-kernel guards (check_platform — ARC8/26/11/6) | OK | check_platform: OK |
| Check for new source-regex tests (QJR239) | OK | [check_tests_source_regex] ATST53 - stock gele : 130 test(s) front, 145 test(s) back, 12 code(s) de permission hors registre. |
| Check .dockerignore : aucun motif racine-seul non justifie (ADEP4) | OK | check_dockerignore : OK |
| Tests de la garde .dockerignore (ADEP4) | OK | Ran 4 tests : OK |
| Test the source-regex checker itself (QJR239) | OK | Ran 19 tests : OK |
| Check parite image de prod <-> environnements CI (ADEP2) | OK | check_parite_image_ci : OK |
| Tests de la garde parite image/CI (ADEP2) | OK | Ran 12 tests : OK |
| Check module registry <-> frontend consistency (ODX21) | OK | [check_modules] OK - 87 backend manifests, 21 frontend module.config, all correlated. |
| Tests de la garde de contact (ACRM50) | OK | Ran 11 tests : OK |
| Tests de la garde apps parquées (SOLMVP53) | OK | Ran 14 tests : OK |
| Check apps parquées (SOLMVP53 — aucun import/FK/url/beat vers une app sortie) | OK | check_parked_apps : OK — aucune référence vers les 47 apps parquées (imports, FK, urls, beat, frontend, contrat de coquille). |
| Test the API-contract checker itself | OK | Ran 49 tests : OK |
| Tests runner de gardes + inverse branchement (ADEP12/21) (ADEP21) | ECHEC | Ran 47 tests : FAILED (failures=1) |
| Check pipeline stage names against STAGES.py | OK | Stage names consistent with STAGES.py. |
| Check front<->back API contract (aucun appel vers une route inexistante) | OK | OK : 2465 appel(s) frontend verifies, tous resolus vers une route backend reelle (0 dette(s) historique(s) en base de reference, dont 0 desormais corrigee(s)). |
| Check routes crm appelees (ACRM49 - aucune route servie sans appelant) | OK | check_routes_appelees : OK - 198 routes crm, 18 dette(s) A_CORRIGER motivee(s). |
| Test the routes-appelees checker itself (ACRM49) | OK | Ran 14 tests : OK |
| Check paramètres de requête frontend ⊆ schéma OpenAPI (ENF D1 : aucun ?x= non déclaré) | OK | OK : aucun paramètre de requête frontend hors contrat (1057 vérifiés). |
| Docs calepinage cohérentes avec le code (ACAL333) | OK | Ran 3 tests : OK |
| Check parité tunnel <-> webhook CRM (aucune clé perdue à l'arrivée) | OK | OK : 75 cle(s) du registre du tunnel en parite avec backend/django_core/apps/crm/webhooks.py. |
| Test the lead-webhook parity checker itself (QJR230) | OK | Ran 22 tests : OK |
| Tests de la garde paramètres de requête frontend (ENF D1) | OK | Ran 14 tests : OK |
| Check OpenAPI response shapes (aucun agrégat ne se déclare « un objet ») | OK | OK : 0 forme vide, 0/0 « unable to guess serializer », 0 endpoint(s) agrege(s) en dette (dont 0 desormais corrige(s)). |
| Check listes de choix à source déclarée (PACT159) | OK | OK : 90 liste(s) de choix frontend a source declaree, toutes alignees sur le vocabulaire du serveur. |
| Test the declared-choices checker itself (PACT159) | OK | Ran 35 tests : OK |
| Check miroirs du vocabulaire de rôles (STKCAT2) | OK | OK : 18 roles de composition (source core/product_roles.py ROLES_DEVIS), identiques dans les quatre miroirs (backend models / libelles / familles / solar.js). |
| Check écrans atteignables (aucun écran livré hors du menu) | OK | OK : 1137 ecran(s) sous features/+pages/, aucun NOUVEL ecran inatteignable ni placeholder devant un ecran reel (0 dette(s) historique(s) gelee(s), dont 0 desormais branch |
| Check API response shapes (aucun mock ne contredit le serveur) | OK | OK : 418 endpoint(s) agrege(s) + 440 ressource(s) a serialiseur sous contrat, aucun mock de test ne contredit le serveur (0 dette(s) historique(s)). |
| Test the OpenAPI-shapes checker itself (PACT7) | OK | Ran 22 tests : OK |
| Test the reachable-screens checker itself | OK | Ran 49 tests : OK |
| Check listes paginées lues en entier (aucune lecture de la page 1, ADOC38) | OK | check_liste_page1: OK — 82 site(s) historique(s) gelé(s) (dont 65 endpoint(s) non paginé(s) du registre), aucune nouvelle liste lue sur la page 1. |
| Test the page-1-list checker itself (ADOC38) | OK | Ran 29 tests : OK |
| Check except larges journalisants (aucun handler silencieux, ENF22) | OK | check_except_larges: OK (0 site(s) silencieux gelé(s)). |
| Tests de la garde des tests sautés (ADCG82) | OK | Ran 6 tests : OK |
| Check écrans publicité (page 1 / échec de chargement avalé, AACQ77) | OK | check_adsengine_ecrans: OK — 0 site(s) historique(s) gelé(s), aucun nouveau. |
| Tests du generateur de clauses audit_tache (AMET80-82) | OK | Ran 25 tests : OK (skipped=2) |
| Test the adsengine-screens checker itself (AACQ77) | OK | Ran 6 tests : OK |
| Test the broad-except checker itself (ENF22) | OK | Ran 10 tests : OK |
| Check point unique d ecriture des notifications (APAR63) | OK | check_notify_point_unique: OK — 0 site(s) historique(s) gelé(s), aucune nouvelle écriture hors notify(). |
| Test the notify-single-point checker itself (APAR63) | OK | Ran 7 tests : OK |
| Check surfaces portail sans écran (route mes-*/mon-*/ma-*/client/* sans appelant, ADOC147) | OK | check_portail_surfaces : OK — 0 surface(s) GATED listée(s), aucune route self-service sans écran. |
| Test the portal-surfaces checker itself (ADOC147) | OK | Ran 11 tests : OK |
| Test the SQL-agent Postgres role provisioning (AANA30) | OK | Ran 6 tests : OK |
| Test the API-shapes checker itself | OK | Ran 103 tests : OK |
| Test the parameterized-path reachability rule (CALX56) | OK | Ran 16 tests : OK |
| Tests de la garde d acceptation (AMET88) | OK | Ran 30 tests : OK |
| Check acceptation : taches cochees a preuve executable couvertes ou en dette (AMET88) | OK | OK — toute tâche cochée à preuve est couverte ou en dette gelée. |
| Check tests sautés = environnement signé (ENF23) | OK | check_tests_sautes_environnement: OK — 135 saut(s), tous signés (environnement). |
| Check parcours : tables PA* valides (declencheur, entree, checkpoint, regle aval, symboles, portes) (AMET98) | OK | Tables de parcours : 7 table(s), 85 étape(s), 0 échec(s) ; dette gelée sans portes : PA5, PA7. |
| Check seuils électriques (aucun seuil sans source, CALX250) | OK | OK : 66 littéral(aux) numérique(s) analysé(s) dans 26 fichier(s), aucun NOUVEAU sans source (0 dette(s) historique(s) gelée(s), dont 0 désormais sourcée(s) ou disparue(s) |
| Test the electrical-threshold-source checker itself (CALX250) | OK | Ran 29 tests : OK |
| Tests de la garde des parcours et du rejeu (AMET98) | OK | Ran 29 tests : OK |
| Check tâches mixtes (une moitié livrée ne peut pas être cochée) | OK | OK : 668 tache(s) mixte(s) lue(s), aucune moitie manquante nouvelle (0 dette(s) historique(s), dont 0 desormais corrigee(s)). |
| Test the mixed-task checker itself (PACT12) | OK | Ran 17 tests : OK |
| Check tâches de plan (aucune ne commande du travail mort) | OK | FORME 5 : 12 tache(s) v2 gelee(s), 132 tache(s) v3. |
| Check duplicata littéral >= 6 lignes (ACAL345, base décroissante) | OK | Ces dettes resorbees peuvent quitter la base : python scripts/check_duplicats_litteraux.py --write-baseline |
| Test the plan-task wiring checker itself | OK | Ran 58 tests : OK |
| Test the literal-duplicate checker itself (ACAL345) | OK | Ran 10 tests : OK |
| Check propriété des fichiers (OWN — un propriétaire par fichier, tâches routées) | OK | OK — 21372 fichiers, chacun à UN propriétaire parmi 22 ; 30 plans vérifiés ; 67 surfaces append-only |
| Check registre des audits (unites.yml <-> dossiers, AMET91) | OK | Registre des audits : unites.yml cohérent avec dossiers et plans. |
| Tests du registre des audits (AMET91) | OK | Ran 21 tests : OK |
| Test the file-ownership checker itself (OWN) | OK | Ran 44 tests : OK |
| Check one engine (ADEP108 — no new call of the five design kernels) | OK | check_moteur_unique : OK — 20 appelant(s) restant(s) hors de apps/ventes/conception/, aucun nouveau. |
| Test the one-engine checker itself (ADEP108) | OK | Ran 6 tests : OK |
| Test the anti-jargon checker itself (EZ16) | OK | Ran 16 tests : OK |
| Check no raw JSON / bare error object is shown to the user (EZ16) | OK | [check_frontend_errors] OK - 1768 fichiers, aucun JSON brut ni toast d'erreur nu. |
| Check test determinism (no sleeps / unfrozen live-clock assertions) | OK | Test-determinism guard: no sleeps / unfrozen live-clock assertions found. |
| Test the orphan-service checker itself (CALX57) | OK | Ran 27 tests : OK |
| Check heavy tests carry a @tag (WOW5 — keep the fast tier fast) | OK | check_test_tags: OK — tous les tests lourds sont étiquetés. |
| Check no app has both tests.py and tests/ (ERR-QAH-CRM-TESTS-MASQUES — package silently shadows the module) | OK | OK: aucune app ne porte a la fois tests.py et tests/. |
| Test the test-package-shadow checker itself | OK | Ran 4 tests : OK |
| Check invariant registry (docs/invariants.md still points at real tests) | OK | Invariant registry OK — 19 reference(s) resolve to a real test. |
| Tests registre des invariants : fichier absent = rouge (ADCG81) | OK | Ran 7 tests : OK |
| Check services appelés (aucun service livré sans appelant) | OK | OK : 1382 fonction(s) publique(s) de service lue(s) dans 307 module(s), aucune NOUVELLE sans appelant (0 dette(s) historique(s) gelee(s), dont 0 desormais branchee(s)). |
| Check CODEMAP structural fingerprint | OK | docs/CODEMAP.md plan fingerprint OK (7d827af704344a044c43baf8cfefe07ef22a81ca4cf56f3a5a1436a4aadfa15a). |
| Check carte de l ERP de l assistant a jour (menus, ecrans, actions, droits) | OK | OK : carte de l'ERP à jour (31169 caractères). |
| Tests des baux plan_claims (ADCG85, ADCG86), du crochet garde_agents et du registre des verdicts | OK | Ran 34 tests : OK |
| Tests empreinte CODEMAP : montee de version seule (ADCG65) | OK | Ran 3 tests : OK |
| Tests de la carte de l ERP de l assistant (couverture, fraicheur) | OK | Ran 5 tests : OK |
| Check plafonds METHODE (450) et SKILL d audit (80) (ADCG78) | OK | METHODE et SKILL sous leurs plafonds. |
| Tests du lint de dossier (AMET92) | OK | Ran 17 tests : OK |
| Check for unsafe migration DDL patterns (YOPSB4) | OK | check_safe_migrations: OK — no unsafe pattern outside the allowlist. |
| Test the safe-migrations checker itself (YOPSB4) | OK | Ran 10 tests : OK |
| Validate docs/BUILD_ORDER.yml (SCA5 — acyclic DAG, parseable thresholds, no orphaned plan prefix) | OK | BUILD_ORDER.yml valide : DAG acyclique, seuils parseables, aucun préfixe orphelin. |
| Test the BUILD_ORDER.yml checker itself (SCA5) | OK | Ran 17 tests : OK |
| Check écritures Odoo (règle | OK | check_odoo_writes : OK — tout appel Odoo est une lecture, sauf les ecritures declarees (crm.lead.write, account.move.create, account.payment.create). |
| Test the Odoo-writes checker itself (CRX11) | OK | Ran 24 tests : OK |
| Test the testdb-cache safety guard itself (WOW8 — a wrong DELTA verdict false-greens a stale schema) | OK | Ran 26 tests : OK |
| Test the backend-test shard split itself (WOW-CI2 — completude du decoupage) | OK | Ran 20 tests : OK |
| Test the frontend-test lane split itself (WOW-CI4 — completude du decoupage) | OK | Ran 15 tests : OK |
| Check frontend test-runner coverage (ERR-QAH-CI-TESTS-JS-JAMAIS-EXECUTES — aucun *.test.* sous frontend/src ramasse par ZERO lanceur) | OK | check_frontend_test_runner_coverage : OK — tous les fichiers *.test.* sous frontend/src sont ramasses par au moins un lanceur (suffixes couverts : ['js', 'jsx', 'mjs']). |
| Test the frontend test-runner coverage checker itself (ERR-QAH-CI-TESTS-JS-JAMAIS-EXECUTES) | OK | Ran 10 tests : OK |
| Tests du lanceur de sondes (AMET93) | OK | Ran 17 tests : OK |
| Test the ci.yml changes filter itself (AUD826 — scripts/ est une surface backend) | OK | Ran 49 tests : OK |
| Check query-budget test coverage (endpoints "enforced" doivent avoir un test de budget) | OK | check_query_budgets: OK — 27 endpoint(s) gardé(s) ont un test de budget. |
| Test the query-budgets checker itself (AUD831) | OK | Ran 20 tests : OK |
| Check documents calepinage (un document déclaré a un rendu, CALX329) | OK | check_documents_calepinage : OK — chaque document déclaré a un rendu (ou un motif « produit ailleurs » vérifié), aucun rendu orphelin. |
| Test the declared-document-renders checker itself (CALX329) | OK | Ran 20 tests : OK |
| Check tenant distinctness (a "second tenant" in a test must be a real second row) | OK | Tenant-distinctness guard: every test that builds a second tenant really builds one. |
| Test the calepinage-actions-consumed checker itself (CALX381) | OK | Ran 22 tests : OK |
| Check onglets calepinage testés (un onglet du rail arrive avec son test, CALX383) | OK | OK : 43 onglet(s) lu(s), aucune cle dupliquee, aucun contournement du registre, aucun NOUVEL onglet sans test (0 dette(s) historique(s) gelee(s), dont 0 desormais testee( |
| Check decisions : aucune tache conditionnelle sur une decision repondue (AMET94) | OK | OK : decisions coherentes avec les taches (0 signalement(s)). |
| Tests de la garde decisions (AMET94) | OK | Ran 16 tests : OK |
| Test the tenant-distinctness checker itself | OK | Ran 15 tests : OK |
| Test the onglets-tested checker itself (CALX383) | OK | Ran 12 tests : OK |
| Test the constants-provenance checker itself (CALX384) | OK | Ran 11 tests : OK |
| Check provenance constantes calepinage (aucune constante numérique nue, CALX384) | OK | OK : 283 fichier(s) de apps/calepinage/services/ lu(s), aucune constante numérique sans provenance. |
| Test the two-halves-contract checker itself (CALX385) | OK | Ran 9 tests : OK |
| Check frontière calepinage (aucun import neuf ao/ged/visites.models, CALX372) | OK | OK : 439 fichier(s) de apps/calepinage/ lu(s) (hors tests), aucun import interdit hors base (2 dette(s) historique(s) gelée(s) ; apps.visites.selectors admis). |
| Check contrats calepinage deux moitiés (aucun contrat à une seule moitié, CALX385) | OK | OK : 104 échantillon(s) lu(s), tous cités côté serveur, aucun échantillon sans moitié cliente hors base à jour (0 dette(s) historique(s) gelée(s)). |
| Tests de la garde des ancres (AMET83) | OK | Ran 11 tests : OK |
| Check format des lignes ERR-PROD : Signature, test rouge dans le module existant (BPQ13) | OK | check_err_prod : OK |
| Tests de la garde ERR-PROD (BPQ13) | OK | Ran 7 tests : OK |
| Test the calepinage-frontier checker itself (CALX372) | OK | Ran 19 tests : OK |
| Test des garde-fous des scripts de QA de nuit (QAH11) | ECHEC | Ran 46 tests : FAILED (failures=1, skipped=7) |
| Check aucun instantané anonymisé suivi par git (var/anon, *.anon.json.gz) | OK | OK : aucun instantane anonymise suivi (37714 fichiers vus). |
| Tests de la garde des instantanés anonymisés (ATST52) | OK | Ran 4 tests : OK |
| Check aucun nom de commande de gestion partagé entre deux apps | OK | OK : aucun nom de commande de gestion partagé entre deux apps. |
| Test the nightly alert-gate decision (CAD177) | OK | Ran 17 tests : OK |
| Tests ordre des etapes du nocturne release-verify (build avant vitest, ADCG68) | OK | Ran 3 tests : OK |
| Tests scenarios Locust : page dans les bornes, client avec e-mail (ADCG73) | OK | Ran 7 tests : OK |
| Check écrivains du layout calepinage (aucun écran hors atelier, ACAL317) | OK | check_calepinage_ecrivains_layout: OK — seul l'atelier réécrit le document entier (0 passif(s) gelé(s)). |
| Check ancres des taches v3 : fichier::symbole resolu, jamais fichier:ligne nu (AMET83) | OK | Ancres de taches : 65 tache(s) v3 verifiee(s), 160 ancre(s) fichier::symbole ; 4 tache(s) v2, 0 ancre(s) derivee(s) (rapport seul) ; 0 echec(s) bloquant(s), 0 en rapport. |
| Check forme du code sur le diff (C20, AMET85) | OK | check_forme_code : OK — forme du code conforme (C20). |
| Test the écrivains du layout calepinage (aucun écran hors atelier, ACAL317) checker itself | OK | Ran 5 tests : OK |
| Check écrivain unique de Calepinage.resultat (ACAL321) | OK | check_resultat_ecrivain_unique: OK — 0 écriture(s) directe(s) historique(s) gelée(s), aucune nouvelle. |
| Test the écrivain unique de Calepinage.resultat (ACAL321) checker itself | OK | Ran 5 tests : OK |
| Test the forme du code (C20, AMET85) checker itself | OK | Ran 15 tests : OK |
| Check dossier d audit v3 : 6 regles du gabarit (AMET92) | OK | Dossiers d'audit v3 conformes au gabarit. |
| Check tests squelettes (skip inconditionnel, ACAL341) | OK | check_tests_skips_inconditionnels: OK — 0 test(s) squelette(s) gelé(s), aucun nouveau. |
| Test the tests squelettes (skip inconditionnel, ACAL341) checker itself | OK | Ran 6 tests : OK |
| Check saisies électriques branchées (lecteur backend + écrivain d écran, ACAL322) | OK | check_saisies_electriques_branchees: OK — 0 dette(s) gelée(s). |
| Test the saisies électriques branchées (lecteur backend + écrivain d écran, ACAL322) checker itself | OK | Ran 10 tests : OK |
| Check routes GET calepinage sous contrat (ACAL348) | OK | check_calepinage_routes_sous_contrat: OK — 94 route(s) GET, 0 dette(s) gelée(s). |
| Test the routes GET calepinage sous contrat (ACAL348) checker itself | OK | Ran 5 tests : OK |
| Test the gardes à dépôt déplacé (ADEP27) checker itself | OK | Ran 2 tests : OK |
| Test the verificateur de sortie unittest (ADEP14) checker itself | OK | Ran 6 tests : OK |
| Test the dockerfiles construits (ADEP6) checker itself | OK | Ran 9 tests : OK |
| Check clés du document roof_layout_v2 (exemple + écrivain, ACAL343) | OK | check_calepinage_cles_document: OK — 919 source(s) lue(s), 0 dette(s) gelée(s) ; clés non rattachées : aucune. |
| Check proxys relayant le contrat (ADEV72) | OK | check_proxy_relaie_contrat: OK — 1 proxy(s), 0 dette(s) connue(s). |
| Test the proxys relayant le contrat (ADEV72) checker itself | OK | Ran 5 tests : OK |
| Check champs ecran sans consommateur (AGNR41) | OK | check_champs_ecran_sans_consommateur: OK — 4 champ(s) gelé(s), aucun nouveau. |
| Test the champs ecran sans consommateur (AGNR41) checker itself | OK | Ran 6 tests : OK |
| Test the clés du document roof_layout_v2 (exemple + écrivain, ACAL343) checker itself | OK | Ran 11 tests : OK |
| Check page_size front sous le plafond serveur (APAR65) | OK | check_page_size_front: OK — plafond serveur 200, 0 dette(s) gelée(s), aucune nouvelle. |
| Check placement des tests : aucun fichier de test neuf nomme par id de tache (AMET84) | OK | check_test_placement : OK — placement des tests conforme (AMET84). |
| Check polices PDF : aucun @font-face au nom d une police systeme de l image (APDF51) | OK | Aucun @font-face homonyme d'une police systeme (APDF51). |
| Check actions calepinage consommées (aucune @action sans appelant, CALX381) | OK | OK : 315 @action lue(s), aucune NOUVELLE sans consommateur (0 dette(s) historique(s) gelee(s), dont 0 desormais branchee(s)). |
| Test the page_size front sous le plafond serveur (APAR65) checker itself | OK | Ran 7 tests : OK |
| Tests de la garde polices PDF (APDF51) | OK | Ran 4 tests : OK |
| Check retard de touche defini en un seul endroit (ALEA43) | OK | check_retard_unique : OK — « en retard » n'est défini qu'en un seul endroit (controle_suivi.py). |
| Test the retard-unique checker itself (ALEA43) | OK | Ran 10 tests : OK |
| Test the refus du calepinage en clair (ACAL2062) checker itself | OK | Ran 10 tests : OK |
| Tests de la garde de placement des tests (AMET84) | OK | Ran 10 tests : OK |
| Check refus du calepinage en clair (ni numéro ni nom technique, ACAL2062) | OK | check_calepinage_refus_clairs: OK — 391 source(s) lue(s), messages lus : modele 31, serialiseur 15, service 960, vue 65 ; 0 dette(s) gelée(s). |
| Test the get_or_create en lecture seule (ADEP29) checker itself | OK | Ran 36 tests : OK |
