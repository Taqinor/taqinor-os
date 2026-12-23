# Vérifications courtes — rev_technicien 390×844, sha e83a4ced0 (pile chl5, 22/12/2026)

Contexte : le serveur compte au 22/12. `/ma-journee/fin-de-journee/4` répond « Cette intervention n'est pas dans votre journée. » (l'intervention 4 est datée du 21). La journée du 22 est l'intervention 5 (Usine Atlas Plast, jour 3 sur 4), déjà terminée par les rejeux (« Retour au dépôt enregistré à 04:44. »). Les deux vérifications portent donc sur l'intervention 5.

| # | Vérification | Résultat | Preuve |
|---|---|---|---|
| 1 | La ligne de check-list de Fin de journée donne le compte du CHANTIER, les coches du jour à part | OK | Fin de journée 5 : « Check-list : **8 sur 11** · 2 cochés aujourd'hui » (coche verte). Ma journée, carte : « Check-list du chantier · 2 points cochés aujourd'hui » et **8 / 11** ; ligne « Check-list du chantier · 3 points restants ». Même 8 sur 11. Captures `preuve-2/TelPhotos-reel.png`, `preuve-2/TelJournee-reel.png`. |
| 2 | Journée déjà terminée sans mot : plus de champ « Un mot pour demain » | OK | Le bloc « Un mot pour demain » contient seulement « Aucun mot laissé pour demain. ». Relevé du DOM : 0 `textarea`, 0 `input` sur la page. Bouton doré « Journée terminée » (désactivé). Capture `preuve-2/TelPhotos-reel.png`. |

Non vérifié : la variante « journée terminée AVEC un mot » (l'intervention 4 n'est plus ouverte à la date du serveur).
Reste visible (R5-3, hors de ces deux vérifications) : Ma journée affiche « Prochaine intervention » et « Continuer le chantier » pour l'intervention 5, alors que sa Fin de journée dit « Journée terminée ». Code : `MaJourneePage.jsx:250`, `pastille = surSite || stop.statut === 'en_route' ? 'Maintenant' : 'Prochaine intervention'`.
