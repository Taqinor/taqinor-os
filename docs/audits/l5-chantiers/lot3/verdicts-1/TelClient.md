# TelClient (page publique du client) — tour 1 : PROCHE

Pile 3d90cf6e44, sans connexion, 390×844, horloge figée au jeudi 24/12/2026 10:30 Africa/Casablanca.

**État jugé.** Le lien de `liens.txt` (intervention 7, Agdal, équipe en route, étape 5 sur 7) n'est pas l'état de la maquette. J'ai jugé la forme sur le lien de l'intervention 10 (Bennani, chantier 69, pose du 28/12, étape 3 sur 7), obtenu en lisant `interventions/10/lien-client/` comme `rev_responsable`. Capture : `TelClient-reel.png`. Agdal : `TelClient-lien-seme.png`.

Même structure et même ordre que la maquette. Polices, tailles, couleurs, rayons, lignes d'étapes de 20 px et pastille « Vous êtes ici » conformes. Aucun débordement horizontal.

## Écarts
| n° | type | mesure (réel / maquette) | où |
|---|---|---|---|
| 1 | a | Le pied suit le contenu : y 612 à 680, puis 164 px vides dessous (environ 257 px sur Agdal, lu sur l'image). Maquette : pied collé en bas, y 776 à 844. | bas de page |
| 2 | a | La date est coupée : « Votre pose est prévue lundi / 28 décembre ». Maquette : la date entière sur la 2e ligne. | bandeau |
| 3 | a | Bouton « Confirmer cette date » : 210 px de large / environ 230 (lu sur l'image). Hauteur 52 px, conforme. | bandeau |
| 4 | c | « Trois personnes. » / « Trois personnes, pendant deux jours. » `duree_jours` vaut null alors que le début (28/12) et la fin (29/12) sont servis. | bandeau |
| 5 | c | « Devis signé » sans date / « · 1er déc. ». `etapes[signe].date` null, car `date_signature` est null sur le chantier 69. La fiche du responsable affiche pourtant « Signé 24 déc. ». | étapes |
| 6 | c | « Bonjour Youssef » / « Bonjour M. Bennani ». `civilite` null. | bandeau |
| 7 | c | Pied « TAQINOR Démo, votre installateur » / « Salma, votre conseillère ». Le serveur sert `conseiller {prenom: "Responsable", telephone: null}` ; l'écran écarte ce nom de rôle et retombe sur la société. En partie (b) : le compte semé s'appelle « Responsable ». | pied |
| 8 | c | « Aucun document à consulter pour le moment. » / « Devis signé » et « Reçu de l'acompte ». `documents` est vide ; d'après le code lu, il ne sert que des rapports d'intervention. Le montant du reçu est exclu par la règle « aucun montant ». Servir le devis signé, qui porte des prix, est un choix pour Reda. | documents |
| 9 | c | « Garanties et notices : remises le jour de la réception » absent ; `garanties` est vide. | documents |
| 10 | c | Une seule nouvelle / deux : la visite technique n'est pas servie. Sur Agdal, « Pose » est cochée mais aucune nouvelle ne le dit. | nouvelles |
| 11 | b | « Matériel commandé · 24 déc. » / « · reçu le 15 déc. » : aucune réception datée n'est semée. | étapes |
| 12 | b | « TAQINOR DÉMO » ; « Bonjour Coopérative » (prénom semé) ; dates ; fenêtre d'arrivée d'Agdal (9 h-10 h) déjà passée à 10:30. | partout |
| 13 | d | « Nous vous écrivons à chaque étape… » omis (D-CHL5-24). | au-dessus du pied |

Carte nouvelles et documents : 129 px / 264 px, conséquence des écarts 8 à 10.

## Photos (D-CHL5-4), sur Agdal
Choix et relecture faits par l'API comme `rev_responsable`, pas par les écrans du technicien ni du bureau.
- Deux photos choisies, non relues : rien sur la page du client (`TelClient-photos-non-relues.png`). Conforme.
- Une acceptée, une retirée : la page montre seulement l'acceptée, « 24 déc. Photo de votre chantier », vignette 44×44 comme la maquette (`TelClient-photo-acceptee.png`). L'image répond 200 sans session, en `no-store` et `noindex` ; avec un jeton altéré, 404.
- Non vu : trois photos, ou plusieurs vignettes sur une ligne (l'intervention n'en a que deux).

## Confidentialité
- **Montants et données d'autrui : aucun**, ni à l'écran ni dans les réponses réseau d'Agdal et de Bennani (contenus lus en entier).
- **C1. Nom de famille du technicien dans la réponse réseau.** L'écran dit seulement « L'équipe de Hamza », mais la réponse publique porte `technicien_nom` : « Hamza Chef » (Bennani), « Hamza Ouazzani » (Agdal). Toute personne qui a le lien peut le lire.
- **C2. La page neutre révèle la marque par son titre d'onglet.** Jeton altéré d'un caractère et lien vraiment expiré (intervention 12) : 404, même texte « Ce lien n'est plus valide », aucun nom ni numéro dans la page. Mais l'onglet s'intitule « TAQINOR — ERP Agentique », contre D-CHL5-16 (« sans marque »). Captures `TelClient-jeton-faux.png`, `-lien-expire.png` (l'onglet n'y figure pas ; titre lu dans le document).

## Gestes, sur Bennani
| geste | résultat |
|---|---|
| Envoyer sans date | « Choisissez le jour qui vous conviendrait. », aucune requête |
| Même date | « Choisissez un jour différent de la date prévue. », aucune requête |
| Date passée | 400, « Proposez une date à venir. » affiché |
| Confirmer | 200, « Vous avez confirmé cette date. Merci. », tient après rechargement |
| Proposer le 30/12, une fois | 200, « Vous avez proposé mercredi 30 décembre… la pose reste prévue lundi 28 décembre. », tient après rechargement ; « Garder la date prévue » reste offert |
| Côté responsable | la fiche 69 dit « propose le 30 déc. » ; tâche 792 créée pour Nadia Berrada, responsable du chantier, échéance aujourd'hui ; planning inchangé |
| Réponse avec un jeton altéré | 404 neutre |

Aucune erreur de console ni 4xx/5xx hors des refus provoqués. WhatsApp et Appeler portent le numéro de la société (liens lus, non ouverts).

**Défaut G1 (fiche, pas cette page).** Le « Fil du chantier » 69 ne garde aucune trace de la confirmation ni de la proposition du client : `chantiers/69/fil/` et `/historique/` commencent par des entrées antérieures.

## Sort des écarts du lot 2
| écart | sort |
|---|---|
| 1 grand vide | partiel : « Dernières nouvelles » existe, le vide est passé sous le pied, ligne des garanties absente |
| 2 bloc « Votre intervention », nom de compte | réglé à l'écran ; le nom reste dans la réponse (C1) |
| 3 « Bonjour » seul | partiel : prénom, sans civilité |
| 4 pied sans conseillère | non fait à l'écran (voir écart 7) |
| 5 dates incohérentes | réglé |
| 6 phrase « Nous vous écrivons… » | gardé (d) |

## À vérifier
- Aperçu du lien dans WhatsApp : le HTML servi pour un lien valide porte « TAQINOR — ERP Agentique » et « L'ERP solaire de Taqinor : devis, CRM, stock et facturation. » avant que la page ne corrige son titre. Aperçu non essayé.
- Pied avec un vrai prénom de conseiller : aucun chantier regardé n'en sert.

## Écritures laissées sur l'instrument
- Chantier 69 (Bennani) : confirmé, puis autre date proposée (30/12) ; tâche 792 ouverte.
- Intervention 7 (chantier 74, Agdal) : photo 152 acceptée, photo 151 retirée.
- Liens clients créés par lecture pour les interventions 10 et 12.
