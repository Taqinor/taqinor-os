# L5 « Prise en main » — conception v1 (26/12/2026, avant le tour 2 de recherche)

Statut : PROPOSITION. Rien ici n'est une décision de Reda. Les renvois (A062, D107…) sont les id des registres de
`recherche/R1/` ; un chiffre d'éditeur est dit « éditeur ».

## L'idée en une phrase
UN seul mécanisme, « Prise en main », remplace les cinq d'aujourd'hui (`inventaire.md`) : une courte liste de
**gestes** du vrai métier, tirée automatiquement des **droits** de la personne, cochée par le **vrai travail**,
que le Directeur accorde, règle et suit pour chaque employé.

## Ce que la recherche impose (tour 1, 1 839 preuves, 12 registres)
1. Jamais imposé, jamais bloquant : lancé par la personne, fermable pour de bon, rejouable (J001-J014, D29-D32,
   E05-E12, C-103-C-113, A048-A103). Lancé au clic : fini à 67 % ; après un délai : 31 % (D108, éditeur).
2. Faire une vraie tâche du rôle plutôt que regarder une visite d'écrans (E23, D54, C-104, K074-K079) ; avec un
   tutoriel, pas mieux réussi et jugé moins facile (D86-D87, NN/g, 70 personnes).
3. Court : 3 ou 4 étapes finies à 72-74 %, 7 et plus à 16 % (D107, éditeur) → des paliers de 3 à 5 gestes.
4. Seulement ce que le rôle voit ; le « tout d'un coup » fait fuir (A062, I001, L117-L129, B017-B062, R47).
5. « Fait » = un fait métier calculé par le serveur, jamais un clic (H64-H79) ; progrès par personne, pas par
   société (A, « works only once »).
6. Le premier accès doit marcher avant tout : 71 % des avis qui parlent de connexion sont à 1-2 étoiles (L033-L036).
7. Le patron ne veut ni rédiger ni configurer : contenu prêt par rôle, oui/non, exceptions à la main, vue fiable
   « qui en est où » (G001-G050) ; une mise à jour ne remet jamais un parcours fini à zéro (G073-G079).
8. Chaque fonction nouvelle ou changée porte son petit guide, sinon rejet (B058-B119, K001-K073) ; la panne type
   d'un guide collé à l'écran est la cible disparue, invisible aux tests (H01-H38) → registre + test.
9. Terrain : hors réseau, rien de perdu, gros boutons, une démonstration puis on travaille (B001-B109, K010-K066) ;
   une courte vidéo de contexte aide les moins à l'aise (I092-I094, analogie Inde) ; un référent humain (I108, K086).
10. Beau = épuré, rapide, lisible, fini ; ton adulte, ni mascotte ni badges ; animations de 100 à 200 ms ; au plus
    une marque sobre pour un vrai cap (F : B023-B075 ; J145-J166 ; L176-L244).

## Les objets
- **Geste** (le morceau déclaré par une fonction) : `clé`, module, `droit` requis, titre (verbe d'action), une ligne
  « pourquoi », écran et ancre, **preuve** (événement du bus ou fait en base), palier (Aujourd'hui / Cette semaine /
  Ensuite), version, média facultatif. Déclaré dans un fichier `prise_en_main.py` de l'app propriétaire, ramassé
  comme les manifestes de `core/platform.py`.
- **Parcours d'une personne** = les gestes déclarés dont elle tient le droit. Le rôle change → le parcours suit seul.
- **Accord du Directeur** (par employé) : accordé oui/non ; profil « débute » ou « a déjà du métier » (l'essentiel de
  la maison seulement) ; gestes marqués « sait déjà » ; référent ; « Prêt » validé par le référent (« je l'ai vu faire » / « pas encore »), le
  Directeur pouvant valider lui-même.
- **Nouveauté** : une version de geste qui monte s'affiche « Nouveau » aux seuls concernés, sans rien décocher.

## Rendre l'accueil dynamique sans effort (la demande de Reda)
- Garde 1 (test) : tout droit du registre `permissions_registre.py` tenu par un rôle livré a au moins un geste, ou
  figure dans une liste « sans geste » motivée, qui ne peut que rétrécir (patron `core/platform_coverage.py`).
- Garde 2 (test) : toute ancre déclarée existe dans le code de l'écran (patron `check_ecrans_atteignables.py`).
- Garde 3 (test) : toute preuve déclarée correspond à un événement émis ou à un champ réel.
- Une fonction nouvelle = un fichier de 10 lignes à côté de son code ; sans lui la CI refuse.

## Les gestes de départ (tirés du code, `inventaire-gestes.md`)
Commercial — Aujourd'hui : ouvrir ma file du jour · appeler et noter le résultat · envoyer le message WhatsApp de
l'étape · fixer un rappel. Cette semaine : planifier une visite · faire un premier devis · voir son PDF · envoyer
le devis · enregistrer une visite sur place. Ensuite : noter la décision du client · encaisser un paiement.
Technicien — Aujourd'hui : ouvrir Ma journée · cocher le matériel · pointer l'arrivée · check-list sécurité et
signature · prendre les photos. Cette semaine : remplir la fiche · scanner les numéros de série · noter la
consommation · signaler une réserve · signature du client et fin de journée · clôturer. Ensuite : traiter un ticket
SAV · faire un mouvement de stock.

## Les écrans (maquettes v1)
Directeur : nouvel employé · suivi « qui en est où » · fiche d'une prise en main · réglages (gestes par module).
Commercial (bureau) : bienvenue · accueil avec la carte « Ma prise en main » · un geste en contexte · parcours
terminé · une nouveauté. Commercial (téléphone) : ma prise en main.
Technicien (téléphone) : bienvenue · Ma journée avec la carte · un geste sur le toit · aide.

## Décidé par Reda le 26/12/2026 (réponses aux quatre questions ci-dessous)
1 : remplacer les cinq mécanismes. 2 : une fiche « Exemple » d'abord. 3 : le référent valide « Prêt ». 4 : texte et
image d'abord, pas de vidéo. Détail : `docs/claude-memory/prise-en-main-decisions-l5.md`.

## Les questions telles que posées (un seul lot, après la maquette)
1. Remplacer les cinq mécanismes existants par celui-ci (recommandé) ou l'ajouter à côté.
2. Fiche d'exercice : un lead « Exemple » isolé pour s'entraîner (aucun drapeau n'existe sur Lead aujourd'hui) ou
   apprendre directement sur les vrais leads avec le référent.
3. « Prêt » : validé par le Directeur (recommandé, « valider à deux » K074-K079) ou automatique.
4. Vidéos courtes pour le Technicien : à tourner par TAQINOR, ou texte + image seulement au départ.
