"""Sérialiseur du journal d'audit (``SettingsAuditLogSerializer``).

Domaine « Avancé / Journal d'audit ». Extrait de l'ancien ``serializers.py``
sans aucun changement de champ ni de comportement."""
from rest_framework import serializers

from core.jetons import SansJetonMixin

from .journal_lisible import presenter
from .models import SettingsAuditLog
from .montants_reglages import VALEUR_RESERVEE, valeur_de_journal_reservee


class SettingsAuditLogSerializer(SansJetonMixin, serializers.ModelSerializer):
    user_nom = serializers.CharField(source='user.username', read_only=True, allow_null=True)

    class Meta:
        model = SettingsAuditLog
        fields = [
            'id', 'section', 'field', 'field_label',
            'old_value', 'new_value', 'user', 'user_nom', 'timestamp',
        ]
        # ENF17 — sérialiseur de SORTIE du journal (aucune écriture API) :
        # l'auteur est posé par le serveur au moment de l'audit, jamais lu
        # d'un corps — la FK utilisateur n'est donc pas inscriptible.
        read_only_fields = ['user']

    def to_representation(self, instance):
        """Le changement d'une commission ou du prix cible se lit par tous, ses
        valeurs par le Directeur seul (aucune requête : masquées)."""
        donnees = super().to_representation(instance)
        auteur = instance.user
        donnees['qui'] = (auteur.get_full_name() or auteur.get_username()
                          if auteur else None)
        lecteur = getattr(self.context.get('request'), 'user', None)
        if valeur_de_journal_reservee(instance.field, lecteur):
            donnees['old_value'] = donnees['new_value'] = VALEUR_RESERVEE
        # TP-45 — les mêmes valeurs (déjà masquées) en mots de l'équipe.
        donnees.update(presenter(
            instance.section, instance.field, instance.field_label,
            donnees['old_value'], donnees['new_value']))
        if donnees.pop('secret'):
            donnees['old_value'] = donnees['new_value'] = ''
        return donnees
