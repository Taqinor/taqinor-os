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
