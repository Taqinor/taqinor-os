# Demande au propriétaire de nginx et Caddy : les liens de Documents

Deux points, dans des fichiers hors du périmètre de Documents. Rien ici ne demande le fondateur.

## 1. Le jeton des liens ne doit plus s'écrire dans les journaux d'accès

Les liens d'un chantier sont déjà masqués ; ceux de Documents non. Côté Django, c'est fait dans ce lot (`apps/ged/apps.py`, testé).

Motif à ajouter aux côtés de celui des chantiers, pour l'adresse **et** le Referer :

```
((?:/|%2[Ff])ged(?:/|%2[Ff])(?:public|partage|depot|signature|signataire)(?:/|%2[Ff]))[A-Za-z0-9_-]{16,}
```

Dans une `map` de nginx, ce motif se met **entre guillemets** : il contient des accolades.

| Fichier | Endroit |
|---|---|
| `backend/nginx/nginx.conf` | les `map` qui donnent `$requete_sans_lien` et `$referent_sans_lien` |
| `frontend/nginx.conf` | les deux mêmes `map`, en tête de fichier |
| `backend/caddy/Caddyfile` | les deux lignes `regexp` (`request>uri` et `request>headers>Referer`) |
| `scripts/tests/test_nginx_cache_control.py` et `test_caddyfile_adep103_relais.py` | un cas par adresse |

Motif essayé sur l'adresse de l'API, celle de la page, et une adresse encodée dans un `next=` : les trois sont masquées.
Une adresse de l'équipe (`/ged/depots-publics/12/`) reste lisible.

## 2. La limite de 10 demandes par minute est trop basse : passer à 60, avec une réserve de 20

Un signataire fait 3 ou 4 demandes (ouvrir, lire le document, recevoir un code, signer). Toutes les personnes d'un bureau partagent la
même adresse internet. Au dépôt, **chaque photo est une demande**.

Mesuré sur un vrai nginx 1.24, une seule adresse (signataires arrivés en 20 secondes, 30 secondes de lecture, 4 demandes chacun ;
une photo toutes les 2 secondes) :

| Cas | Aujourd'hui 10/min, réserve 5 | 30/min, réserve 10 | **60/min, réserve 20** |
|---|---|---|---|
| 2 signataires ensemble | 2 réussissent | 2 | **2** |
| 5 signataires | **1** | 5 | **5** |
| 10 signataires | **1** | 5 | **10** |
| 20 signataires | 0 | 3 | 10 |
| 1 client qui dépose 10 photos | **8 arrivent** | 10 | **10** |
| 1 client qui dépose 20 photos | **11 arrivent** | 20 | **20** |

**Pourquoi 60 et pas plus.** Dix signataires au même instant dans un même bureau est déjà un cas rare. Au-delà, l'écran dit
« Trop d'essais » et un second essai suffit.

**Pourquoi c'est sans danger.** Le jeton compte 256 bits au hasard : à 60 essais par minute comme à 10, le deviner est hors de portée.
Le vrai frein reste dans Django, par lien : 30 demandes par minute et par adresse, 20 demandes par minute pour une signature, et le code
reçu par message a son propre verrou. La limite de nginx protège seulement de la charge.

À écrire, sans toucher `public_token_limit`, que d'autres liens partagent :

```
limit_req_zone $binary_remote_addr zone=liens_documents:10m rate=60r/m;
```

puis `limit_req zone=liens_documents burst=20 nodelay;` dans les trois `location` `/api/django/ged/depot/`, `/signature/` et
`/signataire/`.
