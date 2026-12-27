# Cahier de la maquette du suivi commercial

Écrit le 27/12/2026, après la recherche (`../SYNTHESE.md`, version 2). La maquette est une page HTML seule, sans
serveur, que le fondateur ouvre dans son navigateur. Elle montre ; elle n'est pas du code de l'ERP.

## Ce qu'elle doit montrer

Un seul fichier `maquette-suivi.html` (styles et script dans le fichier, aucune ressource externe), avec un menu en
haut pour passer d'une vue à l'autre, et deux réglages toujours visibles : thème clair ou sombre, ordinateur ou
téléphone (cadre de 390 px de large).

1. **La file du jour** (`/crm/cockpit` et `/crm/relances`, même file) : elle ouvre l'écran. Au-dessus, une seule
   ligne pour le contrôle et une seule pour l'équipe quand rien ne cloche. Groupes, dans cet ordre : « Le client nous
   attend », « Rappels promis », « Arrivées depuis vendredi soir » (montrer le cas du lundi), « En retard » (compté,
   repliable), « Aujourd'hui ». L'ordre est écrit en une phrase.
2. **La ligne** : 64 px au plus sur ordinateur, 140 au plus au téléphone. Nom, phrase qui dit pourquoi la ligne est là
   et quoi faire (90 signes au plus), numéro écrit, quatre gestes visibles (Appeler, WhatsApp, Noter, Reporter), le
   reste sous « Plus ». Un seul signal rouge par ligne. Un nom en arabe sur une des lignes.
3. **Noter en un geste** : après un WhatsApp, « Envoyé, pas de réponse » en un toucher ; après un appel, « Pas joint »
   depuis la ligne, qui propose le WhatsApp prêt (rien ne part tout seul). Bandeau « Annuler » qui ne se ferme pas
   seul et ne prend pas le clavier ; liste « Fait aujourd'hui » avec « Rouvrir ». La ligne suivante est marquée.
4. **La ligne ouverte pour un appel** : la raison de l'appel et trois questions encore sans réponse sous la ligne,
   réponses cochées sur place, numéro et issues toujours visibles ; chaque issue dit ce qu'elle va poser ; le script
   entier à un clic (montrer aussi ce panneau entier, pour une recrue).
5. **Reporter** : boutons datés en clair (« demain », « lundi 4 », « dans une semaine », « date précise »), jours non
   travaillés absents, heure prise dans les heures d'appel ; un rappel promis porte « promis au client, 15 h » ;
   « Reporté 2 fois, prévu au départ le 12 ».
6. **Passage d'étape** : message « Passée de Nouveau à Contacté, car le client a été joint » avec « Annuler » ; une
   sortie vers le Froid écrit sa raison.
7. **Le contrôle du suivi** (pour le fondateur) : « en retard » et « sans suite » comptés à part ; faites, tentées
   sans joindre, reportées, sautées, retirées : à part, et la somme égale le total ; retards par personne avec
   « Confier à » ; chaque nombre ouvre sa liste, chaque liste porte un geste ; chaque chiffre a son repère.
8. **L'équipe** : une seule vue ; « Absent du… au…, remplacé par… » ; ce qu'elle dit quand elle est vide.
9. **Les états** : « tout est fait » (avec ce qui vient demain), « aucun résultat pour ce filtre », chargement (formes
   grises), enregistrement raté sur une ligne (« non enregistré », « Réessayer », la saisie gardée), mise à jour ratée
   (l'ancienne liste reste, « à jour à 10 h 42 »).
10. **Au téléphone** : la même file, barre de gestes au pouce (44 px au moins), retour d'appel « Alors, cet appel ? ».

## Règles de dessin

- Reprendre les couleurs, polices, rayons et espacements de l'ERP : lire `frontend/src/design/tokens.css` (thèmes
  clair et sombre) et le gabarit de ligne du module Tâches (`--tch-ligne-h`, `--tch-cible`, `LigneTache.jsx`).
- Corriger dans la maquette les trois défauts mesurés : l'alerte et le bouton n'ont pas la même couleur ; tout texte
  à 4,5 pour 1 au moins ; on distingue une ligne de la suivante dans les deux thèmes.
- Mots d'ambiance (R7) : calme, net, franc, compact, encourageant. Aucun reproche dans les textes de retard. Pas de
  confettis.
- 3 couleurs de texte et 2 fonds au plus par ligne ; aucun nombre sans son nom ; chiffres alignés.
- Clavier : monter, descendre, ouvrir, passer, « ? » pour l'aide ; AUCUNE touche ne ferme, n'archive ni n'arrête.
- Les six étapes du pipeline portent leurs noms français de `STAGES.py` (ne pas en inventer).

## Interdits

- Aucun vrai nom, numéro, adresse ni montant : des personnes inventées (« Client A »… ou des noms fictifs
  marocains courants), des numéros du type 06 00 00 00 01. Aucun prénom d'employé réel : « Compte A », ou des prénoms
  fictifs annoncés comme tels.
- Aucun envoi réel, aucun appel au réseau, aucune ressource externe.
- Rien dans la fiche du lead ni dans la liste des leads (autre session) : la fiche qui s'ouvre « à côté » est un
  panneau gris marqué « contenu de la fiche : session fiche ».

## Choix pris à la place du fondateur (réponses par défaut aux 7 questions de la synthèse)

La maquette montre le choix recommandé de chaque question, et un encadré « Choix pris pour vous » en liste les sept,
chacun avec l'autre option en une ligne. Voir `../SYNTHESE.md` section 6.

## Livrables

- `maquette-suivi.html`
- `CHOIX-PRIS.md` : chaque choix de dessin non dicté par une exigence, en une ligne, avec sa raison.
- `EXIGENCES-MONTREES.md` : pour chaque exigence EX-nn de la synthèse : montrée (où), montrée en partie, non montrée
  (pourquoi). C'est l'auteur qui le remplit ; un AUTRE agent donnera ensuite son propre verdict.

## Ajouts après la contre-lecture finale (ils priment sur ce qui précède)

- **Ordre de la file, écrit en une phrase sur l'écran** : 1. Le client nous attend (rappel promis dont l'heure est
  passée, puis réponse notée, puis devis rouvert) ; 2. Arrivées depuis vendredi soir (le lundi seulement) ; 3. En
  retard, la plus ancienne d'abord ; 4. Aujourd'hui, par heure. Une ligne ne change de groupe que par un geste de la
  personne ou par l'heure promise qui arrive ; dans ce second cas elle ne saute pas sous les yeux : un bandeau dit
  « 1 rappel promis est dû » et la ligne prend sa place au clic.
- **Ce qu'on coupe dans la ligne.** Ligne 1 : nom, heure promise, gestes. Ligne 2 : UNE phrase, choisie dans cet
  ordre : rappel promis ; réponse du client notée ; remarque du responsable ; devis rouvert ou fin de validité ; note
  laissée au report ; raison ordinaire. Numéro, montant TTC du devis, « Reporté 2 fois » et les autres raisons se
  lisent sous la ligne en cours (dépliée), jamais en troisième ligne. Montrer une ligne « chargée au maximum ».
- **Les gestes dépendent du canal, quatre au plus** : appel = Appeler, Pas joint, Il a répondu, Reporter ; message =
  WhatsApp, Envoyé sans réponse, Il a répondu, Reporter. Passer, Noter, Confier, Classer, Arrêter sous « Plus », sauf
  sur un retard de 5 jours ouvrés ou plus, où Confier et Classer remplacent les deux premiers. **Montrer DEUX
  variantes** que l'on bascule : deux gestes visibles, quatre gestes visibles. Le fondateur choisira.
- **« Envoyé sans réponse »** ne paraît qu'après l'ouverture du message depuis l'ERP ; avant, le bouton dit pourquoi
  il est absent (règle déjà décidée : on ne coche pas un geste non fait).
- **Au-dessus de la première ligne**, au plus : le titre, le compte du jour, le contrôle en UNE ligne même quand
  quelque chose cloche (« 3 points à voir », qui se déplie par-dessus ou sous la file), l'équipe en une ligne. Montrer
  le cas « contrôle en alerte » : la première ligne reste à moins de 320 px sur ordinateur, 420 au téléphone.
- **Un seul « Annuler »** : il défait le geste et ses effets (étape de la fiche, cadence arrêtée, Froid), pendant
  24 h, depuis le bandeau puis depuis « Fait aujourd'hui ». La ligne annulée reprend sa place.
- **Numéro** : « Numéro à corriger » et « Pas sur WhatsApp » sont des issues à part de « Pas joint ».
- Lire `../SYNTHESE.md` en version 4 et sa section « Choix pris à votre place ».
- **Correction de l'orchestrateur sur les vieux retards** : sur un retard de 5 jours ouvrés ou plus, le premier geste
  du canal (Appeler ou WhatsApp) et Reporter restent visibles ; Confier et Classer prennent les deux autres places.
  Appeler ne passe jamais sous « Plus ».
- **Case « message parti de mon téléphone »** : le programme garde exprès une case pour dire que le message n'a pas
  été ouvert depuis l'ERP parce qu'il est parti du téléphone. La maquette la montre : « Envoyé sans réponse » en un
  geste après ouverture depuis l'ERP ; sinon, la case puis le geste.
