# Documents : les huit réponses du fondateur et les points de la relecture en direct (02/01/2027)

| Point | Ce que la personne voit maintenant | Test |
|---|---|---|
| Mots écrits dans un PDF | Un mot du contenu retrouve le document, sans accent ni mot fini. Nouveaux fichiers seulement ; ni scan, ni PDF protégé | `test_texte_pdf.py` |
| Noms plus clairs à plusieurs | Chaque fichier au nom vide de sens reçoit celui du dossier, montré avant l'envoi ; « Garder les noms d'origine » | `GedNavigator.test.jsx` |
| Signatures | Bouton « Signatures » à côté de « À classer », et « Faire signer… » sur chaque document. Le menu garde quatre entrées | `GedNavigator.test.jsx`, `ApprobationPage.test.jsx` |
| Fichier reçu par un lien | La personne qui a créé le lien est prévenue dans la cloche ; la ligne ouvre le document | `test_avis.py` |
| Client effacé (09-08) | Ses liens de partage, de dépôt et de signature ne répondent plus, à l'instant. Documents et preuves restent | `test_effacement_liens.py` |
| « Ne concerne aucune fiche » | Le document quitte « À classer », « Annuler » le remet ; le relier plus tard efface la marque | `test_aucune_fiche.py`, `advanced.test.jsx` |
| Arabe d'office | Prêt et éteint : ni bouton ni arabe tant que les phrases ne sont pas relues (`documents-arabe-a-relire.md`) | `test_langue_client.py`, `PublicDepotPage.test.jsx` |
| `regles-acl`, `planifications` | Toujours cachés, pas supprimés | rien de changé |
| C2, pages du client | 221 à 226 Ko au lieu de 448, une fois Portail branché (`demande-portail-entree-legere.md`) | `poidsPagesPubliques.test.mjs` |
| D2, D3 | « Glissez vos fichiers ici » ; « déjà là, dans le dossier « Contrats » » ; titres entiers à 390 px sur les six écrans | `AttachmentsPanel.test.jsx`, mesuré à l'écran |

Joué en direct à 390 et 1440 sur une société d'essai : les noms proposés, « Faire signer » jusqu'à la page ouverte par la personne,
« Ne concerne aucune fiche ».

## À attendre des autres

- **Portail** : la liste d'adresses et la règle nginx. D'ici là, les pages sont allégées mais s'ouvrent encore par l'application.
- **Notifications** : un type à lui pour « fichier reçu » (`demande-notifications-fichier-recu.md`). D'ici là, l'avis part sous
  « Demande ou document du client ».

## Questions pour le fondateur

1. Qui relit l'arabe ?
2. Suivi des garanties (DT-60) : le veut-il ?
3. La personne qui a créé un lien n'est plus dans la société : qui prévenir quand un fichier arrive ? Aujourd'hui, personne.
4. Un prospect marqué « darija » doit-il aussi arriver en arabe ? Aujourd'hui, seul compte « Langue des documents » de la fiche client.
5. Un lien protégé par un mot de passe reste en français jusqu'au choix de la personne : rien ne se dit d'elle avant (D-PP-34). Convient-il ?
6. Les PDF déjà dans la bibliothèque : les lire aussi, une nuit ?
