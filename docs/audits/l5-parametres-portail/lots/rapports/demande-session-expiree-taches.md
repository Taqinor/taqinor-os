# Demande à la session Connexion, de Tâches

Relecture de la vie privée, 02/01/2027. **Lu dans le code ; le côté Tâches est corrigé et testé.**

**La fenêtre « session expirée » accepte l'identifiant d'une autre personne sans vider l'écran.** `frontend/src/providers/SessionProvider.jsx::handleSubmit` pose le nouveau compte, ferme la fenêtre et garde la page telle quelle.

Comment le voir : sur un poste partagé, l'écran de Karim reste ouvert, sa session expire ; Salma tape son identifiant dans la fenêtre. Elle est connectée, l'écran et les données gardées sont ceux de Karim. La déconnexion normale, elle, vide tout.

**Fait chez moi** : un écran de Tâches ouvert vide ce qu'il garde et relit la page quand le compte a changé (`brancherChangementDeCompte`). Les autres modules (leads, devis, stock, relevés) restent concernés.

**À faire** : après `/auth/me/`, comparer le numéro du compte à celui d'avant. S'il est différent : `emitAuthLogout()` puis recharger la page. S'il est le même : ne rien changer, l'état conservé est voulu.

**Essai à écrire (rouge aujourd'hui)** : « une autre personne se reconnecte : caches vidés et page relue ; la même personne garde son formulaire ».
