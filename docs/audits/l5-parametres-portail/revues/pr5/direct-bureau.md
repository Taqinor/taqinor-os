# Revue en direct PR 5, relecteur « bureau » (Rôles et connexion, Notifications, Paramètres)

## Constats
1. à corriger · Rôles · rev_directeur · 390 · /admin/roles : la carte de la liste dépasse l'écran à droite sans défilement possible ; noms des personnes, pied de carte et chevrons coupés. `roles-liste-390.png`
2. à corriger · Éditeur de rôle · rev_directeur · 1440 · « Créer le rôle » sans nom : le refus « Le nom du rôle est obligatoire. » s'écrit tout en bas du formulaire, pas sous le champ ; en haut, où va le curseur, rien n'est dit. `editeur-vide-1440.png`
3. à corriger · Éditeur de rôle · rev_directeur · 1440 · partir de « Commercial » puis « Lecture seule » : le rôle réduit reçoit « Les prix d'achat et les marges » et « Les salaires » ; la phrase à côté du bouton dit seulement « tout se voit » et ne les nomme pas. Attendu : ces deux droits sensibles restent fermés, ou sont annoncés. `editeur-lecture-resume-1440.png`
4. détail · Éditeur de rôle · même geste · le bouton dit « rien ne se modifie » mais « Fait » liste « Travailler aussi dans : Tâches ». même capture
5. détail · Comparer · rev_directeur · Commercial / Technicien · « Aucun des deux ne peut : … modifier le stock » alors que le Technicien a « Noter un mouvement de stock » (affiché plus haut comme gain). `comparer-1440.png` (texte complet relevé dans la page)
6. à corriger · Rôle réduit · rev_technicien · 390 · Stock : le bouton « Analyse d'achats (Excel) » est proposé ; le toucher est refusé par le serveur (403) et l'écran ne dit rien. Le Stock à 1440 ne le propose pas. `tech-stock-achats-390.png`
7. à corriger · Journal · rev_directeur · 1440 · /parametres/journal : valeurs techniques, « Adminops : licences voir », « Appels d'offres : rentabilite voir » (sans accent), « Rôle de l'utilisateur : demo_resp » (identifiant au lieu du nom, repris dans « Derniers changements »). Attendu : les noms des écrans, comme le promet l'en-tête. `journal-1440.png`
8. à corriger · Journal · rev_directeur · 1440 · une adresse e-mail longue dans la colonne « Réglage » passe par-dessus la colonne « Avant, puis après » ; les deux textes sont illisibles. `journal-1440.png`
9. à corriger · Annonces · rev_directeur · 1440 · « Publier » : environ 7 s (mesuré 6 869 ms) sans aucun signe ; la ligne reste « Brouillon », le bouton reste actif, alors que le destinataire voit déjà l'annonce. Attendu : bouton occupé et état à jour. `annonce-apres-publier-1440.png`
10. détail · Paramètres en lecture seule · rev_responsable · 1440 · Société : « Le bouton « Enregistrer » apparaît en bas de l'écran dès que vous modifiez un réglage » est affiché juste au-dessus de « Lecture seule » ; rien ne peut être modifié. `ro-resp-societe-1440.png`
11. détail · Recherche des réglages · rev_directeur · 390 · « notification » : sous-titres répétés en minuscules (« Notifications · notifications », « Mes notifications · mes notifications »). Relevé dans le texte de la page ; `param-rech-notification-390.png`

## À vérifier (non prouvé à l'écran)
- Une annonce publiée à « Toute la société » n'était pas dans la cloche du technicien 6 s après ; le suivi dit « jusqu'à lun. 8 h 30 » pour d'autres envois (heures calmes probables). Elle est bien dans /annonces.
- Double clic sur « Publier » pendant les 7 s (envoi en double ?) : non essayé.
- « Réglages de départ par rôle » : la liste propose « Viewer » (anglais) et des rôles de portail (texte de page seulement).
- Depuis la recherche, « Annonces internes » ouvre la page Notifications ; défilement jusqu'au bloc non vérifié.

## Ce qui marche (à ne pas casser)
- Rôles : « Voit / Fait / Ne fait jamais » en clair ; comparaison lisible à 1440 et 390 ; second rôle donné depuis la comparaison avec message clair ; résumé de l'éditeur qui suit les cases et signale un doublon ; suppression confirmée.
- Rôle réduit (commercial 1440, technicien 390) : Rôles, Utilisateurs, Paramètres, Journal, Reporting refusés par une page claire ; aucun prix d'achat, marge ou salaire relevé dans les réponses de ce parcours.
- Connexion et mot de passe oublié : clavier, 200 % (émulé 720x450 x2) et 390 sans débordement ; refus sous le champ ; lien cassé expliqué.
- Cloche : texte sous le titre ; même règle deux fois refusée (« Cette règle existe déjà. ») ; destinataires et texte de l'annonce affichés ; annonce supprimée disparue de /annonces ; suivi des envois en français.
- Paramètres : recherche avec chemin et valeur, message quand rien ne correspond ; « Enregistrer » seulement après une modification ; adresse e-mail invalide refusée avec message au champ, rien d'enregistré après rechargement ; lecture seule réelle pour le Responsable (champs grisés, raison dite) ; journal et notifications sans débordement à 390.

## Non rejoué
- Compte sans rôle : aucun compte de ce type disponible, et je ne crée pas de mot de passe.
- Envoi réel d'une demande de nouveau mot de passe ; filtres « Ratées » / « En attente » du suivi ; lecture seule à 390 ; formulaires autres que Société ; zoom navigateur natif à 200 %.
- rev_adminventes non joué.

## État laissé
- Rôle de Karim Tahiri remis à « Responsable » ; `essai-l5-role`, annonces d'essai et règle d'essai supprimés ; e-mail société inchangé (jamais enregistré).
- Restent : entrées du journal, notifications envoyées par ces essais (changement de rôle, annonces publiées à toute la société puis supprimées), connexions signalées « appareil inconnu » pour les comptes `rev_*`.
