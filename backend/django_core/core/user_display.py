"""Nom d'affichage d'un utilisateur : écrit UNE fois, utilisé partout où un
écran montre « qui a fait » (historique/chatter d'un lead, jalon « Devis
signé »). Prénom + nom quand l'un des deux existe ; le login seulement si les
deux sont vides ; ``None`` sans utilisateur.
"""
from rest_framework import serializers


def nom_affiche(user):
    if user is None:
        return None
    first = (getattr(user, 'first_name', '') or '').strip()
    last = (getattr(user, 'last_name', '') or '').strip()
    complet = f'{first} {last}'.strip()
    if complet:
        return complet
    return getattr(user, 'username', None) or None


class NomDuCompte(serializers.CharField):
    """« Youssef Alaoui » plutôt que son identifiant de connexion ; ``None``
    sans compte. ``source`` : le champ qui porte le compte."""

    def __init__(self, **options):
        super().__init__(read_only=True, allow_null=True, **options)

    def to_representation(self, compte):
        return nom_affiche(compte)
