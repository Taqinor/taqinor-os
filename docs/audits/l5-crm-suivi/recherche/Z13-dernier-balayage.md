# Z13 — dernier balayage (round 7, second balayage de contrôle)

Écrit et lu le 27/12/2026. Trois angles jamais explorés : les files de travail hors vente, la recherche sur les reports et les
files longues, les textes de designers sur les listes. **Réponse courte : 2 thèmes neufs en fonctionnalités (un solide, un
faible), 0 en facilité, 1 faible en beauté.** Aucun outil n'a été essayé. Les sources sont paraphrasées.

## 1. Ce qui a été lu

Toutes les lectures datent du 27/12/2026. « Lue » : la page a été ouverte (résumé automatique de l'outil de lecture, ou texte
extrait du PDF). Un extrait de moteur de recherche ne fonde rien.

| Adresse | Nature | A servi à |
|---|---|---|
| https://intercom.help/raisemoreapp/en/articles/15490191-how-do-i-handle-a-wrong-number-during-a-call | aide d'un composeur, lue | Z13-1 |
| https://docs.acqueon.com/docs/skip-trace | aide d'un composeur, lue | Z13-1 |
| https://ojs.ub.uni-konstanz.de/srm/article/view/5037/4993 | J. Wagner, revue Survey Research Methods, texte extrait | Z13-2 |
| https://www.bls.gov/osmr/research-papers/2004/pdf/st040090.pdf | document de recherche du Bureau of Labor Statistics, texte extrait | Z13-2 |
| https://support.zendesk.com/hc/en-us/articles/4408883507098 | aide, lue | Z13-3 |
| https://docs.helpscout.com/article/1572-snooze | aide, lue | Z13-4 |
| https://design.basis.com/patterns/truncation | système de design, lue | Z13-6 |
| https://developer.apple.com/design/human-interface-guidelines/lists-and-tables.md | guide Apple, lue | Z13-6 |
| https://vercel.com/design/guidelines | guide de design, lue | Z13-6, Z13-7, confirmations |
| https://emilkowal.ski/ui/you-dont-need-animations | billet d'un designer, lue | Z13-7 |
| https://linear.app/now/how-we-redesigned-the-linear-ui ; /now/invisible-details | billets de Linear, lues | confirmations |
| https://culturedcode.com/things/features/ | page de présentation, lue | rien de neuf |
| https://help-collect.theaccessgroup.com/en/articles/15656411-promise-to-pay-management | aide, recouvrement, lue | confirmations |
| https://www.opendental.com/manual/recalllist.html ; /manual/asaplist.html | manuel d'un logiciel dentaire, lues | confirmations, section 6 |
| https://ar5iv.arxiv.org/html/1901.04375 | Sarrafzadeh et al., WSDM 2019, lue | confirmations |
| https://arxiv.org/abs/2609.15904 et /html/ | prépublication 2026 sur une application de planification, lue | confirmations |
| https://hci.rwth-aachen.de/materials/conferences/CHI2004/1p735.pdf | Bellotti et al., CHI 2004, texte extrait | confirmations |
| https://discovery.ucl.ac.uk/10217723/9/Ahmetoglu_10217723_Thesis_sig_removed.pdf | thèse UCL, parcourue par mots-clés seulement | rien de neuf |

Lu dans notre code (pas essayé) : `frontend/src/features/crm/relances/parcours_suivi.json`, `RelanceEtapeRow.jsx`,
`backend/django_core/apps/crm/cadence_reponses.py`, `cadence_views.py`, `assistant_touches.py`.

**Non lus** : support.talkdesk.com (403, non contourné) ; help.front.com et opendental.com sans « www » (nom non résolu ; la
version « www » d'Open Dental a répondu) ; patternfly.org/ux-writing/truncation (404).

**Texte adressé à un agent IA, signalé et non suivi** : les deux pages de Linear (bloc invitant à se connecter à un serveur
MCP), la page d'Acqueon (demande de lire d'abord un index de documentation), la page de Vercel (invitation à donner ses règles
à des agents de code).

**Budgets** : 21 recherches sur 25 ; 26 lectures sur 50, échecs compris.

## 2. FONCTIONNALITÉS

### Z13-1. Un numéro faux n'est pas un client perdu (neuf, solide)

**Ce que font les composeurs.** Chez RaiseMore (lue), un numéro déclaré faux est retiré, pas effacé : la personne reste, le
numéro n'est plus composé, on voit qui l'a retiré et quand, et on peut le rétablir. Chez Acqueon (lue), l'issue se note par
numéro (domicile, mobile, travail) et pas seulement par contact ; l'agent n'ajoute un nouveau numéro qu'après avoir essayé
les autres. La page d'Acqueon ne dit rien du cas « faux numéro » lui-même.

**Chez nous (code lu, non essayé).** « Numéro invalide » est proposé sous « Pas joint » (`parcours_suivi.json`). Deux issues
seulement :
- case non cochée : la touche est close « non joint » avec une note, et **la suite du protocole est posée**, donc de nouveaux
  appels sur un numéro déclaré mort ;
- case cochée : la fiche passe **Perdu**, et tout s'arrête.

Aucune marque sur le numéro lui-même n'a été trouvée par recherche de mots. Sur les messages, le bouton s'appelle « Numéro
invalide / pas sur WhatsApp » : deux situations différentes sous un même choix, et un client sans WhatsApp mais joignable au
téléphone peut être classé perdu si la case est cochée. Dans le dossier, le sujet n'apparaît que dans des listes d'issues
d'autres outils (Z2) et un nom de fichier de test (`FRONTIERE.md`) ; aucune des 70 exigences n'en parle.

*Pour nous* : un troisième état, « numéro à corriger ». La fiche reste ouverte, les appels sur ce numéro s'arrêtent, la ligne
propose : autre numéro, WhatsApp, e-mail. « Pas sur WhatsApp » devient un choix à part qui ne propose jamais « Perdu ».
*À éviter* : une file de plus.

### Z13-2. Après un appel sans réponse, essayer à un autre moment (neuf, faible)

Les enquêtes par téléphone sont une file d'appels à la chaîne, hors vente. Wagner (lu) propose de baisser, pour un foyer
donné, la chance estimée d'un créneau après chaque échec dans ce créneau, donc d'appeler ailleurs ; il rapporte que des
travaux sur le porte-à-porte suggèrent de varier les heures. Le document du BLS (lu) rapporte qu'une étude de 2003 a trouvé
le rappel au même jour et à la même heure le moins efficace pour convertir un refus, et que la recherche sur l'écart entre
deux essais reste peu claire.

*Chez nous* : R4 a traité la « meilleure heure » en général ; rien dans le dossier ne traite l'heure **par client après un
échec**, et EX-07 ne fixe que les heures travaillées. *À garder* : la ligne dit « essayé à 11 h deux fois », et la prochaine
touche est posée l'après-midi. *À éviter* : une « meilleure heure » apprise par client, faute de volume.

### Contre-arguments (fonctionnalités)

- **Z13-1.** Les numéros viennent de formulaires publicitaires : le vrai faux numéro est peut-être très rare. **Non mesuré** :
  la lecture de production ne compte pas les notes « Numéro invalide ». Sans autre numéro ni e-mail, « à corriger » n'est
  qu'un « perdu » qui traîne. À compter avant de construire.
- **Z13-2.** Sources d'enquêtes à froid, surtout américaines, non sur des gens qui ont demandé un devis. R4-10 montre des
  effets d'heure petits (moins de 2 points). Une règle de plus complique le placement des étapes.

## 3. FACILITÉ D'USAGE

Aucun thème neuf. Deux points méritent tout de même d'être lus.

### Z13-3. « Passer » chez Zendesk laisse une trace (variante d'EX-37, non comptée)

Les billets passés, avec la raison saisie, sont visibles par l'administrateur dans le profil de l'agent ; il n'existe pas de
rapport (lue). EX-37 dit l'inverse : « Passer » n'écrit rien. *Risque* : une ligne difficile peut être passée chaque jour sans
que personne le voie ; EX-24 compte « sautées », pas « passées ». *Contre-argument* : à deux personnes, compter les « Passer »
tourne à la surveillance, et la ligne passée reste de toute façon en retard, donc visible.

### Z13-4. Sa propre note au retour de la ligne (déjà dans les rounds, jamais reprise)

Help Scout conseille d'ajouter une note quand on reporte, sans dire si elle est montrée au retour (lue). R6-26 citait déjà
« dernier échange sur la ligne » (heuristique « reconnaître plutôt que rappeler »). Aucune exigence ne le reprend : EX-03 dit
pourquoi la ligne est là en 90 signes, pas ce qu'elle avait noté. *Chez nous* (code lu) : la note d'une étape ne s'affiche
que dans la vue avec statut (`RelanceEtapeRow.jsx`, `showStatut && etape.note`), pas sur la ligne à faire. *Contre-argument* :
342 étapes seulement sur 2 313 portent une note (PROD), et une ligne basse (EX-56) n'a pas la place. À traiter dans EX-03.

## 4. BEAUTÉ

### Z13-6. Ce qu'on coupe quand la ligne est trop courte (neuf, faible)

Aucune exigence ni aucun rapport ne dit ce qu'on tronque sur la ligne (la recherche de « tronqu » ne trouve que des pages ou
résumés tronqués), alors qu'EX-56 impose
64 pixels, EX-57 quatre gestes écrits et EX-03 jusqu'à 90 signes. Basis (lue) : couper à la fin quand les lignes commencent
différemment, au milieu quand elles commencent pareil, et toujours permettre de lire le texte entier. Apple (lue) : textes
courts pour éviter la coupure, ellipse au milieu quand le début et la fin comptent. Vercel (lue) : prévoir le court, le moyen
et le très long. *Chez nous* (code lu, non vu à l'écran) : le bouton du nom est en `truncate`, sans texte complet au survol
relevé. *Pour nous* : le nom et l'heure promise ne sont jamais coupés ; la phrase se coupe en dernier mot, lisible en entier
sous la ligne en cours ; essai avec un nom long, en français et en arabe.

*Contre-argument* : c'est un détail de maquette, qu'un bon essai à l'écran règle sans recherche. On peut le ranger comme une
précision d'EX-56 et compter zéro.

### Z13-7. Pas de mouvement sur un geste fait au clavier (correction d'EX-68, non comptée)

Un designer (Emil Kowalski, lue) déconseille d'animer un geste répété très souvent, et jamais un geste au clavier :
« an animation would make them feel slow, delayed ». Vercel (lue) demande qu'une animation soit interrompue par la saisie.
EX-68 (repli de 0,2 s) et EX-44 (clavier) ne le disent pas. *À écrire dans EX-68* : aucun repli après un geste au clavier, et
la frappe suivante n'attend jamais. *Contre-argument* : avec 31 étapes par jour et non des centaines, un repli de 0,2 s ne
gêne sans doute pas, et il confirme que le geste est pris.

### Alignement (précision, non comptée)

Vercel (lue) demande que chaque élément soit aligné sur quelque chose ; Linear (lue) dit avoir aligné libellés, icônes et
boutons dans sa navigation, pas dans les lignes de liste. EX-62 ne parle que des chiffres. *Précision utile* : nom, raison,
heure et gestes à la même position d'une ligne à l'autre. *Contre-argument* : toute maquette soignée le fait d'elle-même.

## 5. Ce qui ne fait que confirmer

1. Promesse de paiement datée, « rompue » si la date passe, reprise en liste (The Access Group, lue ; statut changé à la main
   sauf règle configurée) : EX-16, attente avec motif.
2. Liste de rappel des patients : nombre et date des relances sur la ligne, disparition après le maximum, reprise à la main
   (Open Dental, lue) : libellés « Appel 3 », EX-17, liste froide.
3. Rappel réservé à un agent, avec repli sur l'équipe (Genesys, Talkdesk, **extraits seulement**) : EX-10, EX-73.
4. E-mails reportés par manque de temps ou d'information ; les personnes interrogées veulent qu'ils sortent de la vue puis
   reviennent (Sarrafzadeh 2019 : 15 entretiens, environ 40 000 utilisateurs) : EX-18, EX-35.
5. Une tâche encore déplacée n'est pas une tâche abandonnée ; 58,4 % jamais reportées (prépublication : 24 265 tâches,
   957 utilisateurs, application grand public) : EX-17.
6. Une tâche attendue par quelqu'un est faite dans la semaine dans 77 % des cas contre 53 % (Bellotti 2004 : 287 tâches,
   **7 personnes**) : EX-03, EX-16.
7. Après une interruption, un repère resté visible raccourcit la reprise (Altmann et Trafton 2004, **extrait seulement**) :
   EX-36, EX-51.
8. Voir ce qui reste : file visible (Shunko 2018, expériences, réplication contestée) et barre de progression (Villar 2013,
   32 essais sur des questionnaires, effet nul à vitesse constante). **Extraits seulement** : compteur déjà vu en R4.
9. Noter tard fait perdre des détails (**extraits seulement**) : EX-47, EX-51.
10. Filtres dans l'adresse et même défilement au retour (Vercel, lue) : EX-38.
11. Forme d'attente identique au contenu final (Vercel, lue) : EX-43.
12. Pas de bande morte : ce qui paraît cliquable l'est (Vercel, lue) : EX-45.

## 6. Hors périmètre, non compté

**Liste « dès que possible » d'un cabinet dentaire** (Open Dental, lue) : les patients qui veulent venir plus tôt reçoivent un
message quand un créneau se libère. Transposé : proposer une visite annulée à un autre prospect. Absent du dossier, mais cela
relève de l'agenda des visites, pas du suivi. À transmettre si la session Visites le souhaite.

## 7. Non vérifié

- Aucun outil essayé. Aucune capture d'écran regardée : le jugement sur la beauté repose sur du texte.
- Fréquence réelle des « Numéro invalide » chez nous, et ce que devient la fiche ensuite : à lire en production.
- Sur notre code : « la cadence continue » vient de la table du parcours et de `cadence_views.py`, sans essai.
- Wagner et le BLS : seuls les passages sur l'heure des rappels ont été lus. L'étude de 2003 citée par le BLS n'a pas été lue.
- Aucune étude trouvée sur l'évitement d'une application quand le nombre de retards est grand, ni sur la saisie pendant
  comparée à la saisie après un appel commercial.
- Aucun billet de designer trouvé qui justifie l'aspect de l'état « fait » dans une liste (Things, Todoist, Basecamp, Notion).

## 8. Zones encore minces

1. (Fonctionnalités) Combien de touches « Numéro invalide » en 90 jours, et combien d'appels posés ensuite ?
2. (Fonctionnalités) Combien de fiches injoignables au téléphone ont un second numéro ou un e-mail ?
3. (Fonctionnalités) Les essais sans réponse d'une même fiche tombent-ils à la même heure ?
4. (Facilité) Combien de lignes reste-t-il en retard parce qu'elles sont passées chaque jour ? À observer à côté d'elle.
5. (Facilité) Relit-elle sa note avant de rappeler ? À lui demander.
6. (Beauté) Longueur réelle des noms et des libellés en production, pour régler la coupure.
7. (Beauté) Comparaison à l'œil avec la maquette : aucun round de lecture ne la remplacera.

## 9. Verdict de sécheresse

| Point | Thème vraiment neuf | Exigence la plus proche | Pourquoi ce n'est pas la même |
|---|---|---|---|
| Fonctionnalités | Numéro faux : corriger le numéro au lieu de rappeler un mort ou de classer le client (Z13-1), **solide** | EX-12, EX-06 | EX-12 exige une issue, EX-06 une suite ; aucune ne dit que le moyen de joindre est cassé |
| Fonctionnalités | Après un échec, essayer à un autre moment (Z13-2), **faible** | EX-07 | EX-07 garde les étapes dans les heures travaillées ; il ne les fait pas varier selon les essais ratés. On peut y voir une variante du thème « meilleurs moments » du round 1 |
| Facilité d'usage | aucun | — | — |
| Beauté | Règle de coupure du texte (Z13-6), **faible** | EX-56, EX-03 | elles fixent la hauteur et la longueur, pas ce qui disparaît quand cela ne tient pas |

- **Nouveaux : 3** (fonctionnalités 2, facilité 0, beauté 1).
- **Simples confirmations : 12** (section 5). En plus : 1 idée déjà dans les rounds mais non reprise (Z13-4), 1 variante
  (Z13-3), 1 correction d'exigence (Z13-7), 1 précision (alignement), 1 idée hors périmètre.
- **Par rapport à la règle d'arrêt** (thèmes neufs sur les thèmes déjà comptés : 58, 33 et 17) : fonctionnalités 3 %,
  facilité 0 %, beauté 6 % si Z13-6 est compté, 0 % s'il est rangé sous EX-56. Le round 6 était sous 5 % sur les trois.
- **Conclusion par point.** Fonctionnalités : **il reste du neuf**, un seul point sérieux (Z13-1), à trancher par une mesure
  en production, pas par un round de plus. Facilité d'usage : **la recherche est sèche**. Beauté : **la recherche est sèche**
  par la lecture, à un détail de maquette près (Z13-6, jugement discutable).
