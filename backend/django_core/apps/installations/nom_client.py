"""Nom affiché d'un client dans le module Chantiers (ACHT1445).

Un seul ordre partout : prénom puis nom (« Omar Tazi »). Un client sans prénom
s'écrit avec son seul nom, sans espace parasite. Fonction pure : aucune lecture
de base, aucun accès à un modèle d'une autre app.
"""


def nom_affiche_client(prenom, nom):
    """``« prénom nom »`` ; chaîne vide si ni l'un ni l'autre n'est saisi."""
    return ' '.join(p.strip() for p in (prenom, nom) if p and p.strip())
