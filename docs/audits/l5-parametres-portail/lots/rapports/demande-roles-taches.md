# Demande à la session Rôles, de Tâches

**TT-68 : ouvrir Tâches aux autres rôles internes (D-PP-4 : pour tous, après les correctifs graves).**

- État lu dans le code : `taches_voir` (`roles/permissions_registre.py:669`) est donné au Directeur et à l'Administrateur ; les autres rôles internes l'ont seulement par l'éditeur de rôles.
- À faire : l'ajouter aux rôles internes qui se connectent à l'ERP (Commercial responsable, Commercial, Technicien responsable, Technicien et les autres rôles système internes), **jamais à un rôle du portail**. Le commentaire TCH5/TCH168 du même fichier est à mettre à jour.
- Rôles déjà en base : dire comment ils le reçoivent. Si c'est par une migration de données, accord du fondateur d'abord.
- **Ne pas livrer avant** le point 1 de `demande-crm-taches.md` (C21). Un commercial cocherait « Fait » sur une relance que le lead garderait en retard.
- Preuve attendue : un test par rôle (menu, `GET taches/aujourdhui/` en 200) ; un compte du portail reçoit 403 ; l'écran d'un technicien sans droit CRM ne montre aucun nom de lead hors de sa portée.
- Déjà joué chez moi : commercial et technicien, trois semaines simulées, avec ce droit donné à la main.
