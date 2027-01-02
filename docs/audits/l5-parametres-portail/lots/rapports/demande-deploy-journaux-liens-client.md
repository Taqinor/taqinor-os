# Demande à Déploiement : le masquage ACHT1921 pour toutes les adresses de client (02/01/2027)

Le masquage des journaux d'accès (ACHT1921) ne connaissait que les liens de chantier. `frontend/nginx.conf` couvre maintenant chaque
adresse de `features/lien/entree/adresses.js`, avec un essai qui lit cette liste.

À faire de même dans `backend/nginx/nginx.conf` et `backend/caddy/Caddyfile` : `demande-deploy-journaux-liens-client.patch` (deux lignes par
fichier). Essayé ici avec `test_nginx_cache_control` et `test_caddyfile_adep103_relais`, puis retiré : ces fichiers sont à vous. Joué sur un
vrai Caddy 2.6.2 : 16 adresses, requête et Referer, aucune en clair. À l'application, ajouter à vos essais la même lecture d'`adresses.js`.
