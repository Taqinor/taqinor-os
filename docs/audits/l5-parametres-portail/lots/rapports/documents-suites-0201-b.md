# Documents : suites du 02/01/2027, second lot

**En bref.** Le défaut de contrôle est réparé, le compteur du dépôt baisse, le certificat du fabricant a sa place côté Documents
(le SAV doit l'allumer), et la limite de la page de signature a été mesurée : elle gêne de vrais clients.

| Demande | État |
|---|---|
| Deux contrôles CI rouges sur « Ne concerne aucune fiche » | Réparés : le document se cherche dans la société de la personne, et le geste exige le droit « Classer et modifier les documents », comme le bouton à l'écran. Testé |
| « Fichiers encore acceptés » après un dépôt | Réparé et testé : le nombre baisse à la fin de chaque envoi ; un envoi raté relit le lien ; à 0 le choix se ferme ; un fichier en trop est écarté avant l'envoi, avec la raison |
| Garanties, étapes 1 et 2 | Part de Documents construite et testée ; demande au SAV : [demande-sav-garanties.md](demande-sav-garanties.md) |
| Sous-traitants | Proposition : [documents-proposition-sous-traitants.md](documents-proposition-sous-traitants.md) |
| Devis PDF des prospects « Darija » | Restent en arabe ; rien touché |
| Liens masqués dans les journaux | Fait côté Django et testé ; nginx et Caddy : [demande-nginx-liens-documents.md](demande-nginx-liens-documents.md) |
| Limite de 10 demandes par minute | À passer à **60, avec une réserve de 20** (même demande) |

## Ce que la mesure a montré

Sur un vrai nginx : avec la limite d'aujourd'hui, **un seul client qui envoie 20 photos n'en fait arriver que 11**, et sur cinq
personnes qui signent ensemble au même bureau, une seule finit. À 60 par minute, les 20 photos arrivent et dix personnes signent
ensemble. Ce n'est pas un choix pour le fondateur : la sécurité vient du jeton et des freins de Django, qui ne changent pas.

## Une découverte sur les sous-traitants

Ma proposition précédente disait « la table existe dans Chantiers, sans écran ni alerte ». C'est vrai de cette table, mais incomplet :
un sous-traitant est un fournisseur, et **la fiche du fournisseur a déjà** ses papiers, leurs dates et l'alerte 30 jours avant.

## Ce qui attend quelqu'un d'autre

- **SAV** : les cinq lignes de sa demande ; les deux premières dans la même livraison.
- **Propriétaire de nginx et Caddy** : le masquage et la limite.
- **Fondateur** : une question, à la fin de la proposition sur les sous-traitants.
