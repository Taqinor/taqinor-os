# Visite d'abord, signature après (12/12/2026)

Reda, 12/12/2026 : « most of the visits planned were done but not mentioned » et « we should stop asking people to accept and sign on the first quote; they should book their visit automatically or at least ask for one ».

Conception retenue (conception complète : tâches CADV127 à CADV141, sauf CADV138 et CADV142 non utilisés) :
- **Demande avec créneaux, pas de réservation** : le client touche jusqu'à 3 pastilles « jour + matin/après-midi » ; le commercial confirme avec la modale existante (aucun moteur de disponibilité, D-VIS-2 : la visite reste la seule source du rendez-vous).
- **Clé servie `visite_client`** (`etat` : a_demander / demandee / planifiee / faite) et règle `signature_ouverte` calculée à la lecture ; tant qu'elle est fausse, la page client remplace le formulaire de signature par le bloc visite et le serveur refuse la signature (409 en clair). Clé absente = signature ouverte (décalage site / ERP).
- **Aucune `VisiteTerrain` créée par la demande** : une note, une touche « Planifier la visite » datée du jour et une notification, jamais de message automatique au client.
- **« Visite faite » en un geste** : `terminer {constat:true}` sur l'action existante, sans relevé ; débrief seulement si la visite date de moins de trois jours, puis proposition de cocher « Devis final ».
- **Textes J1, J2, J7, J14 réécrits sans nouveau barreau** (migration de données seulement là où le texte égale l'ancien défaut).

Point ouvert : l'agricole garde la signature au premier devis, à confirmer par Reda.
Tâches : CADV127 (contrat seul d'abord, PLAN_AUDIT_TRANSVERSE), CADV128/131/132 (devis), CADV129/130/133/134/141 (lead), CADV139/140 (paramètres), CADV135/136/137 (WEB_PLAN).
