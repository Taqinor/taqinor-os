# Paramètres — tour 3 — lane P-facilite-beaute

Question : qu'est-ce qui rend une page de réglages facile et belle ? Priorités du tour : constats sans seconde source, constats
disputés, navigation d'un grand espace de réglages, téléphone, états (chargement, vide, erreur, droits), accessibilité,
refontes mesurées. Recherche du 01/01/2027 : 30 recherches web (plafond atteint), 42 pages neuves ouvertes, dont 39 avec un
contenu utile au sujet.

Les pages sont lues à travers WebFetch (un modèle lit la page et répond) : les citations sont celles qu'il rapporte, à
recontrôler. Exception : l'étude FSE 2015 (source 1) a été lue dans le texte extrait de son PDF. « (résumé) » = vu seulement
dans un résultat de moteur, ne fonde rien. Aucune page lue ne contenait de consigne adressée à un agent.

## Sources ouvertes

1. https://cseweb.ucsd.edu/~tixu/papers/fse15.pdf (étude FSE 2015 sur les paramètres de configuration)
2. https://arxiv.org/html/2412.17329 (revue sur les valeurs par défaut sûres ; 100 000 premiers caractères sur 114 941)
3. https://design.va.gov/components/tabs (maj 27/10/2026)
4. https://design.va.gov/components/sidenav (maj 03/12/2026)
5. https://design.va.gov/components/form/
6. https://design.va.gov/components/loading-indicator (maj 27/10/2026)
7. https://www.nngroup.com/articles/tabs-used-right/ (02/08/2024, relu 02/09/2026)
8. https://www.nngroup.com/articles/accordions-on-desktop/ (30/07/2023)
9. https://www.nngroup.com/articles/mobile-accordions/ (31/05/2015)
10. https://www.nngroup.com/articles/errors-forms-design-guidelines/ (2019, relu 12/12/2024)
11. https://www.nngroup.com/articles/interpreting-tree-test-results/ (19/01/2024)
12. https://learn.microsoft.com/en-us/windows/apps/design/controls/navigationview (maj 02/10/2026)
13. https://smashingmagazine.com/2022/09/inline-validation-web-forms-ux/
14. https://smashingmagazine.com/2024/05/hidden-vs-disabled-ux (21/05/2024)
15. https://www.w3.org/WAI/ARIA/apg/patterns/switch/
16. https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/switch_role
17. https://www.w3.org/WAI/tutorials/forms/grouping/ (maj 27/03/2026)
18. https://www.w3.org/WAI/tutorials/forms/multi-page/ (maj 27/07/2019)
19. https://design.gitlab.com/patterns/settings-management
20. https://gitlab.com/gitlab-org/gitlab-design/-/issues/1363
21. https://gitlab.com/gitlab-org/gitlab/-/issues/549574
22. https://gitlab.com/gitlab-org/gitlab/-/issues/434080
23. https://designsystem.emarsys.net/docs/patterns/permission-handling/
24. https://design-system.agriculture.gov.au/patterns/loading-error-empty-states
25. https://superset.apache.org/developer-docs/guidelines/design-guidelines
26. https://git.drupalcode.org/project/contribution_records/-/work_items/3556260
27. https://www.atlassian.com/blog/how-we-build/how-we-built-a-navigation-that-works-for-everyone (31/01/2025)
28. https://www.figma.com/blog/inside-figma-enterprise-explained/ (27/08/2020)
29. https://www.usertesting.com/resources/customers/tealium (témoignage publié par un vendeur d'outil de test)
30. https://blog.codepen.io/2020/09/14/settings-redesigned/
31. https://blog.github.com/news-insights/the-library/settings-refresh/ (2012)
32. https://www.mangoapps.com/help/admin_settings_hub
33. https://doc.workday.com/adaptive-planning/en-us/workday-adaptive-planning-documentation/security-and-administration/using-administration/system-settings/next-gen-user-interface.html
34. https://help.shopify.com/en/manual/shopify-admin/shopify-app/using-the-shopify-app
35. https://community.home-assistant.io/t/why-the-heck-is-settings-so-confusing-to-navigate/467146 (09-10/2022)
36. https://forums.opera.com/post/287425
37. https://bugzilla.mozilla.org/show_bug.cgi?id=2014603
38. https://bugzilla.mozilla.org/show_bug.cgi?id=782599 (doublon fermé, rien d'utile)
39. https://docs.oracle.com/en/cloud/saas/taleo-enterprise/23b/ottcg/t-resettingthedefaultvalueofasetting.html

Ouvertes sans rien sur le sujet : jetbrains.com/help/idea/configuring-project-and-ide-settings.html et /new-ui.html,
learn.microsoft.com/en-us/windows/terminal/customize-settings/profile-general.

## Sources refusées

Refus du site (403), non retentés : support.zendesk.com, connect.mozilla.org, medium.com, canvas.workday.com.

Non joignables depuis l'outil : forum.asana.com, design.basis.com, meta.discourse.org, digital.govt.nz, primer.style (ce
tour), product.hubspot.com, resources.workable.com, nngroup.com sans « www » (la même page avec « www » a répondu),
docs-archive.cloudera.com, techdocs.genetec.com, support.optimizely.com, chi1996.acm.org, cs.unibg.it,
neverworkintheory.org, forum.ghost.org (ce tour), www.elastic.co ; www.lri.fr (certificat invalide) ;
www.galaxus.ch (aucune donnée en 30 s).

404 : designsystem.emarsys.net/patterns/permission-handling-guidelines, designsystem.tech.gov.sg (tabs),
design.va.gov/content-style-guide/messaging-error-messages, design.va.gov/components/form/save-in-progress,
jetbrains.com/help/idea/settings-reference-dialog.html.

## Points de donnée

Date = date de la page si connue, sinon consultée le 01/01/2027. « s. N » = source N ci-dessus (l'URL y est).

### Peu de gens changent les réglages, marque « modifié », fil d'Ariane

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 1 | S | logiciels serveur (des milliers de clients d'un stockage, des centaines d'Apache et MySQL) | Seuls 6,1 à 16,7 % des paramètres sont réglés par la majorité ; jusqu'à 54,1 % le sont rarement | chercheurs | s. 1 | 2015 | page lue (PDF) |
| 2 | S | idem | Jusqu'à 53,3 % des erreurs de configuration : « users' staying with default values incorrectly » | chercheurs | s. 1 | 2015 | page lue (PDF) |
| 3 | S | idem | 17,3 à 48,5 % des problèmes signalés : ne pas savoir trouver ou régler le bon paramètre | chercheurs | s. 1 | 2015 | page lue (PDF) |
| 4 | S | idem | Chercher par mots clés dans les manuels (pas dans l'application) aide mal à trouver le paramètre | chercheurs | s. 1 | 2015 | page lue (PDF) |
| 5 | S | idem | Séparer les paramètres rarement réglés des courants ; jusqu'à 51,9 % pourraient être cachés ou retirés (stockage) | chercheurs | s. 1 | 2015 | page lue (PDF) |
| 6 | S | toutes | Preuve faible : « much of the reasoning has been speculative » ; seul chiffre relevé : 83,2 % d'étudiants gardent le mot de passe initial | chercheur (revue) | s. 2 | 2024 | page lue (partielle) |
| 7 | F | Oracle Taleo | Remise par défaut réglage par réglage : « Click Reset next to the name of the setting. » ; rien sur une marque « modifié » | éditeur | s. 39 | 01/01/2027 | page lue |
| 8 | S | Firefox | Fil d'Ariane ajouté dans l'en-tête des sous-pages de réglages (livré, Firefox 151) ; pas dans les résultats de recherche | développeurs | s. 37 | 01/01/2027 | page lue |
| 9 | S | Opera (forum) | Demande du fil d'Ariane ou de la section parente dans les résultats de recherche des réglages ; 1 auteur (anecdote) | utilisateur | s. 36 | non datée | page lue |

### Navigation d'un grand espace de réglages

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 10 | S | VA (système de design) | Onglets au mieux à 3 ou moins ; navigation latérale « when the content has over 4 or 5 sections » | système de design public | s. 3 | 27/10/2026 | page lue |
| 11 | S | VA | Sur petit écran, des onglets qui défilent sont durs à trouver ; composant « should be used sparingly » | idem | s. 3 | 27/10/2026 | page lue |
| 12 | S | VA | Latérale : 1 ou 2 niveaux ; au mobile repliée par défaut derrière un bouton ; trop longue, le bas est manqué | idem | s. 4 | 03/12/2026 | page lue |
| 13 | S | Windows NavigationView | Haut : 5 catégories ou moins ; gauche : « 5-10 equally important top-level navigation categories » | éditeur de plateforme | s. 12 | 02/10/2026 | page lue |
| 14 | S | Windows NavigationView | Adaptation : bouton menu seul à 640 px et moins, icônes de 641 à 1007 px, panneau complet au-delà | idem | s. 12 | 02/10/2026 | page lue |
| 15 | S | NN/g | Séparer onglets dans la page et onglets de navigation ; « The fewer tabs, the better. » ; pas de rangées empilées | cabinet de recherche UX | s. 7 | 2024 / 2026 | page lue |
| 16 | S | NN/g | Ordinateur : accordéon si l'on lit peu de sections ; tout montrer si l'on a besoin de l'essentiel | cabinet de recherche UX | s. 8 | 30/07/2023 | page lue |
| 17 | S | GitLab | Ne pas ajouter de pages de réglages au menu ; raccourci depuis la fonction vers la section exacte | système de design | s. 19 | 01/01/2027 | page lue |
| 18 | S | GitLab | Constat interne : réglages durs à trouver, dépliants, texte bavard ; 43 correctifs recensés, 5 seulement mis à jour, aucun planifié | équipe UX | s. 20 | non datée | page lue |
| 19 | F | MangoApps | Page d'accueil à 4 catégories de cartes (titre + une ligne), accès rapide (6), recherche, menu latéral ; seuls les éléments permis | éditeur | s. 32 | 01/01/2027 | page lue |
| 20 | F | Workday Adaptive Planning | Réglages réunis sur une seule page « Configuration », ouverte depuis le menu latéral ; 10 pages épinglables | éditeur | s. 33 | 01/01/2027 | page lue |
| 21 | S | CodePen | Onglets du haut remplacés par un menu vertical permanent, plus facile à parcourir ; confusion cause de tickets (non chiffrés) | éditeur | s. 30 | 14/09/2020 | page lue |
| 22 | S | Figma | Réglages d'administration séparés de la page visible par tous les membres | éditeur | s. 28 | 27/08/2020 | page lue |
| 23 | S | GitHub | Réglages d'organisation rapprochés des réglages personnels (lien jugé dur à trouver) | éditeur | s. 31 | 2012 | page lue |
| 24 | S | Home Assistant (forum) | 14 auteurs dont 10 se plaignent : réglages éparpillés, recherche réclamée (comptage de l'outil) | utilisateurs | s. 35 | 09-10/2022 | page lue |

### Téléphone

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 25 | F | Shopify (application) | L'aide ne cite que des réglages d'application : icône, langue, notifications ; aucun réglage de boutique cité | éditeur | s. 34 | 01/01/2027 | page lue |
| 26 | S | NN/g | Accordéons utiles au mobile comme table des matières ; le retour doit refermer la section, pas quitter la page | cabinet de recherche UX | s. 9 | 31/05/2015 | page lue |

### Droits : cacher, désactiver, lecture seule

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 27 | S | toutes | Jamais possible pour cette personne : cacher ; pertinent mais non modifiable : désactiver ou lecture seule ; toujours dire pourquoi | presse métier | s. 14 | 21/05/2024 | page lue |
| 28 | S | GitLab | Caché faute de droit ; désactivé avec explication si la fonction n'est pas activée ou si un réglage parent commande | éditeur | s. 22 | vers 12/2023 | page lue |
| 29 | S | GitLab | La raison s'écrit à l'écran, pas en infobulle : le clavier n'atteint pas l'infobulle d'un élément désactivé | éditeur | s. 22 | vers 12/2023 | page lue |
| 30 | S | GitLab | Lecture seule des réglages : recherche et dépliants gardés, boutons principaux retirés, tableaux en texte | éditeur | s. 21 | non datée | page lue |
| 31 | S | Emarsys | Dans le parcours principal : désactiver avec infobulle ; écran interdit : page « Permission Denied » nommant le droit, bouton Retour | système de design | s. 23 | 01/01/2027 | page lue |
| 32 | S | GitLab | « A user should never wonder why they cannot change something. » | système de design | s. 19 | 01/01/2027 | page lue |

### Chargement, vide, erreur, enregistrement

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 33 | S | ministère australien | Section en échec : titre « Failed to load », explication courte, bouton Réessayer | système de design public | s. 24 | 2026 | page lue |
| 34 | S | idem | Vide seulement après un chargement réussi ; une action utile ; texte « Loading » caché pour lecteur d'écran avec le squelette | idem | s. 24 | 2026 | page lue |
| 35 | S | VA | Message d'attente : verbe + objet (« Saving your draft… »), annoncé en aria-live poli | système de design public | s. 6 | 27/10/2026 | page lue |
| 36 | S | Superset | « Do not start the user in an error state. » ; un seul bouton principal par page | éditeur open source | s. 25 | 01/01/2027 | page lue |
| 37 | S | Superset | Exemple : désactiver Enregistrer tant que l'obligatoire n'est pas rempli | idem | s. 25 | 01/01/2027 | page lue |
| 38 | S | VA | « we strongly discourage disabling buttons » ; seule exception : après envoi, contre le doublon | système de design public | s. 5 | 01/01/2027 | page lue |
| 39 | S | Drupal (projet) | Deux boutons Enregistrer sur une page, chacun pour sa section : des saisies perdues ; 1 signalement | contributeur | s. 26 | non datée | page lue |

### Validation à la sortie du champ

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 40 | S | NN/g | Signaler l'erreur dès que le champ est fini, jamais avant qu'on l'ait quitté ; résumé en haut en plus, pas seul | cabinet de recherche UX | s. 10 | 2019 / 2024 | page lue |
| 41 | S | Smashing | À la sortie du champ vaut mieux que pendant la frappe ; champ obligatoire vide : « only on submit » ; aucun chiffre comparatif | presse métier | s. 13 | 2022 | page lue |
| 42 | S | VA | Erreur seulement après interaction avec ce champ | système de design public | s. 5 | 01/01/2027 | page lue |

### Accessibilité

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 43 | S | W3C APG | Interrupteur : « the label on a switch does not change when its state changes » ; Espace bascule | norme W3C | s. 15 | 01/01/2027 | page lue |
| 44 | S | W3C APG / MDN | Groupe d'interrupteurs : fieldset + legend ; `aria-checked` obligatoire ; pas d'état « mixte » | norme W3C / référence | s. 15, 16 | 01/01/2027 | page lue |
| 45 | S | W3C WAI | Regrouper par fieldset, légende courte (relue avec chaque libellé) | norme W3C | s. 17 | 27/03/2026 | page lue |
| 46 | S | W3C WAI | Long formulaire en étapes logiques ; progression dans le titre de page ; données de l'étape conservées | norme W3C | s. 18 | 27/07/2019 | page lue |
| 47 | S | VA | Onglets dans le contenu principal après le h1 ; le focus reste sur l'onglet choisi ; libellés clairs | système de design public | s. 3 | 27/10/2026 | page lue |

### Refontes mesurées

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 48 | S | Tealium (navigation du produit, pas les réglages) | Tests d'arborescence : réussite 8 % à 29 %, premier clic 15 % à 48 % ; nombre de participants non dit | témoignage vendeur | s. 29 | non datée | page lue |
| 49 | S | Atlassian (navigation, pas les réglages) | Après refonte, 2,7 % reviennent à l'ancienne contre environ 5 % attendus ; résultats dits préliminaires | éditeur | s. 27 | 31/01/2025 | page lue |
| 50 | S | tests d'arborescence en général | 98 études : « the median success rate for tasks was 62% » (repère pour juger un rangement) | cabinet de recherche UX | s. 11 | 19/01/2024 | page lue |

Vus en résumé seulement, ne fondent rien : HubSpot, page des préférences de notification, tickets 81 à 61 (hôte non joignable) ;
Genetec (bouton orange montrant la valeur par défaut) et Cloudera (icône d'annulation) pour la marque « modifié ».

## Ce qui revient le plus

Compte de sources distinctes de ce tour ; guides et éditeurs, pas des voix d'utilisateurs sauf mention.

| thème | sources | points |
|---|---|---|
| Peu d'onglets, menu latéral au-delà de 4 à 10 catégories, 2 niveaux | 6 (VA x2, Windows, NN/g, CodePen, GitLab) | 10-17, 21 |
| Selon le droit : cacher, ou montrer en lecture seule en disant pourquoi | 4 (Smashing, GitLab, Emarsys, MangoApps) | 19, 27-32 |
| Validation à la sortie du champ pour un champ rempli, pas pendant la frappe | 3 (NN/g, Smashing, VA en partie) | 40-42 |
| Réglages éparpillés ou introuvables | 4 (étude FSE, GitLab, Home Assistant, GitHub) | 3, 18, 23, 24 |
| États distincts : chargement, vide, erreur avec réessai | 3 (Australie, VA, Superset) | 33-36 |
| Interrupteurs et groupes : libellé fixe, fieldset | 3 (W3C x2, MDN) | 43-45 |

Constats laissés ouverts par les tours 1 et 2 (T1 / T2) :

| constat | verdict du tour 3 |
|---|---|
| « Peu de gens changent les réglages » (T1-19) | SECONDE SOURCE trouvée et NUANCÉE : la plupart des PARAMÈTRES ne sont réglés que par une minorité (n° 1), sur des logiciels serveur tenus par des administrateurs. Ce n'est pas « personne ne change rien ». Et garder un défaut à tort cause beaucoup d'erreurs (n° 2). |
| Fil d'Ariane dans les résultats de recherche (T1-4) | TOUJOURS une seule règle lue (Android). Le fil d'Ariane en tête de sous-page est confirmé (n° 8) ; pour les résultats, une demande isolée (n° 9). |
| Marque « modifié » + retour au défaut (T1-21) | À MOITIÉ : remise par défaut par réglage confirmée (n° 7) ; la marque visible reste à une seule source lue (VS Code). |
| Valider à la sortie du champ (T1-31/32 contre T1-33) | PENCHE pour, sans être tranché : n° 40-42. Conciliation : à la sortie pour un champ rempli, jamais pendant la frappe, obligatoire vide à l'envoi. GOV.UK reste contre et aucune étude n'isole ce moment. |
| Bouton Enregistrer quand rien n'a changé (T1-12 contre T1-16) | NON TRANCHÉ : aucune étude. VA déconseille de désactiver (n° 38, cas des champs manquants), Superset désactive pour l'obligatoire manquant (n° 37) ; aucune des deux pages ne traite « rien à enregistrer ». |

## Contre-argument

- Contre « cacher ou retirer les réglages peu utilisés » : jusqu'à 53,3 % des erreurs viennent d'un défaut gardé à tort (n° 2).
  Un réglage rarement touché mais propre à la société (taux, identité, délais) doit rester visible, voire signalé tant qu'il
  n'est pas confirmé (cette dernière idée est une déduction, aucune source ne la formule).
- Contre « la recherche suffit » : chercher par mots clés dans les manuels trouvait mal le paramètre (n° 4 ; ce n'était pas une
  recherche dans l'application).
- Contre « toujours expliquer en infobulle » : Emarsys la recommande (n° 31), GitLab l'écarte pour le clavier (n° 29).
- Contre « la page d'accueil à cartes est meilleure » : aucune comparaison lue avec le menu latéral ; un essai de comptes
  clients (commerce) donnerait des cartes bonnes seulement si elles sont très homogènes (résumé, Baymard, non ouvert).
- Contre le menu latéral : selon les auteurs d'Atlassian, les réglages ont d'abord été plus durs à trouver après déplacement
  (résumé ; la page ouverte ne le dit pas).

## Écrans de référence nommés

Aucun écran vu en image ni essayé : « à regarder » vient du texte des pages.

| produit | écran | lien | à regarder |
|---|---|---|---|
| MangoApps | Settings Hub | https://www.mangoapps.com/help/admin_settings_hub | cartes par catégorie, accès rapide, recherche qui remplace les cartes, filtrage par rôle |
| Windows | NavigationView | https://learn.microsoft.com/en-us/windows/apps/design/controls/navigationview | passage panneau / icônes / bouton menu selon la largeur |
| VA.gov | Navigation latérale | https://design.va.gov/components/sidenav | repli derrière un bouton au mobile |
| Firefox | Paramètres, sous-pages (151) | https://bugzilla.mozilla.org/show_bug.cgi?id=2014603 | fil d'Ariane dans l'en-tête |
| GitLab | Réglages en lecture seule | https://gitlab.com/gitlab-org/gitlab/-/issues/549574 | traitement composant par composant (proposition, pas forcément livrée) |
| Emarsys | Écran interdit | https://designsystem.emarsys.net/docs/patterns/permission-handling/ | droit nommé, bouton Retour |
| ministère australien | Chargement, erreur, vide | https://design-system.agriculture.gov.au/patterns/loading-error-empty-states | échec d'une section avec Réessayer |

## Nouveau par rapport aux tours 1 et 2

Thèmes vraiment NEUFS : 4.

1. Droits dans les réglages : cacher, lecture seule ou désactivé selon la cause, page « accès refusé » (n° 27-32). Les tours
   précédents n'avaient que « expliquer un contrôle grisé ».
2. Échec de chargement d'une seule section, avec Réessayer (n° 33). Une seule source lue pour le motif exact.
3. Plusieurs boutons Enregistrer par section : perte de saisie (n° 39). Un seul signalement.
4. Le défaut gardé à tort est une cause d'erreur mesurée (n° 2).

Précisions de thèmes déjà connus, non comptées : seuils onglets / menu latéral et paliers de largeur, page d'accueil à cartes,
libellé fixe d'interrupteur, validation, refontes. Les tours 1 et 2 avaient 17 thèmes environ (8 + 9) : 4 neufs font environ
19 % du total, donc le critère d'arrêt (5 % au plus) N'EST PAS atteint pour cette lane.

## Zones minces

1. Aucune refonte d'une zone de RÉGLAGES mesurée avant / après et lue. Les deux chiffres lus portent sur la navigation d'un produit.
2. Aucune comparaison lue entre page à cartes, menu latéral et onglets pour des réglages.
3. Téléphone : rien de mesuré ; aucune page lue sur l'administration d'un ERP au téléphone.
4. État « rien à enregistrer » et comportement d'un formulaire pendant son chargement (afficher ou non des défauts) : aucune source lue.
5. Fil d'Ariane dans les résultats et marque « modifié » : toujours une seule source lue chacun.
6. Beauté : rien de neuf à ce tour (non priorisée).
7. Maroc, français, arabe : deux recherches (une en arabe, une en français), aucune page propre au sujet ouverte.
8. Logiciels du métier (installateurs, artisans) et première configuration : toujours non traités.
