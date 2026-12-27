"""APUB6 — coupure du lien public du compte-rendu d'intervention, sortie de
``intervention.py`` (fichier ≥ 2 000 lignes, C20). Porte aussi deux compléments
de la même vue posés hors du fichier-mur : la garde « le lien du rapport reste
au bureau » (ACHT1906) et le « jour N sur M » de la fiche d'une intervention
(ACHT1518)."""
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.roles.permissions import DroitDeLaGrille
from authentication.permissions import IsResponsableOrAdmin

from ..droits_intervention import (
    droits_intervention, message_du_refus, refus_de_role,
)
from ..ecritures_ouvertes import ecritures_des_interventions
from ..partage_rapport import rapport_partageable
from ..photos_pv import photos_figees, refuser_a_l_equipe
from ..permissions import la_route_accepte, peut_modifier_la_fiche
from core.texte_libre import EcritureSansMentionMixin
from . import _openapi as oa

# ACHT1906 / D-CHL5-15 — le technicien écrit ses notes (``noter``) ; envoyer ou
# couper le lien du compte-rendu au client reste un geste du bureau.
ACTIONS_DU_LIEN_RAPPORT = ('lien_rapport', 'couper_lien_rapport')
MESSAGE_LIEN_RAPPORT_AU_BUREAU = (
    "Le lien du compte-rendu est envoyé au client par le bureau. "
    "Écrivez une note sur l'intervention : le bureau la lit.")


class LienRapportAuBureauMixin:
    """ACHT1906 — refuse au rôle Technicien les deux gestes du lien du
    compte-rendu, avant toute permission d'action (``check_permissions`` et
    non ``get_permissions`` : la permission déclarée de chaque ``@action``
    reste lisible par ``check_action_permission_override``). Même règle que la
    fiche du chantier (``peut_modifier_la_fiche``) : seul ce rôle est visé."""

    def check_permissions(self, request):
        if (getattr(self, 'action', None) in ACTIONS_DU_LIEN_RAPPORT
                and not peut_modifier_la_fiche(request.user)):
            self.permission_denied(request, message=refus_de_role(MESSAGE_LIEN_RAPPORT_AU_BUREAU))
        super().check_permissions(request)


# Rejeu P4 n° 1 (D-CHL5-19 : le technicien coche et relève, il ne modifie,
# n'annule ni ne valide). Sur une intervention, le rôle Technicien ne change
# que le statut, et jamais vers « Validée ».
STATUTS_DU_TERRAIN = frozenset({'a_preparer', 'prete', 'en_route', 'sur_site', 'terminee'})


class RequeteLisibleMixin(EcritureSansMentionMixin):
    """Critique tour 5 — le motif du passe-outre reste lisible par les gardes
    appelées depuis un service (``garde_acompte.motif_passe_outre``)."""

    def initial(self, request, *args, **kwargs):
        from ..garde_acompte import memoriser_requete
        memoriser_requete(request)
        super().initial(request, *args, **kwargs)


class InterventionReserveeAuBureauMixin(RequeteLisibleMixin):
    """Refuse au rôle Technicien (``peut_modifier_la_fiche``, la règle de la
    fiche du chantier) : annuler, supprimer, et toute modification autre que
    le seul ``statut`` vers un statut du terrain. Garde posée dans
    ``check_permissions`` : les permissions déclarées restent lisibles."""

    def _geste_du_bureau(self, request):
        action = getattr(self, 'action', None)
        # Critique du serveur (tour 2) : créer une intervention, c'est planifier.
        if action in ('annuler', 'destroy', 'replanifier_en_masse', 'create'):
            return True
        if action == 'confirmer_rdv':  # ACHT1529 — une date dans le corps = redater
            corps = request.data if hasattr(request.data, 'get') else {}
            return corps.get('date_prevue') is not None
        if action not in ('update', 'partial_update'):
            return False
        corps = request.data if hasattr(request.data, 'keys') else {}
        return (set(corps.keys()) != {'statut'}
                or corps.get('statut') not in STATUTS_DU_TERRAIN)

    def _refuser_au_terrain(self, request):
        # P48-04, ACHT1979 — la phrase nomme le geste essayé (action ou champs).
        corps = request.data if hasattr(request.data, 'keys') else {}
        self.permission_denied(request, message=refus_de_role(
            message_du_refus(corps, getattr(self, 'action', None))))

    def check_permissions(self, request):
        refuse = (not peut_modifier_la_fiche(request.user)
                  and self._geste_du_bureau(request))
        # À la création, la grille des rôles parle d'abord : son refus nomme
        # le droit manquant (``technicien_assign``, ASEC50).
        if refuse and getattr(self, 'action', None) != 'create':
            self._refuser_au_terrain(request)
        super().check_permissions(request)
        if refuse:
            self._refuser_au_terrain(request)


class CreationAtomiqueMixin:
    """Critique du serveur (tour 2) — ``POST interventions/`` dans UNE
    transaction : un statut refusé après l'enregistrement (409) ne laisse plus
    la ligne créée."""

    def create(self, request, *args, **kwargs):
        from django.db import transaction
        with transaction.atomic():
            return super().create(request, *args, **kwargs)


EFFET_SUPPRESSION = ("L'intervention et son compte-rendu seront supprimés "
                     "définitivement ; ce passe-outre sera inscrit au journal.")


MESSAGE_SUPPRESSION_AU_DIRECTEUR = (
    "Supprimer une intervention est réservé au Directeur : demandez au "
    "Directeur. Pour l'écarter sans la supprimer, annulez-la.")


def garder_suppression(interv, message, request):
    """Critique tour 4 — une intervention signée ou validée ne se supprime
    pas (409, phrase de l'équipe inchangée) ; le Directeur passe outre avec
    l'en-tête, inscrit au journal du chantier avec son motif s'il en écrit un
    (``motif_passe_outre``, corps, facultatif). Sans ``message`` : rien."""
    from core import passe_outre
    from ..regles_etape import motif_du_saut
    # Règle du 03/12, au SERVEUR (l'écran seul la tenait) : supprimer une
    # intervention est le geste du Directeur ; tout autre profil lit 403.
    if not passe_outre.est_directeur(request.user):
        raise PermissionDenied(refus_de_role(MESSAGE_SUPPRESSION_AU_DIRECTEUR))
    if not message:
        return
    if not passe_outre.accorde(request):
        raise passe_outre.refus({'detail': message}, request, effet=EFFET_SUPPRESSION)
    motif = motif_du_saut(request)   # facultatif (25/12) : tracé s'il est écrit
    passe_outre.tracer(
        interv.installation or interv,
        f"Suppression d'une intervention signée ou validée "
        f"({interv.get_type_intervention_display()} n° {interv.pk})",
        request=request, motif=motif)


def installateur_par_defaut(intervention, installateur, request):
    """Critique tour 3 — affecte l'installateur du chantier puis le juge
    (``garde_absence.affecter_installateur``)."""
    from .. import garde_absence
    garde_absence.affecter_installateur(intervention, installateur, request)


def motif_override_acompte(request):
    """Le motif qui lève la garde d'acompte d'une pose n'est lu que d'un
    compte qui fait les gestes du bureau sur une intervention
    (``gere_les_interventions``) ; de tout autre, il est ignoré."""
    from ..droits_intervention import gere_les_interventions
    if not gere_les_interventions(request.user):
        return ''
    return (request.data.get('motif_override_acompte') or '').strip()


MESSAGE_NOTE_HORS_EQUIPE = (
    "Vous n'êtes pas affecté à cette intervention : seule son équipe y écrit une note.")


class NoteDeSonInterventionMixin:
    """Critique du lot 3 (ACHT1906) — le rôle Technicien n'écrit une note que
    sur une intervention dont il est le technicien ou un membre de l'équipe
    (un technicien d'un autre chantier, même sous le même superviseur, est
    refusé). Le bureau n'est pas visé."""

    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request, obj)
        if getattr(self, 'action', None) == 'noter' and not peut_modifier_la_fiche(request.user):
            from ..gps_tracking_service import membre_de_l_intervention
            if not membre_de_l_intervention(obj, request.user):
                self.permission_denied(request, message=refus_de_role(MESSAGE_NOTE_HORS_EQUIPE))


class JourChantierMixin:
    """ACHT1518 — ``GET interventions/<id>/`` sert ``jour_chantier`` : la même
    valeur que « Ma journée » et le planning (``selectors_lot.jour_sur_total``,
    la règle unique), ``null`` hors pose. Une requête de plus, sur la fiche
    seulement (jamais sur la liste)."""

    def retrieve(self, request, *args, **kwargs):
        from ..selectors_lot import jour_sur_total, jours_de_pose_par_chantier
        interv = self.get_object()
        data = dict(self.get_serializer(interv).data)
        data['jour_chantier'] = jour_sur_total(interv, jours_de_pose_par_chantier(
            interv.company, {interv.installation_id}))
        data.update(droits_intervention(request.user))  # ACHT1529
        data['rapport_partageable'] = rapport_partageable(interv)  # P48-02
        data['ecritures'] = ecritures_des_interventions([interv], request.user)[interv.pk]
        return Response(data)

    _page_servie = ()

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        if kwargs.get('many') and getattr(self, 'action', None) == 'list':
            # Les lignes déjà chargées (chantier joint) : ``list`` juge sur elles
            # ``rapport_partageable`` (P48-02) et ``ecritures``.
            self._page_servie = serializer.instance
        return serializer

    def list(self, request, *args, **kwargs):
        """ACHT1529 — chaque ligne de la liste porte ``peut_valider``,
        ``peut_annuler``, ``peut_redater``, ``peut_partager_rapport`` (une
        valeur par compte, aucune requête) : l'écran retire les boutons sans
        deviner ; et ``rapport_partageable`` (P48-02, une valeur par ligne)."""
        reponse = super().list(request, *args, **kwargs)
        corps = getattr(reponse, 'data', None)
        lignes = corps.get('results') if isinstance(corps, dict) else corps
        if isinstance(lignes, list):
            droits = droits_intervention(request.user)
            partageables = {i.pk: rapport_partageable(i) for i in self._page_servie}
            ecritures = ecritures_des_interventions(self._page_servie, request.user)
            for ligne in lignes:
                if isinstance(ligne, dict):
                    ligne.update(droits, rapport_partageable=partageables.get(ligne.get('id'), False))
                    if ligne.get('id') in ecritures:
                        ligne['ecritures'] = ecritures[ligne['id']]
        return reponse


class CouperLienRapportMixin(LienRapportAuBureauMixin, InterventionReserveeAuBureauMixin,
                             CreationAtomiqueMixin, NoteDeSonInterventionMixin, JourChantierMixin):
    @oa.extend_schema(request=None, responses=oa.OBJ)
    @action(detail=True, methods=['post'], url_path='couper-lien-rapport',
            permission_classes=[IsResponsableOrAdmin, DroitDeLaGrille('intervention_gerer')])  # ADRG79
    def couper_lien_rapport(self, request, pk=None):
        """APUB6 — coupe le lien public du compte-rendu : page, PDF et photos
        rendent 404 sur l'ancien jeton ; ``lien-rapport`` en pose un neuf."""
        interv = self.get_object()
        interv.couper_lien_rapport()
        return Response({'coupe': True})


def description_ecrite(reserve, request):
    """La description d'une réserve telle qu'elle sera enregistrée : celle du
    corps, ou l'originale quand elle porte un montant réservé au bureau pour
    ce profil (champ ignoré, noté dans la réponse — jamais un refus)."""
    return texte_garde(reserve, 'description', (request.data.get('description') or '').strip(), request)


def texte_garde(objet, champ, nouveau, request):
    """LA règle d'écriture d'un texte existant par une action de la vue
    (``core.texte_libre.garder``) : la valeur à poser, ou celle en base quand
    le champ est ignoré (noté dans la réponse, tracé)."""
    from core import texte_libre
    from ..auteurs_textes import noter_retouche
    garde = texte_libre.garder(objet, champ, nouveau, request.user, request)
    ancien = getattr(objet, champ, None)
    if garde != ancien:   # qui écrit devient l'auteur
        noter_retouche(objet, champ, request.user, textes=(ancien, garde))
    return garde


MESSAGE_MEMO_RESERVE = (
    "Ce mémo contient un montant réservé au bureau : vous ne pouvez ni le "
    "modifier ni le supprimer. Demandez au bureau de le supprimer.")
# Qui voit les montants (``core.texte_libre.masque``) ET écrit l'intervention :
# le Responsable et le Directeur.
MESSAGE_MEMO_RETOUCHE = (
    "Le bureau a écrit dans votre mémo un montant réservé au bureau : vous ne "
    "pouvez plus le supprimer. Demandez au Responsable ou au Directeur de le supprimer.")


MESSAGE_MEMO_D_UN_AUTRE = (
    "Vous n'avez pas enregistré ce mémo : seuls son auteur et le bureau peuvent "
    "le supprimer. Demandez au bureau de le supprimer.")


def refus_memo(memo, user):
    """Le refus de supprimer ``memo`` : l'exception à lever, ou ``None``. Un
    texte réservé (``core.texte_libre.reserve``) d'abord : qui l'a enregistré et
    l'entend encore apprend pourquoi il ne peut plus, et qui le peut. Puis
    ACHT1965 / D-CHL5-60 : chacun ne supprime que les siens, le bureau tous ;
    sans auteur connu, le bureau s'en charge."""
    from core import texte_libre
    sien = memo.created_by_id is not None and memo.created_by_id == user.pk
    if texte_libre.reserve(memo, 'transcript', user):
        return PermissionDenied(refus_de_role(MESSAGE_MEMO_RETOUCHE if sien else MESSAGE_MEMO_RESERVE))
    if not sien and not peut_modifier_la_fiche(user):
        return PermissionDenied(refus_de_role(MESSAGE_MEMO_D_UN_AUTRE))
    return None


def memo_a_supprimer(interv, request):
    """P48-01 — le mémo désigné par le corps (``None`` : inconnu). Un mémo que
    ce compte ne peut pas supprimer (``refus_memo``) → 403 en clair, rien n'est
    touché."""
    memo = interv.voice_memos.filter(id=oa.id_ou_none(request.data.get('memo'))).first()
    refus = refus_memo(memo, request.user) if memo is not None else None
    if refus is not None:
        raise refus
    return memo


MESSAGE_LIGNE_RESERVEE = (
    "Cette ligne contient un montant réservé au bureau : vous ne pouvez pas la "
    "supprimer. Demandez au bureau de la supprimer.")


MESSAGE_LIGNE_D_UN_AUTRE = (
    "Vous n'avez pas saisi cette ligne : seuls son auteur et le bureau peuvent "
    "la supprimer. Demandez au bureau de la supprimer.")


def _refus_ligne(ligne, user):
    """ACHT1966 — la phrase du refus de supprimer une ligne ajoutée, ou
    ``None``. Le rôle Technicien ne supprime que la ligne qu'il a saisie ; sans
    auteur au journal (ligne d'avant), le bureau s'en charge."""
    from ..auteurs_textes import auteur_note
    from ..permissions import peut_modifier_la_fiche
    if _champs_reserves(ligne, user):
        return MESSAGE_LIGNE_RESERVEE
    if not peut_modifier_la_fiche(user) and auteur_note(ligne, 'designation') != user.pk:
        return MESSAGE_LIGNE_D_UN_AUTRE
    return None


def _champs_reserves(ligne, user):
    from core import texte_libre
    return [champ for champ in ('designation', 'justification')
            if texte_libre.reserve(ligne, champ, user)]


def ligne_ajoutee(ligne, user):
    """P49-02, ACHT1966 — la ligne n'a pas de créateur en base : le journal
    dit qui l'a ajoutée (c'est ce qui l'autorise à la supprimer), et le note
    auteur d'un montant qu'il n'a pas le droit de lire (sinon il ne pourrait
    pas relire sa propre ligne). Renvoie la ligne."""
    from ..auteurs_textes import noter_retouche
    noter_retouche(ligne, 'designation', user, corps=f'Ligne de consommation {ligne.designation} ajoutée.')
    for champ in _champs_reserves(ligne, user):
        noter_retouche(ligne, champ, user)
    return ligne


def ligne_a_supprimer(cons, request):
    """P49-02 — la ligne de consommation désignée par le corps (``None`` :
    inconnue). Même règle que ``memo_a_supprimer`` : un texte réservé pour ce
    compte, ou une ligne qu'il n'a pas saisie (``_refus_ligne``) → 403 en
    clair, rien n'est touché. Une ligne de la nomenclature
    n'est supprimable par personne : son refus d'état (409) reste le sien."""
    ligne = cons.lignes.filter(id=oa.id_ou_none(request.data.get('ligne'))).first()
    refus = _refus_ligne(ligne, request.user) if ligne is not None and ligne.hors_nomenclature else None
    if refus is not None:
        raise PermissionDenied(refus_de_role(refus))
    return ligne


MESSAGE_PHOTO_RESERVEE = (
    "La légende de cette photo contient un montant réservé au bureau : vous ne "
    "pouvez pas supprimer la photo. Demandez au bureau de la supprimer.")
MESSAGE_DESSIN_RESERVE = (
    "Le dessin de cette photo contient un montant réservé au bureau : vous ne "
    "pouvez pas supprimer la photo. Demandez au bureau de la supprimer.")
MESSAGE_SERIE_RESERVEE = (
    "La désignation de ce relevé contient un montant réservé au bureau : vous ne "
    "pouvez pas le supprimer. Demandez au bureau de le supprimer.")
MESSAGE_CARACTERISTIQUES_RESERVEES = (
    "Les caractéristiques de ce relevé contiennent un montant réservé au bureau : "
    "vous ne pouvez pas le supprimer. Demandez au bureau de le supprimer.")


def refus_photo(piece, memos, user):
    """LE verdict de la corbeille d'une photo : l'exception à lever, ou
    ``None``. Même règle que ``memo_a_supprimer``, sur les textes attachés à la
    pièce : le son d'un mémo réservé (``memos`` : ceux dont elle est le son) ne
    s'efface pas par ce chemin, ni une photo dont la légende ou le dessin est
    réservé. Lu par la route (``photo_a_supprimer``) ET par la réponse
    (``photos_supprimables``)."""
    from core import texte_libre
    from ..textes_json import porte_un_texte_reserve
    for memo in memos:
        refus = refus_memo(memo, user)
        if refus is not None:
            return refus
    annotation = getattr(piece, 'annotation', None)
    if texte_libre.reserve(annotation, 'caption', user):
        return PermissionDenied(refus_de_role(MESSAGE_PHOTO_RESERVEE))
    if porte_un_texte_reserve(annotation, 'drawing', user):
        return PermissionDenied(refus_de_role(MESSAGE_DESSIN_RESERVE))
    return None


MESSAGE_PHOTO_RESERVEE_A_JOINDRE = (
    "La légende de cette photo contient un montant réservé au bureau : vous ne "
    "pouvez pas la joindre à une réserve. Demandez au bureau de la joindre.")


def photo_a_joindre(photos, pk, user):
    """La photo ``pk`` à joindre à une réserve, prise dans ``photos`` (celles
    que le chantier porte) : ailleurs, 409 en clair ; légende réservée pour ce
    compte, 403. Lu par l'intervention (``ajouter-reserve``) ET par la fiche du
    chantier (``reserves/<id>/photo/``)."""
    from core import texte_libre
    from core.conflit_etat import ConflitEtat
    piece = photos.filter(pk=pk).first()
    if piece is None:
        raise ConflitEtat({'detail': 'Photo introuvable sur ce chantier.'})
    if texte_libre.reserve(getattr(piece, 'annotation', None), 'caption', user):
        raise PermissionDenied(refus_de_role(MESSAGE_PHOTO_RESERVEE_A_JOINDRE))
    return piece


def photo_de_la_reserve(interv, pk, user):
    """La photo donnée à la création d'une réserve de l'intervention (``None`` :
    aucune) : une image de son chantier, ou d'elle seule sans chantier."""
    from .. import field_services
    if pk is None:
        return None
    photos = (field_services.images_du_chantier(interv.installation)
              if interv.installation is not None else
              field_services.intervention_photos(interv).filter(mime__startswith='image/'))
    return photo_a_joindre(photos, pk, user)


def refus_serie(serie, user):
    """LE verdict de la corbeille d'un relevé de n° de série : l'exception à
    lever, ou ``None``. Déjà au parc : supprimable par personne (409, ACHT37) ;
    désignation ou caractéristiques réservées pour ce compte : 403. Lu par la
    route (``serie_a_supprimer``) ET par la réponse (``serie_supprimable``)."""
    from core import texte_libre
    from core.conflit_etat import ConflitEtat
    from ..field_capture import MESSAGE_SERIE_AU_PARC
    from ..textes_json import porte_un_texte_reserve
    if serie.pousse_parc:
        return ConflitEtat({'detail': MESSAGE_SERIE_AU_PARC})
    if texte_libre.reserve(serie, 'designation', user):
        return PermissionDenied(refus_de_role(MESSAGE_SERIE_RESERVEE))
    if porte_un_texte_reserve(serie, 'caracteristiques', user):
        return PermissionDenied(refus_de_role(MESSAGE_CARACTERISTIQUES_RESERVEES))
    return None


def photo_a_supprimer(interv, request):
    """La pièce de l'intervention désignée par le corps (``None`` : inconnue) ;
    refusée par ``refus_photo``, rien n'est touché."""
    from ..field_services import intervention_photos
    piece = intervention_photos(interv).filter(id=oa.id_ou_none(request.data.get('photo'))).first()
    if piece is not None:
        refus = refus_photo(piece, interv.voice_memos.filter(audio_id=piece.pk), request.user)
        if refus is not None:
            raise refus
        refuser_a_l_equipe(piece, request.user)  # D-CHL5-96
    return piece


def retirer_photo(interv, piece, user):
    """La photo libre d'une intervention est effacée, comme hier. Celle qu'un
    document signé porte (D-CHL5-96) n'est jamais détruite : le Directeur la
    retire par passe-outre, elle part à la corbeille du chantier."""
    from apps.records.storage import delete_attachment
    from ..pieces_retirees import retirer
    figee = refuser_a_l_equipe(piece, user)
    if figee is not None:
        retirer(piece, user, chantier=interv.installation or figee.chantier)
        return
    delete_attachment(piece.file_key, liberee_par=(piece,))  # ADOC200
    piece.delete()


def raisons_photos_figees(pieces):
    """``{id: raison}`` servi par la galerie (``photo_figee``)."""
    return {pk: figee.raison for pk, figee in photos_figees(pieces).items()}


def serie_a_supprimer(interv, request):
    """Le relevé de n° de série désigné par le corps (``None`` : inconnu) ;
    refusé par ``refus_serie``, rien n'est touché."""
    serie = interv.serials.filter(id=oa.id_ou_none(request.data.get('serial'))).first()
    refus = refus_serie(serie, request.user) if serie is not None else None
    if refus is not None:
        raise refus
    return serie


def photos_supprimables(vue, interv, pieces, figees):
    """Les identifiants des ``pieces`` de l'intervention dont ``supprimer-photo``
    acceptera la suppression (``peut_supprimer``) : les gardes de la route
    (``permissions.la_route_accepte``), puis ``refus_photo``. Mémos et légendes
    lus en une requête chacun ; aucune pour le bureau qui voit les montants.
    ``figees`` (``raisons_photos_figees``) : au Directeur seul."""
    from django.db.models import prefetch_related_objects

    from core import passe_outre, texte_libre
    user = vue.request.user
    if not la_route_accepte(vue, 'supprimer_photo', user):
        return frozenset()
    pieces = [p for p in pieces if p.pk not in figees or passe_outre.est_directeur(user)]
    if not texte_libre.masque(user) and peut_modifier_la_fiche(user):   # tout lui est ouvert : aucune requête
        return frozenset(piece.pk for piece in pieces)
    prefetch_related_objects(pieces, 'annotation')
    memos = {}
    for memo in interv.voice_memos.filter(audio__isnull=False):
        memos.setdefault(memo.audio_id, []).append(memo)
    return frozenset(
        piece.pk for piece in pieces
        if refus_photo(piece, memos.get(piece.pk, ()), user) is None)


def _supprimable(objet, contexte, action, refus):
    """``peut_supprimer`` d'une ligne : l'entrée de la route ``action`` (jugée
    une fois par réponse, gardée dans le ``contexte`` du sérialiseur), puis son
    ``refus``. Hors requête : personne à qui montrer la corbeille."""
    vue = (getattr(contexte.get('request'), 'parser_context', None) or {}).get('view')
    if vue is None:
        return False
    cle = f'role_{action}'
    if cle not in contexte:
        contexte[cle] = la_route_accepte(vue, action, vue.request.user)
    return contexte[cle] and refus(objet, vue.request.user) is None


def serie_supprimable(serie, contexte):
    """``peut_supprimer`` d'un relevé : ce que fera ``supprimer-serial``."""
    return _supprimable(serie, contexte, 'supprimer_serial', refus_serie)


def memo_supprimable(memo, contexte):
    """``peut_supprimer`` d'un mémo : ce que fera ``supprimer-memo`` (l'état de
    l'intervention, 409, reste dit par la route, comme pour les photos)."""
    return _supprimable(memo, contexte, 'supprimer_memo', refus_memo)


def reserve_en_vigueur(interv, pk, geste):
    """La réserve ``pk`` de l'intervention (``None`` : inconnue) ; retirée,
    409 en clair (ACHT1528)."""
    from ..selectors_recette import refuser_reserve_retiree
    return refuser_reserve_retiree(
        interv.reserves.filter(id=oa.id_ou_none(pk)).first(), geste)


def modifier_la_reserve(reserve, interv, request):
    """F16 — écrit la description et l'``assignee`` envoyés, sur la réserve
    relue SOUS VERROU. Réserve levée ou retirée, chantier annulé, PV de
    réception signé : les règles de la fiche du chantier
    (``refuser_reserve_close``, ``refuser_modification_pv_signe``), que le
    Directeur passe outre. Renvoie la réserve relue."""
    from django.db import transaction
    from authentication.models import CustomUser
    from .commissioning import refuser_modification_pv_signe, refuser_reserve_close
    champs = [c for c in ('description', 'assignee') if c in request.data]
    if not champs:
        return reserve
    with transaction.atomic():
        reserve = type(reserve).objects.select_for_update().get(pk=reserve.pk, intervention=interv)
        refuser_reserve_close(reserve, request, interv.installation)
        if interv.installation is not None:
            refuser_modification_pv_signe(reserve, request, interv.installation)
        if 'description' in champs:
            reserve.description = description_ecrite(reserve, request)
        if 'assignee' in champs:
            reserve.assignee = CustomUser.objects.filter(
                id=oa.id_ou_none(request.data.get('assignee')), company=interv.company).first()
        reserve.save(update_fields=champs)
    return reserve


def rouvrir_la_reserve(reserve, interv, statut, resolution, request):
    """F16 — la réserve n'est plus levée ; une ligne au fil du chantier, comme
    pour la levée (``services.lever_reserve_chantier``). Déjà ouverte : son
    texte seul est écrit, sans ligne."""
    from django.db import transaction
    from .. import activity
    from ..models import Reserve
    chantier, etait_levee = interv.installation, reserve.statut == Reserve.Statut.RESOLUE
    with transaction.atomic():
        reserve.statut, reserve.resolue_le = statut, None
        reserve.resolution = texte_garde(reserve, 'resolution', resolution, request)
        reserve.save(update_fields=['statut', 'resolution', 'resolue_le'])
        if etait_levee and chantier is not None:
            activity.log_note(chantier, request.user,
                              f'Réserve rouverte : {reserve.description}', cite='reserve')


def devis_de_reserve(reserve, interv, user):
    """XFSM18/ACNC34 — devis de réparation d'une réserve, garde jugée sur la
    réserve relue SOUS VERROU (deux clics croisés : un seul devis). Renvoie
    ``(réserve relue, devis neuf)`` ou ``(réserve relue, None)`` si elle porte
    déjà son devis ; le ``ValueError`` du service ventes remonte."""
    from django.db import transaction
    from apps.ventes.services import create_devis_from_reserve
    from ..selectors_recette import refuser_reserve_retiree
    with transaction.atomic():
        reserve = refuser_reserve_retiree(
            type(reserve).objects.select_for_update().get(pk=reserve.pk, intervention=interv),
            'devis de réparation')
        if reserve.devis_repare_id:
            return reserve, None
        devis = create_devis_from_reserve(reserve=reserve, user=user)
        reserve.devis_repare_id = devis.id
        reserve.save(update_fields=['devis_repare_id'])
    return reserve, devis
