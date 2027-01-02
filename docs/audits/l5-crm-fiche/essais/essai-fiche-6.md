# Essai 6, part FICHE (relecteur A)

**RIEN DE CASSÉ.** Aucun défaut majeur, aucun bloquant.

- TENUES : 115, 212, 223, 235, 261, 262, 269, 270 (à l'écran) ; rejouées : 137, 140, 215, 216, 217/259, 218, 219, 220/221, 222, 224/238, 227, 229, 230/231, 234, 236, 240/241, 242, 243, 244, 258, 263, 280, 284, D2, D5, D9.
- NON TENUES (mineures) : 246 (vitesse par l'adresse), « Annuler » du premier de deux déplacements, mots interdits, 197, 233 (papier).
- PAS JOUÉES en entier : 210 (réglage partagé), 211 et la clause « PR » de 270 (écrits de la PR, hors écran).

Code servi : 9d4c23e675, annoncé par l'orchestrateur, non relu au serveur. Écran : http://127.0.0.1:5260. Date : 02/01/2027.
État : TERMINÉ (cinq parties jouées).

## Partie 1 : prochaine action sans étape ouverte (L5F-115)

| Sorte | Résultat | Preuve |
|---|---|---|
| Sans étape, date dépassée : 6 leads (1229, 1225, 1223, 1220, 1189, 1092) | TENUE | Liste et fiche disent la même action et la même date : « Premier appel », « Relancer le devis », « Rappeler » (deux fois), toujours « En retard · 30 nov. 2026 » (la date du lead). Étapes Signé et Froid : la fiche dit « Relance prévue », la liste ne met pas de verbe, même date. `a2.json`, `a2-fiche-retard-1223`, `a2-liste-retard-1225` |
| Rien de prévu : 6 leads (2941, 2915, 2906, 2905, 2705, 1137) | TENUE | « Rien de prévu » aux deux endroits. `a2-fiche-rien-2915`, `a2-liste-rien-2915` |
| Étape ouverte : 6 leads (2985, 2950, 2940, 2900, 2896, 2984) | TENUE, inchangé | Même date et même retard (« 7 jours ouvrés » aux deux endroits pour 2985). `a2-fiche-etape-2985` |
| Étape future (1186, 1036) et activité (971) | TENUE | Même action, même date. `a2.json` |
| Téléphone 390×844, clair (1229, 1225, 2915, 2985, 2950) | TENUE | Mêmes textes que la liste. 2941 : « Rien de prévu · Aucun numéro sur cette fiche ». `a3.json` |

Remarques (rien de faux) : aucun des leads en retard sans étape n'a de nombre de jours servi, la ligne dit donc « En retard · date » sans nombre, aux deux endroits. Pour une étape ouverte, la liste écrit « Relance commerciale » et la fiche le nom de l'étape ; la date est la même.

## Partie 2 : tâches pas jouées à l'essai 5

| Tâche | Résultat | Preuve |
|---|---|---|
| L5F-223 | TENUE | Note épinglée d'abord (et non la note plus récente), sinon dernière note ; un appel plus récent ne prend pas sa place ; un lead qui n'a qu'un appel n'affiche pas de bandeau. Visible sans défiler à 1440 et à 390. Compteur Notes juste (2 pour 2, l'épinglée n'est pas comptée deux fois). `b2-n1`, `b2-n2`, `b2-n3`, `b2-tel-n2` |
| L5F-235 | TENUE avec modèles simulés dans mon seul navigateur | L'ERP d'essai n'a aucun modèle : l'écran le dit (« Aucun modèle de message… »). Avec modèles : bouton, modèle, « Ouvrir WhatsApp » (3 clics, choix du modèle compris) ; texte rempli par le serveur avec le prénom et la ville, modifiable, et le texte modifié part vers wa.me. `b1-235`, `b2-235-texte` |
| L5F-261 | TENUE à 1440 et 390 | Rond du lead 40×40, même couleur en liste et en fiche (1225, 2915) ; responsable « moi » marine et or, un autre gris ; « Annuler » hors de la ligne du titre. `b2-n1`, `b2-n2`, `b2-tel-n2` |

Constats mineurs de cette partie :
- NF6-1 (signature) : « AFFAIRE SIGNÉE » s'affiche environ 1 s après le clic, alors que le serveur n'a répondu qu'à environ 19 s. En cas de refus ou de coupure (simulés dans mon navigateur), la fête est retirée et la fenêtre revient avec un message rouge clair ; l'étape n'a pas bougé. `f1b-fete*`, `f1c-400-9000`
- NF6-2 (point de contact) : la ligne automatique « Point de contact ajouté : WhatsApp/CTWA. » prend la place de « Dernière note » et compte dans « Notes 1 ». `b3-pc`
- NF6-3 (point de contact) : le texte tapé dans « Détail du point de contact » est enregistré mais ne s'affiche nulle part, ni dans Échanges ni dans « Tout le détail ». `b3-pc`, `b3.json`

Suite des tâches de la partie 2 :

| Tâche | Résultat | Preuve |
|---|---|---|
| L5F-197 | NON TENUE (mineur) | Les repères n'existent plus que dans « Nouveau lead », « Formulaire complet ». Trois ouvertures, sept repères chacune : chaque clic marque bien le repère cliqué et mène à sa section, mais la rangée de repères défile hors de l'écran (1736 px au-dessus après « Questionnaire d'appel »). On ne voit donc jamais le repère marqué sans remonter. `b3-197-1-0`, `b3-197-1-c3`, `b3-197-1-c6`, `b4.json` |
| L5F-212 | TENUE | Un seul appel à `check-duplicates` par ouverture (trois leads). Même numéro (fin 7603) par le WhatsApp du panneau sur ordinateur et par celui de la barre du téléphone. `b1.json`, `b4.json`, `b4-wa-bur`, `b4-wa-tel` |
| L5F-210 | PAS JOUÉE en entier | Les huit canaux servis sont tous proposés dans « Ajouter un point de contact », et l'ajout marche. Ajouter un canal dans Paramètres changerait un réglage partagé : interdit. `b1-210`, `b1-210-ap` |
| L5F-262 | TENUE | Date à gauche, rond de 28 px sur un trait fin, et un mot écrit pour chaque sorte vue : appel répondu, appel sans réponse (rond différent, en pointillé), WhatsApp, note, note épinglée, création, automatique. Note arabe de droite à gauche, chiffres dans le bon ordre. `b2-n1`, `b2-n2`, `b5-wa`, `h2-ar` |

## Partie 3 : non tenues mineures de l'essai 5

| Point | Résultat | Preuve |
|---|---|---|
| L5F-246 vitesse | NON TENUE (mineur) ; pas plus lent qu'à l'essai 5 | Demandé : 3 s par l'adresse. Ordinateur, 8 ouvertures : étape lisible de 4,3 à 5,4 s, note utilisable de 4,4 à 5,5 s. Téléphone 390, 8 ouvertures : 4,2 à 5,5 s, note 4,4 à 5,8 s. Depuis la liste, 3 ouvertures : 0,59 / 0,32 / 0,36 s, note 1,09 / 0,73 / 0,81 s (essai 5 : 0,2 à 0,35 et 0,6 à 0,8 ; seule la première est un peu au-dessus). Mesuré à travers le tunnel. `g6.json`, `g6t.json` |
| « Annuler » du premier de deux déplacements | NON TENUE | Nouveau, Contacté, Relance aussitôt, « Annuler » du premier message : refus 409 « On ne recule pas une étape. », et l'écran dit « Annulation impossible — vérifiez votre connexion. ». Joué deux fois sur deux. L'étape affichée reste juste (Relance), égale au serveur. `f8b-a-5000`, `f8b-c-5000` |
| « cadence » et « touche » | NON TENUE | Historique déplié : « Plan de relance initialisé — cadence « contact » (8 touche(s) prévue(s)…) », « Cadence toutes cadences arrêtée (1 touche(s)) : lead signé. ». Et aussi dans « Échanges », sans rien déplier, après « Ouvrir WhatsApp » : « WhatsApp ouvert — touche « Message d'identité » (cadence contact) : message préparé ; la touche reste à faire… ». `j1.json`, `b3-pc`, `b5-wa` |

## Partie 4 : tâches ouvertes

| Tâche | Résultat | Preuve |
|---|---|---|
| L5F-269 | TENUE | Depuis « 7 prochains jours » : 236, 237, 238, 239 sur 264, dans l'ordre affiché de la file (les étapes « Annulée » sont passées), et retour au premier. Une adresse en cours de saisie est enregistrée (200, relue au serveur) avant de passer au suivant. File en échec (simulé dans mon navigateur) : plus de flèches. `b5-0`, `b5.json`, `b5-echec`, `b6-file` |
| L5F-270 | TENUE à l'écran ; clause « texte collé dans la PR » PAS JOUÉE | « Suivi des relances » et « Cockpit d'équipe » au menu du directeur. Le commercial ne voit pas « Cockpit d'équipe » ni « Attribution des leads » ; par l'adresse, on lui dit « Vous ne dirigez aucune équipe commerciale. ». `/crm/relances` mène au suivi pour les deux comptes. Les entrées des leads sont là. Je n'ai pas lu la PR. `b5-menu-com`, `b5.json`, `b6.json` |
| L5F-233 | NON TENUE (papier) | La page `ANALYSE-APPEL-GUIDE.md` se termine par « Réponse de la session « suivi » : pas encore reçue. ». Aucun second panneau vu à l'écran : rien à corriger dans le produit |
| L5F-211 | PAS JOUÉE en entier | Recherche dans le code servi : `SEGMENTS_PRO` n'a qu'une définition ; les repères aussi. Un second dictionnaire de libellés `FIELD_LABELS` existe dans `relances/PlanifierVisiteModal.jsx`, et un test « commercial / industriel » en ligne dans `LeadDevisPanel.jsx`. La comparaison écrite dans la PR n'est pas lue |

À vérifier : le navigateur sans écran a planté une fois en ouvrant `/crm/relances` avec le compte commercial, pendant que deux de mes parcours tournaient ; rejoué seul, l'écran s'ouvre (216 relances).

## Partie 5 — rien de cassé (tâches tenues à l'essai 5, rejouées sur mes leads)

| Tâche | Verdict | Gestes et ce qu'on voit |
|---|---|---|
| 229, 284, carte « Conception » d'un lead signé | TENUE | Deux leads signés aujourd'hui, un par option : sans batterie 5,72 kWc / 42 500 MAD, avec batterie 7,87 kWc / 75 500 MAD ; la carte « Conception » dit les mêmes chiffres que le devis accepté ; un brouillon créé après ne les change pas. `h1-s2873-devis`, `h1-s2874-devis` |
| Signature depuis la fiche | TENUE | Bonne option, bon montant ; refus du serveur et coupure : message rouge, étape inchangée. `f1*` |
| 230/231 étape et « Annuler » | TENUE | Une avance seule s'annule ; (deux avances de suite : voir partie 3). `f8b-*` |
| 220/221, 222, 258, 263 fil et notes | TENUE | Note, note épinglée, filtres et compteurs, appels « répondu / sans réponse ». `b2-n1`, `b2-n2` |
| 234 journal d'appel | TENUE | Bureau et 390 : « Joint » puis « Enregistrer », une seule écriture, « Appel journalisé. », étape passée à « Contacté », prochaine action remplacée. `h6-journal2`, `h6-journal3`, `j2-tel2` |
| 218 flèches et saisie en attente | TENUE | Depuis la liste : 2 → 3 sur 17, l'adresse tapée avant la flèche est enregistrée. `h6-fl0`, `h6-fl1` |
| 137, 224/238 champ refusé | TENUE | E-mail faux et adresse bonne : l'adresse est gardée, l'e-mail refusé reste à l'écran avec sa raison ; le bandeau mène au champ. `h2-faux-bas`, `j2-137` |
| 236 mots du bandeau | TENUE | Modifié → Enregistrement… → ✓ Enregistré, dans cet ordre (`j2.json`, `mots`) |
| 140 panne | TENUE | Essais répétés, valeur gardée, enregistrée 1 s après le retour ; fermer demande « Abandonner les modifications ? » (`h2.json`) |
| 217/259 « Ne plus contacter » | TENUE | Panneau réduit à « Appeler », confirmation avant, « Annuler » après. `h2`, `j1` |
| D2 nom en arabe, D5 GPS vidé | TENUE | `h2-ar` |
| 240/241, 227 téléphone 390 et 360 | TENUE | Barre du bas entière à 390 et 360, aucun débordement de page, clair et sombre. `hb-moyen-360c`, `hb-sgA-390s`, `hb-moyen-d1-390s` |
| 215 bureau clair et sombre | TENUE | 1440 et 1366 : même disposition, rien ne dépasse, textes lisibles. `hb-pro-1366s`, `hb-moyen-1440c` |
| 280 deux onglets | TENUE | Conflit dit avec les deux valeurs. « Garder la mienne » écrit la mienne, « Prendre la sienne » laisse la sienne ; relu au serveur. Si l'autre change encore pendant le choix, « Garder » redemande. `j2-280-1`, `j3-garder`, `j3-prendre` |
| Sortie de « Signé » | TENUE | Trois leads : confirmation, devis repassé en « Envoyé », chantier annulé avec son motif (relu au serveur). `f4-sgS-dlg`, `f4-sgS-recharge`, `ch.json` |
| 219 menu « ⋯ » | TENUE | Questionnaire, relancer, arrêter le suivi, ne plus contacter, archiver. `j8.json` |
| Fiche ouverte du suivi à 390 | TENUE | Étape, note écrite et enregistrée, menu d'étape, retour au suivi. « Enregistré » coupé au bord droit, déjà vu à l'essai 5. `f12-2fiche`, `f12-5apres`, `f12-6etape` |
| 242 cibles, D9 textes bruts, 216 | TENUE | Aucune cible sous 44 px à 390 et 1024, fermé et ouvert ; rien ne dépasse ; aucun texte brut. `h3.json` |
| 243, 244 tailles et contraste | TENUE | 12 à 24 px, 400 / 600, 700 dans les ronds ; aucun texte actif sous 4,5, sauf le signe « + » doré (2,58), déjà connu. Clair et sombre, ordinateur et téléphone. `g7.json` |

Pas rejouées : 194, 199, 245, 285 (mouvement à l'ouverture), 260, 225/226, 228.

## Constats nouveaux, mineurs (suite de NF6-1 à NF6-3)

- NF6-4 (conflit) : si l'autre personne change encore le champ pendant que le choix est ouvert, « Prendre la sienne » remet l'ancienne valeur à l'écran (« Rue A ») et dit « ✓ Enregistré », alors que la fiche dit « Rue C ». Rien n'est écrit, rien n'est perdu au serveur. Joué une fois ; l'écran après rechargement n'a pas été relu. `j3-vieuxPrendre`, `j3.json`
- NF6-5 (hors fiche, page Chantiers) : les trois chantiers annulés par la sortie de « Signé » restent dans la colonne « Signé », « Matériel à commander », sans le mot « annulé ». Quelqu'un pourrait commander. Même famille que le mineur 2 de l'essai 5. `ch-liste`, `ch.json`
- Déjà connus, toujours là : bandeau « À compléter » de 265 px presque vide à 1440 (`f4-sgS-recharge`) ; « Rien de prévu » au-dessus de « Étapes de suivi illisibles. Réessayer » quand la lecture échoue (`b5-echec`).

## Ce que j'ai laissé

Leads « Essai6F » 2986 à 3002 et quelques autres du même préfixe, devis DEV-202701-0034 à 0043, chantiers CHT-202701-0020 à 0023 (les trois premiers annulés). Rien supprimé, aucun message envoyé.
