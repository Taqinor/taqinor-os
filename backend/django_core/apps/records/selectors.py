"""Sélecteurs de lecture de ``records`` (point d'entrée cross-app) — TCH16.

L'app Tâches (``apps.taches``) lit ici les activités ERP d'un utilisateur sans
importer ``records.models`` ni ``records.views`` : Ma journée, la conversion des
à-faire personnels, l'indicateur « peut clore » d'une ligne d'activité.

Aucune règle n'est recopiée : le report (snooze) est celui de
``ActivityViewSet.mine`` / ``ma_file``, l'exclusion des cibles archivées est
``views.sans_cibles_archivees``, la clôture est la permission même de
``POST records/activities/<id>/done/`` (``IsResponsableOrAdmin`` sur
``ActivityViewSet``). Tout est filtré par la société ET par l'utilisateur ; un
à-faire personnel n'est rendu qu'à son CRÉATEUR, même s'il est assigné à un
autre (XKB4). ``records`` reste une app de FONDATION : aucun import d'une app
métier ici.
"""
import re
from types import SimpleNamespace

from django.db import models
from django.utils import timezone

from core.montants_ecrits import portees, sans_montant
from core.texte_libre import MENTION, TexteLu, est_auteur, masque

from .models import Activity, Attachment


def _creneau_et_nom(piece):
    """Le nom de fichier en deux : le créneau d'une photo de terrain, et le nom
    où « _ » se lit comme une espace."""
    creneau = creneau_du_nom(piece)
    return creneau, (piece.filename or '')[len(creneau):].replace('_', ' ')


def creneau_du_nom(piece):
    """« slot:panneaux_en_pose| » en tête du nom d'une photo de terrain, ou ''."""
    return re.match(r'slot:[^|]*\||', piece.filename or '').group()


def nom_lu(piece, user=None):
    """Le nom de fichier de ``piece`` tel que ``user`` (défaut : le lecteur de la
    requête) le lit : entier pour qui a le droit des prix et pour qui l'a déposé,
    sinon sans le montant ÉCRIT (``montants_ecrits.portees``, la détection des
    documents) : un nombre nu dans un nom (« Document 1234.pdf », « schema
    12K.pdf ») est un numéro ou une puissance, il se lit. Dans un nom de fichier
    « _ » tient lieu d'espace (« acompte_12000.pdf »), et le créneau d'une photo
    de terrain (« slot:panneaux_en_pose|… ») n'en fait pas partie : ses mots
    changeraient le verdict. Le nom rendu est JUGÉ (``TexteLu``) : le passage de
    la vue ne le relit pas avec la détection large du texte libre."""
    complet = piece.filename or ''
    if not masque(user):
        return complet
    creneau, lisible = _creneau_et_nom(piece)
    if not portees(lisible) or est_auteur(piece, 'filename', user):
        return TexteLu(complet)
    return TexteLu(creneau + sans_montant(lisible, MENTION, expression=True))


def document_reserve_au_bureau(piece, user):
    """Le DOCUMENT dont le NOM porte un montant réservé pour ``user`` (« devis
    45 000 DH.pdf ») ne lui est pas servi : son contenu est ce montant. Une
    image reste servie, seul son nom est masqué : une photo sert au terrain. Le
    refus suit le nom affiché (``nom_lu``) : nom lu entier, document servi."""
    return not (piece.mime or '').startswith('image/') and nom_lu(piece, user) != (piece.filename or '')


def _activites_de(user):
    """Activités de la société de ``user`` (aucune sans société)."""
    company_id = getattr(user, 'company_id', None)
    if not company_id or not getattr(user, 'pk', None):
        return Activity.objects.none()
    return Activity.objects.filter(company_id=company_id)


def activites_ouvertes_pour(user, jusquau=None):
    """Activités ERP OUVERTES de ``user`` dues au plus tard ``jusquau``.

    Mêmes lignes que ``mine`` (assignées à ``user``, non faites, report échu,
    lead cible archivé ou supprimé exclu) restreintes à ``due_date <= jusquau``
    (une activité sans date n'y est jamais), MOINS les à-faire personnels créés
    par un autre (XKB4). ``jusquau`` vaut aujourd'hui par défaut. Rend un
    ``QuerySet`` dans l'ordre du modèle (faites, échéance, id)."""
    from .views import sans_cibles_archivees

    if jusquau is None:
        jusquau = timezone.localdate()
    qs = _activites_de(user).select_related(
        'activity_type', 'content_type').filter(
        assigned_to_id=user.pk, done=False, due_date__lte=jusquau)
    # Règle de report de ``mine`` (views.py, VX85(a)) : échu = réapparu.
    qs = qs.filter(
        models.Q(snoozed_until__isnull=True)
        | models.Q(snoozed_until__lte=timezone.now().date()))
    qs = qs.exclude(
        models.Q(personnelle=True) & ~models.Q(created_by_id=user.pk))
    return sans_cibles_archivees(qs)


def nb_a_faire_personnels(user):
    """Nombre d'à-faire personnels CONVERTIBLES de ``user`` : créés par lui,
    assignés à lui, non faits (un à-faire assigné à un collègue reste dans
    Activités, D-TCH-1)."""
    return _activites_de(user).filter(
        personnelle=True, created_by_id=user.pk, assigned_to_id=user.pk,
        done=False).count()


def peut_cloturer_activites(user):
    """Vrai ssi ``POST records/activities/<id>/done/`` n'est pas refusé (403)
    à ``user`` : la permission même de la vue, jamais une copie."""
    from .views import ActivityViewSet

    vue = ActivityViewSet()
    vue.action = 'marquer_fait'  # l'action DRF de ``done/``
    requete = SimpleNamespace(user=user, method='POST')
    return all(p.has_permission(requete, vue) for p in vue.get_permissions())


def activite_ouverte_de(user, activite_id):
    """Raccord F2 (Tâches) — l'activité OUVERTE ``activite_id`` de ``user``
    (assignée à lui, ou à-faire sans assigné qu'il a créé), QUELLE QUE SOIT
    son échéance (sans date comprise) ou son report : « Lier une tâche » se
    pose sur toute activité ouverte du compte. Cible archivée exclue (comme
    ``mine``), à-faire personnel d'un autre créateur exclu (XKB4). ``None``
    sinon."""
    from .views import sans_cibles_archivees

    qs = _activites_de(user).select_related('activity_type', 'content_type').filter(
        models.Q(assigned_to_id=user.pk)
        | models.Q(assigned_to__isnull=True, created_by_id=user.pk),
        pk=activite_id, done=False).exclude(
        models.Q(personnelle=True) & ~models.Q(created_by_id=user.pk))
    return sans_cibles_archivees(qs).first()


def activites_closes_par(user, debut, fin):
    """Raccord F2 (Tâches) — activités de la société de ``user`` qu'IL a
    closes (``done_by``) dans ``[debut, fin)`` (instants) : « activité ERP
    close par lui ce jour » compte comme faite dans l'app Tâches. Jamais
    l'à-faire personnel d'un autre créateur (XKB4). Rend un ``QuerySet``."""
    return _activites_de(user).filter(
        done=True, done_by_id=user.pk, done_at__gte=debut, done_at__lt=fin).exclude(
        models.Q(personnelle=True) & ~models.Q(created_by_id=user.pk))


def a_faire_personnels_de(user, ids=None):
    """TCH73 — à-faire personnels CRÉÉS par ``user`` dans sa société, dans
    TOUS leurs états (faits, assignés à un collègue compris) : la conversion
    en tâches y lit ses raisons de refus. ``ids`` restreint aux identifiants
    donnés. Jamais l'à-faire d'un autre créateur (XKB4)."""
    qs = _activites_de(user).filter(personnelle=True, created_by_id=user.pk)
    return qs if ids is None else qs.filter(pk__in=list(ids))


def champs_pointant_une_piece(app_label):
    """``(clé, modèle, champ)`` de chaque champ de l'app ``app_label`` qui
    pointe une pièce jointe sans lui appartenir (``SET_NULL``). L'app les lit
    ici : le registre des modèles s'interroge depuis la pièce, pas chez elle."""
    # ``include_hidden`` : ces champs n'ont pas de nom inverse (``'+'``).
    for rel in Attachment._meta.get_fields(include_hidden=True):
        if (getattr(rel, 'on_delete', None) is models.SET_NULL and rel.auto_created
                and rel.related_model._meta.app_label == app_label):
            yield (f'{rel.related_model._meta.label_lower}.{rel.field.name}',
                   rel.related_model, rel.field.name)
