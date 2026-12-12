# Contrat de sortie — « visite d'abord, signature après » (go-deep L5, écrit le 12/12/2026)

En-tête
- Demande, mot pour mot (Reda, 12/12/2026) : « we should stop ask people to accept and sign in the first quote they
  should book their visites automatically or at least ask for one » puis « for the tasks i want you to first ask for
  visite the ask for signature » et « for the tasks and for the search you them in l5 fashion ».
- Régime : MIXTE, lu sur `origin/main@bf3d89dd1` ; niveau : L5 (nommé par Reda).
- Écart au déroulé L5, dit ici : la demande L5 est arrivée APRÈS le départ des lanes de construction. La liste des
  promesses ci-dessous est donc écrite pendant la construction, pas avant ; chaque promesse reste jugée sur l'écran
  réel par un relecteur neuf, jamais sur le rapport de la lane qui l'a construite.
- Écrans dans le périmètre (liste fermée) : page client de la proposition (`apps/web` `/proposition/<jeton>`),
  bloc « Visite technique » ; panneau d'appel de la file de relance ; onglet Visite du lead ; liste des visites ;
  Ma journée. Écrans CENTRAUX : page client à 390 px ; onglet Visite du lead à 390 px.
- Hors périmètre (signalé, jamais touché) : PDF du devis (règle 4), calepinage, moteur de créneaux automatique,
  cadence (rapport seulement, décision de Reda du 12/12), devis agricole (signature gardée, à confirmer par Reda).
- Références nommées : la page client actuelle (bloc de contact et section signature) pour le style ; prise de
  rendez-vous Calendly / Doctolib sur téléphone pour le geste « choisir un créneau ».
- Appareils : téléphone 390×844 tactile (clair) d'abord ; bureau 1440×900 pour les écrans de l'ERP.

## 1. Promesses (chacune avec son oracle ; état au 12/12 : aucune jouée en direct)
| id | Promesse | Oracle |
|---|---|---|
| P1 | Un devis envoyé non final ne propose plus « Accepter et signer » : il propose de demander la visite gratuite | page client à 390 px : bouton de visite visible sans défiler plus d'un écran après le prix ; aucun contrôle de signature |
| P2 | Le client choisit 1 à 3 créneaux (jour ouvré, matin ou après-midi) et envoie d'un pouce | POST `proposal/<jeton>/visite/` 200 ; la page passe à « demandée » sans rechargement |
| P3 | La demande arrive à la commerciale : note au journal, étape « Planifier la visite » avec les créneaux, notification | fiche du lead relue : les trois présents, une seule fois même après un double envoi |
| P4 | Aucune visite n'est créée seule ; rien n'est envoyé au client | table des visites inchangée ; aucun message sortant |
| P5 | Le serveur refuse la signature publique d'un devis non final | POST d'acceptation → 409 `visite_avant_signature`, phrase en français qui dit quoi faire |
| P6 | Après la visite notée faite et le devis final coché, la signature s'ouvre | même page : section signature présente et signature réussie |
| P7 | « Visite faite » en un geste sur le lead, la liste et Ma journée, puis « Devis final » proposé | 1 toucher + 1 confirmation ; visite `terminee` relue ; encadré devis final |
| P8 | Une visite de plus de 2 jours notée faite ne pose aucune relance au client | aucune étape de débrief posée |
| P9 | Le panneau d'appel dit en première ligne ce que le client a demandé, ou « Proposer la visite » | panneau relu sur un lead dans chaque état |
| P10 | Les textes J1, J2, J7, J14 proposent la visite ; un texte personnalisé par la société n'est pas écrasé | écran Messages relu ; migration rejouée sur une ligne modifiée |
| P11 | Site déployé avant l'ERP : la page se comporte comme aujourd'hui | charge utile sans `visite_client` → signature ouverte |
| P12 | Agricole, avenant sur devis accepté, devis déjà signé : inchangés | rejoués |
| P13 | L'équipe peut toujours accepter un devis depuis l'ERP | rejoué |

## 2. Critères
| id | Critère | Seuil | Mesure |
|---|---|---|---|
| K1 | constats S1-S2 ouverts | 0 | registre |
| K2 | promesses P1-P13 rejouées vertes par un relecteur neuf | 13 / 13 | captures regardées |
| K3 | corrections contre-vérifiées par un neuf | ≥ 85 % ok, 0 régression | registre |
| K5 | parcours critique (devis envoyé → demande de visite → visite faite → devis final → signature) | 3 essais sur 3 verts | spec `frontend/e2e/acceptation/visite-dabord.spec.js` |
| K6 | gestes du client pour demander la visite | ≤ 3 touchers après l'ouverture du bloc | relecteur |
| K7 | cibles tactiles du bloc visite | ≥ 44 px ; aucun défilement horizontal à 390 px | mesure DOM |
| K10 | tests existants de signature | verts, avec « Devis final » coché dans les jeux d'essai | CI |
| K11 | critique adverse du diff serveur | 0 bloquant | une critique neuve avant la fusion |

## 3. Décisions de produit prises sans question, à confirmer par Reda
| # | Choix | Coût si faux |
|---|---|---|
| 1 | Demande de créneaux, pas de réservation automatique (aucun moteur de disponibilité) | une tâche de plus pour la commerciale |
| 2 | Agricole : la signature du premier devis reste | une ligne de réglage |
| 3 | La signature s'ouvre sur la case « Devis final », pas sur la visite seule | une condition |

## 4. Journal du contrat
- 12/12/2026 — création.
