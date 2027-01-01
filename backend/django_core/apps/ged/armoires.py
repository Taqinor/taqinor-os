"""Droits sur les armoires et les dossiers de la GED (DT-09).

« Documents clients » et « Importé » sont rangées par l'ERP (Reda,
23/11/2026, ``docs/claude-memory/ged-organisation-2311.md`` : « on n'y touche
pas »). Le palier « normal » (commercial, technicien…) n'y crée, n'y renomme,
n'y déplace et n'y supprime aucun dossier ; responsable et direction, oui.
"""
from rest_framework.exceptions import PermissionDenied

from .models import Cabinet, RoutageDocumentaire
from .services import CABINET_ROUTAGES_DEFAUT

#: Armoires rangées par l'ERP, par leur nom de création (une armoire renommée
#: reste reconnue par les routages semés qui la visent).
NOMS_TENUS = (CABINET_ROUTAGES_DEFAUT, 'Importé')
MESSAGE_TENUE = (
    "L'armoire « {nom} » est rangée par l'ERP : vos droits ne permettent pas "
    "d'y créer ni d'y modifier un dossier.")
_PALIERS_LIBRES = ('admin', 'responsable')
_ACTIONS_ECRITURE = ('update', 'partial_update', 'destroy', 'deplacer')


def ids_tenus(company):
    """Identifiants des armoires de la société que l'ERP range lui-même."""
    if company is None:
        return set()
    return set(Cabinet.objects.filter(
        company=company, nom__in=NOMS_TENUS).values_list('pk', flat=True)) | set(
        RoutageDocumentaire.objects.filter(
            company=company, seme_par_defaut=True,
        ).values_list('cabinet_cible_id', flat=True))


def peut_ranger(user, cabinet, tenus=None):
    """``user`` peut-il créer ou modifier un dossier de cette armoire ?"""
    if user.menu_tier in _PALIERS_LIBRES:
        return True
    return cabinet.pk not in (ids_tenus(cabinet.company) if tenus is None else tenus)


def exiger_rangement(user, cabinet):
    if not peut_ranger(user, cabinet):
        raise PermissionDenied(MESSAGE_TENUE.format(nom=cabinet.nom))


class DroitsArmoireMixin:
    """``CabinetViewSet`` : une armoire de l'ERP ne se renomme ni ne se supprime."""

    def get_object(self):
        cabinet = super().get_object()
        if self.action in _ACTIONS_ECRITURE:
            exiger_rangement(self.request.user, cabinet)
        return cabinet


class DroitsDossierMixin:
    """``FolderViewSet`` : aucun geste d'écriture dans une armoire de l'ERP."""

    def get_object(self):
        dossier = super().get_object()
        if self.action in _ACTIONS_ECRITURE:
            exiger_rangement(self.request.user, dossier.cabinet)
        return dossier

    def perform_create(self, serializer):
        exiger_rangement(self.request.user, serializer.validated_data['cabinet'])
        # company posée côté serveur (jamais du corps).
        serializer.save(company=self.request.user.company)
