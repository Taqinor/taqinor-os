# Documents : les six réponses du fondateur (02/01/2027, suite)

| Point | Ce qui est fait | Test |
|---|---|---|
| 1. Garanties (DT-60) | Proposition seulement : `documents-proposition-garanties.md` | rien de construit |
| 2. Lien dont l'auteur est parti | Le commercial du client est prévenu ; sans lui, les responsables. La phrase dit « un lien resté sans responsable » | `test_avis.py` |
| 3. Prospect « Darija » | Ses liens arrivent en français. L'arabe vient d'office seulement si quelqu'un l'a choisi sur la fiche client | `test_langue_client.py` |
| 4. Lien à mot de passe | Inchangé | |
| 5. PDF déjà là | Commande prête, compte d'abord (plus bas) | `test_pdf_existants.py` |
| 6. Arabe | Un seul fichier : `arabe-a-relire-documents.md`, 140 phrases | éteint jusqu'au retour |

**Je corrige mon rapport précédent.** J'y disais qu'un prospect « Darija » n'arrivait pas en arabe. C'était faux une fois devenu
client : le CRM pose l'arabe sur sa fiche à la création (choix fait pour les devis, que je n'ai pas touché).

« Le commercial du client » : celui du prospect quand le lien part d'un prospect, sinon celui du dernier prospect de ce client. Un
commercial parti, ou qui n'a pas accès au document, est passé.

## Lire les PDF déjà dans la bibliothèque

À lancer par le bureau après le déploiement, dans l'ordre :

```bash
python manage.py lire_les_pdf_existants
```

```bash
python manage.py lire_les_pdf_existants --appliquer
```

- La première ouvre les fichiers, compte et **n'écrit rien** : à lire, scans, protégés, abîmés, absents du stockage.
- La seconde écrit. La relancer est sans danger : un document déjà lu n'est pas repris.
- Arrêtée en route, elle reprend avec `--apres <dernier document affiché>`. `--limite 200` fait un essai court, `--lot` change la
  taille des lots (50), `--company` limite à une société.
- Si le stockage ne répond plus, elle s'arrête et donne le numéro où reprendre, au lieu de tout compter « absent ».
- Un texte déjà présent n'est jamais remplacé. Corbeille et anciennes versions sont laissées.

Mesuré sur la base d'essai : 4 761 documents comptés en 27 s, presque tous sans fichier dans ce stockage d'essai. Un PDF de 166 Mo
fait monter la mémoire de 14 Mo. La durée en production dépend du nombre et du poids des vrais fichiers ; le premier passage la donne.

## La règle d'adresse de la page de signature, sous un vrai nginx

Joué avec l'image de production de l'application et, devant elle, la vraie configuration du nginx d'entrée. Une différence : l'image
d'entrée n'a pas pu être construite ici (un dépôt de paquets est bloqué) ; l'image officielle `nginx:1.27-alpine` a tourné avec nos
fichiers de configuration tels quels.

| Adresse | Page servie |
|---|---|
| `/ged/signature/<jeton>`, `/ged/signataire/<jeton>`, avec barre finale, paramètre ou morceau en trop | légère |
| `/ged/signature` sans jeton, `/ged/signatures`, `/ged`, `/ged/approbation` | application |
| `/ged/partage/<jeton>`, `/ged/depot/<jeton>` | application (Portail doit encore les brancher) |

La page n'est pas gardée en mémoire par le navigateur (`no-cache`). Les sept cas ont été joués à 390 px avec de vrais jetons : un
signataire, lien rouvert, deux signataires dans l'ordre puis trop tôt, refus, lien échu. 20 fichiers, aucun du bureau.

**Deux défauts trouvés grâce à ce vrai nginx, corrigés.** Il limite chaque adresse internet à 10 demandes par minute sur ces liens,
après une réserve de 5. Au-delà :

- la page disait « Connexion impossible, vérifiez votre connexion internet ». Elle dit « Trop d'essais en peu de temps. Patientez une
  minute, puis réessayez. » ;
- au moment de signer, la personne voyait la page d'erreur brute du serveur, aussi pendant un redémarrage. Elle lit une phrase.

Rejoué sur le même nginx : message clair, puis la page revient une minute après. Test : `PublicSignaturePage.test.jsx`.

**À savoir, pas changé** : la limite compte par adresse internet. Plusieurs personnes qui signent au même moment derrière la même
connexion peuvent l'atteindre. Et le masquage des adresses dans le journal du nginx, déjà fait pour d'autres liens, est à compléter
pour ces pages. Les deux se règlent dans `backend/nginx/nginx.conf`, hors de mes fichiers.

## Reste

- **Fondateur** : relire l'arabe ; répondre aux deux questions de la proposition garanties.
- **Portail** : brancher partage et dépôt sur la page légère. **Notifications** : le type « fichier reçu ».
- **Bureau** : lancer la commande ; décider des deux points nginx ; au moment de réunir avec `main`, `docs/CODEMAP.md` est en conflit
  (à régénérer).
