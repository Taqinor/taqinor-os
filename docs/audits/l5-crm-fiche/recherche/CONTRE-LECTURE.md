# Contre-lecture de la recherche avant maquettes — fiche du lead et liste des leads

27/12/2026. Relecteur neuf. Lus : BRIEF, crm-generaux, crm-solaire, voix-utilisateurs, avec prod-usage et ecrans-reels pour contexte.
**Non contre-lus** : `beaute.md` et `etudes-standards.md`, arrivés après.

## En bref

- 71 lignes contrôlées : **38 confirmées telles quelles, 30 confirmées à corriger, 1 où la source dit autre chose, 2 qui ne fondent rien**.
- Aucune invention trouvée. Les défauts sont des totaux d’auteurs gonflés, des dates tues et des généralisations à partir d’un seul produit.
- Trois propositions sont à changer avant de dessiner : le masquage général des champs vides, l’enregistrement explicite du texte, la fusion annulable présentée comme un usage courant.
- Plusieurs « nouveautés » existent déjà chez nous : précédent / suivant, retour à la recherche, ancienneté sur les cartes, bouton WhatsApp.

## Méthode et limites

- Mode de lecture : **T** texte brut téléchargé ; **I** image ouverte ; **R** page lue par WebFetch, donc à travers un résumé, moins sûr que T.
- « CONFIRMÉ, À CORRIGER » : le cœur est vrai, un nombre, une date ou la portée ne l’est pas. Une ligne regroupe parfois plusieurs constats voisins ; seuls les points nommés sont jugés.
- 351 adresses citées ont été demandées par téléchargement : 303 lues, 40 refusées (403), 7 introuvables (DNS), 1 page absente (404).
- **À savoir** : le forum HubSpot, l’aide Jobber, Trustpilot et Product Hunt refusent le téléchargement direct (403). Je n’ai pas insisté par ce moyen, mais j’ai ouvert certaines de leurs pages par WebFetch, l’autre voie permise par la consigne, qui les a servies. Si « refus = on laisse » doit s’appliquer aussi dans ce cas, les verdicts marqués R sur ces sites sont à écarter ; ils touchent surtout VU-3, 4, 19, 22, 33 et CG-70, 85, 87.
- Les comptes d’auteurs portent sur la première page de chaque fil.
- Une page d’aide ServiceTitan contient une consigne adressée aux lecteurs automatiques (aller chercher un index de documentation). Non suivie.
- Aucune recherche web utilisée (0 sur 10).

## 1. Affirmations qui changeraient l’écran (45 lignes)

| Constat | Affirmation | Source rouverte | Verdict | Correction |
|---|---|---|---|---|
| CG-2, CG-4 | En-tête de fiche limité à 5 (HubSpot) ou 6 (Attio) valeurs | aide HubSpot, aide Attio (T) | CONFIRMÉ, À CORRIGER | Les nombres sont exacts, mais ce sont des plafonds de réglage, pas des conseils d’ergonomie. La fiche HubSpot décrite est une bêta sur inscription. Le nombre de valeurs chez nous reste un jugement. |
| CG-45 | En-tête : un seul bouton plein (Appeler), les autres à contour | capture HubSpot (I) | CONFIRMÉ, À CORRIGER | Exact sur HubSpot. Contredit par Pipedrive, dont l’en-tête porte deux boutons pleins (Gagné, Perdu) : un seul produit, pas une règle. |
| CG-7, CG-8 | Peu de champs en tête (Salesforce, 6) ; vides cachés par défaut dans la carte de titre (HubSpot) | Trailhead, aide HubSpot (T) | CONFIRMÉ, À CORRIGER | Le texte dit seulement « les premiers » ; le chiffre 6 vient d’une image. HubSpot : une option existe pour montrer les vides, dans cette seule carte, pas dans le formulaire entier ; le « par défaut » est déduit. |
| CG-9, CS-2 | Un réglage montre ou cache les champs vides (Pipedrive, JobNimbus) | aide des deux éditeurs (T) | CONFIRMÉ À LA LECTURE | Fonction réelle, réversible dans les deux cas. |
| CG-71, VU-4, VU-11 | Des utilisateurs demandent de masquer les champs vides | 2 fils HubSpot (R) | CONFIRMÉ, À CORRIGER | Trois demandeurs exactement (Stacks42, AC10, bradghz), soit le seuil minimal ; l’un veut garder visibles certains vides à remplir. L’objection du second fil vient d’un compte HubSpot « system », pas d’un utilisateur. |
| CS, contre-argument 5 | Ce qui est caché paraît moins important ; au-delà de deux niveaux, on se perd | article NN/g sur la divulgation progressive (T) | CONFIRMÉ À LA LECTURE | Les deux points sont dans le texte. C’est le contre-argument le plus solide au masquage général. |
| CG-3, CG-14 | Nom, valeurs clés et actions réunis ; événements automatiques repliés | aide de l’éditeur (T) | CONFIRMÉ À LA LECTURE | - |
| CG-13 | Notes épinglées en tête du journal (Close, 5 au plus) | aide Close (T) | CONFIRMÉ À LA LECTURE | Plafond propre à Close. |
| CG-49 | Barre d’étapes avec le temps passé dans chacune | capture Pipedrive (I) | CONFIRMÉ À LA LECTURE | Champ vide affiché par un tiret : il n’est pas masqué sur cette capture. |
| CS-54 | Tiroir : nom, puis étapes avec jours, puis onglets | captures et page ServiceTitan (I, T) | CONFIRMÉ À LA LECTURE | Accès anticipé, comptes choisis. Montre aussi les vides par un tiret. |
| CS-55 | Notes humaines à part du journal automatique | capture (I) | CONFIRMÉ, À CORRIGER | La même note apparaît aussi dans le journal central : c’est un doublon d’affichage, pas une séparation. |
| VU-33 | Long journal : repli, filtres, notes épinglées | 2 fils HubSpot (R) | CONFIRMÉ, À CORRIGER | 19 auteurs pour l’épinglage multiple (page 1) et 6 pour le repli. Trois seulement citent le bruit des lignes automatiques. État à ajouter : demande classée « pas prévue » le 25/06/2026. |
| CG-93 | Filtre du journal mémorisé | notes de version Attio, HubSpot, Zoho (T) | CONFIRMÉ, À CORRIGER | Attio : oui, par type d’objet. « Mémorisé par utilisateur » chez HubSpot : non retrouvé dans le texte. |
| VU-34 | Journal à côté des champs ou dessous | 3 fils Odoo (T) | CONFIRMÉ À LA LECTURE | Deux auteurs à droite, un dessous. Ne tranche rien. |
| VU-3, CG-18, CG-19 | Précédent / suivant qui suit la liste | fil HubSpot (R) ; aides Close et Attio, tickets Frappe et Twenty (T) | CONFIRMÉ À LA LECTURE | 15 auteurs distincts dans le fil HubSpot. Le besoin est réel, mais la fonction existe déjà chez nous depuis la liste : seul le cas « fiche ouverte par son adresse » manque. |
| CG-70 | Panneau étroit rejeté pour travailler une fiche longue | fil HubSpot (R) | CONFIRMÉ, À CORRIGER | 8 auteurs, mais 4 des 7 réponses sont de simples « moi aussi » ; 3 expliquent. La conclusion (aperçu ET page pleine) tient. |
| CG-21 | Préférer un panneau non bloquant à une fenêtre bloquante | article NN/g sur les tableaux (T) | CONFIRMÉ À LA LECTURE | - |
| VU-37 | Chaque ligne s’ouvre dans un onglet ; retour à la même position | HighLevel, SuiteCRM, Noloco, Odoo (T, R) | CONFIRMÉ, À CORRIGER | Deux problèmes mélangés sous un seul total : environ 10 auteurs pour le nouvel onglet, 3 pour la position ou les filtres perdus. Le second est appuyé par NN/g. |
| CG-67 | Perdre sa place au retour gêne | article NN/g sur le défilement infini (T) | CONFIRMÉ À LA LECTURE | Chez nous la recherche et la vue sont déjà conservées à la fermeture de la fiche. |
| CG-68 | Au-delà de 2 000 fiches, une liste perd le saut à la fin : scinder en vues étroites | forum Salesforce (R), page performance (T) | LA SOURCE DIT AUTRE CHOSE | La réponse citée date du 09/12/2014 et concerne l’ancienne interface ; la lane la donne au présent. Ne pas en tirer une limite. La seconde source tient : plus il y a de champs et de composants, plus la page est lente. |
| VU-5, VU-13 | Recherche, filtres et tri attendus partout | avis App Store, fil Zoho (T) | CONFIRMÉ, À CORRIGER | La recherche par téléphone est réclamée par un auteur Zoho nommé. Une des demandes de filtres (S19) vient d’un développeur qui construit son outil, pas d’une commerciale. |
| CG-87 | Recherche HubSpot par mots entiers ; doublons créés faute de trouver | aide HubSpot (T), fil (R) | CONFIRMÉ, À CORRIGER | 18 comptes, dont 7 ou 8 parlent de recherche et UN seul d’un doublon créé. « 10 premiers caractères » et non « chiffres ». Pipedrive : le fil porte sur l’API. |
| CG-88, CG-89 | Recherche « contient » ; dernières fiches vues avant la frappe | aides Odoo, Close, Pipedrive (T) | CONFIRMÉ À LA LECTURE | - |
| VU-22 | Colonnes trop étroites, noms coupés | fil HubSpot (R) | CONFIRMÉ, À CORRIGER | 18 auteurs, exact ; mais 2017-2018 et indiqué livré depuis. Vaut comme besoin, plus comme défaut actuel. |
| VU-35 | La liste doit montrer beaucoup de lignes | forum SuiteCRM (R) | CONFIRMÉ À LA LECTURE | 3 auteurs, un seul outil, 2016 : base mince. |
| CG-31, CG-32 | Moins de 10 colonnes ; en-tête et première colonne figés | aide Zoho, article NN/g (T) | CONFIRMÉ, À CORRIGER | Exact. « Signaler les filtres actifs » n’a pas été retrouvé chez NN/g ; c’est CS-56 qui le fonde. |
| CG-58 | Lignes de 40 px par défaut (IBM Carbon) | page Carbon (R) | CONFIRMÉ À LA LECTURE | Échelle 24/32/40/48/64. Notre fourchette 32-40 reste un jugement. |
| CG-23, CG-92 | Vues privées par défaut, nombre limité | aides HubSpot, GitLab, Pipedrive, Close (T) | CONFIRMÉ, À CORRIGER | Les 5 onglets HubSpot n’ont pas été revus dans le texte. Privé veut dire « visible du créateur et des super-administrateurs » chez HubSpot. La limite de 5 est liée à l’offre gratuite chez GitLab. |
| CG-85 | Les vues enregistrées s’accumulent et se nettoient mal | 2 fils HubSpot (R) | CONFIRMÉ, À CORRIGER | 7 et 6 utilisateurs, et non 8 et 7 : un compte « system » et une responsable produit HubSpot étaient comptés. |
| CS-56, CS-39 | Dire qu’un filtre masque des fiches, bouton pour le retirer | capture et page de l’outil, aide Reonic (I, T, R) | CONFIRMÉ, À CORRIGER | Le message dit que « certains » projets sont masqués, sans nombre. « N fiches masquées » est notre ajout. |
| CS-18, CS-39 | Archivés cachés de la liste par défaut | aides JobNimbus et Reonic (T) | CONFIRMÉ À LA LECTURE | - |
| CG-36, CG-37 | Couleur selon la prochaine action ; fiche oubliée signalée | aide Pipedrive (T) | CONFIRMÉ, À CORRIGER | Confirmé, délai par étape compté depuis la dernière mise à jour. « Une activité future ne l’empêche pas » : non retrouvé. |
| CS-14, CS-69 | Carte de tableau : jours dans l’étape, tâches, responsable | aides JobNimbus (T) et Jobber (R) | CONFIRMÉ À LA LECTURE | Nos cartes montrent déjà l’ancienneté : l’apport est à vérifier avant de dessiner. |
| CG-79 | « Annuler » plutôt qu’une confirmation | article NN/g (T) | CONFIRMÉ À LA LECTURE | Va dans le sens de notre changement d’étape actuel, à garder. |
| CG-78 | Une erreur ne disparaît pas toute seule | article NN/g sur les indicateurs (T) | CONFIRMÉ, À CORRIGER | Le texte dit : message près du champ, notifications passives qui s’effacent. L’interdiction d’un message d’erreur fugace est déduite. |
| CG-90, CG-72 | Édition dans la ligne : enregistrement explicite pour le texte | Primer, Atlassian, Cloudscape, PatternFly (T) | CONFIRMÉ À LA LECTURE | Lecture exacte, mais la proposition qui en sort contredit notre enregistrement automatique (point 4). |
| CG-81, CG-94, VU-21 | Signaler un numéro déjà connu, sans bloquer | aide Reonic, Odoo, tickets Frappe (T) ; CG-94 (R) | CONFIRMÉ, À CORRIGER | Chez Reonic le bandeau est décrit quand on CHANGE un numéro sur une fiche existante ; le cas de la création n’a pas été retrouvé. CG-94 (réservation) le montre, lui, sous le champ. |
| VU-19 | Fusion annulable réclamée | fil HubSpot (R), ticket Twenty (T) | CONFIRMÉ, À CORRIGER | 19 auteurs, mais de 2020 à 2023 et non à 2022. Trois proposent plus simple : un délai de grâce d’environ 7 jours. |
| CG-82 | La fusion est définitive partout | aides Odoo, HubSpot, Pipedrive (T) | CONFIRMÉ À LA LECTURE | Donc « fusion annulable » est un souhait, sans exemple à copier. |
| CG-80 | Nom et un moyen de contact suffisent pour créer | page ServiceTitan (T) | CONFIRMÉ À LA LECTURE | - |
| CS-70, CS-71 | WhatsApp : relire puis envoyer soi-même, par lien direct | aide Privyr (T), aide WhatsApp (R) | CONFIRMÉ À LA LECTURE | Conforme à « WhatsApp reste manuel ». |
| CG-64, CG-65, VU-15 | Le fil WhatsApp dans la fiche exige un compte entreprise | aides Pipedrive et HubSpot (T), fil (R) | CONFIRMÉ, À CORRIGER | Exact, et plus fort qu’écrit : la page HubSpot dit que les messages quittent alors l’application du téléphone. Côté voix, un seul utilisateur réel dans T20 ; les autres sont des vendeurs. |
| VU-2 | Lenteur du CRM | fil HubSpot (R), avis App Store (T) | CONFIRMÉ, À CORRIGER | Le fil « si lent » ne prouve rien : l’auteur l’a réglé en changeant de navigateur. Les avis mobiles, eux, tiennent. |
| VU-6 | Saisie perdue | fil Zoho, ticket Frappe, avis (T) | CONFIRMÉ À LA LECTURE | Cas nets : notes perdues faute d’avertissement, frappe perdue en défilant. |
| VU-7, CG-39 | Le téléphone doit suivre l’ordinateur ; gestes au pouce | avis App Store, aide Folk (T) | CONFIRMÉ À LA LECTURE | - |

## 2. Tirage au hasard (26 constats)

Tirage : 204 constats au total, 78 liés à la liste ci-dessus, 126 autres ; 26 tirés par `random.sample` (Python, graine 20261227), soit 20,6 %. Quelques-uns recoupent la partie 1.

| Constat | Affirmation | Source rouverte | Verdict | Correction |
|---|---|---|---|---|
| CG-17 | Édition au survol (crayon) | aides HubSpot et Pipedrive (T) | CONFIRMÉ À LA LECTURE | - |
| CG-26 | Odoo : une barre pour chercher, filtrer, grouper, favoris | doc Odoo 19 (T) | CONFIRMÉ À LA LECTURE | - |
| CG-30 | Actions de masse limitées | aides Pipedrive et Zoho (T) | CONFIRMÉ, À CORRIGER | « Irréversible » confirmé ; « un champ à la fois » non retrouvé. |
| CG-52 | Salesforce, vue partagée | article tiers (échec du texte) | NON RELISIBLE | Page chargée sans texte exploitable. Ne fonde rien ; capture de 2017 de toute façon. |
| CG-53 | Twenty, liste : gris, un seul bouton bleu, vides laissés blancs | capture (I) | CONFIRMÉ À LA LECTURE | Démonstration à 5 lignes : ne montre pas une liste dense. |
| CG-54 | Twenty, panneau : sections repliables, vide = nom du champ en gris | capture (I) | CONFIRMÉ À LA LECTURE | - |
| CG-56 | Attio, réglages du kanban | capture (I) | CONFIRMÉ, À CORRIGER | Date « inconnue » : une autre capture de la même série affiche le 07/02/2023. Probablement périmé. |
| CG-60 | Close : consigner un appel passé hors logiciel | aide Close (T) | CONFIRMÉ À LA LECTURE | - |
| CG-65 | WhatsApp dans HubSpot : compte personnel exclu, fenêtre de 24 h | aide HubSpot (T) | CONFIRMÉ, À CORRIGER | L’exclusion du compte personnel est dans la page (la lane la donnait en extrait). « Même numéro = choix manuel » : non retrouvé. |
| CG-77 | Mouvement réduit respecté | W3C (T) | CONFIRMÉ À LA LECTURE | Critère de niveau AAA. |
| CG-88 | Recherche « contient » | doc Odoo, aide Close (T) | CONFIRMÉ À LA LECTURE | - |
| CG-91 | SmartSuite permet de couper l’édition en cellule | notes de version (T) | CONFIRMÉ À LA LECTURE | - |
| CS-27 | Tableau : filet coloré par colonne | capture (I) | CONFIRMÉ À LA LECTURE | - |
| CS-31 | Contre-exemple : 15 onglets, blocs vides | capture JobNimbus (I) | CONFIRMÉ À LA LECTURE | - |
| CS-37 | Facture lue par IA = brouillon ; prix vide si tranches | aide Reonic (T) | CONFIRMÉ À LA LECTURE | - |
| CS-38 | La qualification ne retarde pas la reprise en main | aide Reonic (T) | CONFIRMÉ À LA LECTURE | - |
| CS-47 | Accueil de l’application Reonic | capture App Store (I) | CONFIRMÉ, À CORRIGER | La pastille « NOW » marque le rendez-vous en cours, pas une urgence. Écran de chantier, pas de vente. |
| CS-62 | Aucune critique trouvée du pourcentage de complétude | absence de résultat | EXTRAIT SEULEMENT | Repose sur une recherche en extraits, dit par la lane ; ne fonde rien. Une page de motifs lue déconseille d’ailleurs l’indicateur pour les objectifs critiques. |
| CS-64 | LeadSquared : plusieurs fiches ouvertes en onglets | aide et capture (T, I) | CONFIRMÉ À LA LECTURE | - |
| VU-1 | La saisie vécue comme une corvée | S1, S2, S5, S6 (T) | CONFIRMÉ, À CORRIGER | Discours d’éditeurs, pas voix d’utilisateurs : 6 sources sur 7. S3 et S4 injoignables, S7 non rouverte. À déclasser en « vraisemblable ». |
| VU-10 | Précédent / suivant (demande) | voir VU-3 (R) | CONFIRMÉ À LA LECTURE | - |
| VU-17 | Visuel et retenue loués | avis App Store Pipedrive, HubSpot (T) | CONFIRMÉ, À CORRIGER | Éloges réels ; mais dans les mêmes flux, IvanVillalobos (2025) juge l’écran du pipeline trop chargé. À ajouter. |
| VU-26 | Langue arabe réclamée | avis Bitrix24, App Store saoudien (T) | CONFIRMÉ, À CORRIGER | 6 avis (2017 à 2026), pas 3. Demande de langue d’interface seulement. |
| VU-29 | WhatsApp : une entrée par conversation | fil HubSpot (R) | CONFIRMÉ À LA LECTURE | Un seul utilisateur ; les autres sont liés à des vendeurs. Reste une anecdote. |
| VU-32 | Peur de perdre ses contacts | commentaires Habr (T) | CONFIRMÉ, À CORRIGER | Le commentaire lu est ironique : le carnet s’emporte en partant. Anecdote, rien à dessiner. |
| VU-38 | Impression : 10 utilisateurs | fils (R) | CONFIRMÉ À LA LECTURE | 2 vendeurs correctement exclus. |

## 3. Cohérence

### Contredit la production ou « À ne pas casser »

1. **Enregistrement explicite du texte** (crm-generaux, round 4 : Entrée / Échap visibles). La fiche enregistre seule, affiche « ✓ Enregistré » et réessaie ; cela figure dans « À ne pas casser ». Ne pas reprendre pour la fiche. À discuter seulement pour une cellule de la liste.
2. **Masquer tous les champs vides.** Sur une fiche réelle, l’essentiel est vide : presque tout disparaîtrait, et une facture ou un raccordement manquant ne serait plus demandé. crm-solaire se contredit : proposition 5 (masquer par défaut) contre son propre contre-argument (garder les dix champs d’énergie). Le contre-argument l’emporte : replier selon le type d’installation, garder les dix champs visibles même vides, bouton « voir tout ».
3. **Précédent / suivant, retour conservé** : déjà en place depuis la liste. Les vrais manques sont la fiche ouverte par son adresse et le bouton Retour du téléphone, qui quitte la liste.
4. **WhatsApp** : le bouton existe, mais hors de l’écran. C’est une question de place, pas une fonction à créer.
5. **Recherche** : les propositions traitent la forme du numéro. Notre recherche ne porte que sur les leads déjà chargés ; sans recherche côté serveur, la normalisation ne change pas grand-chose.
6. **Vignette du toit, carte** : 3 % des leads ont un GPS. L’image serait vide presque partout.

### Contradictions entre fichiers

7. **Vues** : « Mes leads, Équipe, Froid, Archivés » (généraux) contre « À travailler, Mes leads, Froids, Signés, Archivés » (solaire). Aucune source ne départage.
8. **Notes** : zone à part (CG-14, CS-55, proposition 16) contre un seul journal avec notes d’abord (voix, proposition 20). CS-55 montre en fait les deux à la fois.
9. **Champ vide** : masqué (CS-2, CG-9), tiret (CG-49, CS-54), nom du champ en gris (CG-54). Trois façons, aucune comparaison d’usage.
10. **Motif** : obligatoire (solaire, 9) contre demandé seulement à la sortie (généraux, round 3, et le contre-argument du même fichier solaire).
11. **Densité** : lignes de 32 à 40 px et « lignes serrées » contre l’ambiance aérée vantée ailleurs (Folk, environ 80 px par champ). Pour une liste de travail, seule la densité a des voix, et elles datent de 2016.

### Propositions sans constat derrière

12. « N fiches masquées » avec le nombre ; accents et ordre des mots dans la recherche (dit par la lane) ; bouton d’appel sur la carte de liste ; choix de 2 à 4 textes WhatsApp ; valeur « déclaré » ou « estimé » par champ. Sur ce dernier point, CS-8 colore un graphique de proposition client, pas une fiche. Ce sont des idées défendables, à présenter comme des choix.
13. **Fusion annulable** : aucun produit lu ne l’offre, trois la disent définitive. Le délai de grâce demandé par des utilisateurs est la forme la plus réaliste.

### Éditeurs, vendeurs et totaux

14. VU-1 et VU-14 reposent surtout sur des éditeurs et sont pourtant marqués « établi ».
15. Des comptes HubSpot « system », des employés et des vendeurs ont été comptés comme auteurs (CG-85, CG-87, VU-4, VU-15).
16. VU-25 passe d’anecdote à « plus de 10 auteurs » en ajoutant des sujets voisins : dans les fils HubSpot relus, une seule personne demande la fiche large ; un autre cas est un formulaire scolaire ; le fil ERPNext date de 2015 et parle de factures. À garder comme indice faible. VU-31 (carte) vise la préparation de déplacements, pas la liste. Le fil HubSpot de VU-24 ressemble à une panne plus qu’à un rejet de refonte.
17. VU-27 sous-estime les critiques : 9 avis Product Hunt sur Linear en portent sur la page lue, contre 4 éloges relevés.

### Généralisations à partir d’un seul produit

18. Un seul bouton plein (HubSpot) ; ordre identité, étapes, détails (ServiceTitan, surtout) ; indicateurs en tête de liste ; carte de liste téléphone (Solteo, des projets et non des leads) ; pourcentage de complétude (Creatio, documentation d’une ancienne version).

## 4. Ce qui manque encore pour décider

| Point | Manque | Qui peut répondre |
|---|---|---|
| Fonctionnalités | Aucune fiche de prospect solaire de bureau n’a été vue en vrai | Web : compte d’essai ou démonstration, avec l’accord de Reda |
| Fonctionnalités | Le geste « appel + note + étape » en une fois, pour un appel passé au téléphone personnel | Équipe : aucun produit lu ne le montre en entier |
| Fonctionnalités | Quelles vues, quelles notes méritent d’être épinglées, quels champs bloquent un devis | Équipe |
| Facilité | Aucun temps ni nombre de gestes mesuré ; les « 1 clic, 2 clics » sont déduits de pages d’aide | Nous : chronométrer l’écran actuel, puis les maquettes |
| Facilité | Ce que les deux commerciales regardent d’abord pendant un appel ; ordre des dix champs d’énergie ; part du téléphone et de l’ordinateur | Équipe : une demi-heure d’observation ; les journaux de production pour l’appareil, s’ils l’enregistrent |
| Facilité | Aucune voix marocaine ni en darija sur une fiche ou une liste | Équipe : le web a été cherché sans résultat |
| Beauté | Captures fixes de démonstrations, souvent anciennes ; rien sur le survol, le focus, le mouvement réel | Web en partie (essai) ; sinon prototype cliquable |
| Beauté | Libellés français longs, noms marocains, fiches à moitié vides, liste dense | Nous : maquettes remplies avec la forme réelle de nos données |
| Beauté | Ce qui plaît à Reda et aux commerciales | Équipe : comparer des maquettes deux par deux, même contenu |

Recommandation : ne pas relancer de recherche web large. Observer une commerciale, chronométrer trois gestes, puis comparer deux maquettes.

## 5. Bilan chiffré

| Verdict | Partie 1 | Tirage | Total |
|---|---|---|---|
| CONFIRMÉ À LA LECTURE | 22 | 16 | 38 |
| CONFIRMÉ, À CORRIGER | 22 | 8 | 30 |
| LA SOURCE DIT AUTRE CHOSE | 1 | 0 | 1 |
| NON RELISIBLE | 0 | 1 | 1 |
| EXTRAIT SEULEMENT | 0 | 1 | 1 |
| **Total** | 45 | 26 | 71 |

Confirmées telles quelles : 38 sur 71. Corrigées : 31 sur 71. Sans fondement utilisable : 2 sur 71.

Points non vérifiés, hors tableau : la palette Ctrl+K de Close (CG-27 ; la page lue donne Ctrl+Maj+F pour la recherche) ; VU-23.
