"""REP-5 (décidé le 02/01/2027) — les exports planifiés sont au Directeur SEUL.

Un export planifié envoie les données de la société vers un serveur extérieur,
à répétition : même réserve que l'export complet. Seul le compte que
``core.passe_outre.est_directeur`` reconnaît les liste, les crée, les change,
les lance ou les supprime. Le lancement automatique des exports déjà planifiés
n'y passe pas : ils continuent."""
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import BasePermission

from authentication.permissions import IsAuthenticatedInterne

from . import data_explorer
from .conflit_etat import ConflitEtat
from .passe_outre import est_directeur
from .scheduled_export import planification_lisible


class DirecteurSeul(BasePermission):
    message = 'Les exports planifiés sont réservés au Directeur.'

    def has_permission(self, request, view):
        return est_directeur(request.user)


class ExportsDuDirecteurMixin:
    permission_classes = [IsAuthenticatedInterne, DirecteurSeul]

    def perform_create(self, serializer):
        _exiger_jeu_connu(serializer.validated_data['dataset'])
        _exiger_planification_lisible(serializer.validated_data.get('cron'))
        super().perform_create(serializer)

    def perform_update(self, serializer):
        jeu = serializer.validated_data.get('dataset', serializer.instance.dataset)
        if jeu != serializer.instance.dataset:
            _exiger_jeu_connu(jeu)
        if serializer.validated_data.get('cron', serializer.instance.cron) != serializer.instance.cron:
            _exiger_planification_lisible(serializer.validated_data['cron'])
        reprise = serializer.validated_data.get('actif') and not serializer.instance.actif
        super().perform_update(serializer)
        if reprise:
            # Suspendu parce que son créateur est parti : qui le relance en répond.
            serializer.instance.created_by = self.request.user
            serializer.instance.save(update_fields=['created_by'])


def _exiger_planification_lisible(cron):
    """Vide : lancement à la main. Illisible, elle ne partirait jamais, sans le dire."""
    if cron and not planification_lisible(cron):
        raise ValidationError({'cron': ["Cette planification ne se lit pas : l'export ne partirait jamais."]})


def _exiger_jeu_connu(jeu):
    try:
        data_explorer.get_dataset(jeu)
    except data_explorer.DatasetInconnu:
        # ENF11 — le registre des jeux est un état du serveur, que le schéma
        # n'énumère pas : corps conforme, 409.
        raise ConflitEtat({'dataset': ["Ce jeu de données n'existe pas."]}) from None


def exiger_directeur_pour_les_exports(user, tache):
    """Lancer à la main le passage horaire des exports, c'est les lancer."""
    if tache == 'core.executer_exports_planifies' and not est_directeur(user):
        raise PermissionDenied(DirecteurSeul.message)
