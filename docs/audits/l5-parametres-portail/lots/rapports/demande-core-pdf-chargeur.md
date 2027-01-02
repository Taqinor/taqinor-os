# Demande au propriétaire de `core/pdf.py` : choisir ce que le moteur de PDF a le droit d'ouvrir

De : module Documents, 02/01/2027. Rien n'a été modifié dans `core`.

**Pourquoi.** Le module Documents rend en PDF des modèles écrits par des utilisateurs. Il nettoie le HTML avant le rendu, mais c'est
la seule barrière : `render_pdf` appelle le moteur avec son chargeur d'adresses par défaut. Une seconde barrière, au moment où le moteur
ouvre une ressource, ne peut pas se poser depuis `apps/ged` : `core.pdf` est la seule porte autorisée vers le moteur
(contrôle `scripts/check_platform.py`), et elle n'accepte pas de chargeur.

**Ce qu'il faut.** Un paramètre de `render_pdf`, par exemple `ressources_incluses_seulement=False`. À vrai, le rendu reçoit un chargeur
(`url_fetcher`) qui ne rend que les adresses `data:` et refuse toutes les autres. Par défaut, rien ne change pour les appelants actuels.

**Ensuite, chez Documents.** Une ligne dans `services.rendre_modele` pour l'allumer, et les tests avec.

**À savoir pour les autres appelants.** Tout PDF fait d'un HTML où entre un texte libre non échappé gagnerait à l'allumer aussi.
