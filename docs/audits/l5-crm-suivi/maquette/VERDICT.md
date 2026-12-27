# Verdict sur la maquette du suivi commercial

Jugement refait par un agent qui n'a pas dessiné la maquette. Référence : synthèse version 4, section 5, et le cahier (ses « Ajouts » priment).

**Résultat : 79 exigences. 44 tenues, 28 en partie, 0 non tenue, 7 hors maquette.**

Le dessin tient ses mesures. Ce qui cloche surtout : des nombres et des phrases écrits en dur, qui se contredisent dès qu'on fait un geste.

**Comment j'ai jugé.** Edge sans tête, piloté par node avec `playwright-core` déjà présent dans le dépôt. Rien n'a été installé. Fenêtre de 1440×900 sur ordinateur, cadre de 390×844 pour le téléphone, thèmes clair et sombre, variantes « Deux » et « Quatre ». J'ai regardé 20 captures une par une. Aucune erreur dans la console du navigateur.

**Les mots.**
- **TENUE** : la part qu'une maquette peut montrer est là, vue ou mesurée. Cela ne prouve rien sur l'ERP.
- **EN PARTIE** : une part visible manque, ou l'écran dit quelque chose de faux.
- **HORS MAQUETTE** : règle du serveur, vitesse, droits, réglage. Rien à juger ici.

Les renvois D1 à D21 mènent à la liste des défauts, section 3.

## 1. Exigence par exigence

### Le fond

| N° | Verdict | Ce que j'ai vu ou mesuré ; ce qui manque |
|---|---|---|
| EX-01 | TENUE | File : « Le client nous attend » est le premier groupe, avec « D'après ce que vous notez ». |
| EX-02 | TENUE | « Il a répondu » : 2 gestes, 4 réponses, chacune dit sa suite. |
| EX-03 | EN PARTIE | Toutes les lignes ont leur phrase, 83 signes au plus (limite 90). Manque : une étape reportée à mardi avec une note ne revient pas dans l'état « Mardi » (D18). |
| EX-04 | TENUE | Phrase « Ordre : … » présente. Cinq gestes puis cinq annulations rendent le même ordre. |
| EX-05 | EN PARTIE | Trois gestes par fiche. Manque : « Classer » écrit la raison « suivi arrêté » sans la demander, « Attribuer » ne demande pas à qui (D14). |
| EX-06 | EN PARTIE | « Arrêter le suivi » exige une suite. Manque : aucun chemin vers Perdu avec motif, même après « Client refuse » (D20). Les trois essais du serveur ne sont pas jugés. |
| EX-07 | HORS MAQUETTE | Règle du serveur. Aucune heure calculée vue hors des heures décidées. |
| EX-08 | TENUE | Le groupe « Arrivées depuis vendredi soir » paraît le lundi, disparaît avec « Mardi ». Nadia Chraibi : « rappel annoncé, 11 h 30 ». |
| EX-09 | TENUE | Dès 5 jours ouvrés : Appeler ou WhatsApp, Confier, Classer, Reporter, comme le veulent les « Ajouts » du cahier. |
| EX-10 | EN PARTIE | Le formulaire et le remplaçant existent. Manque : « 12 étapes, 3 rappels promis » ne change pas selon la personne (D6) ; le bandeau dit toujours « personne d'absent » (D2). |
| EX-11 | EN PARTIE | La liste s'ouvre en 1 geste, on confie en 2. Manque : confier deux fois puis « Annuler » fait disparaître la première fiche confiée (D13). |
| EX-12 | TENUE | Fermer l'appel sans issue laisse l'étape à faire, et l'écran le dit. |
| EX-13 | TENUE | Chaque issue dit sa suite avant le clic. |
| EX-14 | TENUE | Une seule étape fermée, et nommée. |
| EX-15 | EN PARTIE | « Rouvert 3 fois », « jamais ouvert », « expire dans 2 jours » vus. Manque : un devis périmé rouvert, dit « périmé ». |
| EX-16 | TENUE | « Heure promise due » : bandeau, aucune ligne ne saute, « Le mettre en tête » place Omar Tazi au deuxième rang. |
| EX-17 | TENUE | « Reporté 2 fois, prévu au départ le 14 décembre » se lit sans survol, et dans le contrôle. |
| EX-18 | TENUE | Garage Atlas, reporté puis « Il a répondu » : il revient dans « Le client nous attend ». |
| EX-19 | TENUE | Le passage d'étape est dit avec sa raison ; « Annuler » remet l'étape. |
| EX-20 | EN PARTIE | La liste des passages en Froid existe, avec « Reprendre ». Manque : classer une fiche « Sans suite » laisse ce nombre à 3 (D14). |
| EX-22 | HORS MAQUETTE | Règle du serveur. La phrase « choisie à la main » est bien montrée. |
| EX-23 | EN PARTIE | 18 dans la file et le contrôle. Manque : le tableau de l'équipe fait 17 (D3). |
| EX-24 | EN PARTIE | Six nombres dont la somme fait 644 ; chacun s'ouvre. Manque : une note libre compte comme étape faite (D8) ; une ligne classée à la main compte comme « Retirée par le programme » (D15). |
| EX-25 | EN PARTIE | Une seule définition de « joint », dans le contrôle. Manque : la vue Équipe ne montre pas ce nombre. |
| EX-26 | TENUE | Une remarque laissée depuis le contrôle paraît sur la ligne d'Abdelilah Sefrioui. |
| EX-27 | EN PARTIE | Le message existe et ouvre la file. Manque : « Premier rappel : 9 h 30, Karim Lahlou » reste écrit quand Karim est fait (D7) ; le jour sans message n'est pas montré. |
| EX-28 | TENUE | Même file et même première ligne aux deux tailles. « Ma file » n'est pas jugée (autre session). |
| EX-29 | HORS MAQUETTE | Réglage dans les paramètres. Cinq questions au plus vues dans le script. |
| EX-30 | EN PARTIE | Les deux nombres sont là, sans classement. Manque : ouvrir le script et cocher une réponse les laisse à 12 et 31 (essayé). |
| EX-71 | EN PARTIE | Le glissement est dit. Manque : « entre 10 h et 18 h » n'est pas l'horaire décidé, 10 h à 14 h puis 16 h à 18 h (D11). |
| EX-72 | EN PARTIE | La liste se lit avant de prendre. Manque : 3 noms sur 10, et pas de choix de 1 à 30. |
| EX-73 | EN PARTIE | Le compte D est signalé. Manque : 10 dossiers annoncés, une liste de 4 s'ouvre (D16) ; le bandeau dit « 4 comptes actifs » (D2). |
| EX-74 | TENUE | Montant TTC et « 2 options » sous la ligne dépliée. Ni prix d'achat, ni marge. Vue d'un rôle sans prix non montrée. |
| EX-75 | EN PARTIE | « Numéro à corriger » et « Pas sur WhatsApp » existent. Manque : après ce choix, la ligne propose encore « Appeler » ou « WhatsApp » (D10). |
| EX-76 | TENUE | Quatre groupes dans l'ordre décidé, bandeau « 1 rappel promis est dû ». |
| EX-77 | TENUE | La demande de décision dit si la relance attend ou continue ; le contrôle la montre. |
| EX-78 | HORS MAQUETTE | Droits du serveur. |
| EX-79 | HORS MAQUETTE | Règle du serveur. |
| EX-80 | TENUE | « Version darija à écrire » à côté du français. |
| EX-81 | HORS MAQUETTE | Séparation des sociétés. |

### La facilité d'usage

| N° | Verdict | Ce que j'ai vu ou mesuré ; ce qui manque |
|---|---|---|
| EX-31 | TENUE | Contrôle en alerte. Première ligne : haut à 219 px, bas à 276 (limite 320). Téléphone : haut à 377, bas à 497 (limite 420 pour le haut). Entière dans les deux cas. |
| EX-32 | EN PARTIE | Salma Berrada : 1 geste. Manque : sur un vieux retard, le geste est sous « Plus », alors que l'écran annonce « est maintenant sur la ligne » (D4). |
| EX-33 | TENUE | Le numéro est sous la ligne dépliée, « Copier le numéro » en 1 clic. Au téléphone le lien est un `tel:` valide. |
| EX-34 | TENUE | 2 gestes jusqu'au WhatsApp prêt, rien ne part. Sur un vieux retard, 3 gestes : effet voulu par le cahier. |
| EX-35 | TENUE | 2 gestes. Aucun jour fermé proposé ; un jour férié tapé est refusé sous le champ. |
| EX-36 | TENUE | Ligne suivante marquée, clavier dessus. |
| EX-37 | TENUE | « Passer » n'écrit rien, la ligne reste due. |
| EX-38 | TENUE | Défilement de 300 px et filtre « Appels » : retrouvés à la fermeture. Contenu : bloc gris, comme demandé. |
| EX-39 | EN PARTIE | Cinq gestes, cinq annulations, tout revient. Manque : note, puis « Pas joint », puis « Rouvrir » la note : la ligne redevient due alors que « Pas joint » reste compté (D9). |
| EX-40 | EN PARTIE | « Non enregistré » et « Peut-être enregistré » vus, « Réessayer » marche. Manque : 2 lignes au lieu de 3 ; la ligne « on vérifie » offre encore « Réessayer » (D19). |
| EX-41 | EN PARTIE | La liste reste, « à jour à 10 h 42 » ; 2 nouvelles demandes entrent au clic. Manque : « Réessayer » sur l'équipe et les chiffres. |
| EX-42 | EN PARTIE | Trois textes, trois gestes. Manque : la suite de demain est fausse (D5). |
| EX-43 | HORS MAQUETTE | Vitesse, à mesurer sur l'ERP d'essai. |
| EX-44 | EN PARTIE | Tout le parcours marche au clavier, et s'éteint dans l'aide. Manque : les lettres ne sont pas écrites sur les boutons de la ligne. |
| EX-45 | EN PARTIE | 0 cible sous 44 px. Manque : la croix du bandeau recouvre « Annuler » (D17) ; 0 px d'écart entre les choix du menu « Plus » (limite 8). |
| EX-46 | TENUE | Lignes de 109 à 139 px (limite 140) ; 5 lignes entières (cible 4). |
| EX-47 | TENUE | 2 touchers, une seule feuille, « Pas de réponse » en premier, fermer ne note rien. Rechargement et vrai appel non jugés. |
| EX-48 | TENUE | Script entier : numéro et 6 issues visibles sans défiler, aux deux tailles. |
| EX-50 | EN PARTIE | Les deux formes existent, 1 clic, choix gardé. Manque : le script ouvert d'office pour une recrue. |
| EX-51 | TENUE | Coches sans message. Fermer puis rouvrir rend les réponses, la note et la date (6 janvier, essayé). |
| EX-52 | EN PARTIE | Un geste sur chaque ligne. Manque : « 42 minutes », « 12 appels » et « 31 réponses » ne s'ouvrent pas (D12). |
| EX-53 | EN PARTIE | En alerte, la phrase égale les sections. Manque : au calme, elle les contredit (D1) ; un bloc en panne n'est pas montré. |
| EX-54 | TENUE | Une seule vue, et « Équipe pas réglée » mène au réglage. Menu caché selon le rôle non montré. |
| EX-55 | EN PARTIE | 0 champ sans nom. Manque : des annonces fausses (D4) ; le clavier se perd après « Client refuse » (D20). Pas de lecteur d'écran essayé. |
| EX-82 | TENUE | Jour férié refusé sous le champ, qui est nommé. Absence sans personne et remarque vide : les messages nomment le champ, dans le code. Refus du serveur non jugés. |

### La beauté et la lisibilité

| N° | Verdict | Ce que j'ai vu ou mesuré ; ce qui manque |
|---|---|---|
| EX-56 | TENUE | 57 px dans tous les cas, y compris le plus chargé (limite 64), un nom long et un nom arabe. 9 lignes entières dans un cadre de 828 px, **7** seulement dans une fenêtre de 900 à cause des bandeaux de la maquette. |
| EX-57 | TENUE | Quatre gestes selon le canal, deux variantes, rien de caché au survol. |
| EX-58 | TENUE | Alerte rouge brique (#b3402a en clair, #e06a52 en sombre), bouton doré. Cadre du clavier de 2 px visible sur le doré. |
| EX-59 | TENUE | 0 texte sous 4,5. Le plus bas : 4,82 en clair, 4,72 en sombre. Calculé sur les couleurs affichées. La garde du code reste à écrire. |
| EX-60 | TENUE | Section comptée et repliable, « 7 jours ouvrés » en mots, un seul rouge par ligne. |
| EX-61 | TENUE | 3 couleurs de texte et 2 fonds au plus par ligne. |
| EX-62 | TENUE | Aucun nombre sans son nom, colonnes alignées. |
| EX-63 | TENUE | Phrase à dire en 17 px, « À savoir » en 13 px sur une ligne séparée. |
| EX-64 | TENUE | Période d'avant à côté des chiffres. Le script dit « première période, pas encore de repère ». |
| EX-65 | TENUE | Une ligne pour le contrôle, une pour l'équipe. Le détail s'ouvre par-dessus, la première ligne ne bouge pas. |
| EX-66 | TENUE | Trait entre les lignes : 20 en clair, 22 en sombre (seuil 15). |
| EX-67 | TENUE | Nom arabe : numéro, date et ponctuation à leur place. |
| EX-68 | TENUE | Repli de 0,18 s, après une attente simulée de 0,12 s. Aucun repli au clavier ni avec « moins d'animations ». |
| EX-70 | EN PARTIE | Bons titres, « En retard » partout, aucun identifiant. Manque : « fiche » et « dossier » pour la même chose, et pas de lexique (D21). |

## 2. Les gestes rejoués

| Geste | Gestes comptés | Résultat |
|---|---|---|
| Envoyé sans réponse, puis Annuler | 1, puis 1 | 4 faites et 17 restantes, puis 5 et 16, puis 4 et 17. La ligne reprend sa place. |
| Pas joint, puis « Ouvrir le WhatsApp prêt » | 2 | Marche. Rien n'est envoyé. |
| Cinq gestes, puis cinq annulations | 5, puis 5 | Ordre, comptes, marque et clavier retrouvés à chaque pas. |
| Reporter | 2 | Marche ; jours fériés et samedis refusés sous le champ. |
| Appeler et cocher une question | 2 | La réponse reste après fermeture. |
| Il a répondu | 2 | Marche. |
| Déplier le contrôle | 1 | S'ouvre par-dessus, la file ne bouge pas. |
| Laisser une remarque | | Elle paraît sur la ligne de la personne. |

**Les états.** Tous s'affichent : tout est fait, aucun résultat, chargement, chargement raté, enregistrement raté, mise à jour ratée, heure promise due, nouvelles demandes, équipe pas réglée, mardi. Trois disent quelque chose de faux ou d'incomplet : « Tout est fait » (D5), « Contrôle au calme » (D1), « Enregistrement raté » (D19).

**Le clavier.** Monter, descendre, ouvrir, passer, « ? » et Échap marchent. J'ai pressé environ 95 touches et combinaisons : lettres, chiffres, ponctuation, Suppr, Retour arrière, Espace, Ctrl+Entrée, Maj+Suppr. **Aucune ne ferme une étape, n'archive ni n'arrête un suivi.**

## 3. Ce qui cloche

**À l'œil.** Une seule faute de dessin : la croix posée sur « Annuler », au téléphone (D17). Aucun texte coupé, aucun débordement horizontal, aucun texte illisible, aucun reproche dans les textes de retard. Mots anglais : seulement « Leads » (nom actuel du menu) et « cockpit » (ancien nom, cité).

**Les défauts.** Tous vus dans le navigateur. Seul le renvoi à l'ERP actuel, en D20, est lu dans le code.

- **D1. Contrôle au calme.** Il dit « Rien à signaler aujourd'hui » et liste dessous 18 retards, 2 fiches sans suite et 1 décision.
- **D2. Bandeau de l'équipe.** « 4 comptes actifs, personne d'absent » est un texte fixe. La vue Équipe dit que le compte D ne travaille plus, et une absence déclarée ne change rien.
- **D3. Retards de l'équipe.** Le tableau fait 17 (4, 9, 0 et 4), le contrôle 18. Il manque la ligne « Sans responsable ».
- **D4. Fausse annonce.** Mounia Filali : après WhatsApp, l'écran annonce « Envoyé sans réponse est maintenant sur la ligne ». Il est sous « Plus ». Le guide de la vue 3 envoie justement sur cette ligne.
- **D5. Tout est fait.** « 9 étapes, dont 2 rappels promis » est fixe : la liste montre 1 rappel promis. Garage Atlas y est mardi à 11 h alors qu'il est reporté au 4 janvier. Zineb Amrani y est à 10 h au lieu de 16 h.
- **D6. Absence.** « 12 étapes, 3 rappels promis » et les trois noms sont fixes. Pour le compte C, qui a 3 étapes, l'écran en reporte 12.
- **D7. Message du matin.** Il annonce toujours Karim Lahlou, même quand il est fait.
- **D8. Note libre.** Écrire une note fait passer de 4 à 5 faites, avec toujours 17 restantes.
- **D9. Rouvrir dans le désordre.** Rouvrir la note rend la ligne due, mais « Pas joint » reste compté comme fait.
- **D10. Numéro à corriger.** La ligne offre toujours « Appeler ». « Lui écrire un e-mail » ne mène à aucun e-mail.
- **D11. Heures.** Reporter dit « toujours entre 10 h et 18 h » : la pause de 14 h à 16 h est oubliée.
- **D12. Trois nombres ne s'ouvrent pas**, alors que le guide dit « chaque nombre s'ouvre ».
- **D13. Confier deux fois, puis Annuler.** Une fiche disparaît de partout.
- **D14. Sans suite.** « Classer » invente sa raison et n'ajoute rien aux « Passées en Froid ». « Attribuer » donne au compte A sans demander.
- **D15. Classer à la main** ajoute 1 à « Retirées par le programme » (110, puis 111).
- **D16. Compte D.** 10 dossiers annoncés, 4 dans la liste ouverte.
- **D17. Croix sur « Annuler ».** Au téléphone, 36 % du bouton « Annuler » répond à la croix : le pouce peut cacher le bandeau au lieu d'annuler. Le geste reste annulable dans « Fait aujourd'hui ».
- **D18. Retour d'un report.** Une étape reportée à mardi n'est pas dans l'état « Mardi ».
- **D19. Enregistrement raté.** Le bouton de démonstration le montre sur 2 lignes, pas 3.
- **D20. Refus.** « Client refuse » ne propose que Froid. Le clavier se perd ensuite. Dans l'ERP actuel, « Perdu » avec motif existe à l'étape « Décider la suite » (`cadence_reponses.py::REPONSES_TOUCHE`).
- **D21. Deux mots pour une chose.** « Fiche » et « dossier ». « Pas joint » et « Pas de réponse » viennent, eux, de la synthèse.

## 4. Conformité

| Contrôle | Résultat |
|---|---|
| Noms et numéros | Noms inventés, comptes A à D, numéros en 06 00 00 00 NN. |
| Prix d'achat, marge | Aucun. Seul « marge » trouvé : un nom de style dans le code. Montants TTC seulement. |
| Ressources externes | 0 `http`, 0 `src=`. Trois `url(` : les polices, copiées dans le fichier. |
| Appels au réseau | Aucun. Une seule demande : le fichier lui-même. |
| Six étapes | Identiques à `STAGES.py` : Nouveau, Contacté, Devis envoyé, Relance, Signé, Froid. |
| Fiche du lead | Rien n'y est dessiné : bloc gris « autre session ». |

## 5. Désaccords avec l'auteur

Fichier lu après mon jugement. L'auteur compte 38 montrées, 38 en partie, 3 non montrées. Son fichier est honnête : il avoue la plupart des manques. Ses mesures recoupent les miennes.

**Six lignes où je suis plus sévère** (il dit « montrée », je dis « en partie ») :

| N° | Pourquoi |
|---|---|
| EX-03 | Il dit que le retour n'est pas joué. Je l'ai essayé : l'étape reportée n'est pas là le mardi. C'est la moitié du critère. |
| EX-11 | Une fiche confiée disparaît après « Annuler ». |
| EX-24 | Deux gestes tombent dans le mauvais nombre. |
| EX-32 | Sur un vieux retard, l'annonce est fausse et il faut 2 gestes. |
| EX-42 | La suite de demain est fausse. |
| EX-73 | 10 dossiers annoncés, 4 dans la liste ; et le bandeau dit le contraire. |

**Même verdict, mais un défaut qu'il ne signale pas** : EX-05, 06, 10, 20, 23, 27, 39, 45, 53, 55, 71, 75. Pour EX-45, il écrit « 8 pixels d'écart dans les vues » : c'est faux dans le bandeau du téléphone et dans le menu « Plus ».

**Lignes où je suis moins sévère** : il dit « en partie » pour EX-12, 14, 28, 33, 38, 47, 51, 54, 59, 64, 74 et 82. Le manque y tient au serveur, à un autre écran ou à un vrai téléphone. Je classe aussi EX-07, 22, 29 et 43 hors maquette.

**Quatre lignes que sa lecture m'a fait corriger** : EX-25, 30, 44 et 50. Je les avais mises « tenue ». J'ai revérifié les trois premières dans la page, il a raison. Pour EX-50, je n'ai vu aucune ouverture d'office. J'ai aussi durci EX-06 après cette lecture, pour ma propre raison (D20).

## 6. Les dix corrections avant de montrer la maquette

1. **Contrôle au calme (D1).** Fini quand : aucun retard, aucune fiche sans suite et aucune décision ne sont listés sous « Rien à signaler ».
2. **Équipe qui se contredit (D2, D3, D16).** Fini quand : le bandeau, le tableau et le contrôle donnent le même nombre de retards et de comptes actifs, avant et après une absence ; les 10 dossiers du compte D ouvrent une liste qui dit 10.
3. **« Annuler » au téléphone (D17).** Fini quand : la croix et « Annuler » sont à 8 px au moins l'une de l'autre, pour tous les textes du bandeau.
4. **Tout est fait (D5).** Fini quand : la phrase est calculée sur la liste, et chaque ligne y porte la date et l'heure dites par le geste.
5. **Absence (D6).** Fini quand : les nombres et les noms sont ceux de la personne choisie, essayé sur trois comptes.
6. **Fausse annonce après WhatsApp (D4).** Fini quand : l'annonce dit où est le geste, sur une ligne ordinaire comme sur un vieux retard, et le guide de la vue 3 mène à une ligne où il se voit.
7. **Comptes du jour (D8, D9, D15).** Fini quand : une note ne change aucun compte ; rouvrir un geste ancien remet le bon état ; classer à la main n'ajoute rien à « Retirées par le programme ».
8. **Confier, puis Annuler (D13).** Fini quand : deux fiches confiées l'une après l'autre, puis une annulation, donnent 1 fiche rendue et 1 fiche confiée.
9. **Numéro à corriger et refus (D10, D20).** Fini quand : la ligne ne propose plus d'appeler ce numéro, le moyen choisi devient le premier geste, et un refus peut mener à Perdu avec un motif.
10. **Phrases qui promettent trop (D11, D12, D7).** Fini quand : Reporter dit « entre 10 h et 14 h ou entre 16 h et 18 h » ; chaque nombre du contrôle s'ouvre ; le message du matin nomme un rappel encore à faire.

Ensuite : D14, D18, D19, D21, puis les cas non montrés (devis périmé, choix de 1 à 30, panne d'un bloc du contrôle, lettres sur les boutons, script ouvert pour une recrue).

## Ce que je n'ai pas vérifié

- Un vrai téléphone, un vrai appel, un lecteur d'écran.
- Les règles du serveur, les droits, l'annulation pendant 24 h, la vitesse.
- Deux messages d'erreur sont lus dans le code, non vus à l'écran : « Qui sera absent : choisissez une personne. » et « Remarque : écrivez au moins un mot. »

## Facultatif

- Script : « vous avez le prix exact » est une promesse faite au client ; à relire par la commerciale.
- « Avant / après » : le texte dit « quatre pastilles », le dessin d'aujourd'hui en montre cinq.
- L'aide « ? » n'a pas de bouton visible dans la file.
- Au téléphone, il faut défiler dans « Plus » pour voir les derniers choix.
