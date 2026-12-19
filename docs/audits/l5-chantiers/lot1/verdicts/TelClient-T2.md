ecran: TelClient (tour 2, relecteur neuf, port 5274)
maquette: docs/audits/l5-chantiers/maquettes/TelClient.dc.html (+ captures/TelClient.png)
taille: 390 × 844, tactile mobile, fuseau Africa/Casablanca
profil: aucun (page PUBLIQUE à jeton, /auth/me → 401) — URL /intervention/JETON-DEMO
sha: 6161091d8d (branche integ-l5ch)
verdict: PROCHE
instrument: réponses SIMULÉES (capturer.mjs + script du relecteur, contrat chantier_suivi_client), PAS de serveur réel ; 0 erreur console à l'ouverture, 0 route vide.
preuves: scratchpad/t2-5274/ : TelClient-paire.png, TelClient-reel.png, tel-ouvert.png, tel-expire.png, tel-enroute.png, tel-docs.png, tel-erreur500.png, tel.json, tel-resume.txt

Contre-vérification des écarts FORME du tour 1 :
| T1 | écart | verdict T2 | preuve |
|---|---|---|---|
| 2 | bloc en trop « Votre intervention » (redit la carte du haut) | ok | absent en « planifiée » (tel-ouvert.png) ; en « en route » il ne porte plus que technicien + arrivée estimée (tel-enroute.png) |
| 4 | ligne fixe « Garanties et notices : remises le jour de la réception » | non-fait | « Vos documents » ne montre que « Aucun document à consulter pour le moment. » |
| 5 | phrase « Nous vous écrivons à chaque étape… » | non-fait | absente du texte visible (tel.json) |
| hors | lien expiré : sans marque, client bloqué | partiel | carte propre + issue « répondez au message qui vous a transmis ce lien » ; mais toujours sans TAQINOR (marque vide, h 0), ni numéro ni bouton (tel-expire.png) |
| hors | « 4.2 km » et « Statut : En cours » | ok | « (4,2 km) », plus de ligne Statut (tel-enroute.png) |
| hors | titre d'onglet « TAQINOR — ERP Agentique » | non-fait | document.title inchangé dans les 7 cas |

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| T2-1 | bas de page | barre « Salma · WhatsApp · Appeler » collée en bas (y 776-844), fond crème continu | RÉGRESSION : le pied (footer.ch-suivi__contact, sticky, flex-grow 1) commence à y 489 et s'étire sur 355 px BLANCS jusqu'en bas ; les boutons sont au milieu de l'écran, la moitié basse est un aplat blanc (tel-ouvert.png ; T1 mesurait 786-834) | FORME | S2 |
| T2-2 | serveur indisponible (500) | — | la page affirme « Ce lien n'est plus valide · introuvable ou a expiré » et un toast « Erreur » recouvre le titre : le client croit son lien mort alors que c'est une panne passagère (tel-erreur500.png) | FORME | S2 |
| T2-3 | carte du haut | « Confirmer cette date » + « Proposer une autre date » | carte sans action ; rien n'indique que la confirmation viendra | DÉCISION | S3 |
| T2-4 | « Dernières nouvelles » | 2 nouvelles + 2 photos | bloc omis sans trou | DÉCISION (rendu propre) | S4 |
| T2-5 | équipe en route | — | la carte dit toujours « Votre pose est prévue mercredi 23 décembre » et l'étape « Pose planifiée · Vous êtes ici » alors que « Arrivée estimée dans environ 12 minutes » est écrit plus bas (tel-enroute.png) | FORME | S3 |
| T2-6 | salutation / conseillère | « Bonjour M. Bennani », « Salma, votre conseillère », joindre Salma | « Bonjour Bennani », « Salma, suit votre dossier », liens vers le standard 05 22 00 00 00 | DONNÉE | S3 |
| T2-7 | lien expiré | bandeau TAQINOR | en-tête sans marque ; seul « Suivi de votre intervention » à droite (tel-expire.png) | FORME | S3 |

Mesures DOM (390 × 844, ouverture) :
- cibles : WhatsApp 117×48, Appeler 101×48, (variante documents) « Ouvrir » 328×48 ; aucune < 48 ; action principale ≥ 56 : sans objet (aucune, DÉCISION).
- plus petit texte : 13 px (seuil 13 tenu). Débordement horizontal : aucun (scrollWidth 390).
- boutons dorés : 0. Clés brutes : aucune. Identifiant, jeton, CHT-, e-mail : aucun dans le texte visible.
- argent : aucun « DH », « MAD », « prix », « marge », montant, dans les 7 cas (ouvert, expiré, en route, en cours, documents, sans suivi, 500).

3 gestes :
1. Ouvrir le lien : une page lue en un appel GET public (2 fois, mode strict), aucune écriture ; étape, date et conseillère visibles sans défiler, mais la conseillère flotte au milieu de l'écran (T2-1).
2. Ouvrir un document (variante exemple_document) : « Compte rendu d'intervention · 24 déc. · Ouvrir » (48 px, nouvel onglet) : propre.
3. Ouvrir un lien expiré (404) : carte « Ce lien n'est plus valide » + issue par le message ; avec une panne (500), même texte : faux (T2-2).

Ce qui empêcherait FIDÈLE :
1. Le pied blanc de 355 px qui remonte la barre de contact au milieu de l'écran (régression de ce tour).
2. La phrase de bas de page et la ligne des garanties, toujours absentes (forme pure).
3. Une panne serveur présentée au client comme un lien expiré.
