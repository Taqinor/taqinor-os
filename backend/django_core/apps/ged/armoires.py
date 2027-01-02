"""Droits sur les armoires et les dossiers de la GED (DT-09, DT-10).

Lecture : même règle que les documents — un code du module (``LectureDuModule``,
posée par les vues) puis l'ACL GED19 (``selectors.folders_visibles``).

« Documents clients » et « Importé » sont rangées par l'ERP (Reda, 23/11/2026,
``docs/claude-memory/ged-organisation-2311.md`` : « on n'y touche pas »), comme
« Chantiers » et « Portail client » (Reda, 01/01/2027). Le palier « normal »
(commercial, technicien…) n'y crée, n'y renomme,
n'y déplace et n'y supprime aucun dossier ; responsable et direction, oui.
"""
from rest_framework.exceptions import PermissionDenied

from . import selectors
from .garde_ecriture import exiger_dossier, exiger_ecriture
from .models import Cabinet, Folder, RoutageDocumentaire
from .services import CABINET_ROUTAGES_DEFAUT

#: Armoires rangées par l'ERP, par leur nom de création (une armoire renommée
#: reste reconnue par les routages semés qui la visent).
NOMS_TENUS = (CABINET_ROUTAGES_DEFAUT, 'Importé', 'Chantiers', 'Portail client')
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


def armoires_visibles(qs, user):
    """Les armoires vides et celles dont ``user`` lit au moins un dossier : le
    nom d'une armoire dont tout est réservé ne se lit pas."""
    dossiers = Folder.objects.filter(company_id=user.company_id)
    lisibles = selectors.folders_visibles(dossiers, user)
    if lisibles is dossiers:
        return qs
    fermees = set(dossiers.values_list('cabinet_id', flat=True)) - set(
        lisibles.values_list('cabinet_id', flat=True))
    return qs.exclude(pk__in=fermees)


class DroitsArmoireMixin:
    """``CabinetViewSet`` : une armoire de l'ERP ne se renomme ni ne se supprime ;
    une armoire dont tout est réservé ne se lit pas."""

    def get_queryset(self):
        return armoires_visibles(super().get_queryset(), self.request.user)

    def get_object(self):
        cabinet = super().get_object()
        if self.action in _ACTIONS_ECRITURE:
            exiger_rangement(self.request.user, cabinet)
        return cabinet


class DroitsDossierMixin:
    """``FolderViewSet`` : aucun geste d'écriture dans une armoire de l'ERP, ni
    sur un dossier réservé (ACL GED19) que la personne ne fait que lire."""

    def get_object(self):
        dossier = super().get_object()
        if self.action in _ACTIONS_ECRITURE:
            exiger_rangement(self.request.user, dossier.cabinet)
            exiger_ecriture(dossier, self.request.user)
        return dossier

    def perform_create(self, serializer):
        if parent := serializer.validated_data.get('parent'):
            exiger_dossier(parent, self.request.user)
        exiger_rangement(self.request.user, serializer.validated_data['cabinet'])
        # company posée côté serveur (jamais du corps).
        serializer.save(company=self.request.user.company)
