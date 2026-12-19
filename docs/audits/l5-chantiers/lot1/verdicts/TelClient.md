ecran: TelClient
maquette: docs/audits/l5-chantiers/maquettes/TelClient.dc.html (+ captures/TelClient.png)
taille: 390 × 844, tactile mobile, fuseau Africa/Casablanca
profil: aucun (page PUBLIQUE à jeton, /auth/me → 401) — URL /intervention/JETON-DEMO
sha: b168d8f032 (branche integ-l5ch)
verdict: PROCHE
instrument: réponses SIMULÉES de capturer.mjs (contrat chantier_suivi_client), PAS de serveur réel ; 0 erreur console, 0 route vide.
preuves: preuve/TelClient-paire.png, TelClient-reel.png ; relecteur : scratchpad/rv/tel-1-ouvert.png, tel-1-pleine.png, tel-4-expire.png, tel-5-variante.png, tel.json

| n° | où | maquette dit | réel montre | cause | gravité |
|---|---|---|---|---|---|
| 1 | carte du haut | bouton doré « Confirmer cette date » (52 px) + lien « Proposer une autre date » | aucune action ; carte raccourcie de ~45 px | DÉCISION (confirmation_client toujours null, ACHT1902) | S2 |
| 2 | sous « Les étapes » | rien : on passe à « Dernières nouvelles » | bloc EN TROP « Votre intervention » : Statut : Planifiée / Technicien : Hamza I. / Site : Casablanca / Créneau prévu : 23/12/2026 08:00 → 23/12/2026 09:00 — redit la carte du haut avec un format de date de logiciel | FORME | S2 |
| 3 | bloc « Dernières nouvelles » | 2 nouvelles datées + 2 photos | bloc absent | DÉCISION (nouvelles toujours [], ACHT1903) | S2 |
| 4 | « Vos documents » | Devis signé, Reçu d'acompte (Télécharger), ligne « Garanties et notices : remises le jour de la réception » | « Aucun document à consulter pour le moment. » ; la ligne fixe des garanties manque aussi | DONNÉE (aucun lien public) + FORME (la ligne fixe) | S3 |
| 5 | sous les cartes | « Nous vous écrivons à chaque étape. Si une date change, vous le savez le jour même, avec la raison. » | absente ; ~150 px de fond vide avant le bas | FORME | S3 |
| 6 | salutation / étapes | « Bonjour M. Bennani » ; « Matériel commandé · reçu le 15 déc. » | « Bonjour Bennani » (sans civilité, sonne sec) ; « · 4 déc. » | DONNÉE | S3 |
| 7 | bas fixe | « Salma, votre conseillère » | « Salma, suit votre dossier » ; WhatsApp et Appeler vont au standard de la société (wa.me/212522000000 = ligne fixe 05 22) et non à Salma | DONNÉE (le contrat ne sert que le prénom) | S3 |

Hors maquette, vus à l'écran (gestes du relecteur) :
- Lien expiré (/intervention/INCONNU, 404) : page sans bandeau TAQINOR, titre collé au bord gauche, « contactez-nous pour en recevoir un nouveau » SANS numéro ni bouton : le client est bloqué (tel-4-expire.png). FORME, S2.
- Équipe en route (variante statut en_cours, eta 12 min) : « Arrivée estimée dans environ 12 minutes (4.2 km). » : point décimal anglais (attendu 4,2 km) ; « Statut : En cours » à côté de « Pose planifiée · Vous êtes ici » (tel-5-variante.png). FORME, S3.
- Titre d'onglet « TAQINOR — ERP Agentique » sur une page client (jargon visible au partage / dans l'historique). FORME, S4.

Mesures DOM (390 × 844, page d'ouverture) :
- cibles : 2 (WhatsApp 117×48, Appeler 101×48), aucune < 48 px ; action principale ≥ 56 px : sans objet (aucune action principale, cf. n°1).
- plus petit texte : 13 px (seuil 13) ; aucun débordement horizontal (scrollWidth 390) ; hauteur 844 : rien à défiler.
- boutons dorés : 0. Clés brutes : aucune. Identifiant / jeton / CHT- / e-mail : aucun dans le texte visible.
- argent : aucun « DH », « MAD », « prix », « marge », ni montant (la maquette, elle, montrait « Reçu de l'acompte, 18 600 DH » : le réel respecte mieux la règle « aucun prix »).
- sans défiler : étape (« Vous êtes ici », y 287-307), date (« mercredi 23 décembre », y ~110-135), personne à joindre (Salma + Appeler, y 786-834) : les trois visibles.

3 gestes :
1. Ouvrir le lien : la page vient en une requête (GET public/installations/intervention/JETON-DEMO), 0 erreur, aucune écriture.
2. « Filtrer » sans objet ; toucher Appeler → tel:+212522000000 ; WhatsApp → https://wa.me/212522000000 (nouvel onglet). Les deux fonctionnent comme liens, mais vers le standard, pas vers la conseillère nommée.
3. Action principale « Confirmer cette date » : introuvable (0 occurrence de « Confirmer cette date » ni « Proposer une »), le client n'a rien à faire sur la page.

Ce qui empêcherait FIDÈLE :
1. Le bloc en trop « Votre intervention » (n°2) et la phrase de bas de page absente (n°5) : pure forme, corrigeable dans l'écran.
2. Les blocs en attente de décision (confirmation de date, nouvelles) : ni montrés ni remplacés par un emplacement « à venir ».
