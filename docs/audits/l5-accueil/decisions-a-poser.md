# Décisions du fondateur à poser (catégorie H) — L5 accueil + approbations

À poser en UN lot par la session du poste, avec la maquette. Recommandation en premier. Rien n'est construit
de ce qui en dépend. Preuves : `recherche/SYNTHESE-RECHERCHE.md` (pages lues et contre-vérifiées) et notre usage lu dans
le code (`inventaire.md`), jamais mesuré à l'écran ni en production.

| # | Question | Recommandation | Autres options | Ce que ça touche | Coût si faux |
|---|---|---|---|---|---|
| H1 | L'accueil doit-il dire à chacun ce qui l'attend ? Aujourd'hui c'est une grille d'applications : le directeur fait environ 7 clics et 6 écrans pour savoir ce qui a besoin de lui. **Attention : le 17/11/2026 (D-ASUP-7) tu as choisi de RETIRER les compteurs « en retard / aujourd'hui » plutôt que d'en faire une tuile d'accueil.** | Une bande « À traiter » au-dessus de la grille, propre à chaque personne : approbations qui attendent MA décision, MES relances en retard, MES visites du jour, MES tâches ; chaque ligne ouvre la liste déjà filtrée. La grille reste dessous, inchangée. Pour : Jobber, HubSpot et GitHub ouvrent ainsi, et des utilisateurs le demandent (au moins 9 auteurs sur Asana, 4 sur Dolibarr). Contre : aucune étude ne mesure un gain, et au moins 16 auteurs ont refusé qu'on leur retire la grille (ici elle reste). | (b) chacun choisit son écran d'arrivée (ma file, mes visites, approbations, grille) : le choix existe déjà à moitié, il sera complété de toute façon (E8) ; (c) ne rien changer (D-ASUP-7 reste tel quel) | `pages/home`, une route de résumé par personne | réversible (interrupteur) ; si faux : une bande qu'on ignore |
| H2 | Que compte le chiffre d'une tuile ? Aujourd'hui : kWc décimaux (Ventes), dépense pub en MAD, note sur 100, total des leads de la société — sans unité. | Un chiffre de tuile = un nombre entier de choses qui attendent la personne dans cette app ; sinon pas de chiffre. Les indicateurs (kWc, MAD, note) restent dans leurs tableaux de bord. | garder les indicateurs mais afficher l'unité ; aucun chiffre sur les tuiles | `reporting/reports.py` + une ligne de tâche chez chaque fournisseur (lead, devis, acquisition, sécurité) | faible |
| H3 | Les chiffres des tuiles suivent-ils la portée du rôle (D-ALEC-2, 11/11/2026) ? Une commerciale reçoit aujourd'hui les chiffres de toute la société, dépense pub comprise. | Oui, appliquer D-ALEC-2 tel quel : hors Directeur/Administrateur, seuls les chiffres personnels (mes tâches, mes visites, mes relances). | laisser à l'échelle société pour les rôles « responsable » | `reports.py::kpi_federes`, `useAppBadges.js` | moyen : un chiffre de collègue vu à tort |
| H4 | Qui voit quoi dans la boîte d'approbations ? Aujourd'hui tout compte interne voit toutes les lignes de la société et les boutons, puis reçoit un refus au toucher. | Chacun voit ce qu'IL peut décider, plus un onglet « Mes demandes » (ce que j'ai demandé, où ça en est) ; le Directeur voit tout. Le compteur ne compte que ce qui attend MA décision. | garder la lecture ouverte à tous mais masquer les boutons interdits | `reporting/approbations.py`, `attention_summary`, l'écran | moyen |
| H5 | La suppléance (« votre suppléant voit et décide vos demandes ») n'a aucun effet sur la file. Tenir la promesse ou corriger le texte ? | Tenir la promesse : pendant la période, le suppléant est averti, voit et décide les lignes du délégant, chaque décision tracée « au nom de » ; date de fin obligatoire. | corriger le texte (la suppléance ne vaut que pour les demandes libres) ; retirer l'onglet | agrégateur + sources | moyen : quelqu'un décide à la place d'un autre |
| H6 | Les demandes libres (onglet à part) ne sont ni dans la file ni dans les compteurs. | Une seule file : elles y entrent, avec ce qui est demandé (valeurs, pièce jointe) visible avant de décider. | garder deux onglets | agrégateur, écran | faible |
| H7 | (rien de probant trouvé dans la recherche ; notre usage seul) Dans une équipe de moins de dix, le Directeur est souvent le demandeur ; la règle « on ne décide pas sa propre demande » le bloque (documents : même l'administrateur est refusé). Le passe-outre du Directeur s'applique-t-il aux approbations ? | Oui, avec la ligne au journal habituelle (« Passe-outre du directeur »), sauf là où une preuve est en jeu. | non : séparation stricte, un second décideur est toujours requis | `core/workflow.py`, `ged/services.py`, `automation/services.py` (propriétaires sécurité, documents, paramètres) | élevé si un contrôle à quatre yeux est attendu par un tiers |
| H8 | « Approuver » part au premier toucher, sans confirmation ni annulation. | Trois règles ensemble. (1) Une approbation ordinaire : pas de confirmation, mais « Approuvé — Annuler » pendant quelques secondes, l'effet attend la fin du délai. (2) Ce qui ne se défait pas, et les décisions en lot : une confirmation qui nomme l'effet, le montant et la personne. (3) Tant que l'effet n'est pas parti, on peut retirer sa décision. Le refus garde son motif. Pourquoi pas une confirmation partout : répétée, elle n'est plus lue (47 % des gens remarquent un changement au premier affichage, 7 % après répétition). Limite : aucun produit lu n'a ce « Annuler » sur une approbation, la durée est à essayer. | une confirmation à chaque approbation ; ne rien changer | écran + un délai côté serveur avant l'effet | moyen : une approbation par erreur lance une action |
| H9 | (rien de probant trouvé dans la recherche ; notre usage seul) Technicien et Magasinier ont une tuile « ANALYSE » qui ouvre en fait les approbations ; il n'existe pas de tuile « Approbations ». | Une entrée « Approbations » à son nom (tuile ou ligne de la bande H1), montrée à qui a quelque chose à décider ou à suivre. | ne rien changer | registre des apps (`module.config.jsx`) | faible |
| H10 | Le lien d'une ligne d'approbation ouvre le chantier, pas la demande ; les autres sources n'ont aucun lien. | Une fiche courte de la demande, ouverte sur place (ce qui est demandé, par qui, montant, pièces), avec Approuver / Refuser dedans. | lien vers l'écran d'origine de chaque source | écran + un détail par source | faible |
| H11 | Le motif d'un refus venant d'une automatisation n'est gardé nulle part : le demandeur ne le reçoit pas, alors que l'écran dit « transmis tel quel ». Le garder demande un champ de plus en base (une migration). | Oui : ajouter le champ et transmettre le motif. | corriger seulement la phrase de l'écran | modèle `AutomationApproval`, une migration | faible |

## Quelle maquette montrer pour quelle question (dossier `maquettes/`, captures dans `maquettes/captures/`)

| Question | Vues |
|---|---|
| H1 | `Accueil-Directeur`, `Accueil-Commerciale`, `Accueil-Technicien`, `Accueil-vide-telephone`, `Accueil-non-charge-telephone` |
| H2, H3 | `Accueil-Directeur`, `Accueil-Commerciale` |
| H4 | `Approbations`, `Approbations-mes-demandes-telephone`, `Approbations-decidees` |
| H5 | `Approbations-delegations` (en partie : rien du côté du suppléant) |
| H6 | `Approbations`, `Approbations-fiche-libre-telephone` |
| H7 | aucune : à poser par écrit |
| H8 | `Approbations-telephone`, `Approbations-confirmer-telephone`, `Approbations-lot`, `Approbations-decidees` |
| H9 | `Accueil-Technicien` (en partie : aucune tuile « Approbations » dessinée) |
| H10 | `Approbations`, `Approbations-fiche-telephone` |
| H11 | `Approbations-refus-telephone` (en partie : l'exemple est un achat, pas une automatisation) |

## À choisir avec les maquettes (critère K8)
- **Écran de référence de chaque vue** (proposition) : Things 3 « Today » pour l'accueil ; Linear « Inbox » pour la boîte
  au bureau ; Spendesk ou Microsoft Dynamics pour la boîte au téléphone. Adresses : `recherche/SYNTHESE-RECHERCHE.md` § 3.3.
- **Mots d'ambiance** (proposition) : calme, net, rangé, franc, lumineux sur nuit.

## Choix pris seul pendant le lot 1 (réversibles, jamais enregistrés comme des décisions de Reda)
Voir `ETAT.md` § « Choix pris seul ».
