# Paramètres : notes des maquettes

Maquettes : `maquettes/sources/Parametres-*.html`, leurs `.dc.html`, captures dans `maquettes/captures/`.
Les captures « aujourd'hui » sont dans `etape0/parametres/captures/`.
Les noms, dates et montants sont des données d'exemple. Les coûts « visés » sont notre cible, pas une mesure.
Bases mesurées : `etape0/parametres/cout.md`.

## Choix communs (notre choix)

- Menu de gauche toujours visible (synthèse, question 1, option A).
- Barre « Enregistrer / Annuler » qui paraît au premier changement (question 2, option B). Un interrupteur suit la même
  règle.
- L'avatar en haut à droite ouvre « Mon compte », pour tous les rôles.
- Une septième famille « Applications et connexions » s'ajoute aux six noms de R02.
- Les écrans des rôles et de l'équipe ne sont pas dessinés (lot Rôles et connexion).

## 1. Accueil et recherche : `Parametres-Accueil.png` (bureau)

- Aujourd'hui : `bur-planche-recherche.png`, `bur-dir-plein-20.png`.
- Exigences : PAR-R01, R02, R05, R06, R27, R29, R30.
- Constats résolus : PP-05 (la recherche trouve les deux « relance »), PP-15 en partie, PP-20, PP-21.
- Change : un menu par familles au lieu de la longue liste d'onglets ; chaque résultat donne son chemin et la valeur
  actuelle ; le clic ouvre le champ exact ; « Il reste à régler » et « Derniers changements » à droite.
- Coût visé :

| Tâche | Base | Visé |
|---|---|---|
| T1 ligne du profil imprimée | 3 clics, 2 défilements | 4 clics (dont le résultat de recherche), 1 mot, 0 défilement |
| T2 étapes de cadence | 3 clics, recherche vide, défiler puis remonter, aucune confirmation | 4 clics (dont résultat et Enregistrer), 1 mot, 0 défilement, confirmation |
| T7 trouver par la recherche | « cadence », « mot de passe », « notification » : rien ; « relance » : mauvais écran | 1 clic sur le bon résultat pour les 8 mots en échec |

## 2. Page de section : `Parametres-Section.png` (bureau)

- Aujourd'hui : `bur-dir-niveaux-1.png` (niveaux de relance dans « Messages & relances »).
- Exigences : PAR-R06, R08, R09, R10, R19, R20 (« Voir l'historique »), R21, R22, R35.
- Constats résolus : PP-06 (dernière modification et trace), PP-14, PP-15 en partie, PP-16, PP-17.
- Change : une seule barre d'enregistrement ; le champ modifié montre l'ancienne valeur ; une phrase de portée ;
  « Dernière modification : qui, quand » ; aperçu rempli et essai envoyé à soi.
- Coût visé : savoir qui a changé la section en dernier : 0 clic. Enregistrer : 1 clic, confirmation à l'écran.
- À vérifier avant de coder : la phrase de portée, réglage par réglage.

## 3. Ce que vos clients reçoivent : `Parametres-Envois.png` (bureau)

- Aujourd'hui : aucun écran équivalent. Les textes sont dans « Messages & relances » (`bur-dir-msg-3.png`).
- Exigences : PAR-R21, R22, R23 (différenciante), R24, R35.
- Constats résolus : PP-03 (aperçu rempli, sans accolades).
- Change : 10 envois automatiques sur une page, avec déclencheur, canal, destinataire, interrupteur, aperçu et essai.
- La liste vient d'une recherche dans le code (rappel avant échéance, relance de facture, relevé mensuel, rappel de
  rendez-vous, acceptation du devis, code de signature, suivi de dépannage, livraison, étape de chantier, document à
  signer). Avant de coder, un test doit prouver qu'elle est complète.
- Ce que la maquette montre et qui n'existe pas encore : l'essai, plusieurs interrupteurs, l'aperçu des e-mails.
- L'état « Envoi des e-mails en marche » est un exemple. La page doit montrer l'état réel. Nous n'avons pas vérifié en
  production que les e-mails partent.
- Objet proposé « Rappel de rendez-vous demain » (le texte actuel contient un tiret long).

## 4. Journal des changements : `Parametres-Journal.png` (bureau)

- Aujourd'hui : `bur-dir-journal-2.png` (en bas de « Avancé », à 3683 px).
- Exigences : PAR-R20. La R36 (annuler depuis le journal) est rejetée : on ouvre le réglage.
- Constats résolus : PP-07, PP-06 (les niveaux de relance y figurent).
- Change : entrée de menu à part ; qui, quand, réglage, avant puis après, en mots de l'équipe ; filtres famille,
  personne, période ; un mot de passe réinitialisé ne montre aucune valeur.
- Coût visé (T4) : 3 clics et 0 défilement (base : 3 clics et environ 4 écrans).

## 5. Mon compte au téléphone : `Parametres-TelCompte.png`

- Aujourd'hui : `bur-tech-compte-3.png`, `tel-com-menu-2.png` (technicien et commercial sans aucun chemin).
- Exigences : PAR-R14, R32.
- Constats résolus : PP-01, PP-13 en partie, PP-22, et le navigateur illisible dans la liste des sessions (PP-15).
- Change : page à part, ouverte par l'avatar, pour un technicien ; mot de passe sur le premier écran, double
  vérification, notifications, appareils en clair.
- Coût visé :

| Tâche | Base | Visé |
|---|---|---|
| T6 mot de passe | Direction et responsable : 4 clics, formulaire à 4973 px au téléphone ; commercial et technicien : impossible | avatar puis valider : 2 clics, formulaire sur le premier écran, 4 rôles sur 4 |
| T6 bis double vérification | 3 clics, 2 rôles sur 4 | 2 clics, 4 rôles sur 4 |

## 6. Une section au téléphone : `Parametres-TelSection.png`

- Aujourd'hui : `tel-dir-tap-4.png`, `tel-planche-1.png` (le contenu est sous la liste des onglets).
- Exigences : PAR-R19, R20, R21, R22, R32, R34.
- Constats résolus : PP-02, PP-13 en partie.
- Change : menu derrière un bouton, contenu d'abord, un interrupteur, aperçu en arabe de droite à gauche avec les
  références et liens de gauche à droite.
- Le texte arabe est une proposition : aucun texte arabe par défaut n'existe aujourd'hui pour ces envois. Il faut le
  faire relire.
- Coût visé (T1 au téléphone) : premier réglage visible sans défiler (base : environ 5 écrans).

## Contrôles

`capturer.cjs` sur les 6 maquettes : rien hors cadre, rien de coupé, aucun texte trop petit, aucune cible trop petite,
1 bouton doré par écran. Contrôle aux seuils du brief (cibles 40 et 48 px, texte 12 et 13 px) : aucun écart.
Le contrôle de police de `capturer.cjs` répond « non » sur 5 maquettes : il teste une graisse d'Archivo qu'elles
n'emploient pas ; les captures ont été relues à l'œil.
Non vérifié : lecteur d'écran, vrai téléphone, largeur de 320 px.
