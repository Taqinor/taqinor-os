"""Qui a mis ce document ici : un compte, ou une personne passée par un lien de dépôt."""
from rest_framework import serializers

from core.user_display import nom_affiche


def depose_par_lien(document):
    """« Déposé par lien », avec le nom que la personne a saisi ; ``None`` sinon."""
    donnees = document.custom_data if isinstance(document.custom_data, dict) else {}
    if document.created_by_id or not donnees.get('depot_public_id'):
        return None
    nom = str(donnees.get('uploader_nom') or '').strip()
    return f'Déposé par lien ({nom})' if nom else 'Déposé par lien'


class AuteurDuDocument(serializers.CharField):
    """Le compte qui a créé le document, ou son dépôt par lien ; ``None`` sinon."""

    def __init__(self, **options):
        super().__init__(source='*', read_only=True, allow_null=True, **options)

    def to_representation(self, document):
        if document.created_by_id:
            return nom_affiche(document.created_by)
        return depose_par_lien(document)
