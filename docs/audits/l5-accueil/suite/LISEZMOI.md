# Suite après la PR 1822 : dix correctifs pour le poste (02/01/2027)

Construits et joués sur `e5f14b91ef`. À appliquer dans l'ordre, sans les modifier : `git apply --index <fichier>`.
Appliqués tous les dix, ils rendent exactement l'arbre testé (vérifié).

| Fichier | Tâche | Ce qui change | Propriétaire | Seul ? |
|---|---|---|---|---|
| 01 | (constat 02/01) | l'étape d'un objet supprimé sort de la boîte et ne s'approuve plus | securite | oui |
| 02 | ASEC98, ASEC100 | relance à mi-délai : seulement l'étape dont c'est le tour ; tests du moteur | securite, analyse | oui |
| 03 | R4-2 | refus en lot par la route du moteur | securite | oui |
| 04 | ASEC99 | celui qui a lancé un circuit est prévenu : terminé, ou refusé avec le motif | parametres, securite | après 03 |
| 05 | ASEC102 | les étapes décidées paraissent dans « Décidées » et « Mes demandes » | securite, analyse | après 04 |
| 06 | ADOC203 | l'approbateur suivant d'un document est prévenu | documents | oui |
| 07 | ADOC204, ADOC205 | le suppléant décide un document « au nom de » ; le Directeur décide le sien avec un motif | documents, analyse | après 05 et 06 |
| 08 | ACHT2036 à 2038 | la même chose pour les achats ; les achats décidés sont servis ; la phrase « n'y figurent pas encore » disparaît | chantiers, securite, analyse | après 07 |
| 09 | points N3 et montants | « Ma file » : « chargement… », « non chargée » et « Réessayer » ; « 22 000,00 MAD » | lead | oui |
| 10 | accueil du technicien | ligne « tickets SAV ouverts, dont N en retard », qui ouvre la liste déjà filtrée | sav, analyse | oui |

Aucune migration. Schéma d'API, contrat d'API et empreinte du CODEMAP : régénérés ici, aucun écart. À refaire après l'application.

## Vu au navigateur (Chromium, ordinateur 1366 px, serveur local jetable, comptes de démonstration ; pas l'ERP d'essai)

| Joué | Vu |
|---|---|
| Technicien, accueil | « 2 tickets SAV ouverts, dont 1 en retard » ; le clic ouvre `/sav?technicien=…` avec les deux mêmes tickets |
| Directeur, « Ma file » ralentie de 6 s | « File de travail : chargement… », aucun compte partiel ; puis la file, montants « 22 000,00 MAD » |
| Relances | « Ma file » dit « leads dont la date de relance est passée », l'accueil compte des étapes de relance : deux règles, deux libellés |
| Dossier supprimé pendant que la liste est ouverte | « Approuver » répond « Introuvable. » ; la ligne a disparu à la relecture |
| Étape approuvée, étape refusée avec motif | toutes deux dans « Décidées » et « Mes demandes », motif compris |
| Avis « Demande refusée » | sous « Pour information » ; le clic ouvre `/approbations?vue=mes_demandes` sur le bon onglet |
| Suppléant, document à deux niveaux puis achat | « Au nom de … » dans la file ; l'achat garde « au nom de » dans les deux onglets |
| Directeur, sa propre demande d'achat en séparation stricte | dialogue, motif obligatoire, puis approuvée |

## Limites connues

- Document à plusieurs niveaux : une seule demande porte toute la chaîne. « Décidées » ne montre que la dernière décision ; celles
  des niveaux précédents, et leur « au nom de », sont au journal du document.
- Les avis d'approbation émis hors des heures de travail attendent l'ouverture suivante (réglage existant). Pour jouer le clic,
  l'heure prévue a été effacée dans la base jetable.
- « Ma file » à 15 s vue sur l'ERP d'essai : non reproduite. La route répond en 0,2 s, 29 requêtes, pour 3 000 leads, 600 devis envoyés
  et 150 chantiers ; leur nombre ne croît pas avec le volume. Reste à chronométrer là-bas.
- Téléphone (iPhone 13 émulé) : accueil, tickets filtrés, « Mes demandes », « Décidées » et « Ma file » regardés, rien ne déborde ;
  les gestes de décision n'y ont pas été rejoués.
- Bon de commande au-dessus du seuil : aucun écran ne l'approuve. Tâche ASTK355 (plan transverse), pas un correctif.

## Tests

Sur l'arbre des dix correctifs : `core`, `reporting`, `automation`, `records`, `installations`, `sav`, `ged` : 11 762 tests. Échecs :
91 dans `ged` et 10 dans `installations` (pas de stockage de fichiers ici), noms identiques sur `main` intact ; 4 échecs
d'environnement déjà connus. Écran (approbations, accueil, menu, activités, SAV) : 607 sur 607. Contrats d'import : 23 sur 23.
Gardes `backend-lint-fast` : une seule en échec (une ligne trop longue), corrigée depuis.

Rejoué sur le `main` du 02/01 (`6534524df2`) avec les dix correctifs : 3 993 tests. Échecs : les 109 de `ged`, mêmes noms que sur ce
`main` intact (pas de stockage de fichiers ici), et 2 échecs d'environnement déjà connus.

Mutants : douze règles des correctifs 05 à 08 et 10 retirées une par une, douze fois un test échoue. Au premier passage, une
survivait : le passe-outre d'achat réservé au Directeur (ACHT2037). Le code était juste, aucun test ne le gardait ; le test est
ajouté au correctif 08 (module rejoué : 89 sur 89). **Le 08 a donc changé depuis `3fd82599a9` : prendre celui-ci.**
