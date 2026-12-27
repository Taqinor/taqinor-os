# Maquette CRM, partie 1 : les choix pris

Fichier : `maquette.html` (cinq écrans : fiche, liste et kanban sur ordinateur 1440 × 900 ; fiche et liste sur
téléphone 390 × 844). Toutes les données sont inventées : noms, numéros et nombres.
La maquette montre la mise en page et les règles. Elle ne montre pas : les fenêtres (journal d'appel, création,
motif de perte), les états de panne et d'attente, le bandeau « Ne plus contacter », la sélection de plusieurs lignes.
Ces états sont décrits dans les exigences et seront jugés sur l'écran réel.

## Version 4 (27/12) : gestes de la recherche beauté, puis corrections du verdict

C'est la version à regarder. Deux passes : les gestes de `recherche/beaute-2.md`, puis les défauts et les retouches de
`VERDICT-V4.md`. Quand une ligne plus bas dit autre chose, c'est cette section qui compte.

**Où vit chaque geste déplacé**

| Geste | Où, sur ordinateur | Où, au téléphone |
|---|---|---|
| Changer l'étape | Bouton à côté du nom de l'étape, ou un clic sur la ligne des étapes. Le menu s'ouvre sous ce qui a été touché ; Échap le ferme | Toucher la ligne « Contacté · étape 2 sur 5 » : une feuille monte du bas de l'écran |
| Annuler un changement d'étape | Message flottant bleu nuit en bas de l'écran, plus dans la ligne du titre | Même message, au-dessus de la barre du pouce |
| Message préparé | Panneau « Prochaine action », à côté de WhatsApp ; ouvre la liste des textes | Même panneau, à côté de « Script d'appel » |
| Fait, Reporter, Sauter, Script d'appel | Seconde rangée du même panneau, en contour | Même panneau |
| Devis auto, Calepinage | À droite des chiffres clés (facture, puissance, devis), en haut de fiche | Dans la ligne « Devis et conception » |
| Lead précédent, lead suivant, « 12 sur 163 » | Bandeau, à droite | Première ligne de l'écran |
| Tout ouvrir | Titre « Le reste de la fiche » | Titre « La fiche » ; « Détails résidentiels » est la dernière ligne |
| Filtres : étape, responsable, canal, type, ville | Un bouton « Filtres », au bout de la rangée de vues | Bouton « Filtres », avec aussi Rien de prévu, Plus tard, Mes leads et Autres listes |
| Tri, Colonnes, « 1 041 fiches masquées », Tout montrer | Au pied de la liste (sans « Colonnes » en vue par étape) | Fiches masquées et Tout montrer : à côté du titre « En retard ». Tri et Colonnes : pas au téléphone |
| Déplacer vers… | Bouton « ⋯ » de chaque carte : menu des six étapes, celle d'aujourd'hui marquée « en cours » ; la carte bouge, « Annuler » la ramène | La vue par étape n'est pas dessinée au téléphone ; l'étape se change dans la fiche |

**Ce qui a changé dans le dessin**

- Une seule barre au-dessus de la liste : première ligne à 222 px (270 avant), 214 px en 1366. Le titre « 163 leads à traiter »
  n'est plus écrit (la première pastille le dit) ; il reste pour les lecteurs d'écran.
- Quatre groupes qui font le total : En retard 41, Aujourd'hui 12, Rien de prévu 27, Plus tard 83, soit 163. « Plus tard » a aussi sa pastille.
- Le retard se compte en jours ouvrés, comme dans le suivi. Pastille colorée dès 5 jours ouvrés ; en dessous, dans le tableau, le chiffre seul.
- Par étape : les retards d'abord, et une autre carte n'apparaît que si tous les retards de la colonne sont montrés. « Voir les N suivantes » tombe juste.
- Pictogrammes des cartes : une feuille pour « devis en brouillon », un avion en papier pour « devis envoyé » (étapes Devis envoyé et Relance).
- Une seule histoire dans la fiche. La maquette est datée du mercredi 30 décembre : appel répondu le vendredi 25, rappel fixé au lundi 28 à
  18:30, donc 2 jours ouvrés de retard. La note épinglée est l'une des deux notes du fil. Un lead jamais appelé dit « Jamais » en dernier contact.
- Le panneau bleu nuit a la largeur de la colonne « Énergie » : les deux bords s'alignent, et « Message préparé » tient sans serrer « Appeler ».
- Chiffres clés à 24 px, libellés d'énergie à 14 px, « Le reste de la fiche » à sa hauteur naturelle et sans jauges, fil plus aéré en 1440.
- Lignes de tableau de 38 px : 16 visibles en 1440, 13 en 1366. « + Ajouter » est gris avec un signe plus doré.
- Tailles permises : 12, 13, 14, 16, 18, 20, 24. Graisses : 400 et 600, plus 700 dans les seuls ronds à initiales.

**Limites de la maquette**

- Une seule fiche est dessinée : ouvrir n'importe quel lead montre celle de Yasmine.
- Les noms des messages préparés et les choix du tri sont des exemples, à remplacer par les vrais.
- « Signé… » et « Froid… » ouvrent une fenêtre qui n'est pas dessinée ; la maquette le dit.
- « Archiver », « Importer » et les autres choix de menu se referment sans rien faire.

## Version 3 (27/12) : redessinée dans la famille déjà approuvée

Reda a dit de la version 2 : « la maquette peut encore être bien plus jolie ». Cause trouvée : elle ne suivait pas le
langage visuel qu'il a déjà approuvé sur le calepinage (v2, « fait foi partout »), les chantiers (19/12) et le stock (26/12).
La version 3 le reprend tel quel, par les jetons de `docs/audits/l5-crm-commun/jetons-maquette.css` (communs avec la
session « suivi ») :

- fond papier chaud, pièces blanches qui flottent avec une ombre douce, grands arrondis, plus de cadres gris ;
- polices de la marque : Archivo pour les titres et les chiffres, Hanken Grotesk pour le reste (incluses dans le fichier) ;
- bleu nuit pour ce qui est actif (vue choisie, entrée du menu), avec pictogramme or ;
- UN seul bouton doré par écran, l'action suivante : « Appeler ». Il vit dans un panneau bleu nuit « Prochaine action »,
  comme sur la fiche d'un chantier ;
- l'étape est une ligne de cinq traits (fait en vert, en cours en bleu nuit, à venir en gris), « Froid » à part en pointillé ;
- icônes au trait, initiales colorées devant chaque nom, signes d'état (triangle rouge = en retard, point bleu = aujourd'hui,
  anneau or = rien de prévu), toujours avec leurs mots ;
- coque du module comme les chantiers : bandeau de 56 px et rail de 76 px (Ma file, Leads, Cockpit, Devis).

Ce qui remplace les choix 1 à 5 et 10 ci-dessous : l'action suivante n'est plus en bleu nuit mais en or ; le champ vide est
« + Ajouter ». `maquette-source.html` est la source (polices en attente) ; `maquette.html` est le fichier à ouvrir.
`VERDICT.md` porte sur la version 1, `VERDICT-V4.md` sur la version 4 avant ses corrections.

## Choix pris à la place de Reda (à confirmer ou à changer)

| N° | Choix | Pourquoi | Exigence |
|---|---|---|---|
| 1 | Direction « Papier clair » : fond blanc, filets fins, texte bleu nuit de TAQINOR | Recommandation de la recherche ; la note écrite est ce qui ressort le plus | EX-B-01 |
| 2 | Le bouton plein est bleu nuit (`#0c1335`) ; l'or de TAQINOR sert à une seule chose, l'étape en cours | Un seul accent ; l'or sur blanc ne se lit pas comme texte | EX-B-04, EX-B-05 |
| 3 | Un seul bouton plein par écran : « Appeler » sur la fiche, « Nouveau lead » sur la liste | La note n'a pas besoin d'un bouton plein : sa zone est déjà ouverte | EX-B-04 |
| 4 | Trois tailles (20, 14, 12 px), deux graisses | Règle choisie d'après les écrans de référence | EX-B-02 |
| 5 | Bande d'étapes : Nouveau, Contacté, Devis envoyé, Relance, Signé en gris ; l'étape en cours en or avec ses jours ; « Froid » à part, en pointillé | Froid n'est pas la suite de Signé | EX-B-05 |
| 6 | Un clic sur la bande ouvre le menu ; il ne change pas l'étape. Deux clics, puis « Annuler » comme aujourd'hui | Garde le meilleur geste actuel sans changement par accident | EX-U-08 |
| 7 | Fiche en deux colonnes : à gauche la note (ouverte, place fixe) et le suivi ; à droite l'énergie puis le reste | Noter et remplir l'énergie pendant le même appel ; deux zones de défilement, pas cinq | EX-U-01 à 03, EX-B-11 |
| 8 | Les dix champs d'énergie toujours visibles, même vides ; libellé à gauche sur ordinateur | Base du devis ; les places ne changent pas d'un lead à l'autre | EX-F-03 |
| 9 | Le reste de la fiche en groupes fermés, avec « N remplis sur M » et « Tout ouvrir » ; les champs propres au type d'installation en dernier | Près de deux champs sur trois ne servent presque pas ; rien n'est supprimé | EX-F-04 |
| 10 | Champ vide : le mot « Ajouter », souligné en pointillé, aussi lisible que les libellés | Une seule façon de dire « vide » | EX-B-06 |
| 11 | Journal : notes, appels et messages d'abord ; les événements automatiques sur une ligne « 14 événements automatiques » | On voit ce que le client a dit | EX-F-06 |
| 12 | La note épinglée, sinon la dernière note, reste en haut du suivi | Savoir en deux secondes où l'on en était | EX-F-07 |
| 13 | Liste ouverte sur la vue « À traiter » : sans Froid, sans archivés, sans Signé ; le pied de la liste dit combien de fiches sont masquées | 62 % de Froid et 38 % d'archivés cachent le travail du jour | EX-F-14, EX-F-16 |
| 14 | Une seule rangée de vues, chacune avec son nombre : À traiter, En retard, Aujourd'hui, Rien de prévu, Plus tard, Mes leads ; Sans responsable, Tous et Mes vues dans « Autres listes » | Remplace les deux systèmes de vues actuels | EX-F-15 |
| 15 | Tableau de 9 colonnes, lignes de 38 px, 16 lignes visibles en 1440 × 900 ; tri par défaut sur la prochaine action | L'action à faire n'est plus hors de l'écran | EX-U-17, EX-B-07 |
| 16 | L'étape est un mot sans couleur dans la liste ; la couleur ne sert qu'à « en retard » (rouge), « aujourd'hui » (bleu) et « gagné » (vert), toujours avec un mot et un signe | La couleur garde un sens | EX-B-10 |
| 17 | Kanban : quatre colonnes qui tiennent dans l'écran, « Signé » et « Froid » repliées en bandes avec leur nombre ; carte = nom, ville, puissance, prochaine action | Plus de carte coupée ni de survol qui pousse | EX-B-08 |
| 18 | Téléphone, fiche : nom, étape, prochaine action et dernière note à l'arrivée ; groupes fermés ; barre du pouce Note, WhatsApp, Appeler | La barre du pouce actuelle est gardée | EX-U-22, EX-U-23 |
| 19 | Téléphone, liste : carte basse (8 leads visibles) avec nom, ville, étape, prochaine action, et deux boutons de 44 px | 1,3 lead visible aujourd'hui | EX-B-12 |
| 20 | Les touches 1 à 4 ne changent plus l'étape | Proposé par la recherche, mais Reda les avait acceptées le 13/11 : question posée | EX-U-09 |

## Après le verdict d'un autre agent (`VERDICT.md`, 27/12)

Verdict sur la première version : 22 exigences tenues, 15 en partie, 3 non, 23 non montrables sur une maquette fixe
(aucune contredite). Corrigé dans cette version :

- La vraie coque de l'ERP est dessinée, et le tableau tient dans la largeur qui reste (depuis la version 3 : bandeau de 56 px, rail de 76 px).
- La liste dit la vérité : triée par urgence avec 41 fiches en retard, tout le premier écran est en retard. Seuls le point et
  les mots « en retard de N jours » sont rouges, pour que l'écran reste lisible. Le retard se compte en jours ouvrés (règle du cockpit).
- Kanban : le nom est un lien, chaque carte a un bouton « ⋯ » (Déplacer vers), « Voir les N suivantes » en bas de colonne,
  Signé et Froid en bandes « hors de cette vue ».
- Cibles : 24 px au moins à la souris, 44 px au téléphone. Deux graisses. « ✓ Enregistré » n'est plus vert ; les liens ne sont plus bleus.
- « Annuler » après un changement d'étape est montré. Le journal est du plus récent au plus ancien. Une seule écriture de l'heure (18:30).

Gestes d'aujourd'hui : où ils sont dans la maquette (rien n'est retiré ; table remise à jour avec la version 4)

| Geste actuel | Où |
|---|---|
| Parcours de relance : Fait, Reporter, Sauter, Script d'appel | Panneau « Prochaine action », sur ordinateur et au téléphone. Le dessin de ce bloc appartient à la partie 2 (suivi) |
| Appeler, WhatsApp, Message préparé | Même panneau, première rangée. Au téléphone : Appeler et WhatsApp dans la barre du pouce, Message préparé dans le panneau |
| Changer l'étape, Annuler | Bouton et ligne des étapes ; message flottant pour annuler |
| Devis auto, Calepinage | À droite des chiffres clés. Au téléphone : ligne « Devis et conception » |
| Questionnaire, arrêter la cadence, Ne plus contacter, Archiver | Bouton « ⋯ » du bandeau de la fiche |
| Dictée, pièce jointe, journal d'appel | Dans la zone de note |
| Score | Groupe « Origine et suivi » |
| Mes leads | Dans la rangée de vues. Au téléphone : « Filtres » |
| Sans responsable, Tous, Signés, Froid, Archivés, mes vues enregistrées | « Autres listes » |
| Étape, responsable, canal, type, ville | « Filtres » |
| Importer, Exporter, Doublons, saisie Express | Bouton « ⋯ » du bandeau de la liste |
| Téléphone et appel depuis la ligne | Colonne « Téléphone » du tableau (elle remplace « Type », qui reste un filtre) ; le fond du bouton n'apparaît qu'au survol |
| Changer l'étape depuis la vue par étape | Bouton « ⋯ » de la carte : « Déplacer vers… » |
| Tri, Colonnes, fiches masquées, Tout montrer | Pied de la liste |
| Graphiques, Calendrier, Carte, Prévision | « Autres vues » |
| Fiche ouverte en fenêtre sur la liste | Gardé : la maquette dessine la fiche en pleine page (ouverture par adresse) ; depuis la liste, la même mise en page s'ouvre en fenêtre, comme aujourd'hui |
| Question avant de quitter, bandeau des doublons, recherche des archivés | Gardés tels quels ; non dessinés |

Reste non montré : attente et pannes, panneau du journal d'appel, bandeau « Ne plus contacter », création courte, sélection de plusieurs
lignes, champ ouvert au téléphone. Ces points sont jugés sur l'écran réel, lot par lot.

## Points laissés ouverts sur la maquette

- La carte de kanban montre la puissance (kWc), pas un montant : un montant affiché doit être celui du dernier devis, ou rien.
- « Message préparé » : la liste s'ouvre, avec des noms d'exemple ; les vrais textes sont à reprendre du CRM.
- Contour des champs de recherche et de note : sous 3:1, comme dans la famille approuvée ; à assumer ou à renforcer.
