# R12 (tour 2) — Facilité d'usage : règles mesurables et recommandations lues dans des dépôts github.com

Lu le 01/01/2027, avec `WebFetch`, sur `github.com` seulement. Tous les points sont « page lue ».

Réserve de méthode : `WebFetch` rend la page à travers un petit modèle qui résume. Les textes entre guillemets sont
ceux qu'il a rendus comme cités ; ils n'ont pas été comparés caractère par caractère au fichier source. Avant de
reprendre une citation dans un écran ou un contrat, la relire à l'adresse.

Adresses abrégées (préfixe `https://github.com/`) : `WCAG` = `w3c/wcag/blob/main/understanding` ;
`GDS` = `alphagov/govuk-design-system/blob/main/src` ; `GDSi` = `alphagov/govuk-design-system/issues` ;
`GHD` = `github/docs/blob/main/content` ; `CARBON` = `carbon-design-system/carbon-website/blob/main/src/pages` ;
`POLARIS` = `Shopify/polaris/blob/main/polaris.shopify.com/content` (le dépôt s'affiche comme
`polaris-react-archive`) ; `PRIMER` = `primer/design/blob/main/content` (dépôt affiché comme archivé) ;
`COMM` = `orgs/community/discussions`.

## 1. Accessibilité (WCAG 2.2, documents « Understanding ») — pages non datées

| id | type | affirmation | citation | adresse | date | lecture |
|---|---|---|---|---|---|---|
| R12-01 | E | 2.5.8 : une cible tactile ou pointeur fait au moins 24 × 24 px CSS ; exceptions : espacement (cercle de 24 px sans recouvrement), équivalent, lien dans une phrase, contrôle natif, essentiel. | « The requirement is for targets to be at least 24 by 24 CSS pixels in size. » | WCAG/22/target-size-minimum.html | non datée | page lue |
| R12-02 | E | 2.5.5 (renforcé) : 44 × 44 px CSS, pour les personnes qui tremblent ou visent mal ; le doigt est peu précis et cache la cible. | « help users who may have trouble activating a small target because of hand tremors, limited dexterity, or other reasons » | WCAG/21/target-size-enhanced.html | non datée | page lue |
| R12-03 | E | 1.4.3 (AA) : texte 4,5:1, grand texte (18 pt, ou 14 pt gras) 3:1 ; seuils sans arrondi (4,499:1 échoue) ; 4,5 compense une vision d'environ 20/40. | « 18 point text or 14 point bold text is judged to be large enough to require a lower contrast ratio. » | WCAG/20/contrast-minimum.html | non datée | page lue |
| R12-04 | E | 1.4.11 : 3:1 pour ce qui sert à reconnaître un contrôle, son état (sélection, focus) et les graphiques nécessaires ; les contrôles inactifs sont exemptés. | « any visual information necessary to indicate state, such as whether a component is selected or focused. » | WCAG/21/non-text-contrast.html | non datée | page lue |
| R12-05 | E | 2.4.7 : tout élément qui reçoit le focus clavier le montre, et l'indicateur ne disparaît pas avec le temps. | « Without a focus indicator, sighted keyboard users cannot operate the page. » | WCAG/20/focus-visible.html | non datée | page lue |
| R12-06 | E | 2.4.13 : indicateur de focus d'une aire au moins égale à un contour de 2 px, avec 3:1 entre l'état focalisé et non focalisé (le niveau n'était pas affiché sur la page lue). | « is at least as large as the area of a 2 CSS pixel thick perimeter of the unfocused component » | WCAG/22/focus-appearance.html | non datée | page lue |
| R12-07 | E | 2.5.2 : l'action ne part pas à l'appui mais au relâchement (on peut s'échapper), ou bien elle peut être annulée ou défaite. | « The down-event of the pointer is not used to execute any part of the function. » | WCAG/21/pointer-cancellation.html | non datée | page lue |
| R12-08 | E | 2.5.7 : toute action par glissement a une alternative par simple toucher ou clic. | « For any action that involves dragging, provide a simple pointer alternative. » | WCAG/22/dragging-movements.html | non datée | page lue |
| R12-09 | E | 4.1.3 : le résultat d'une action, une attente ou une erreur affichés sans déplacer le focus doivent être annoncés aux lecteurs d'écran. | « Let assistive technology notify users about status changes that don’t take focus. » (citation rendue du résumé « In brief ») | WCAG/21/status-messages.html | non datée | page lue |

## 2. Systèmes de design publics (GOV.UK, USWDS) : règles et recherche publiée

| id | type | affirmation | citation | adresse | date / auteur | lecture |
|---|---|---|---|---|---|---|
| R12-10 | E | Bannière de notification : à employer rarement, car souvent manquée ; une seule par page, sinon on fusionne ou on garde la plus prioritaire. | « Avoid showing more than one notification banner on the same page. » | GDS/components/notification-banner/index.md | non datée | page lue |
| R12-11 | E | GOV.UK dit ne pas savoir à quelle fréquence la bannière est manquée ni s'il faut pouvoir la fermer. | « There’s evidence that people often miss them » | idem | non datée | page lue |
| R12-12 | E | Liste de tâches : toute la ligne est le lien, car des utilisateurs cliquaient les statuts ; statuts en casse de phrase (les majuscules gênaient) ; « Completed » sans fond pour que le reste à faire ressorte ; efficacité et clics accidentels encore à tester (résumé de la page). | citation non rendue mot pour mot (résumé) | GDS/components/task-list/index.md | non datée | page lue |
| R12-13 | E | Statuts : commencer avec le moins possible (p. ex. terminé / incomplet), rouge réservé aux erreurs, « pas encore possible » en gris sans lien. | « Make it clear to users which tasks they’ve completed and which still need their attention, by labelling them using statuses. » | GDS/patterns/complete-multiple-tasks/index.md | non datée | page lue |
| R12-14 | E | Étiquettes : des équipes ont vu des utilisateurs les prendre pour des boutons ; jamais cliquables, jamais la couleur seule ; plus il y en a, moins on les retient. | « Research from multiple teams found that some users perceived these as buttons and tried to click on them. » | GDS/components/tag/index.md | page mentionne une mise à jour de février 2026 | page lue |
| R12-15 | E | Page « vérifiez vos réponses » avant envoi : confiance et correction d'erreurs (aucun résultat de recherche chiffré sur la page). | « a second chance to notice and correct errors before submitting data » | GDS/patterns/check-answers/index.md | non datée | page lue |
| R12-16 | E | Après une action aboutie : référence, suite et délai, contact, liens utiles, trace à conserver. | « details of what happens next and when » | GDS/patterns/confirmation-pages/index.md | non datée | page lue |
| R12-17 | E | Erreurs de validation : toujours un résumé en tête, même pour une seule, qui reçoit le focus et renvoie à chaque champ. | « Always show an error summary when there is a validation error, even if there’s only one. » | GDS/components/error-summary/index.md | non datée | page lue |
| R12-18 | E | USWDS : la fenêtre modale bloque la page, à utiliser avec parcimonie, pas pour des formulaires complexes. | « Use modals sparingly to minimize unnecessary disruptions. » | uswds/uswds-site/blob/main/_components/modal/modal.md | non datée | page lue |
| R12-19 | U | Liste de tâches en service : plus de 20 % des utilisateurs ont reçu l'erreur « terminez toutes les tâches » avant de continuer. | « Over 20% of users in our live service got the error telling them to complete all tasks before continuing. » | GDSi/5990 | PeteWilliams, 15/08/2018, anglais, 2 pouces | page lue |
| R12-20 | U | Quand plusieurs tâches portent « terminé », on repère moins bien ce qui reste. | « it becomes more difficult to see the sections that are incomplete » | GDSi/5990 | charge-valtech, 15/08/2018, anglais | page lue |
| R12-21 | U | Une bannière verte après envoi a fait croire que tout était fini alors qu'il restait des pièces à envoyer. | « we found that when we used the green banner users thought they were done, finished with their submission » | GDSi/6037 | julianalders, 25/01/2023, anglais | page lue |
| R12-22 | U | Une bannière bleue n'a pas été vue par des agents ; un avis rouge l'a été. | « Agents just couldn’t see it. It was like they were banner blind or something. » | GDSi/6101 | abbott567, 06/04/2018, anglais | page lue |
| R12-23 | U | Bannière survolée parce que ses couleurs ressemblaient trop au reste. | « they are skimming over the important banner because the colours were too similar » | GDSi/6101 | SamanthaEmmaThompson, 26/02/2026, anglais | page lue |
| R12-24 | U | Après la première page « vérifiez vos réponses », des demandeurs croyaient avoir terminé. | « some users thought that they had completed their application after the first CYA page. » | alphagov/govuk-design-system/discussions/6105 | jonathanbranthwaite, 18/03/2024, anglais | page lue |
| R12-25 | U | Confirmer ou annuler : un mainteneur préfère laisser annuler, sauf quand c'est impossible en pratique. | « it’s more user-friendly to allow the user to undo an action » | alphagov/govuk-design-system-backlog/issues/9 (s'affiche comme #6091) | joelanman, 04/04/2018, anglais | page lue |
| R12-26 | U | Même fil, six ans plus tard : l'annulation temporaire reste préférée à un simple avertissement. | « It still remains the better option than only giving a warning. » | idem | Sam-FMMS, 05/09/2024, anglais | page lue |
| R12-27 | U | Modale sur mobile : `aria-modal` non pris en charge par VoiceOver iOS ni TalkBack (à la date du message). | « neither VoiceOver on iOS nor TalkBack on Android support `aria-modal`. » | GDSi/6054 | selfthinker, 13/01/2023, anglais | page lue |

## 3. La boîte de notifications de GitHub (`github/docs`) et ce qu'en disent les utilisateurs

| id | type | affirmation | citation | adresse | date / auteur | lecture |
|---|---|---|---|---|---|---|
| R12-28 | E | Cinq gestes de tri : terminé, enregistrer, se désabonner, lu, non lu ; les terminés restent consultables 3 mois, les enregistrés sans limite. | « Notifications marked as **Done** are saved for 3 months. » | GHD/subscriptions-and-notifications/how-tos/viewing-and-triaging-notifications/managing-notifications-from-your-inbox.md | non datée | page lue |
| R12-29 | E | Tri en lot : cocher plusieurs lignes puis choisir le geste ; groupement possible (résumé ; « tout sélectionner » non mentionné). | citation non rendue mot pour mot (résumé) | idem | non datée | page lue |
| R12-30 | E | Filtres par défaut fixes (assigné, participant, relecture demandée, mentions) et 15 filtres personnels au plus ; pas de recherche plein texte. | « Creating more than 15 custom filters » (listé comme non pris en charge) | GHD/subscriptions-and-notifications/reference/inbox-filters.md | non datée | page lue |
| R12-31 | E | Chaque ligne dit pourquoi on la reçoit ; s'il y a plusieurs raisons, une priorité fixe choisit l'étiquette. | « the label is selected using a consistent priority order, not the most recent activity. » | GHD/subscriptions-and-notifications/concepts/about-notifications.md | non datée | page lue |
| R12-32 | E | Raccourcis : E = terminé, Maj+U = non lu, Maj+I = lu, Maj+M = se désabonner (tableau paraphrasé par l'outil). | citation non rendue mot pour mot | GHD/get-started/accessibility/keyboard-shortcuts.md | non datée | page lue |
| R12-33 | U | Clic sur « se désabonner » à la place de « terminé », sans annulation : demande d'un message « annuler ». | « I accidentally click on "Unsubscribe". » | COMM/11732 | ovflowd, 18/02/2022, anglais, 20 pouces + 3 cœurs | page lue |
| R12-34 | U | Même fil : on ne retrouve pas la liste de ce qu'on a quitté. | « Github really needs to have an "heres all the stuff you unsubscribed from" list » | COMM/11732 | Hammerfest, 04/12/2023, anglais | page lue |
| R12-35 | U | Même fil : demande d'annulation ou de récupération. | « Is there any hope of an UNDO or other recovery of those notifications? » | COMM/11732 | TallTed, 31/07/2023, anglais | page lue |
| R12-36 | U | Autre fil : pouvoir annuler plusieurs fois de suite. | « Being able to hit Cmd-z multiple times to undo (or something similar) would be appreciated. » | COMM/3739 | peppy, 09/04/2021, anglais, 3 votes | page lue |
| R12-37 | U | Mobile : un doigt qui bouge fait disparaître la ligne ; les balayages sont la cause d'erreurs. | « Usually a finger accidentally moved, causes a message to disappear. » | COMM/78238 | jidanni, fil ouvert le 08/12/2023, anglais | page lue |
| R12-38 | U | Mobile : trop de balayages, impossibles à désactiver. | « The app has too many swipe left and swipe right options that one cannot disable. » | COMM/52054 | jidanni, 05/04/2023, anglais, 3 votes | page lue |

Thème « geste irréversible ou introuvable après une erreur de clic » : 7 auteurs distincts lus (ovflowd,
paramsiddharth, TallTed, Hammerfest, peppy, jayaddison, jidanni), 3 fils (11732, 3739, 78238), anglais, 2021-2023.
Thème « trop de balayages » : 1 auteur (jidanni), donc anecdote.

## 4. Actions en lot, actions destructrices, états vides, chargement, compteurs

| id | type | affirmation | citation | adresse | date | lecture |
|---|---|---|---|---|---|---|
| R12-39 | E | Carbon : la confirmation dépend de la gravité. Faible (refaire est trivial) : aucune ; moyenne (irréversible, ou plusieurs éléments) : confirmer en disant les conséquences ; forte : taper le nom. | citation non rendue mot pour mot (résumé) | CARBON/patterns/common-actions/index.mdx | non datée | page lue |
| R12-40 | E | Carbon : cocher fait apparaître une barre d'actions en lot en haut du tableau ; les actions de ligne sont alors désactivées ; sortie par « annuler » ou en décochant. | « When batch mode is active, single action icons and overflow menus on the row should be disabled. » | CARBON/components/data-table/usage.mdx | non datée | page lue |
| R12-41 | E | Polaris : actions en lot pour ce qu'on fait souvent sur plusieurs lignes ; les masquer sur petit écran retire toute sélection multiple. | « Provide bulk actions for tasks that are often applied to many list items at once. » | POLARIS/components/tables/index-table.mdx | non datée | page lue |
| R12-42 | E | Polaris : bouton « critique » pour ce qui se récupère mal, avec dialogue de confirmation, et avec retenue. | « Critical buttons should trigger a confirmation dialog before the action is completed. » | POLARIS/components/actions/button.mdx | non datée | page lue |
| R12-43 | E | Primer : confirmer avant un envoi potentiellement destructeur, et offrir de défaire un changement risqué. | « provide a way to undo those changes after saving. » | PRIMER/ui-patterns/saving.mdx | non datée | page lue |
| R12-44 | E | Primer chargement : moins de 1 s, rien ; 1 à 3 s, indéterminé ; 3 à 10 s, déterminé si possible ; plus de 10 s, en tâche de fond ; squelette si la forme du contenu est prévisible. | « Skeleton loaders may be used when we can approximate the visual shape » (seuils : résumé de la page) | PRIMER/ui-patterns/loading.mdx | non datée | page lue |
| R12-45 | E | Carbon chargement : squelette au premier affichage, quelques secondes ; indicateur après une action ; pas de seuil chiffré. | « should only appear for only a few seconds » | CARBON/patterns/loading-pattern/index.mdx | non datée | page lue |
| R12-46 | E | Polaris : le squelette imite la mise en page qui va arriver. | « Give merchants an indication of what the page layout will be once loaded. » | POLARIS/components/feedback-indicators/skeleton-page.mdx | non datée | page lue |
| R12-47 | E | Carbon états vides : trois cas (pas de données, suite d'une action ou « terminé », erreur ou droits) ; une seule action claire ; toujours une issue. | citation non rendue mot pour mot (résumé) | CARBON/patterns/empty-states-pattern/index.mdx | non datée | page lue |
| R12-48 | E | Primer états vides : dire pourquoi c'est vide, expliquer la fonction, une action principale. | « Empty states should explain features in addition to conveying intention. » | PRIMER/ui-patterns/empty-states.mdx | non datée | page lue |
| R12-49 | E | Polaris états vides : un seul bouton principal, ton qui ne culpabilise pas. | « Use only one primary call-to-action button » | POLARIS/components/layout-and-structure/empty-state.mdx | non datée | page lue |
| R12-50 | E | Carbon compteurs : trois caractères au plus, le dernier étant « + » ; point sans nombre si le compte est inconnu ou sans intérêt ; jamais la couleur seule, 3:1. | « Relying solely on color to convey status is insufficient. » | CARBON/patterns/status-indicator-pattern/index.mdx | non datée | page lue |
| R12-51 | E | Primer : un compteur est toujours accompagné d'un texte qui dit ce qu'il compte. | « Always use counter label with adjacent text that provides supplementary information regarding what the count is for. » | PRIMER/components/counter-label.mdx | non datée | page lue |
| R12-52 | E | Carbon notifications : un toast avec action reste jusqu'à fermeture ; une seule action, libellé de deux mots au plus. | « An actionable notification should persist until user dismisses it. » | CARBON/patterns/notification-pattern/index.mdx | non datée | page lue |

## Ce que disent les sources

1. Taille des cibles : 24 px CSS est le plancher WCAG, 44 px le niveau renforcé (R12-01, R12-02).
2. Contraste : 4,5:1 pour le texte, 3:1 pour le grand texte, les contrôles, les états et les indicateurs (R12-03, R12-04, R12-50) ; focus toujours visible (R12-05, R12-06).
3. Une action au doigt doit pouvoir s'esquiver, s'annuler, et ne jamais exiger un glissement (R12-07, R12-08).
4. Un résultat affiché sans changer de page doit aussi être annoncé (R12-09).
5. La confirmation est graduée selon la gravité ; quand on peut défaire, plusieurs sources préfèrent défaire (R12-25, R12-26, R12-39, R12-42, R12-43).
6. Un geste de tri sans retour possible produit des plaintes répétées (R12-33 à R12-37).
7. Les bannières se manquent ; une seule, rare, et différente du reste (R12-10, R12-11, R12-22, R12-23).
8. Un message de succès peut faire croire que tout est fini alors qu'il reste une étape (R12-21, R12-24) ; dire ce qui se passe ensuite (R12-16).
9. Dans une liste de choses à faire, le reste à faire doit ressortir plus que le fait (R12-12, R12-13, R12-20) ; savoir qu'il faut tout faire n'est pas acquis (R12-19).
10. Les étiquettes de statut ne doivent pas ressembler à des boutons ; en mettre peu (R12-13, R12-14).
11. Actions en lot : sélection puis barre dédiée, disponible aussi sur petit écran si l'action compte (R12-29, R12-40, R12-41).
12. États vides : dire pourquoi, offrir une seule suite (R12-47, R12-48, R12-49).
13. Chargement : rien sous 1 s, squelette à la forme du contenu, tâche de fond au-delà de 10 s (R12-44 à R12-46).
14. Un compteur dit ce qu'il compte (R12-50, R12-51) ; chaque élément reçu dit pourquoi il est là (R12-31).

## Produits étudiés : à garder, à éviter

| produit | à garder (problème résolu) | à éviter (problème causé) |
|---|---|---|
| Boîte de notifications GitHub | « Terminé » retrouvable 3 mois (se tromper) ; raison affichée (« pourquoi moi ? ») ; lot et raccourcis (volume) ; filtres par défaut (retrouver) | Désabonnement voisin de « terminé » sans annulation (clic raté) ; balayages non désactivables (disparition involontaire) |
| GOV.UK | Ligne entière cliquable ; « fait » discret ; suite annoncée après validation | Statuts en majuscules ou ressemblant à des boutons ; bannière verte qui fait croire que c'est fini |

## Contre-arguments

- Défaire plutôt que confirmer n'est pas unanime : Polaris demande une confirmation pour tout bouton critique (R12-42), Carbon dès la gravité moyenne, dont la suppression multiple (R12-39).
- La perte après « se désabonner » se rattrape pour qui connaît le filtre « terminés » ou le bouton « s'abonner » (réponses lues dans COMM/3739, COMM/11732, COMM/78238) : le problème est surtout la découverte.
- La ligne entièrement cliquable peut provoquer des clics accidentels ; GOV.UK dit ne pas l'avoir testé (R12-12).
- Carbon se contredit sur le nombre d'indices visuels requis (au moins deux, puis au moins trois) : signalé par la lecture de la page (R12-50).

## Zones minces

- Balayage mobile : les pages `github/docs` lues ne le documentent pas. Source possible : l'aide de l'application mobile hors `github.com`.
- Aucune recherche chiffrée lue sur les actions en lot, les compteurs ou les états vides : Carbon, Polaris et Primer donnent des règles, pas des mesures.
- Durée d'un toast ou d'une fenêtre d'annulation : aucune valeur lue (Carbon n'en donne pas ; le composant toast de Polaris n'a pas été ouvert).
- Polaris : la page « common actions » lue ne dit rien du destructif ; les dialogues de confirmation de Primer non plus.
- USWDS : seule la page modale a été lue ; `_components/table/guidance/usability.md` reste à ouvrir.
- Aucune voix en français ni en arabe dans cette lane.
- Backlog GOV.UK (bannière #2, liste de tâches #72) : vus seulement en résultat de recherche, non retenus.

## Sources qui ont refusé

Aucun refus. Seul `github.com` a été essayé (règle du tour 2). La recherche d'issues `?q=task+list` du backlog GOV.UK a rendu 0 résultat.

## Compte

- Recherches : 5 / 8. Appels d'outils : environ 79 / 80.
- Pages : toutes celles des tableaux ont été lues ; les listes de dossiers ont servi à trouver les chemins.
- Points : 52 ; E = 37, U = 15, T = 0, P = 0. Langue : anglais.
