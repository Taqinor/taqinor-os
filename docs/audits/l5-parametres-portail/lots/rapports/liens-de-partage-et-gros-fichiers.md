# Liens de partage, et fichiers envoyés d'un téléphone

Mesuré le 02/01/2027 sur une société d'essai.

## La vie d'un lien envoyé à un client

Tests serveur : `apps/ged/tests/test_adoc_partages_publics.py`, classe `VieDUnLienTests`. Tests d'écran :
`frontend/src/pages/ged/PublicDepotPage.test.jsx`.

| Point | Ce qui se passe | Test |
|---|---|---|
| Durée | 30 jours sans réglage ; la page et le fichier finissent à la même minute, et la page dit « expiré » | `test_dt13_partage_sans_date_dure_trente_jours_puis_le_dit`, `test_duree_la_page_et_le_fichier_finissent_a_la_meme_minute` |
| Durée, date vidée | 30 jours aussi, pour un lien de partage comme pour un lien de dépôt | `test_duree_vider_la_date_ne_rend_pas_le_lien_eternel` |
| Durée, autre réglage changé | la date ne bouge pas | `test_duree_changer_le_mot_de_passe_garde_la_date` |
| Mot de passe | exigé pour le fichier ; refusé dans l'adresse ; jamais renvoyé | `test_mot_de_passe_ni_dans_l_adresse_ni_dans_une_reponse` |
| Mot de passe, essais | dix erreurs bloquent le lien quinze minutes, même avec le bon mot de passe | `test_mot_de_passe_trop_d_essais_gele_le_lien` |
| Avant le mot de passe (D-PP-34) | la société, son téléphone, l'expéditeur, la date de fin, le nombre de fichiers. Ni nom, ni type, ni dossier, même dans un refus | `test_avant_le_mot_de_passe_ni_nom_ni_type` |
| Coupure, page ouverte | le fichier ne part plus ; même réponse qu'un lien qui n'a jamais existé | `test_coupe_page_ouverte_le_fichier_ne_part_plus` |
| Coupure, à l'écran | au clic, la page dit que le lien a été révoqué et retire le mot de passe et le bouton | « lien coupé pendant que la page est ouverte… » |
| Journal | une ligne par fichier servi, avec l'adresse IP et le lien. Lire la page ou se tromper de mot de passe n'en laisse pas | `test_journal_une_ligne_par_ouverture_servie` |
| Panne du stockage | « indisponible pour le moment », à réessayer ; ni ligne au journal, ni téléchargement décompté | `test_un_fichier_illisible_ne_mange_pas_le_telechargement_du_client` |

Une page déjà ouverte ne se ferme pas toute seule : c'est le clic suivant qui dit la coupure. Un fichier déjà
téléchargé reste chez le client.

### Ce qui était faux, et réparé

1. Vider la date d'un lien existant le rendait **éternel**.
2. Une panne du stockage comptait comme un téléchargement : un lien à usage unique était **perdu sans que le client ait
   reçu le fichier**. Et la page disait le lien mort ; elle propose maintenant de réessayer.

## Gros fichiers et fichiers inhabituels

Trois portes : la fiche, la bibliothèque, le lien de dépôt d'un client. Tests serveur :
`apps/ged/tests/test_fichiers_de_telephone.py`. Tests d'écran : `AttachmentsPanel.test.jsx`, `PublicDepotPage.test.jsx`,
`file-utils.test.mjs`. Joué aussi en direct à la largeur d'un téléphone (390 points) sur la fiche d'un lead et sur un
lien de dépôt.

| Fichier | Avant | Maintenant |
|---|---|---|
| Photo de 25 Mo | refusée | allégée dans le téléphone puis envoyée (23 Mo → 0,3 Mo en direct sur la fiche). Si elle reste trop lourde, la ligne le dit |
| Photo HEIC | « type non autorisé » | convertie en JPEG si le navigateur sait la lire ; sinon un refus qui dit quoi faire (JPEG ou capture d'écran) |
| PDF de 200 pages | envoyé entier | pareil, vérifié octet pour octet |
| Nom en arabe | envoyé, mais **le téléchargement perdait le nom et l'extension** | le nom revient intact |
| Envoi coupé au milieu | dit sur la ligne, avec « Réessayer » ; le serveur ne range rien d'incomplet | pareil ; la liste se relit après une coupure, car un fichier arrivé dont la réponse s'est perdue y est déjà |
| Réseau lent | coupé à 20 secondes sur une fiche ou la bibliothèque, et annoncé « plus de réseau » | 2 minutes, et « le réseau est trop lent » |
| Fiche quittée pendant l'envoi | l'échec **ne se disait nulle part** | un message nomme le fichier à remettre |
| Page fermée pendant l'envoi | rien | le navigateur demande de confirmer |

Pas vérifié : la conversion HEIC sur un iPhone réel. Le navigateur d'essai ne lit pas ce format ; seul son refus a été
vu en direct, la conversion est jouée avec un décodeur simulé.

## Rejeu de la demande de fusion 1836 : F6 et F7

- **F6, demande de signature simple** : elle se crée de nouveau. L'écran envoyait l'identifiant du document en texte, que
  le serveur refuse. La même faute empêchait trois autres gestes, corrigés avec elle : poser un gel légal, proposer une
  disposition, étiqueter ou déplacer une sélection. Sans document, le serveur dit « Le document à signer est requis. »
  Joué sur la base locale à 1 280 et à 390 points : demande créée (201), lien affiché.
- **F7, liste de documents vide** : « Aucun document pour le moment. Ajoutez-en un, puis revenez ici. », avec le bouton
  « Ajouter un document ». Tous les choix de document des écrans avancés en profitent. Tant que la liste n'est pas lue,
  l'écran dit qu'elle n'est pas encore chargée, jamais qu'elle est vide. Les maquettes ne dessinent pas ce cas : la
  phrase est de cette session, le bouton reprend les mots de la maquette d'accueil. Joué aux deux largeurs, la réponse
  vide étant simulée dans le navigateur.
