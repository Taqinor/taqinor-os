# Paramètres — tour 2 — lane P-facilite-beaute

Question : qu'est-ce qui rend une page de réglages facile et belle ? Priorités du tour : téléphone, arabe et droite à gauche,
beauté, historique des changements, études chiffrées, bouton Enregistrer toujours actif ou non, seconde source pour le tour 1.
Recherche du 01/01/2027 : 28 recherches web, 38 pages neuves exploitables (dont quelques-unes n'apportent rien au sujet).

Les pages sont lues à travers WebFetch (un modèle lit la page et répond) : les citations sont celles qu'il rapporte, à
recontrôler. Exception : l'étude CHI 2014 (source 16) a été lue directement dans son PDF. « (résumé) » = vu seulement dans
un résultat de moteur, ne fonde rien.

## Sources ouvertes

1. https://doc.wikimedia.org/codex/latest/style-guide/bidirectionality.html
2. https://m1.material.io/usability/bidirectionality.html (ancienne version de Material)
3. https://developer.apple.com/design/human-interface-guidelines/right-to-left.md
4. https://learn.microsoft.com/en-us/globalization/input/mirroring (maj 08/04/2024)
5. https://dev.to/basharhlail/arabic-rtl-in-vue-and-tailwind-what-mirroring-alone-gets-wrong-11b8 (22/12/2026)
6. https://designsystem.gov.ae/guidelines/typography
7. https://www.w3.org/TR/alreq/ (02/10/2025 ; lue en partie, 100 000 premiers caractères)
8. https://smashingmagazine.com/2021/08/frustrating-design-patterns-disabled-buttons/
9. https://axesslab.com/disabled-buttons-suck/ (07/07/2017)
10. https://pf3.patternfly.org/v3/pattern-library/forms-and-controls/buttons-on-forms (bibliothèque archivée)
11. https://posthog.com/docs/settings/activity-logs
12. https://help.gohighlevel.com/support/solutions/articles/155000006667 (17/12/2026)
13. https://www.saasui.design/blog/saas-activity-feed-audit-log-ux-patterns (25/07/2026)
14. https://becoming-a-teacher.design-history.education.gov.uk/manage-teacher-training-applications/improving-the-activity-log-and-timeline-again (22/03/2021)
15. https://gitlab.com/gitlab-org/ux-research/-/issues/1298 (plan de recherche, sans résultats)
16. https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/42513.pdf (étude CHI 2014)
17. https://blogs.gnome.org/aday/?p=9262 (04/03/2020)
18. https://linear.app/blog/settings-are-not-a-design-failure (02/02/2022)
19. https://linear.app/changelog/2024-12-18-personalized-sidebar
20. https://linear.app/now/behind-the-latest-design-refresh (12/03/2026)
21. https://slack.com/blog/simpler-more-organized-slack-mobile-app (13/05/2020)
22. https://www.nngroup.com/articles/bottom-sheet/ (11/06/2023)
23. https://www.saasui.design/pattern/settings (catalogue, aucun jugement)
24. https://wordpress.org/plugins/simple-history/ (12/2026)
25. https://wordpress.org/plugins/dotance-settings-history/
26. https://help.quickbase.com/docs/manage-data-changes-in-audit-logs
27. https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
28. https://www.nngroup.com/articles/aesthetic-usability-effect/ (2024, relu 01/09/2026)
29. https://www.nngroup.com/articles/gestalt-proximity/ (02/08/2020)
30. https://www.nngroup.com/articles/web-form-design/
31. https://forum.ghost.org/t/the-settings-page-redesign/42063 (10/2023)
32. https://forum.ghost.org/t/new-settings-ux-just-great/41985 (10/2023)
33. https://web.dev/articles/payment-and-address-form-best-practices?hl=ar
34. https://developer.chrome.com/docs/modern-web-guidance/guides/visual-design/typography?hl=ar
35. https://docs.stripe.com/dashboard/mobile
36. https://klaviyo.com/blog/settings-page-redesign (03/05/2023)
37. https://pmc.ncbi.nlm.nih.gov/articles/PMC12286163 (2025 ; lecture de l'arabe, pas des réglages)
38. https://community.auth0.com/t/mobile-friendly-admin-ui/203443 (09/2026)

Ouvertes sans rien de lisible : https://m2.material.io/design/usability/bidirectionality.html (titre seul) ;
https://arxiv.org/pdf/2607.24571 (PDF illisible depuis l'outil) ; https://about.gitlab.com/blog/quantifying-ux-validating-the-redesign-of-gitlabs-settings-pages/
(le contenu rendu est une liste de billets) ; https://design-system.w3.org/components/ (hors sujet).

## Sources refusées

Refus du site, non retentés : saasframe.io (429), forums.macrumors.com (403), feedback.minecraft.net (403), www.3cx.com (403).

Non joignables depuis l'outil (nom non résolu) : source.firefox.dev, adrianroselli.com, cylab.cmu.edu, eleken.co,
www.patternfly.org, design.mirakl.com, baymard.com (cette fois), ux.redhat.com, designsystem.digital.gov, atlassian.design,
napier-repository.worktribe.com, webkit.org, ideas.gohighlevel.com.

404 : design.workday.com/globalization/rtl-and-bidi, le PDF u.ae du guide d'écriture arabe, le PDF Findlater
(faculty.washington.edu), shopify.dev/docs/api/app-home/patterns/settings.

## Points de donnée

Date = date de la page si connue, sinon consultée le 01/01/2027. Toutes les lignes : page lue.

### Téléphone

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 1 | F | Slack mobile | Les préférences sont sous l'onglet « Vous » : « access your preferences from the top level of the app » | éditeur | source 21 | 13/05/2020 | page lue |
| 2 | S | Slack mobile | Tout geste de balayage a aussi un bouton visible ; le téléphone n'est pas un bureau rétréci | éditeur | source 21 | 13/05/2020 | page lue |
| 3 | F | Stripe (application) | Les capacités listées (suivi, paiements, virements, clients) ne comprennent aucun réglage de compte ou d'équipe | éditeur | source 35 | 01/01/2027 | page lue |
| 4 | S | Linear | Notifications rangées par canal (bureau, mobile, e-mail, Slack), chacun avec une liste plus courte | éditeur | source 19 | 18/12/2024 | page lue |
| 5 | S | NN/g | Panneau du bas : pour une action rapide ; pas pour un contenu long, pas empilé, bouton Fermer visible | cabinet de recherche UX | source 22 | 11/06/2023 | page lue |
| 6 | S | NN/g | L'idée que le panneau du bas est plus facile à atteindre est « largely incorrect » | cabinet de recherche UX | source 22 | 11/06/2023 | page lue |
| 7 | S | WCAG 2.5.8 | Cible de 24 px ou espacement suffisant ; éléments de menu de 24 px passent, de 18 px échouent | norme W3C | source 27 | 01/01/2027 | page lue |
| 8 | S | web.dev | Ne pas utiliser `type="number"` pour un téléphone ou un numéro ; `type="tel"` ou `inputmode="numeric"` | éditeur de plateforme | source 33 | 01/01/2027 | page lue |
| 9 | S | Auth0 (forum) | Tableau de bord d'administration presque inutilisable au téléphone ; 2 auteurs (anecdote) | administrateurs | source 38 | 17-18/09/2026 | page lue |

### Arabe et droite à gauche

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 10 | S | Apple | Les chiffres d'un même nombre (téléphone, carte) gardent toujours leur ordre ; l'arabe emploie chiffres occidentaux ou orientaux selon le pays | éditeur de plateforme | source 3 | 2026 | page lue |
| 11 | S | Apple | On retourne curseurs, progression, retour, suivant ; pas les logos, photos, coches, horloges | éditeur de plateforme | source 3 | 2026 | page lue |
| 12 | B | Apple | Arabe à côté de latin en capitales : augmenter le corps d'environ 2 points | éditeur de plateforme | source 3 | 2026 | page lue |
| 13 | S | Apple | Un texte de 3 lignes ou plus s'aligne selon sa langue, pas selon l'interface | éditeur de plateforme | source 3 | 2026 | page lue |
| 14 | S | Wikimedia | Téléphones « must remain left-aligned in both LTR and RTL layouts » ; e-mails et URL non retournés ; interrupteurs retournés | système de design | source 1 | 01/01/2027 | page lue |
| 15 | S | Material (v1) | Coche à droite du libellé en RTL ; icône du champ du côté opposé ; nombres non retournés ; icônes d'horloge, d'actualisation, d'historique non retournées | éditeur de plateforme | source 2 | 01/01/2027 | page lue |
| 16 | S | Microsoft | Contrôles hérités en miroir, barre de défilement à gauche ; toutes les icônes ne se retournent pas | éditeur de plateforme | source 4 | 08/04/2024 | page lue |
| 17 | S | article développeur | `dir="ltr"` pour téléphone et e-mail, `dir="auto"` pour le texte libre ; un champ vide en `auto` met l'indication arabe à gauche | développeur | source 5 | 22/12/2026 | page lue |
| 18 | S | article développeur | Sans isolement, `+962 7 0012 3456` s'affiche à l'envers ; même piège pour un montant négatif | développeur | source 5 | 22/12/2026 | page lue |
| 19 | B | article développeur | L'espacement des lettres peut casser les mots arabes ; le remettre à zéro en RTL | développeur | source 5 | 22/12/2026 | page lue |
| 20 | B | gouvernement des Émirats | Arabe : base 16 px, interligne 1,5 au moins, aucun espacement de lettres (« where letters connect »), pas de texte justifié | système de design public | source 6 | 01/01/2027 | page lue |
| 21 | B | W3C alreq | Les hampes arabes montent et descendent bien plus que le latin ; aucune valeur d'interligne chiffrée dans la partie lue | groupe W3C | source 7 | 02/10/2025 | page lue (partielle) |
| 22 | S | Chrome | `text-align: start` sert les deux sens ; ne pas fixer la hauteur d'un bloc de texte | éditeur de plateforme | source 34 | 01/01/2027 | page lue |

### Beauté

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 23 | B | Linear (refonte 2026) | Barre latérale « a few notches dimmer » : le contenu passe devant | équipe design | source 20 | 12/03/2026 | page lue |
| 24 | B | Linear | Moins de séparateurs, plus doux (« Structure should be felt not seen ») ; icônes réduites, fonds colorés retirés ; gris plus chaud | équipe design | source 20 | 12/03/2026 | page lue |
| 25 | B | NN/g | Espace libellé-champ plus serré que l'espace avant le champ suivant ; 12 champs en 3 groupes de 4 paraissent moins lourds | cabinet de recherche UX | source 29 | 02/08/2020 | page lue |
| 26 | B | NN/g (étude de 1995, 252 personnes, 26 variantes) | Une belle interface est jugée plus facile ; l'effet suit plus la facilité PERÇUE que réelle, et ne couvre que les petits défauts | cabinet de recherche UX | source 28 | 2024 / 2026 | page lue |
| 27 | S | Linear | Les réglages ne sont pas un échec de conception ; une page d'accueil des réglages montre ce qu'on peut faire | designer éditeur | source 18 | 02/02/2022 | page lue |
| 28 | S | Linear (2024) | Quatre sections (Compte, Fonctions, Administration réservée, Équipes) ; chaque équipe résumée sur une vue ; listes en tableaux triables et filtrables | éditeur | source 19 | 18/12/2024 | page lue |
| 29 | S | Klaviyo | Réglages regroupés en onglets, sécurité déplacée dans Compte ; aucun chiffre | éditeur | source 36 | 03/05/2023 | page lue |
| 30 | B | Ghost (forum) | Refonte contestée : fil 1 = 5 auteurs mécontents ; fil 2 = 10 auteurs, 6 contre, 2 pour, 2 neutres (recoupement des auteurs entre fils non vérifié) | utilisateurs | sources 31, 32 | 17-23/10/2023 | page lue |
| 31 | B | Ghost (forum) | Griefs : trop de bruit, icônes sans couleur et texte peu lisible, titres de sous-sections sans effet au clic, liens trop loin à droite | utilisateurs | sources 31, 32 | 10/2023 | page lue |

### Historique des changements

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 32 | S | PostHog | Entrée : heure, acteur, action, portée, cible, « Before and after values for each modified field » | éditeur | source 11 | 01/01/2027 | page lue |
| 33 | F | PostHog | Filtres date, personne, portée, activité, champ, IP ; export CSV/Excel ; pas d'annulation mentionnée | éditeur | source 11 | 01/01/2027 | page lue |
| 34 | S | GoHighLevel | Clic sur une ligne = tiroir à droite avec les seuls champs changés (avant/après), sans quitter le tableau ; filtres utilisateur, module, type, période ; 60 jours | éditeur | source 12 | 17/12/2026 | page lue |
| 35 | S | guide de motifs | Libellé précis (jamais « Changes saved »), heure absolue visible, humain distinct de l'automate, réglages d'un même enregistrement groupés, entrées immuables, état vide | éditeur de bibliothèque | source 13 | 25/07/2026 | page lue |
| 36 | S | gouvernement britannique | Un journal qui ne montre pas le détail ne permet pas de savoir pourquoi une chose a changé ; détails ajoutés | équipe de service public | source 14 | 22/03/2021 | page lue |
| 37 | F | Dotance (WordPress) | Bouton Annuler par entrée ou pour tout un enregistrement ; points de retour avec aperçu ; les annulations sont elles-mêmes journalisées | éditeur d'extension | source 25 | 01/01/2027 | page lue |
| 38 | S | Dotance | Réglages pouvant enfermer dehors (rôles, URL) : taper le nom avant de restaurer ; secrets masqués à l'écran et à l'export | éditeur d'extension | source 25 | 01/01/2027 | page lue |
| 39 | F | Quickbase | Cocher des champs puis « Restore previous values » ; valeur précédente coupée au-delà d'une limite de taille | éditeur | source 26 | 01/01/2027 | page lue |
| 40 | S | Simple History | Cases affichées « On/Off » et non 1/0 ; modifications répétées d'un même réglage groupées sur une ligne | éditeur d'extension | source 24 | 12/2026 | page lue |

### Enregistrement et bouton désactivé

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 41 | S | PatternFly v3 | Formulaire court : désactiver tant que l'obligatoire manque ; long formulaire défilant : ne PAS désactiver, car champ manquant et bouton ne se voient pas ensemble | système de design | source 10 | 01/01/2027 | page lue |
| 42 | S | PatternFly v3 | Après envoi, désactiver pour éviter le doublon ; un seul bouton principal par page ; aligné à gauche en pleine page | système de design | source 10 | 01/01/2027 | page lue |
| 43 | S | Smashing | Désactivé par défaut : motif à éviter dans « many scenarios » ; valider à l'envoi ; si désactivé, le garder focalisable et dire pourquoi | presse métier | source 8 | 05/08/2021 | page lue |
| 44 | S | Axess Lab | « Keep the button enabled. Let the user click the button. » ; appui sur des observations, l'auteur dit qu'aucune étude n'existe | consultant accessibilité | source 9 | 07/07/2017 | page lue |

Aucune des sources 8, 9, 10 ne traite le cas précis « aucune modification à enregistrer » sur une page de réglages.

### Études chiffrées et formulaires longs

| n° | axe | produit | ce qui est dit | rôle de l'auteur | URL | date | lu |
|---|---|---|---|---|---|---|---|
| 45 | S | étude CHI 2014, 65 personnes, oculométrie | Trois formulaires d'inscription améliorés par 20 règles : temps de remplissage -18 % à -33 % ; moins d'envois ratés | chercheurs | source 16 | 2014 | page lue (PDF) |
| 46 | S | même étude | Effet surtout dû à : dire le format attendu AVANT, et des erreurs bien placées et visibles | chercheurs | source 16 | 2014 | page lue (PDF) |
| 47 | S | même étude | Les experts classaient les formats et l'obligatoire au 7e et 9e rang ; les utilisateurs les citaient en premier | chercheurs | source 16 | 2014 | page lue (PDF) |
| 48 | S | même étude (règles testées en bloc) | Une colonne, libellés au-dessus, ne jamais vider les champs saisis, erreurs après envoi, désactiver après le clic, pas de bouton « réinitialiser » | chercheurs | source 16 | 2014 | page lue (PDF) |
| 49 | S | NN/g | Une colonne ; champs courts liés sur une ligne ; annoncer le format ; dimensionner le champ sur la saisie attendue | cabinet de recherche UX | source 30 | 01/01/2027 | page lue |
| 50 | S | GNOME | Des gens ne trouvaient pas des réglages dans les sous-sections (dont Date et heure) ; sous-sections supprimées, réglages remontés ; maquettes papier, 4 personnes au premier tour | designer du projet | source 17 | 04/03/2020 | page lue |
| 51 | S | GitLab | Plan de test d'une recherche dans les réglages (surlignage, masquage des onglets) ; aucun résultat publié sur la page | équipe UX | source 15 | 01/01/2027 | page lue |

Limites de la source 16 : laboratoire, formulaires d'inscription de journaux, participants jeunes ; pas des réglages.

## Écrans de référence nommés

Aucun écran vu en image ni essayé : « à regarder » vient du texte des pages.

| produit | écran | lien | à regarder |
|---|---|---|---|
| Linear | Réglages (2024) et refonte visuelle (2026) | https://linear.app/changelog/2024-12-18-personalized-sidebar | sections par portée, équipe résumée, tableaux filtrables, notifications par canal |
| Slack mobile | Onglet « Vous » | https://slack.com/blog/simpler-more-organized-slack-mobile-app | accès aux préférences au premier niveau |
| GoHighLevel | Journal d'audit | https://help.gohighlevel.com/support/solutions/articles/155000006667 | tiroir avant/après, champs changés seuls |
| PostHog | Journal d'activité | https://posthog.com/docs/settings/activity-logs | filtres par champ, avant/après |
| WordPress Dotance | Historique et annulation | https://wordpress.org/plugins/dotance-settings-history/ | annuler un enregistrement, aperçu avant retour |
| GNOME Settings | Barre latérale aplatie | https://blogs.gnome.org/aday/?p=9262 | sous-sections supprimées après test |

## Nouveau par rapport au tour 1

Thèmes NEUFS :
1. Droite à gauche : ce qui se retourne et ce qui ne se retourne pas, sens des téléphones, e-mails et montants, `dir` champ par champ (n° 10-18). 5 sources lues.
2. Typographie arabe : pas d'espacement de lettres, interligne 1,5 au moins, corps un peu plus grand (n° 12, 19-21). 4 sources.
3. Annuler depuis le journal, avec aperçu, protection des réglages qui enferment dehors, secrets masqués (n° 37-39). 2 produits seulement.
4. Lecture du journal : tiroir de détail, champs changés seuls, heure absolue, groupage d'un enregistrement, humain ou automate (n° 34, 35, 40).
5. La beauté par retrait : navigation atténuée, moins de séparateurs et d'icônes, groupes par espacement (n° 23-25).
6. La beauté ne rattrape que les petits défauts (n° 26).
7. Une refonte de réglages déroute les habitués (n° 30, 31).
8. Au téléphone : des applications réputées ne portent pas l'administration (n° 3), le panneau du bas a des limites (n° 5, 6).
9. Dire le format attendu avant la saisie, effet mesuré (n° 46).

Constats du tour 1 (numéros « T1 ») :

| constat T1 | tour 2 |
|---|---|
| T1-12 contre T1-16 (bouton toujours actif ou actif après changement) | NUANCÉ : PatternFly tranche selon la longueur (court : désactivable ; long : jamais) ; Smashing et Axess penchent pour actif (n° 41, 43, 44). Le cas « rien à enregistrer » n'est tranché par aucune étude. |
| T1-14 (en cas d'échec, les saisies restent) | CONFIRMÉ (n° 48, règle jugée la plus grave par 14 experts) |
| T1-22 (saisir un nom pour confirmer) | CONFIRMÉ par une seconde source (n° 38) |
| T1-37 (filtres, export, conservation) | CONFIRMÉ (n° 33, 34) ; durées de conservation très différentes |
| T1-38 (ancienne et nouvelle valeur) | CONFIRMÉ (n° 32, 34, 35) |
| T1-7, T1-8 (une colonne) | CONFIRMÉ pour les formulaires (n° 48, 49) ; la largeur maximale en pixels reste à une seule source |
| T1-33 contre T1-31/32 (validation à la sortie du champ) | toujours CONTESTÉ : la règle testée en CHI 2014 est « erreurs après envoi » (n° 48), en bloc avec 19 autres |
| T1-34 (marquer « facultatif », jamais d'astérisque) | CONTREDIT : les règles de l'étude (n° 48) et web.dev (source 33) marquent l'obligatoire d'un astérisque ; NN/g étiquette le facultatif (source 30) |
| T1-4 (résultat de recherche avec fil d'Ariane), T1-19 (peu de gens changent les réglages), T1-21 (marque « modifié ») | pas de seconde source trouvée |

## Contre-argument

- Contre « plus d'air = plus beau » : des utilisateurs se plaignent qu'une refonte aérée ou épurée montre moins et se lit moins bien
  (n° 31, page lue ; Firefox « Nova », Minecraft, Figma et Discord : (résumé) seulement).
- Contre « ne jamais désactiver le bouton » : PatternFly le recommande sur un formulaire court (n° 41) ; l'étude CHI demande de
  désactiver après le clic (n° 48).
- Contre « tout doit marcher au téléphone » : l'application Stripe ne liste aucun réglage (n° 3) ; Freshdesk réserve l'administration
  au web (résumé). En face, un fil Auth0 la réclame (n° 9, anecdote).
- Contre le repli des sections : GitLab aurait reçu des retours négatifs sur des sections repliables (résumé ; la page ouverte ne le montre pas).

## Zones minces

1. Toujours aucune étude chiffrée propre à une page de réglages (recherche contre navigation, nombre de catégories). Les chiffres lus portent sur des formulaires d'inscription.
2. Aucune étude d'usage de réglages ou de formulaires d'administration en arabe. Une étude d'oculométrie sur des formulaires web arabes (2012) est citée, texte non trouvé (résumé). Aucune page en arabe rédigée pour ce sujet.
3. Rien de propre au Maroc (chiffres occidentaux ou orientaux, format des numéros, mélange français et arabe).
4. Téléphone pour un administrateur : preuves faibles (un fil de 2 auteurs, deux pages d'éditeurs).
5. Beauté : une seule refonte d'équipe design détaillée (Linear, sur toute l'application) ; aucun écran de réglages vu en image ; aucune valeur d'espacement ou de densité propre aux réglages.
6. Polaris (motif de réglages), Atlassian, Carbon, Cloudscape, Material 3 : toujours non lus.
7. Droits (masquer ou griser), première configuration, logiciels du métier : toujours non traités.
