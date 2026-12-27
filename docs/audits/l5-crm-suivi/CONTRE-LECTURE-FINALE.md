# Contre-lecture finale de la synthèse du suivi commercial

Écrit le 27/12/2026 par un relecteur neuf, qui n'a pas participé à la recherche. Objet : `SYNTHESE.md`, version 3
(603 lignes, 72 exigences). Méthode : chaque affirmation est relue contre sa source (`comprendre/01` à `06`, `recherche/Z1`,
`Z4`, `Z5`, `Z10`, `Z11` à `Z13`, `ROUNDS.md`, `BRIEF-COMMUN.md`, `FRONTIERE.md`, `docs/claude-memory/`) et, quand elle dit
« code lu », contre le code ouvert. Lecture seule : aucun fichier du produit touché, aucun essai lancé, aucun écran ouvert,
pas de web. Les lignes citées sont celles de `SYNTHESE.md` sauf mention.

**Verdict en une phrase : la synthèse peut fonder la maquette APRÈS corrections ; ses chiffres sont presque tous justes,
mais quatre points laissent la maquette sans règle (ordre de la file, contenu de la ligne, gestes visibles, ce qui passe
au-dessus de la file) et doivent être tranchés avant de dessiner.**

Compte des défauts : 4 qui bloquent la maquette, 21 à corriger avant les tâches, 8 mineurs. 5 remarques facultatives à part.

---

## 1. Ce qui BLOQUE la maquette

### CL-01 — L'ordre de la file n'est écrit nulle part, et six exigences le fixent chacune à leur façon

- **Visé** : EX-01 (l.343 « avant toutes les autres »), EX-08 (l.350 « avant les relances »), EX-16 (l.358 « il monte en
  tête à l'heure dite »), EX-60 (l.415, section « En retard »), question 2 (l.460 « ces retards en tête »), contre EX-04
  (l.346 « un geste ne déplace aucune autre ligne »), EX-18 (l.360, la ligne revient dans « Le client nous attend »),
  EX-36 (l.387 « elle reste au même endroit ») et EX-41 (l.392 « l'annonce ne déplace aucune ligne »).
- **Preuve** : quatre groupes réclament la première place (client qui attend, arrivées du week-end, rappel promis à l'heure
  dite, retards). EX-04 demande que l'ordre tienne « en une phrase », mais cette phrase n'est pas écrite. Le code actuel
  trie « en retard d'abord, puis échéance croissante » (`backend/django_core/apps/crm/cadence_selectors.py:380`, docstring ;
  le corps de la fonction n'a pas été relu). EX-16 et EX-18 déplacent une ligne sans geste de la personne, ce qu'EX-04 et
  EX-41 interdisent.
- **Correction à coller** (nouvelle exigence EX-04 bis, et renvoi depuis EX-01, 08, 16, 18, 60) :
  « L'ordre de la file est fixe et s'écrit en une phrase sur l'écran : 1. Le client nous attend (rappel promis dont l'heure
  est passée, puis réponse notée, puis devis rouvert) ; 2. Arrivées depuis vendredi soir (le lundi seulement) ; 3. En retard,
  la plus ancienne d'abord ; 4. Aujourd'hui, par heure. Une ligne ne change de groupe que par deux causes : un geste de la
  personne, ou l'heure promise qui arrive. Dans ce second cas, la ligne ne saute pas sous les yeux : un bandeau dit
  "1 rappel promis est dû", et la ligne prend sa place au prochain rechargement ou au clic sur le bandeau. »
  Si le fondateur doit choisir entre « client qui attend » et « retards » en tête, c'est une question à ajouter en section 6.

### CL-02 — La ligne doit tenir en 64 pixels et porter dix choses : rien ne dit quoi couper

- **Visé** : EX-56 (l.411, 64 px, deux lignes de texte) et EX-46 (l.397, 140 px au téléphone), contre EX-03 (phrase de
  90 signes, plus la note au retour d'un report), EX-74 (montant TTC et « 2 options »), EX-15 (« A rouvert son devis, 3 fois
  depuis hier », « le devis expire dans 2 jours »), EX-16 (« promis au client, 15 h »), EX-17 (« Reporté 2 fois, prévu au
  départ le 12 »), EX-26 (remarque du responsable), EX-33 (numéro écrit), EX-62 (aucun nombre sans son nom), EX-57 (quatre
  boutons et « Plus »).
- **Preuve** : EX-56 ne nomme que deux éléments protégés (« nom et heure promise jamais coupés »). Z13-6, d'où vient la
  coupure du texte, n'est pas recontrôlé (l.15) et ne dit pas ce qui cède. Le gabarit Tâches cité fait 44 px sur ordinateur
  et 52 px au téléphone pour UNE ligne de texte : ce sont des hauteurs minimales
  (`frontend/src/design/tokens.css:427-428`, `frontend/src/styles/taches/base.css:74-81` et `:281`), pas une mesure à l'écran.
  Une ligne de 64 px avec deux lignes de texte ne laisse aucune place à une troisième information.
- **Correction à coller** (ajout à EX-56) :
  « Ordre de priorité quand la place manque. Ligne 1 : nom, puis heure promise, puis gestes. Ligne 2 : UNE seule phrase,
  choisie dans cet ordre : rappel promis ; réponse du client notée ; remarque du responsable ; devis rouvert ou fin de
  validité ; note laissée au report ; raison ordinaire de l'étape. Le numéro, le montant, "Reporté 2 fois" et les autres
  raisons se lisent sous la ligne en cours (dépliée), jamais en troisième ligne. Fini quand : avec toutes les informations
  présentes à la fois, la ligne reste à 64 px sur ordinateur et 140 px au téléphone, et chaque information masquée se lit
  en un geste. » Corriger aussi EX-33 (« lisible sans clic ») : dire si le numéro est sur la ligne 1 ou sous la ligne.

### CL-03 — « Quatre gestes toujours visibles » est FERME, mais le chiffre n'est pas prouvé et il ne loge pas les gestes demandés ailleurs

- **Visé** : EX-57 (l.412, FERME : « Appeler, WhatsApp, Noter, Reporter toujours visibles »).
- **Preuve** : la synthèse elle-même écrit « À essayer en maquette » (l.272). Le recontrôle dit « Quatre boutons écrits ne
  sont ni recommandés ni condamnés par la page » (`recherche/Z5-recontrole-usage-beaute.md:42`) et « À trancher par un
  essai » (même fichier, l.151). Les gestes exigés ailleurs ne sont pas dans les quatre : « Envoyé, pas de réponse » en un
  geste (EX-32), « Pas joint » depuis la ligne (EX-34), « Il a répondu » en deux gestes sur toute ligne (EX-02), « Passer »
  (EX-37), « faire, reporter, confier, classer » sur un vieux retard (EX-09). « Noter » n'est défini nulle part : note
  libre, ou issue ?
- **Correction à coller** (remplace la colonne « fini quand » d'EX-57, force PROBABLE) :
  « Les gestes visibles dépendent du canal de l'étape, quatre au plus : appel = Appeler, Pas joint, Il a répondu, Reporter ;
  message = WhatsApp, Envoyé sans réponse, Il a répondu, Reporter. Passer, Noter, Confier, Classer et Arrêter sont sous
  "Plus", sauf sur un retard de 5 jours ouvrés ou plus, où Confier et Classer remplacent les deux premiers. La maquette
  montre deux variantes (deux gestes, quatre gestes) et le fondateur choisit. 0 geste fréquent caché au survol. »

### CL-04 — « Première ligne à moins de 320 pixels » ne tient que si le contrôle va bien, et il ne va jamais bien

- **Visé** : EX-31 (l.382) contre EX-65 (l.420 « contrôle et vue d'équipe tiennent en une ligne chacun quand rien ne
  cloche ») et EX-53 (l.403, replié, le contrôle dit tout ce qui cloche).
- **Preuve** : aujourd'hui le seul titre « Contrôle du suivi » est déjà à 310 px du haut
  (`recherche/Z4-mesures-de-nos-ecrans.md:31`) et la première ligne à 952 px (même fichier, l.23). La production compte
  49 retards (EX-09, PROD) : le cas « quelque chose cloche » est le cas normal. Rien ne dit quelle hauteur prend le
  contrôle dans ce cas, ni s'il passe au-dessus ou au-dessous de la file.
- **Correction à coller** (ajout à EX-65, renvoi depuis EX-31) :
  « Au-dessus de la première ligne de la file, il y a au plus : le titre de la page, le compte du jour (une ligne), le
  contrôle (une ligne, MÊME quand quelque chose cloche : "3 points à voir", qui se déplie sur demande) et la vue d'équipe
  (une ligne). Le détail du contrôle s'ouvre par-dessus ou sous la file, jamais entre le haut de la page et la première
  ligne. Fini quand : avec un contrôle en alerte, la première ligne reste à moins de 320 px sur ordinateur et 420 au
  téléphone. »

---

## 2. À corriger avant d'écrire les tâches

### Chiffres et étiquettes

**CL-05 — « Boutons de 32 pixels au téléphone » est faux (piège connu, non désamorcé).**
Visé : tableau 2.2 (l.121, colonne téléphone « 32 pixels »), l.128-129, l.279, EX-45 (l.396, FERME).
Preuve : `recherche/Z4-mesures-de-nos-ecrans.md:57-62` se corrige lui-même : « J'avais écrit "boutons de 32 px, y compris à
390 px". C'est faux », la mesure dit seulement que la plus petite cible fait 32 px et que 5 cibles sur 3 037 sont sous
44 px ; la hauteur bouton par bouton est « non mesurée » (l.22). Le code confirme :
`frontend/src/styles/deploy/01-base.css:273-283` impose `min-height: 44px` aux boutons sous `@media (pointer: coarse)`,
règle qu'un navigateur d'ordinateur rétréci ne déclenche pas. Le problème d'EX-45 est donc probablement absent.
Correction : l.121, colonne téléphone : « non mesuré bouton par bouton ; 5 cibles sur 3 037 sous 44 px (Z4, corrigé) ».
EX-45 : force PROBABLE ; preuve : « 5 cibles sur 3 037 sous 44 px à 390 px (Z4) ; 44 px imposés par le code sur écran
tactile ; les boutons de la ligne n'ont pas été mesurés » ; fini quand : « dans un navigateur réglé en mode tactile,
390 × 844, 0 cible sous 44 px et 8 px d'écart sur tout le parcours ; le contrôle sur un vrai téléphone est fait une fois, à
part ».

**CL-06 — Sept preuves sont dites « mesure » alors qu'elles sont lues dans le code.**
Visé : EX-35 (l.386 « mesure : 4 gestes, 9 h »), EX-48 (l.399 « mesure : long défilement »), EX-34 (« au moins 4 clics
(GESTES) »), EX-36 (« rien chez nous (GESTES) »), tableau 2.3 lignes 2 et 3 (l.138-139), EX-58, EX-59, EX-66 (« mesure …
(Z5) »).
Preuve : `comprendre/05-taches-comptees.md:4-5` : les comptes « lu » viennent du code et « restent à rejouer à l'écran » ;
tâche 2 (l.26-32) et tâche 3 (l.39-42) sont entièrement « lu » ; seule la tâche 1, gestes 4 à 6, est « vu ». Pour les
couleurs, Z5 écrit « lu dans le code, pas vu à l'écran » (`Z5-recontrole-usage-beaute.md:119`) : ce sont des rapports
calculés à partir des variables, exacts (`tokens.css:505, 523, 576` relus), mais pas mesurés à l'écran.
Correction : remplacer « mesure : » par « code lu (non rejoué à l'écran) : » dans ces sept preuves ; selon la règle de la
section 5 (« PROBABLE = code lu sans essai »), EX-35, EX-48, EX-34 et EX-36 restent FERME par leur référence confirmée, mais
la colonne « preuve » doit le dire : « référence confirmée ; chez nous : code lu ».

**CL-07 — La source de « 5 à 30 secondes » est fausse.**
Visé : l.198 « (R6-10, confirmé) ».
Preuve : `Z5-recontrole-usage-beaute.md:161-162` range « les durées de R6-10 » parmi ce qui n'a PAS été contrôlé. Les
durées confirmées sont celles de Gmail, 5, 10, 20 ou 30 s (`Z10-recontrole-rounds-2-a-4.md:62`, « Z6, Q2 »).
Correction : « fenêtres d'annulation de 5 à 30 secondes chez Gmail (Z6, question 2, confirmé par Z10) ; les autres durées
de R6-10 ne sont pas contrôlées ».

**CL-08 — Section 5.4 : « 1 demande à la session fiche » est en dessous de la réalité.**
Visé : l.436. Preuve : recomptage du tableau par script : 72 lignes, 56 FERME et 16 PROBABLE (juste), 65 / 6 / 1 si l'on ne
lit que le premier mot de la décision ; mais EX-11, EX-22, EX-75 portent aussi « demande à la session fiche » et EX-28
« demande à poser ». Voir CL-17 pour celles qui manquent encore.
Correction : « 5 exigences passent par une autre session (EX-11, 22, 28, 75 et celle déjà comptée) ; voir la liste des
écritures hors frontière. »

### Questions au fondateur (section 6)

**CL-09 — Question 1 : 18 h est une décision du fondateur, pas un oubli du programme.**
Visé : l.445-452, EX-07 (l.349), section 1 point sur 18 h.
Preuve : `backend/django_core/apps/parametres/models_relance.py:86-92` : « Bornes de la fourchette d'appel décidée le
21/09/2026 », 17 h 30 à 18 h 30, heure posée par défaut 18 h ; les appels d'après devis (ordres 2, 6, 8, 9, 11,
l.217-258) la prennent. La décision du 01/11 (D-CADV-1, `docs/claude-memory/cadence-v4-decisions.md:10`) porte sur le
« protocole contact » et dit « plus … d'heure 17:30-18:30 par défaut » ; la même page écrit « ne jamais re-demander »
(l.8). Deux lectures possibles : ou bien le 01/11 vaut aussi pour l'après-devis, et ce n'est plus une question mais un
écart ; ou bien il ne vaut que pour le premier contact, et 18 h reste sa décision du 21/09. La question telle qu'écrite ne
dit ni l'un ni l'autre. De plus : `comprendre/03-production.md:25` compte 342 échéances à 18 h sans dire de quel plan elles
viennent (le titre de la question les attribue à l'après-devis) ; le réglage est dans `apps/parametres/`, hors de notre
frontière (`FRONTIERE.md:176`) ; « 16 h » n'a aucun appui, et la section 7 dit qu'aucune étude ne donne l'heure d'appel au
Maroc.
Correction à coller : « 1. Votre décision du 01/11 (10 h à 14 h, 16 h à 18 h) vaut-elle aussi pour les appels d'après
devis ? Le 21/09 vous aviez fixé 17 h 30 à 18 h 30, et le programme pose encore 18 h. 342 échéances sont tombées à 18 h
(tous plans confondus) ; 39 étapes ont été faites après 18 h. a) Oui : les nouvelles étapes d'après devis tombent dans les
heures du 01/11 (recommandé : c'est votre règle la plus récente, et 11 h est l'heure où l'équipe traite le plus).
b) Non : 18 h reste, et quelqu'un travaille jusqu'à 19 h. Sans réponse : rien ne change, l'écart reste écrit dans la
liste des choix en attente. Le réglage appartient aux paramètres : demande à la session qui les possède. »

**CL-10 — Question 3 : la moitié « premier contact » est déjà tranchée, et la recommandation la contredit.**
Visé : l.462-468. Preuve : `docs/claude-memory/cockpit-controle-suivi.md:28-29` : le délai de premier contact « se compte en
heures d'horloge, jours non ouvrés retirés (pas "24 heures ouvrées") ; la médiane reste en minutes ouvrées ». Le choix a)
recommande « compté en heures ouvrées », le choix c) « nuits et week-ends compris » : aucun des deux n'est la décision.
Correction : retirer « et quel premier contact compte » du titre et des choix ; garder « Que veut dire "joint" : avec ou
sans les visites acceptées ? » ; écrire dans EX-25 : « premier contact : heures d'horloge, jours non ouvrés retirés
(décision déjà prise) ; l'écart entre les deux calculs du code est à corriger, pas à demander ».

**CL-11 — Question 7 : la permanence du week-end est déjà décidée ; le choix « sans réponse » la met de côté.**
Visé : l.493-498. Preuve : D-CADV-6 (deux passages, samedi 10 h et dimanche 17 h, un week-end sur deux) et D-CADV-7 (« un
commercial de permanence pour le résidentiel », avec des personnes nommées) dans
`docs/claude-memory/cadence-v4-decisions.md:15-16`. Le défaut b) « Personne pour l'instant » suspend une décision sans le
dire. Les chiffres (9 étapes le samedi, 0 le dimanche) sont justes (`03-production.md:23`).
Correction : sortir de la section 6 et écrire en 4.3 : « Passage du week-end : décidé le 01/11, non appliqué (9 étapes le
samedi, 0 le dimanche en 90 jours). C'est un écart à corriger. Seule chose à confirmer : le nom de la personne de
permanence. Tant qu'il manque, le groupe du lundi (EX-08) rattrape, et l'écart reste affiché. »

**CL-12 — Question 4 et EX-32 : « un toucher » oublie la règle « on ne coche pas un geste non fait ».**
Visé : l.470-475, EX-32 (l.383). Preuve : `docs/claude-memory/suivi-commercial-table-parcours.md:18-22` : le « Fait » nu
reste caché tant qu'aucun message n'a été ouvert depuis l'ERP ; `comprendre/05-taches-comptees.md:18` montre le refus à
l'écran. Le choix b) « Rien à noter : l'envoi suffit » ferme une étape sans geste, ce que cette règle interdit.
Correction : EX-32, fini quand : « 1 geste APRÈS que le message a été ouvert depuis l'ERP ; sans ouverture, le bouton dit
pourquoi il est absent ». Question 4 : retirer le choix b), ou l'écrire « b) revenir sur votre règle : l'ouverture du
message vaut envoi ».

**CL-13 — Des décisions de fond sont prises sans le fondateur dans des exigences « à garder ».**
Visé : EX-10 (l.352 « 0 retard compté pendant l'absence »), EX-22 (l.363 « seul un signe neuf du client la rouvre »), EX-09
(seuil de 5 jours ouvrés), EX-20 (liste des 7 derniers jours), EX-05 (nouvelle section du contrôle), EX-26 (nouvelle ligne
du contrôle à 2 jours ouvrés).
Preuve : le retard « se compte en jours ouvrés » est une décision (`BRIEF-COMMUN.md:25`) ; EX-10 crée une exception.
EX-10 se heurte aussi à EX-23 (l.364 « un seul nombre de retards, qui compte ce qui est encore ouvert … congé compris ») :
un rappel promis, jamais reporté en lot (EX-10), reste ouvert et en retard pendant l'absence ; EX-23 le compte, EX-10 non.
EX-22 change des règles automatiques existantes, dont le Froid décidé le 16/11 (voir CL-14). Les seuils actuels du contrôle
sont notés « choisis par Claude, modifiables » (`cockpit-controle-suivi.md:30-31`) : en ajouter est possible, mais doit être
montré. `DEMANDES-RELAYEES.md` demande justement une liste des choix pris à sa place.
Correction : marquer ces six lignes « à garder — choix pris à votre place, listé avec la maquette » ; et trancher le
conflit : EX-10 « pendant l'absence, les étapes reportées au retour ne sont pas en retard ; un rappel promis non reporté
reste compté, sous le nom du remplaçant s'il y en a un » ; EX-23 inchangée.

### Conflits entre exigences ou avec le programme

**CL-14 — « Rien ne se ferme seul » et « aucune ne sort sans un geste humain » sont faux tels quels.**
Visé : EX-09 (l.351), EX-01 (l.343), EX-06 (l.348 « 0 fiche ouverte sans étape ni décision »).
Preuve : le moteur retire des étapes et met au Froid sans geste : tableau de `comprendre/06-questions-au-code.md:59-68`
(`cadence_plan.py:1236-1292`, `cadence_filet.py:424`, `fiche_funnel.py:736`, `cadence_reponses.py:899-901`,
`liste_froide.py:373`, `cadence_placement.py:616`) ; `cadence_plan.py:1699-1744` (`arreter_cadence`) annule toutes les
étapes à faire et sert plusieurs déclencheurs automatiques. La décision du 16/11 dit : dernier réveil sans réponse, la
fiche « part au Froid et RIEN n'est posé » (`docs/claude-memory/cadence-clarte-1711.md:12`). EX-06 exige l'inverse si
« décision » n'est pas défini.
Correction : EX-09 : « aucun retard n'est fermé par l'écran ou par le temps qui passe ; les arrêts déjà décidés (devis
accepté, perdu, ne plus contacter, fin de plan vers le Froid) restent, et chacun écrit sa raison (EX-20) ». EX-01 :
« aucune ne sort du groupe sans un geste humain, sauf si la fiche est signée, perdue ou marquée "ne plus contacter" ».
EX-06 : ajouter « compte comme décision : Signé, Perdu avec motif, Froid avec raison, arrêt avec motif ». À noter dans
EX-06 : « Arrêter la cadence » exige déjà un motif et n'est ouvert qu'au responsable et à l'administrateur
(`cadence_views.py:1786-1816`, `IsResponsableOrAdmin`, « motif OBLIGATOIRE »).

**CL-15 — Deux « Annuler » décrits séparément, avec des règles différentes.**
Visé : EX-19 (l.361, annuler un passage d'étape) et EX-39 (l.390, annuler un geste, 24 h), plus EX-32 (« Annuler »).
Preuve : `comprendre/06-questions-au-code.md:87` : l'annulation existante refuse quand la clôture a arrêté le plan, mis au
Froid ou fait passer en « Devis envoyé » ; ce sont exactement les cas d'EX-19. Par ailleurs, une ligne annulée revient dans
la file : elle déplace les autres, ce qu'EX-04 interdit à la lettre.
Correction : une seule exigence d'annulation : « "Annuler" défait le geste ET ses effets (étape de la fiche, cadence
arrêtée, mise au Froid), pendant 24 h, depuis le bandeau puis depuis "Fait aujourd'hui". Les cas où le serveur refuse
aujourd'hui sont listés ; pour chacun : soit on le rend annulable (demande à la session fiche si cela touche
`fiche_funnel.py`), soit le message d'origine prévient avant le geste. La ligne annulée reprend sa place ; c'est la seule
exception à EX-04. » EX-19 et EX-32 y renvoient.

**CL-16 — EX-26 : la seconde moitié est FERME sur une source non contrôlée.**
Visé : l.367. Preuve : la ligne le dit elle-même (« l'autre sens : Z12-1 non contrôlé ») et la section 7 pose la règle : ce
qui ne repose que sur Z12 ou Z13 n'est pas FERME. Elle crée aussi une ligne neuve dans le contrôle (voir CL-13).
Correction : couper en deux. EX-26 a (FERME) : remarque du responsable sur une ligne, vue par la personne, rien ne part au
client. EX-26 b (PROBABLE, « à demander à la commerciale », déjà prévu en section 7) : la commerciale demande une décision ;
sans réponse après 2 jours ouvrés, la demande paraît dans le contrôle.

**CL-17 — Écritures hors de notre frontière, marquées « à garder » sans demande.**
Visé et preuve (frontière : `FRONTIERE.md:171-176` et `:218-225`) :
- EX-19, EX-22 : la règle des passages d'étape est dans `fiche_funnel.py` (`06-questions-au-code.md:49-53`) ;
- EX-20 : deux des chemins vers le Froid sont dans `fiche_funnel.py:736` et dans une autre application
  (`apps/ventes/domain/recouvrement.py`, `06-questions-au-code.md:67`) ;
- EX-29 et EX-07 : réglages dans `apps/parametres/` ;
- EX-27 : un message du matin est une tâche planifiée (`tasks.py`) ;
- EX-28 : « Ma file » (`frontend/src/features/queue/`) ; la demande est écrite « si elle ne concorde pas », alors que le code
  dit déjà qu'elle lit une autre donnée (`cadence_selectors.py:1333-1361`, la date de relance de la fiche) ;
- EX-73 : la fermeture d'un compte n'est pas un écran du suivi ;
- EX-11 : changer le responsable de fiches choisies (la boîte actuelle prend tout : `delegation.py`, `leads_a_deleguer`).
Correction : dans la colonne « décision » de ces huit lignes, écrire « à garder ; la part hors de nos fichiers est une
demande à la session qui les possède », et ajouter chaque demande à `FRONTIERE.md` (tableau des demandes). La maquette
peut les montrer ; les tâches ne peuvent pas les promettre.

**CL-18 — EX-17 est déjà à moitié faite, et la synthèse ne le dit pas.**
Visé : l.359. Preuve : `frontend/src/features/crm/relances/RelanceEtapeRow.jsx:1047-1054` affiche déjà une pastille
« Reportée N× » dès un report, avec « Prévue à l'origine le … » au survol ; les champs `nb_reports` et `due_initial_at`
existent (`models_cadence.py:153-168`, `serializers_cadence.py`).
Correction : EX-17, preuve : « déjà présent : pastille "Reportée N×", date d'origine au survol seulement » ; exigence :
« la date d'origine se lit sans survol (au téléphone il n'y a pas de survol) et paraît dans le contrôle ».

**CL-19 — Des exigences sont FERME alors que leur preuve chez nous est une absence d'usage ou un code lu.**
Visé : EX-10 (« 0 absence déclarée »), EX-54 (« 0 objectif »), EX-23, EX-19, EX-20, EX-27 (problème chez nous : « code lu »).
Preuve : règle de la section 5 : « FERME = production, mesure, ou constat confirmé. PROBABLE = … code lu sans essai ».
« 0 absence » prouve que la fonction ne sert pas, pas que le besoin existe ; pour EX-19, 20, 23 et 27, la référence
confirmée est un contre-exemple ou un autre outil, et notre défaut n'a été vu que dans le code.
Correction : ajouter sous le tableau : « FERME dit que la référence est confirmée. Quand le problème chez nous n'est que lu
dans le code, la preuve l'écrit, et le premier travail de la tâche est de le reproduire à l'écran. » Et passer EX-10 et
EX-54 à PROBABLE (besoin non montré par l'usage).

### « Fini quand » impossible à prouver sur l'ERP d'essai (sans tâches planifiées, sans vrai téléphone)

**CL-20 — Dix-sept exigences ont un critère de fin qui demande une preuve qu'on ne peut pas produire.** Réécriture proposée pour chacun :

| Exigence | Ce qui ne peut pas se prouver | Réécriture à coller |
|---|---|---|
| EX-45, EX-47 | « sur un vrai téléphone » | « dans un navigateur en mode tactile, 390 × 844 ; un contrôle sur un vrai téléphone est fait une fois par le fondateur, hors critère de fin » |
| EX-33 | « 1 toucher compose sur téléphone » | « le numéro est un lien `tel:` valide ; 1 toucher l'active en mode tactile » |
| EX-47 | « la question revient si le navigateur a été fermé » | « après rechargement de la page, la question est là tant que l'étape n'a pas d'issue » |
| EX-27 | message du matin (tâche planifiée) | « la fonction du message, appelée à la main avec une date fixée, rend un message, ou aucun s'il n'y a rien ; deux appels le même jour n'en rendent qu'un » |
| EX-07 | « sur une semaine d'essai » | « un essai automatique pose un plan complet pour chaque jour d'une semaine fixée : 0 étape calculée hors des heures ; une heure promise reste inchangée » |
| EX-30 | « après une semaine », « en quatre semaines » | « le compteur monte de 1 à chaque ouverture et se lit par période ; la proposition de retrait est essayée avec des dates fixées » |
| EX-12 | « l'origine des 100 est trouvée » (historique de production) | deux critères : « une note d'enquête dit d'où viennent les 100 (lecture de production, à part) » et « un essai par chemin de fermeture : aucun ne ferme un appel sans issue » |
| EX-05 | « un recomptage fait à part » | « sur un jeu de fiches fixé, le nombre de la section égale celui d'une requête écrite dans l'essai » |
| EX-20, EX-22 | devis expiré, dernier réveil (tâches planifiées) | « la tâche est appelée à la main dans l'essai, avec une date fixée » |
| EX-10 | absence sur des dates à venir | « essai avec la date du jour fixée avant, pendant et après l'absence » |
| EX-16, EX-15, EX-08 | « à l'heure dite », « 3 jours avant », « le lundi » | « essai avec l'heure fixée juste avant et juste après » ; « avec la date fixée à J-4, J-3 et J » ; « avec la date fixée un lundi et un mardi » |
| EX-43 | « moins de 1,5 s » sans machine ni réseau nommés | « sur l'ERP d'essai, 393 lignes, mesuré trois fois dans le même navigateur que Z4 ; on garde la médiane » |
| EX-28 | « au même moment » | « les deux écrans lus dans le même essai, sur les mêmes données » |
| EX-41 | « au retour sur l'onglet » | « l'événement de retour est déclenché dans l'essai » |

### Trous

**CL-21 — Le Technicien reçoit une réponse sur deux routes du suivi : aucune exigence ne dit si c'est voulu.**
Preuve : `comprendre/04-ecrans-reels.md:20` (200 sur `controle/` et `cockpit-equipe/`). Dans le code, `controle` est ouvert
à tous exprès (`cadence_views.py:295-296` « transparence », `:561-563` `IsAnyRole`) ; `cockpit_equipe` est `IsAnyRole`
alors que son commentaire promet « 403 sans droit » (`dispatch_views.py:270-276`). EX-54 ne parle que du menu.
Correction (nouvelle exigence, axe F, à demander) : « Chaque route du suivi dit qui la lit. Technicien : la file de ses
propres étapes seulement ; le contrôle et la vue d'équipe répondent 403, ou une réponse vide et dite voulue. Fini quand :
un essai par rôle et par route, y compris une seconde société. » `dispatch_views.py` est hors frontière : demande.

**CL-22 — Sept poses d'étape ne vérifient pas « ne plus contacter » : aucune exigence.**
Preuve : `scripts/check_garde_contact.py:54-76` : sept lignes « A CORRIGER », toutes dans nos fichiers
(`cadence_filet.py` trois fois, `cadence_plan.py::initialiser_plan_relance`, `cadence_signaux.py` deux fois,
`cadence_reponses.py::_poser_etape_passation`) ; relevé dans `comprendre/01-moteur-serveur.md:384-385`.
Correction (nouvelle exigence, axe F, FERME par le code) : « Aucune étape n'est posée sur une fiche marquée "ne plus
contacter". Fini quand : les sept lignes sortent de la liste d'attente du script de garde, avec un essai par pose. »

**CL-23 — Sujets du périmètre sans exigence.**
- Darija : aucun texte ni critère (seuls EX-56 et EX-67 parlent de l'arabe écrit) ; la mémoire dit les textes en attente
  d'un natif (`cadence-clarte-1711.md`). À écrire : « ce qui manque en darija est affiché comme manquant, jamais inventé ».
- « Par société » (`BRIEF-COMMUN.md:33`) : aucune exigence ; `01` n'a trouvé aucune fuite (l.374). À écrire : « toute liste
  ou compte neuf est essayé avec deux sociétés ».
- « Une erreur désigne le champ fautif » (`BRIEF-COMMUN.md:33`) : aucune exigence.
- « Aucun envoi automatique au client » : seulement par morceaux (EX-34, EX-26) ; EX-08 s'appuie sur une heure annoncée par
  un accusé automatique déjà décidé (D-CADV-5). À écrire en une ligne ce que cette campagne n'envoie jamais.
- Droits par rôle : seulement EX-54 et EX-74.
- Découvertes de `comprendre/02-ecrans.md` (section 10) sans suite : la réponse choisie et la date de rappel sont perdues
  si le panneau « Fait » se ferme (EX-51 ne couvre que le script) ; le « jour » du suivi est figé à l'ouverture (une page
  restée ouverte la nuit montre la veille) ; dates sans année alors que la liste remonte à 62 jours ; changer la langue du
  message ne recharge pas la ligne ; deux écrans pour la même file avec des filtres différents.
- `comprendre/01` : rôle « Commercial » écrit en dur (l.381) ; ancien lead « dormant » envoyé au Froid sans raison (l.446),
  à rattacher à EX-20.
- Z11 : retour des étapes à la fin d'une absence (idée I5) sans exigence, alors qu'EX-10 les reporte « au retour ».
Correction : une ligne par sujet dans une section « Hors des 72, à couvrir par une tâche ou à écarter par écrit ».

### Règle d'arrêt

**CL-24 — La règle d'arrêt n'est pas remplie à la lettre ; la synthèse écrit qu'elle l'est.**
Visé : l.8 et l.562-563 (« Au total, elle est remplie »).
Preuve : `recherche/ROUNDS.md:63` : 5 % au plus « sur les trois axes », deux rounds de suite. Le tableau de la section 8
donne Beauté, round 7 : 1 sur 17, 6 % (l.558). La règle porte sur chaque axe ; elle n'est donc pas remplie, même si le
doute est avoué plus bas (l.567-569).
Le compte est aussi tiré vers le bas. Z13 ne compte pas Z13-3, Z13-4, Z13-7 ni l'alignement, qui ont pourtant changé
EX-37, EX-03, EX-68 et EX-62. Z12 ne compte pas « Ma file » (qui a changé EX-28) ni deux idées « déjà dans nos rounds »
(qui ont changé EX-15 et EX-65). Z11 laisse quatre « précisions importantes, non comptées ». La version 3 dit elle-même
que neuf exigences sont complétées et une corrigée (l.10) par des rounds comptés à « 3 % ». Compté sévèrement, le round 7
vaut 5 à 7 thèmes sur 108, soit 5 à 6 %.
Correction à coller (l.8 et l.562-563) : « La règle d'arrêt n'est pas remplie à la lettre : la beauté est à 6 % au round 7,
et un compte plus sévère met le round 7 autour de 5 à 6 % au total. Nous arrêtons quand même, par décision : ce qui reste
se mesure chez nous, se demande à la commerciale ou se juge sur la maquette, pas dans une lecture de plus. »
Sur le fond, l'arrêt me paraît défendable ; c'est la formule « remplie » qui est fausse.

**CL-25 — `ROUNDS.md` n'est pas à jour et ne donne pas les mêmes pourcentages.**
Preuve : `recherche/ROUNDS.md:38` écrit 14 % au round 3 et 21 % au round 4 ; la section 8 écrit 13 % et 22 % (ses propres
divisions sont justes : 9 sur 70, 17 sur 79). `ROUNDS.md:58` laisse Z13 « en cours », sans résultat ; la section
« Contre-lecture » (l.60) est vide ; aucun chiffre pour le round 7.
Correction : mettre `ROUNDS.md` au niveau de la section 8, avec une phrase sur l'écart des bases de calcul.

---

## 3. Mineur

- **CL-26** — Tableau 2.1, ligne des notes : « sur 342 étapes traitées (15 %) » se lit à l'envers. La source dit « 342 étapes
  faites sur 2 315 portent une note » (`03-production.md:78`). La source elle-même hésite entre 2 313 et 2 315, et entre
  1 143 et 1 144 appels. Écrire : « 342 étapes sur 2 315 portent une note (15 %) ».
- **CL-27** — Tableau 2.1, ligne des messages : les parts additionnées donnent 1 119, pas 1 169 ; 50 messages ne sont pas
  expliqués (même écart dans la source). Ajouter « 50 non classés ».
- **CL-28** — l.192 « un à deux défilements » ; la source dit « la file commence au troisième écran : deux défilements »
  (`04-ecrans-reels.md:27`). Écrire « deux défilements ».
- **CL-29** — EX-55 « rien d'annoncé » est trop fort : deux zones `role="status"` existent
  (`RelanceEtapeRow.jsx:1597`, `RelancesDuJourWidget.jsx:438`) ; `02-ecrans.md` dit « aucune région propre à la file ».
  Écrire : « les gestes de la file ne sont pas annoncés ».
- **CL-30** — EX-33, « 23 fois pour 1 143 appels » : formulé correctement (numéro composé, pas script ouvert ; le compteur
  existe depuis le 28/09, premier jour de la période). Mais il est envoyé juste avant de quitter la page, « au mieux »
  (`RelanceEtapeRow.jsx:592-600`) : il peut compter moins que la réalité. Ajouter « au moins 23 ».
- **CL-31** — Question 2, choix a) : dire que la boîte « Confier mes dossiers » est sans retour et prend tout
  (`delegation.py:16`), donc que le choix recommandé demande d'abord EX-11.
- **CL-32** — EX-12 et EX-37 : préciser qu'un appel composé puis « passé » ou fermé sans note laisse l'étape due (ce n'est
  pas un « appel fermé sans issue ») ; sinon les deux exigences semblent se contredire.
- **CL-33** — `maquette/BRIEF-MAQUETTE.md:3` dit s'appuyer sur la synthèse « version 2 » ; la synthèse est en version 3
  (EX-74, EX-75 et neuf exigences complétées). À réaligner après les corrections ci-dessus.

Pièges connus, bien traités par la synthèse : « 23 fois » (voir CL-30) ; « 25 fiches sans suite » n'appuie aucune exigence
(l.252-254, EX-05) ; la ligne du module Tâches, 44 et 52 px, est exacte dans le code.

---

## 4. Facultatif (ni exactitude ni conformité)

1. Couper les exigences qui portent quatre conditions ou plus dans « fini quand » (EX-05, 15, 37, 41, 56, 75) : une
   condition, une ligne, pour que chaque tâche ait un seul critère.
2. Ajouter une colonne « déjà présent » au tableau de la section 5 (EX-17, EX-65, EX-72 en ont une part).
3. Employer un seul mot entre « étape » et « touche », et entre « contrôle » et « contrôle du suivi ».
4. Renvoyer chaque question de la section 6 vers la décision passée qu'elle touche, avec sa date.
5. Dans la section 8, donner le nom des thèmes non comptés à côté des thèmes comptés, pour qu'un lecteur refasse le compte.

---

## 5. Chiffres vérifiés

Environ 90 chiffres suivis jusqu'à leur source : tous ceux de la section 1, et un échantillon des sections 2, 5, 6 et 8.
Ma session a été coupée deux fois ; le détail ligne à ligne des premiers contrôles n'est pas reconstitué ici, la liste des
écarts ci-dessous, elle, couvre tout ce que j'ai contrôlé.

**Justes** (exemples relus contre la source ou le code) : 342 échéances à 18 h ; 39 étapes après 18 h ; 9 le samedi, 0 le
dimanche ; 23 composés pour 1 143 appels ; 100 appels sans issue ; 675 non joints ; 998 messages sans réponse ; 49 retards,
dont 0 chez A, 24 chez B, 16 chez D, 44 chez B, C et D ; 83 reports convenus sur 112 ; 20 étapes reportées deux fois ou
plus ; 34,2 h de médiane ; 393 lignes, 598 Ko, 3,7 s ; 952, 1 545 et 1 713 px ; 117 px et 150 px ; 6 boutons ; 113 cadences
échues ; 1,89, 3,03, 1,29 et 1,06 (dans les deux thèmes) ; même or pour l'alerte, l'action et l'anneau du clavier en
sombre ; 44 et 52 px du module Tâches ; boutons de 2 rem et 1,75 rem ; relecture de la file 1 s après un geste ; liste
froide 10 proposés, 30 au plus ; appel de validité à J+28 ; 72 exigences, 56 FERME, 16 PROBABLE ; les divisions de la
section 8 ; les 28 étiquettes « confirmé » ou « en partie » de R1, R2 et R5, conformes à Z1 ; 5, 3 et 3 thèmes nouveaux
annoncés par Z11, Z12 et Z13.

**Faux, mal sourcés ou à reformuler (9)** : 32 px au téléphone (CL-05) ; « mesure » pour sept valeurs lues (CL-06) ;
source de « 5 à 30 secondes » (CL-07) ; « 1 demande à la session fiche » (CL-08) ; 342 attribués à l'après-devis (CL-09) ;
6 % en beauté présenté comme « remplie » (CL-24) ; 13 % et 22 % contre 14 % et 21 % dans `ROUNDS.md` (CL-25) ; 15 % de
notes mal rapporté (CL-26) ; 1 169 messages dont 50 non expliqués (CL-27).

---

## 6. Ce que je n'ai pas contrôlé

- Les fichiers de recherche R1 à R7, Z2, Z3, Z6, Z7, Z8 eux-mêmes : je n'ai lu que les verdicts de Z1, Z5 et Z10 sur eux.
  Aucune page web relue. Z11, Z12, Z13 : seulement leurs sections « thèmes nouveaux ».
- Aucun écran ouvert, aucun essai lancé, aucun téléphone. Tout ce qui touche le code est une lecture.
- Le recalcul des chiffres de production (`lecture_prod_suivi*.py`) : non refait. Je compare la synthèse à
  `03-production.md`, pas à la base.
- `comprendre/01-moteur-serveur.md` et `02-ecrans.md` : lus en partie (recherches ciblées).
- Dans le code : le corps du tri de la file (seulement son commentaire, `cadence_selectors.py:380`) ; ce que
  `cockpit_equipe` rend réellement à un Technicien (seulement le décorateur et le constat de `04`) ; la phrase repliée du
  contrôle (EX-53 : fichier non retrouvé à l'endroit attendu) ; les champs d'absence (EX-10) ; l'avis de 8 h 30 (EX-27) ;
  pastille contre filtre en congé (EX-23) ; les deux définitions de « joint » (EX-25). Ces cinq derniers points sont repris
  de `01` et `02` sans ouvrir le code.
- Le nombre « six familles » de passages vers le Froid (l.277) n'a pas été recompté contre le tableau de CODE-06.
- `STANDARDS-SUIVI.md`, le contenu de `maquette/` au-delà des trois premières lignes du cahier, et les fichiers de
  `docs/claude-memory/` autres que les quatre cités.
- Les exigences que je n'ai pas relues une à une contre leur preuve : EX-13, 14, 21, 24, 38, 40, 42, 44, 49, 52, 61, 63, 64,
  67 à 72 (plusieurs de leurs affirmations « code lu » ont été vérifiées au passage et sont vraies : EX-51, 63, 67, 70, 71,
  72 ; les autres ne sont pas contrôlées).

## 7. Verdict

**La synthèse peut fonder la maquette après corrections** : il faut d'abord trancher CL-01 à CL-04 (ordre de la file,
priorité du contenu de la ligne, jeu de gestes visibles, ce qui passe au-dessus de la file), corriger le chiffre de
32 pixels et les trois questions déjà tranchées par le fondateur (CL-09 à CL-11) ; le reste se corrige avant d'écrire les
tâches, sans retarder la maquette.
