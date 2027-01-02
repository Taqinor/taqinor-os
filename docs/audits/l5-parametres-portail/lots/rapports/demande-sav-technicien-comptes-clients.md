# Demande à SAV : la liste « Technicien responsable » propose des comptes de clients (02/01/2027)

Vu à l'écran, en Commercial responsable : fiche d'un ticket SAV, liste « Technicien responsable ». Elle contient les comptes du portail client (le client, et
le collègue qu'il a invité). Choisir l'un d'eux confierait la panne au client.

Où : `frontend/src/pages/sav/TicketsPage.jsx:768`, `users.map(...)` garde tout ce que la liste des personnes rend. À changer : n'y garder que l'équipe
(`portee` interne, compte actif), et refuser côté serveur un `technicien_responsable` qui est un compte externe. Les autres listes de personnes qui lisent la
même route sont à vérifier en même temps (Utilisateurs et rôles).
