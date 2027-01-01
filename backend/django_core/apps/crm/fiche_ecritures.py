"""Écritures de champs de la fiche lead (SPL20, extrait de crm/services.py : déplacement pur).

Module de type (a) de la scission : il n'importe ni ``.services`` ni un
module racine ; ``services`` réexporte ce qu'il faut (façade).
"""
import datetime

from django.utils import timezone
from rest_framework.exceptions import APIException
from rest_framework.exceptions import ValidationError as DRFValidationError

from core.conflit_etat import ConflitEtat
from core.dates import aujourd_hui_local

from .cadence_plan import sync_relance_activity
from .leads_socle import MOTIF_BULK_CADENCE_ACTIVE, leads_avec_cadence_active
from .models import Lead, LeadActivity, PointContact
import logging
from .activity import creer_activite, journal_systeme

logger = logging.getLogger(__name__)


def appliquer_plan_activite(*, lead, plan, user):
    """ZSAL2 — applique un :class:`~apps.crm.models.PlanActivite` à un lead.

    Crée une ``records.Activity`` par étape du plan, échéance = aujourd'hui +
    ``etape.delai_jours``, assignée à ``etape.assigne_par_defaut`` si posé
    sinon au owner du lead sinon à l'acteur. IDEMPOTENT par (lead, plan) : les
    activités déjà créées par une précédente application de CE plan sur CE
    lead sont retrouvées via ``summary`` + une marque dédiée dans ``note``
    (``[plan:<id>:<etape_id>]``) — une seconde application ne duplique rien et
    renvoie la liste déjà existante. Un plan archivé (``actif=False``) n'est
    jamais applicable (ValueError, traduit en 400 par la vue).

    Retourne la liste des ``records.Activity`` (créées ou déjà existantes,
    dans l'ordre des étapes).
    """
    if not plan.actif:
        raise ValueError("Ce plan d'activité est archivé et n'est plus applicable.")
    if plan.company_id != lead.company_id:
        raise ValueError("Plan hors de votre société.")

    from django.contrib.contenttypes.models import ContentType
    from apps.records.models import Activity

    ct = ContentType.objects.get_for_model(Lead)
    today = aujourd_hui_local()
    resultats = []
    for etape in plan.etapes.select_related(
            'activity_type', 'assigne_par_defaut').order_by('ordre', 'delai_jours'):
        marque = f'[plan:{plan.id}:{etape.id}]'
        existante = Activity.objects.filter(
            company=lead.company, content_type=ct, object_id=lead.id,
            note__contains=marque,
        ).first()
        if existante is not None:
            resultats.append(existante)
            continue
        assigne = etape.assigne_par_defaut or lead.owner or user
        from datetime import timedelta
        due = today + timedelta(days=etape.delai_jours)
        act = Activity.objects.create(
            company=lead.company, content_type=ct, object_id=lead.id,
            activity_type=etape.activity_type,
            summary=(etape.resume_defaut or etape.activity_type.nom)[:255],
            due_date=due,
            assigned_to=assigne,
            note=marque,
            created_by=user,
        )
        resultats.append(act)

    creer_activite(
        company=lead.company, lead=lead, user=user,
        kind=LeadActivity.Kind.NOTE,
        body=f"Plan d'activité « {plan.nom} » appliqué "
             f"({len(plan.etapes.all())} étape(s)).")
    return resultats


def noter_touche_marketing(lead, message, *, ordre=0, cout=None):
    """XMKT16 — Consigne un événement marketing significatif (envoi/ouverture/
    clic de campagne, étape de séquence exécutée, réponse WhatsApp entrante)
    dans le chatter du lead (``LeadActivity``) + le journal d'attribution
    multi-touch FG204 (``PointContact``). Appelé par le module marketing de
    compta — jamais d'import du modèle CRM depuis compta, ce point d'entrée
    reste dans ``apps.crm.services`` comme toutes les écritures cross-app.

    Le canal réutilise ``Lead.Canal.AUTRE`` (aucun nouveau vocabulaire de
    canal n'est inventé) ; ``message`` porte le libellé lisible de
    l'événement (ex. « Campagne X envoyée »), stocké aussi dans
    ``PointContact.detail`` pour l'attribution.
    """
    journal_systeme(
        company=lead.company, lead=lead,
        kind=LeadActivity.Kind.NOTE, body=message)
    return PointContact.objects.create(
        company=lead.company, lead=lead, canal=Lead.Canal.AUTRE,
        source='marketing', date_contact=timezone.now(),
        ordre=ordre, detail=message, cout=cout)


#: APAR51 — les issues de ``appliquer_champ_automatique``.
CHAMP_AUTO_APPLIQUE = 'applique'
CHAMP_AUTO_INCHANGE = 'inchange'
CHAMP_AUTO_INVALIDE = 'invalide'
CHAMP_AUTO_CADENCE = 'cadence_active'


def appliquer_champ_automatique(lead, champ, valeur, user=None):
    """APAR51 (C-APAR-032) — LA porte d'écriture d'un champ de lead par une
    AUTOMATISATION (règle SET_FIELD, action serveur, assignation) : la même
    discipline que le geste manuel.

    * la valeur est VALIDÉE par le champ du modèle (choix, longueur, type) —
      hors choix ⇒ ``(CHAMP_AUTO_INVALIDE, motif)``, rien n'est écrit ;
    * ``relance_date`` sur un lead à CADENCE ACTIVE ⇒ refus CAD49
      (``(CHAMP_AUTO_CADENCE, MOTIF_BULK_CADENCE_ACTIVE)``) : la date vient
      de la prochaine touche du plan ;
    * une valeur égale ⇒ ``(CHAMP_AUTO_INCHANGE, '')`` ;
    * sinon le champ est écrit et UNE ligne MODIFICATION (ancien → nouveau)
      entre au chatter, l'acteur étant ``user`` (la règle).

    ``champ='owner'`` accepte un utilisateur (ou son identifiant) de la
    société du lead. Rend ``(issue, motif)``."""
    from django.core.exceptions import ValidationError

    from . import activity as _activity

    try:
        champ_modele = Lead._meta.get_field(champ)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', 'appliquer_champ_automatique', exc_info=True)
        return CHAMP_AUTO_INVALIDE, f'Champ « {champ} » inconnu.'
    if champ == 'owner':
        from django.contrib.auth import get_user_model
        pk = getattr(valeur, 'pk', valeur)
        cible = get_user_model().objects.filter(
            pk=pk, company=lead.company).first() if pk else None
        if cible is None:
            return CHAMP_AUTO_INVALIDE, 'Utilisateur cible inconnu.'
        ancien = lead.owner
        if ancien is not None and ancien.pk == cible.pk:
            return CHAMP_AUTO_INCHANGE, ''
        lead.owner = cible
        lead.save(update_fields=['owner'])
        creer_activite(
            company=lead.company, lead=lead, user=user,
            kind=LeadActivity.Kind.MODIFICATION, field='owner',
            field_label=_activity.TRACKED_FIELDS.get('owner', 'owner'),
            old_value=_activity._display(lead, 'owner', ancien),
            new_value=_activity._display(lead, 'owner', cible))
        return CHAMP_AUTO_APPLIQUE, ''
    try:
        propre = champ_modele.clean(valeur, lead)
    except ValidationError as exc:
        hors_choix = bool(getattr(champ_modele, 'choices', None))
        detail = '; '.join(exc.messages)
        return CHAMP_AUTO_INVALIDE, (
            f'Valeur hors choix pour « {champ} » : {valeur!r}.' if hors_choix
            else f'Valeur invalide pour « {champ} » : {detail}')
    if champ == 'relance_date' and leads_avec_cadence_active(
            lead.company, [lead.pk]):
        return CHAMP_AUTO_CADENCE, MOTIF_BULK_CADENCE_ACTIVE
    ancien = getattr(lead, champ, None)
    if ancien == propre:
        return CHAMP_AUTO_INCHANGE, ''
    # ACVI32 — comme le PATCH : marqueur respecté (refus au chatter), dérivée persistée.
    from apps.records.provenance import MESSAGE_REFUS, ecrire_si_libre

    if not ecrire_si_libre(lead, champ, propre, user=user):
        return CHAMP_AUTO_INCHANGE, MESSAGE_REFUS
    # Par introspection (jamais `views` : contrat import-linter ventes -/-> audit).
    derivees = [c.name for c in Lead._meta.concrete_fields if c.name.endswith('_normalise')]
    lead.save(update_fields=[champ, *derivees])
    creer_activite(
        company=lead.company, lead=lead, user=user,
        kind=LeadActivity.Kind.MODIFICATION, field=champ,
        field_label=_activity.libelle_du_champ(champ, lead) or champ,
        old_value=_activity._display(lead, champ, ancien),
        new_value=_activity._display(lead, champ, propre))
    if champ == 'relance_date':
        sync_relance_activity(lead, user)
    return CHAMP_AUTO_APPLIQUE, ''


# ── CAD-A ── RÉPONSES DE TOUCHE : ce que le client DIT décide de la suite ─────
#
# Audit L3 du 21/09/2026. Les réponses offertes sur une touche se limitaient
# aux issues de ``LeadActivity.OUTCOMES`` (joint / non joint / à rappeler /
# refus / intéressé / visite acceptée) : « arrêtez de m'appeler », « plus
# tard », « c'est une question de prix », « refaites-moi le devis », « on
# décide en famille » n'avaient AUCUN bouton, et la commerciale choisissait
# l'issue la moins fausse — dont la suite automatique était, elle, fausse.
#
# LA RÈGLE. Une RÉPONSE est une clé connue du SERVEUR, jamais une nouvelle
# valeur d'énumération : elle se traduit en une issue EXISTANTE (aucune
# migration), une note typée (la phrase du client, telle qu'elle est comptée
# dans le chatter) et UN effet — celui que le client a demandé. L'écran
# n'envoie que la clé ; l'issue est dérivée ICI, et nulle part ailleurs.


# ── CAD-A ── CAD7 — « Question de prix — veut négocier » ────────────────────


# ── CAD158 — « votre facture, c'est pour un mois ou pour deux ? » ───────────
#
# Le moteur (`apps/ventes/etude_horaire.py`, inversion au barème) lit
# `facture_hiver` comme un montant MENSUEL : un client qui donne le montant de
# sa facture BIMESTRIELLE faussait tout l'aval (niveau de facture, économie).
# Décision fondateur du 21/09/2026 (Q24) : le montant est ramené au mois AU
# MOMENT DE LA SAISIE, et aucun champ « périodicité » n'est stocké.

def refus_periodicite_facture(periodicite):
    """CAD158 — le message (FR, qui NOMME le champ) si ``periodicite`` n'est
    pas une période connue, sinon ``None``."""
    if periodicite in Lead.PERIODICITES_FACTURE:
        return None
    choix = ' ou '.join(f'« {cle} »' for cle in Lead.PERIODICITES_FACTURE)
    return (f'« Période de la facture » : {choix} attendu '
            f'(reçu « {periodicite} »).')


def facture_au_mois(montant, periodicite):
    """CAD158 — le montant MENSUEL d'une facture déclarée sur ``periodicite``
    (``mensuelle`` : inchangé ; ``bimestrielle`` : divisé par deux), arrondi
    au centime selon la convention monétaire (moitié vers le haut).

    ``None`` reste ``None`` : aucun montant n'est jamais inventé."""
    from decimal import Decimal

    from core.money import quantize_mad

    if montant is None or montant == '':
        return None
    mois = Lead.PERIODICITES_FACTURE[periodicite]
    return quantize_mad(Decimal(str(montant)) / Decimal(mois))


#: Libellés écrits dans l'historique avant le 01/01/2027 : toujours lisibles.
_ANCIENS_LIBELLES_PARCAGE = {
    'Injoignable': 'injoignable',
    'Pas maintenant (sans date)': 'pas_maintenant_sans_date',
    'Trop cher': 'trop_cher',
    'Acheté ailleurs': 'achete_ailleurs',
}


def _valeur_de_parcage(champ, affichee):
    """La valeur de colonne derrière un affichage de chatter (``_display``).
    Lève ``ValueError`` si elle est illisible : on ne devine jamais un parcage."""
    if affichee in (None, '', '—'):
        return None
    if champ == 'parc_jusqu_au':
        return datetime.date.fromisoformat(affichee)
    for cle, libelle in Lead._meta.get_field(champ).choices:
        if affichee in (libelle, cle):
            return cle
    if champ == 'parc_raison' and affichee in _ANCIENS_LIBELLES_PARCAGE:
        return _ANCIENS_LIBELLES_PARCAGE[affichee]
    raise ValueError(f'{champ} illisible au chatter : {affichee!r}')


def defaire_parcage_du_froid(lead, user=None):
    """L5F-274 — « Annuler » un passage au Froid : ``parc_etat``,
    ``parc_raison`` et ``parc_jusqu_au`` reprennent leur valeur d'AVANT.

    À n'appeler que sur une annulation VÉRIFIÉE (LB39) et avant que le retour
    d'étape soit journalisé. L'état d'avant vit au chatter : le PATCH du Froid
    écrit la ligne d'étape puis une ligne par colonne de parcage changée
    (``activity.log_changes``). Une colonne sans ligne n'avait pas changé ; une
    colonne bougée depuis, ou une valeur illisible : le parcage n'est pas
    touché. Les relances arrêtées par le Froid sont rouvertes dans tous les
    cas. ``perform_update`` journalise le retour."""
    traces = LeadActivity.objects.filter(
        lead=lead, kind=LeadActivity.Kind.MODIFICATION)
    mouvement = (traces.filter(field='stage')
                 .order_by('-created_at', '-id').first())
    if mouvement is None:
        return
    avant = {}
    try:
        for ligne in traces.filter(
                field__in=('parc_etat', 'parc_raison', 'parc_jusqu_au'),
                pk__gt=mouvement.pk).order_by('pk'):
            if (ligne.bulk or ligne.field in avant or getattr(lead, ligne.field)
                    != _valeur_de_parcage(ligne.field, ligne.new_value)):
                raise ValueError(f'{ligne.field} a bougé depuis le Froid')
            avant[ligne.field] = _valeur_de_parcage(ligne.field, ligne.old_value)
    except ValueError as exc:
        logger.warning('L5F-274 : parcage non restauré (lead #%s) : %s',
                       lead.pk, exc)
        avant = {}
    if avant:
        for champ, valeur in avant.items():
            setattr(lead, champ, valeur)
        lead.save(update_fields=list(avant))
    # Les relances annulées par le passage au Froid (et la date de relance)
    # reviennent par la cadence elle-même (L5S-229), depuis l'instant du Froid.
    from .cadence_plan import rouvrir_touches_arretees
    from .cadence_reperes import MOTIF_PASSE_EN_FROID
    rouvrir_touches_arretees(
        lead, user, motif=MOTIF_PASSE_EN_FROID, depuis=mouvement.created_at)


def annuler_passage_au_froid(lead, user):
    """Demande 6 du suivi (L5S-089) — défait le DERNIER passage au Froid de
    ``lead``, fait par la fiche, le lot ou le suivi : étape, parcage d'avant et
    relances arrêtées reviennent, l'historique le dit. Tout ou rien, sous verrou.

    Rend ``True`` si le passage est défait. ``False``, et rien n'est écrit, quand
    il ne peut pas l'être : la fiche n'est plus au Froid, elle est perdue, elle y
    est née, ou elle venait de « Signé » (la signature est déjà défaite).
    L'appelant décide du délai pendant lequel il propose ce geste."""
    from django.db import transaction

    from . import stages
    with transaction.atomic():
        fiche = Lead.objects.select_for_update().get(
            pk=lead.pk, company_id=lead.company_id)
        mouvement = (LeadActivity.objects.filter(
            lead=fiche, kind=LeadActivity.Kind.MODIFICATION, field='stage')
            .order_by('-created_at', '-id').first())
        cles = {texte: cle for cle, libelle in stages.STAGE_LABELS.items()
                for texte in (cle, libelle)}
        if (mouvement is None or fiche.perdu or fiche.stage != stages.COLD
                or cles.get(mouvement.new_value) != stages.COLD):
            return False
        etape = cles.get(mouvement.old_value)
        if etape in (None, stages.COLD, stages.SIGNED):
            return False
        ancienne = Lead.objects.get(pk=fiche.pk)
        fiche.stage = etape
        enregistrer_geste(fiche, user, ['stage'])
        defaire_parcage_du_froid(fiche, user)
        _rendre_parcage_du_moteur(fiche, mouvement)
        journaliser_modification(
            ancienne, fiche, user, lambda _libelle, effet, *args: effet(*args))
    lead.refresh_from_db()
    return True


def _rendre_parcage_du_moteur(lead, mouvement):
    """Le parcage d'avant quand ``parquer_lead`` a tout écrit (lot, suivi) : SA
    ligne ``parc_raison`` est juste avant celle de l'étape, et ne dit que la
    raison. L'état s'en déduit ; la date d'une veille n'y est pas, donc une
    veille n'est pas rendue (aucune date devinée) : le parcage est vidé."""
    from .fiche_funnel import ETAT_PAR_RAISON

    ligne = (LeadActivity.objects.filter(
        lead=lead, kind=LeadActivity.Kind.MODIFICATION, pk__lt=mouvement.pk)
        .order_by('-pk').first())
    if ligne is None or not ligne.bulk or ligne.field != 'parc_raison':
        return
    try:
        if _valeur_de_parcage('parc_raison', ligne.new_value) != lead.parc_raison:
            return
        raison = _valeur_de_parcage('parc_raison', ligne.old_value)
    except ValueError as exc:
        logger.warning('Parcage non restauré (lead #%s) : %s', lead.pk, exc)
        return
    if ETAT_PAR_RAISON.get(raison) == 'standby':
        raison = None
    lead.parc_raison, lead.parc_etat = raison, ETAT_PAR_RAISON.get(raison)
    lead.parc_jusqu_au = None
    lead.save(update_fields=['parc_raison', 'parc_etat', 'parc_jusqu_au'])


def appliquer_bascules_fiche(old, new_lead, user):
    """ACVI31 — les effets d'un PATCH de la fiche sur ses bascules (extrait de
    ``LeadViewSet.perform_update``) : perdu, opposition, réouverture,
    responsable. Le PATCH ``owner`` a les effets de ``reattribuer_lead``."""
    # MRY9 (c)(d) — deux bascules ARRÊTENT les relances. Le passage
    # d'étape est déjà couvert par le receiver `lead_stage_changed`.
    # SUIVI E21 (30/09/2026) — et le rendez-vous de visite EN ATTENTE
    # s'annule avec elles (best-effort, note au chatter quand un
    # rendez-vous est réellement annulé) : le technicien ne se déplace
    # pas chez un client perdu ou qui ne veut plus être contacté.
    from .cadence_visite import (
        CAUSE_RDV_NE_PLUS_CONTACTER,
        annuler_rendez_vous_sur_arret,
        cause_rdv_perdu,
    )
    from .cadence_plan import arreter_cadence
    try:
        if not old.perdu and new_lead.perdu:
            arreter_cadence(
                new_lead, user=user,
                motif=(new_lead.motif_perte or 'lead perdu'))
            annuler_rendez_vous_sur_arret(
                new_lead, user,
                cause=cause_rdv_perdu(new_lead.motif_perte))
        if not old.ne_plus_contacter and new_lead.ne_plus_contacter:
            arreter_cadence(new_lead, user=user,
                            motif='ne plus contacter')
            annuler_rendez_vous_sur_arret(
                new_lead, user,
                cause=CAUSE_RDV_NE_PLUS_CONTACTER)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning(
            'MRY9: arrêt de cadence échoué sur le lead #%s',
            new_lead.pk, exc_info=True)
    # CAD91 — l'opposition cochée sur la fiche est inscrite au REGISTRE
    # (``ConsentRecord`` granted=False, daté), indépendamment de l'arrêt
    # de cadence ci-dessus : sans elle, rien ne prouverait qu'elle a été
    # honorée. Aucun motif exigé (loi 09-08 art. 9 al. 2).
    if not old.ne_plus_contacter and new_lead.ne_plus_contacter:
        from .cadence_reponses import (
            CONSENT_SOURCE_OPPOSITION_FICHE,
            tracer_opposition_registre,
        )
        tracer_opposition_registre(
            new_lead, source=CONSENT_SOURCE_OPPOSITION_FICHE)
    # ACRM59 — la DÉCOCHE est tracée elle aussi : une ligne accordée par
    # finalité de contact, dont la source nomme l'utilisateur.
    if old.ne_plus_contacter and not new_lead.ne_plus_contacter:
        from .leads_consentement import tracer_levee_opposition_registre
        tracer_levee_opposition_registre(new_lead, user)
    # CAD107 — la bascule INVERSE n'était traitée nulle part : décocher
    # « Perdu » ne déclenchait rien, alors qu'un client perdu qui revient
    # est le meilleur signal d'achat qui existe. Les trois chemins de
    # réouverture (ce PATCH, le lot `unset_perdu`, la nouvelle touche
    # entrante) posent désormais la MÊME cadence de reprise.
    from .cadence_touche import reprendre_cadence_apres_reouverture
    try:
        if old.perdu and not new_lead.perdu:
            reprendre_cadence_apres_reouverture(
                new_lead, user, origine='fiche rouverte')
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning(
            'CAD107: reprise non posée sur le lead #%s',
            new_lead.pk, exc_info=True)
    # ACVI52 — lever l'opposition pose la même reprise que rouvrir un perdu.
    if old.ne_plus_contacter and not new_lead.ne_plus_contacter:
        try:
            reprendre_cadence_apres_reouverture(
                new_lead, user, origine='opposition levée')
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.warning('ACVI52: reprise non posée sur le lead #%s',
                           new_lead.pk, exc_info=True)
    if new_lead.owner_id and old.owner_id != new_lead.owner_id:
        from .cadence_reponses import effets_reattribution
        try:
            effets_reattribution(new_lead, user, old.owner)
        except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
            logger.warning('ACVI31: passation non posée sur le lead #%s',
                           new_lead.pk, exc_info=True)


def refus_restauration_lead(lead):
    """ASUP9 — motif du refus de restaurer (absorbé par une fusion, doublon vivant), sinon ``None``."""
    import re

    from .leads_doublons import find_duplicates_by_contact
    from .leads_fusion import NOTE_FUSION
    if absorbant := re.findall(re.escape(NOTE_FUSION) + r'(\d+)', lead.note or ''):
        return f'Restauration refusée : absorbé par le lead #{absorbant[-1]} (fusion).'
    if vivants := [d for d in find_duplicates_by_contact(lead.company, phone=lead.telephone, email=lead.email,
                                                         whatsapp=lead.whatsapp, exclude_pk=lead.pk)
                   if not d.is_archived]:
        return f'Restauration refusée : doublon vivant : lead #{vivants[0].pk}.'
    return None


def restaurer_lead(lead, user, *, note=None, sur_refus=None):
    """ACVI36 — LA restauration d'un lead archivé (fiche et lot) : écriture et
    chatter dans la même transaction (ALEA30), puis la prochaine étape.
    ``note`` : le texte du lot, sinon la ligne de restauration de la fiche.
    ASUP9 — refus 409 nommé (rien écrit) pour un absorbé ou un doublon ; le lot
    passe ``sur_refus(motif)`` et reçoit ``None`` au lieu du 409."""
    from django.db import transaction

    from core.conflit_etat import ConflitEtat
    if refus := refus_restauration_lead(lead):
        if sur_refus is None:
            raise ConflitEtat(refus)
        return sur_refus(refus)

    from . import activity
    from .cadence_filet import assurer_prochaine_etape_apres_succes

    lead.is_archived = False
    lead.archived_by = None
    lead.archived_at = None
    with transaction.atomic():
        lead.save(update_fields=['is_archived', 'archived_by', 'archived_at'])
        if note:
            activity.log_bulk_note(lead, user, note)
        else:
            activity.log_restore(lead, user)
    assurer_prochaine_etape_apres_succes(lead, user)
    return lead


def restaurer_lead_corbeille(element):
    """ASUP11 — restaurateur ``crm.lead`` de la corbeille commune : la garde d'ASUP9 (409 nommé), puis ``restore()``
    (ligne « restauré » et prochaine étape suivent, ASOC86) ; l'archivage n'est jamais touché."""
    from core.conflit_etat import ConflitEtat
    lead = Lead.all_objects.filter(pk=element.object_id, company_id=element.company_id).first()
    if lead is not None and (refus := refus_restauration_lead(lead)):
        raise ConflitEtat(refus)
    return lead.restore() if lead is not None else None


# ── L5F-048 — les étapes nommées de ``LeadViewSet.perform_update`` ───────────
# Appelées dans l'ordre par la vue, qui garde la transaction, la sortie de
# « Signé » et l'écriture bornée aux champs. Les imports restent paresseux :
# chaque nom se lit dans son module au moment de l'appel, comme avant.

# Ces étapes sortent de ``views.py`` : le journal garde son ancien nom.
_fiches_logger = logging.getLogger('apps.crm.views')


class ReportToucheEchoue(APIException):
    """ALEA30 — le report de la prochaine touche a échoué : la transaction
    (écriture du lead + chatter + report) est annulée, RIEN n'est écrit, et la
    réponse le dit explicitement (jamais un 200 sur un état divergent)."""
    status_code = 500
    default_detail = ('Le report de la prochaine étape a échoué : rien n’a '
                      'été enregistré. Réessayez.')
    default_code = 'report_touche_echoue'


def lire_heure_du_rappel(data, validated_data, parse_rappel):
    """``(brut_heure, quand_rappel)`` lus dans le corps ; 400 nommé sinon."""
    # CAD156 — « Je vous rappelle jeudi à 18 h » : l'HEURE promise au
    # téléphone n'avait aucun champ (`relance_date` est une date). Elle
    # passe par le MÊME chemin que le report d'une touche (date + heure →
    # `reporter_prochaine_touche`), sans second champ ni second système de
    # rappel (MRY10). `relance_heure` (HH:MM) n'est pas une colonne : lue
    # dans le corps, validée AVANT toute écriture, refus qui NOMME le champ.
    quand_rappel = None
    brut_heure = data.get('relance_heure') \
        if hasattr(data, 'get') else None
    brut_heure = (str(brut_heure or '')).strip()
    if brut_heure:
        date_rappel = validated_data.get('relance_date')
        if not date_rappel:
            raise DRFValidationError({'relance_heure': [(
                '« Heure du rappel » : choisissez d’abord la date de '
                'relance.')]})
        quand_rappel = parse_rappel(date_rappel.isoformat(), brut_heure)
        if quand_rappel is None:
            raise DRFValidationError({'relance_heure': [(
                f'« Heure du rappel » : « {brut_heure} » n’est pas une '
                'heure (HH:MM attendu).')]})
    return brut_heure, quand_rappel


#: L5F-067 — les champs d'un geste commercial, écrits par ``enregistrer_geste``.
GESTES = ('stage', 'owner', 'priorite', 'canal', 'tags', 'perdu',
          'motif_perte', 'relance_date')


def enregistrer_geste(lead, user, champs, *, ecrire=None):
    """L5F-067 — LA porte d'écriture d'un geste humain sur un lead (étape,
    responsable, priorité, canal, étiquettes, perdu et son motif, relance),
    que la fiche, l'action en masse ou l'assistant le demande.

    Signe l'écriture comme la fiche : auteur, date de modification, ``champs``
    marqués « saisis à la main » (AMET23). Puis enregistre les seules colonnes
    touchées, ou laisse ``ecrire`` le faire (le PATCH a son sérialiseur)."""
    from apps.records.provenance import marquer_saisie_humaine

    champs = list(champs)
    lead.updated_by = user
    if champs:
        marquer_saisie_humaine(lead, champs)
    if ecrire is not None:
        ecrire()
        return
    lead.save(update_fields=[
        *champs, 'updated_by', 'saisies_humaines', 'date_modification'])


def preparer_champs_ecrits(serializer, old, user, colonnes_derivees):
    """Ajuste les valeurs validées et rend les colonnes à écrire."""
    vd = serializer.validated_data
    # QJR583 — corriger la ville efface la ville de rattachement devenue
    # périmée (sinon l'ancienne ville continue de piloter productible,
    # PDF, transport). Une ville de rattachement envoyée avec la nouvelle
    # ville est gardée telle quelle.
    if ('ville' in vd and (vd['ville'] or '') != (old.ville or '')
            and old.ville_reference
            and ('ville_reference' not in vd
                 or vd['ville_reference'] == old.ville_reference)):
        vd['ville_reference'] = ''
    # QJR584 — le WhatsApp qui n'était qu'une copie du téléphone suit la
    # correction du téléphone ; un WhatsApp distinct n'est jamais touché.
    if 'telephone' in vd and 'whatsapp' not in vd:
        from .leads_doublons import normalize_phone
        if (old.whatsapp and normalize_phone(old.whatsapp)
                == normalize_phone(old.telephone)
                and normalize_phone(vd['telephone'])
                != normalize_phone(old.telephone)):
            vd['whatsapp'] = vd['telephone']
    # L5F-071 — rouvrir un lead perdu retire son motif, comme l'action en masse.
    if old.perdu and vd.get('perdu') is False and old.motif_perte:
        vd.setdefault('motif_perte', None)
    ecrits = set(vd.keys()) | serializer.colonnes_du_marqueur(vd)
    if user.company_id:
        ecrits.add('company')  # forcée côté serveur (TenantMixin)
    ecrits.add('updated_by')
    for source, derivee in colonnes_derivees.items():
        if source in ecrits:
            ecrits.add(derivee)
    return ecrits


def journaliser_modification(old, new_lead, user, best_effort):
    """Relecture, chatter, puis les effets secondaires non critiques."""
    from . import activity
    from .cadence_plan import sync_relance_activity
    from .fiche_funnel import _emit_stage_changed
    from .leads_premier_contact import maybe_set_first_contacted_at
    from .leads_score import recompute_lead_score

    # CRX25 — l'instance en mémoire peut porter des valeurs PÉRIMÉES
    # sur les champs NON écrits (une requête concurrente les a changés
    # entre la lecture et l'écriture) : on relit avant de journaliser,
    # sinon le chatter annoncerait un changement qui n'a jamais été
    # persisté — et la réponse renverrait au client un état qui n'est
    # pas celui de la base.
    new_lead.refresh_from_db()
    activity.log_changes(old, new_lead, user)
    best_effort('relance', sync_relance_activity,
                new_lead, user)
    # FG28 — Pose first_contacted_at à la première sortie de NEW.
    best_effort('premier contact', maybe_set_first_contacted_at,
                old, new_lead)
    # QJ6 — Recalcule et persiste le score après chaque mise à jour.
    best_effort('score', recompute_lead_score, new_lead)
    # NTCRM12 — édition manuelle de l'étape depuis l'écran lead.
    best_effort('étape', _emit_stage_changed, new_lead, old.stage,
                new_lead.stage, user)


def reporter_touche_du_patch(old, new_lead, validated_data, quand_rappel, user):
    """Reporte la prochaine touche quand le PATCH a déplacé le rappel."""
    from .cadence_plan import reporter_prochaine_touche

    # MRY10 — UN SEUL système de rappel. Le rival historique
    # (`CallLogPopover`, qui PATCHe `relance_date` seul) reste
    # fonctionnel : sur un lead à cadence active, ce PATCH est traité
    # comme un report de la prochaine touche, sinon les deux dates
    # divergeraient dès le premier appel — exactement ce que
    # l'invariant de `sync_relance_activity` interdit.
    # CAD156 — une HEURE saisie reporte la touche même si la date ne
    # change pas (« toujours jeudi, mais à 18 h »).
    if quand_rappel is not None or (
            'relance_date' in validated_data
            and new_lead.relance_date
            and new_lead.relance_date != old.relance_date):
        try:
            reporter_prochaine_touche(
                new_lead, user,
                quand_rappel or new_lead.relance_date)
        except Exception as exc:
            _fiches_logger.warning(
                'ALEA30: report de touche échoué sur le lead #%s — '
                'PATCH annulé', new_lead.pk, exc_info=True)
            raise ReportToucheEchoue() from exc


def _rappel_subvention_apres_patch(old, new_lead, user):
    # AGR522 — au passage à « accordé » (approbation préalable FDA), une
    # étape MANUELLE datée rappelle le délai de 3 mois (interne, hors
    # gabarit). Best-effort : jamais bloquant pour l'enregistrement.
    # ACRM45 — et quand le statut QUITTE « accordé », l'étape est
    # annulée (même point d'entrée, clé stable ``rappel_fda``).
    accorde = Lead.DossierSubvention.ACCORDE
    if ((new_lead.dossier_subvention == accorde
         and (old.dossier_subvention != new_lead.dossier_subvention
              or old.dossier_subvention_le
              != new_lead.dossier_subvention_le))
            or (old.dossier_subvention == accorde
                and new_lead.dossier_subvention != accorde)):
        from .cadence_filet import poser_rappel_subvention
        try:
            poser_rappel_subvention(new_lead, user)
        except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
            _fiches_logger.warning('AGR522: rappel FDA non posé (lead #%s)',
                                   new_lead.pk, exc_info=True)


def _decision_a_plusieurs_apres_patch(old, new_lead, user):
    # CIQ513 — « Qui décide » noté au téléphone (conjoint/famille,
    # associé/direction, propriétaire tiers) pose l'étiquette « Décision à
    # plusieurs » (même effet que les réponses de touche). Idempotent ;
    # repasser à « seul » ne retire rien. Jamais bloquant.
    if old.decideur != new_lead.decideur:
        from .cadence_reponses import poser_decision_a_plusieurs_depuis_decideur
        try:
            poser_decision_a_plusieurs_depuis_decideur(
                new_lead, user)
        except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
            _fiches_logger.warning('CIQ513: étiquette non posée (lead #%s)',
                                   new_lead.pk, exc_info=True)


def _playbooks_apres_patch(old, new_lead):
    # AGR525 — la pompe passe au butane sur un agricole déjà contacté :
    # la tâche FDA apparaît pour les étapes atteintes (idempotent).
    if (old.pompe_alim_actuelle != new_lead.pompe_alim_actuelle
            and new_lead.pompe_alim_actuelle == 'butane'):
        from .fiche_funnel import rattraper_playbooks_pompe
        try:
            rattraper_playbooks_pompe(new_lead)
        except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
            _fiches_logger.warning('AGR525: tâche FDA non générée (lead #%s)',
                                   new_lead.pk, exc_info=True)
    # CIQ517 — un commercial/industriel déjà contacté passe en MT, en
    # régularisation 82-21 ou veut revendre : la tâche « raccordement et
    # autorisations du site » apparaît (idempotent, comme AGR525).
    if any(getattr(old, champ) != getattr(new_lead, champ)
           for champ in ('tension_raccordement', 'regularisation_8221',
                         'objectif_projet')):
        from .fiche_funnel import rattraper_playbooks_8221
        try:
            rattraper_playbooks_8221(new_lead)
        except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
            _fiches_logger.warning('CIQ517: tâche 82-21 non générée (lead #%s)',
                                   new_lead.pk, exc_info=True)


def _identite_client_apres_patch(old, new_lead, ecrits, user):
    # QJR590 — une correction d'identité du lead suit sur SA fiche Client
    # (imprimée sur le PDF) tant que celle-ci n'a pas divergé à la main.
    # CIQ403 — un client ENTREPRISE suit aussi son identité légale.
    if ecrits & {'nom', 'prenom', 'email', 'telephone', 'adresse',
                 'ville', 'societe', 'fonction_contact', 'ice', 'rc',
                 'if_fiscal', 'adresse_siege', 'tva_recuperable'}:
        from .clients_identite import synchroniser_identite_client
        try:
            synchroniser_identite_client(new_lead, old, user)
        except Exception:  # noqa: BLE001 — jamais bloquant pour le lead (D-ENF22-BLE001)
            _fiches_logger.warning(
                'QJR590: synchronisation client échouée (lead #%s)',
                new_lead.pk, exc_info=True)


def effets_apres_modification(old, new_lead, ecrits, user):
    """Les effets best-effort joués APRÈS la transaction, dans cet ordre."""
    _rappel_subvention_apres_patch(old, new_lead, user)
    _decision_a_plusieurs_apres_patch(old, new_lead, user)
    _playbooks_apres_patch(old, new_lead)
    _identite_client_apres_patch(old, new_lead, ecrits, user)
    # ACVI31 — bascules perdu, opposition, réouverture et responsable.
    appliquer_bascules_fiche(old, new_lead, user)


def journaliser_interaction(lead, user, kind, body, outcome, quand):
    """FG30 — écrit l'appel / l'e-mail / le WhatsApp au chatter (L5F-050)."""
    # ALEA30 — l'interaction, le premier contact et le report de la
    # touche forment UNE transaction : un report en panne n'écrit rien
    # (avant : chatter écrit puis 500, touche jamais déplacée).
    from django.db import transaction

    from . import activity
    from .cadence_plan import reporter_prochaine_touche
    from .leads_premier_contact import marquer_premier_contact
    with transaction.atomic():
        act = activity.creer_activite(
            lead=lead,
            company=lead.company,
            kind=kind,
            body=body or None,
            outcome=outcome,
            user=user,
        )
        # FG28/MRY19 — tout contact direct = première prise de contact,
        # posée par LA source unique. Aucune chaîne d'étape ici.
        marquer_premier_contact(lead)
        if quand is not None:
            try:
                reporter_prochaine_touche(lead, user, quand)
            except Exception as exc:
                _fiches_logger.warning(
                    'ALEA30: report de touche échoué sur le lead #%s — '
                    'interaction annulée', lead.pk, exc_info=True)
                raise ReportToucheEchoue() from exc
    return act


def refuser_perdu_dans_interaction(data):
    """L5F-068 — « Perdu » n'est pas une étape : il a son geste sur la fiche
    (motif obligatoire, arrêt des relances). 400 sous le champ envoyé."""
    etape = data.get('stage')
    champ = ('perdu' if data.get('perdu') else 'stage'
             if isinstance(etape, str) and etape.strip().lower() == 'perdu'
             else None)
    if champ:
        raise DRFValidationError({champ: [
            "« Perdu » ne s'enregistre pas avec un échange : utilisez le geste "
            '« Perdu » de la fiche.']})


def refuser_relance_si_suivi_actif(lead):
    """L5F-068 — même règle que l'action en masse (CAD49) : avec une relance à
    faire, la date vient du plan. 409 sous ``relance_date`` (le corps est
    conforme, c'est l'état du lead qui refuse), vers « Reporter »."""
    from .leads_socle import MOTIF_BULK_CADENCE_ACTIVE, leads_avec_cadence_active
    if leads_avec_cadence_active(lead.company, [lead.pk]):
        raise ConflitEtat({'relance_date': [
            MOTIF_BULK_CADENCE_ACTIVE[0].upper() + MOTIF_BULK_CADENCE_ACTIVE[1:] + '.']})


def lead_valider_perdu(serializer, attrs):
    """L5F-018 — règle de ``LeadSerializer.validate`` : motif de perte."""
    # MRY22 — MOTIF DE PERTE OBLIGATOIRE. « Perdu sans raison » est la
    # ligne qui ne sert à personne : elle sort le lead du pipeline sans
    # rien apprendre, et le KPI « perdus avec motif » (MRY21) ne peut plus
    # rien dire. Un motif déjà posé sur l'instance suffit (on ne redemande
    # pas un motif à qui ne fait que re-cocher la case).
    if attrs.get('perdu') is True:
        motif = (attrs.get('motif_perte')
                 or getattr(serializer.instance, 'motif_perte', None) or '')
        if not str(motif).strip():
            # ÉTAT (motif déjà posé sur l'instance ?) : 409, le schéma ne
            # peut pas le dire. ``useLeadDraft`` lit 400 et 409 pareil.
            raise ConflitEtat(
                {'motif_perte': ['Motif de perte obligatoire.']})


def lead_valider_etape(serializer, attrs, *, undo, confirme_recul):
    """L5F-018 — règle de ``LeadSerializer.validate`` : changement d'étape."""
    # Garde funnel côté serveur (aligné sur la règle bulk _bulk_stage_allowed):
    # en MISE À JOUR, un lead perdu ne change pas d'étape, et un recul dans
    # l'entonnoir doit être EXPLICITEMENT assumé (Froid = parking, jamais
    # une régression : _bulk_stage_allowed l'autorise déjà des deux côtés).
    if serializer.instance is not None and 'stage' in attrs:
        from .fiche_funnel import _bulk_stage_allowed
        current = serializer.instance.stage
        target = attrs['stage']
        if target != current:
            # Verrou du lead perdu : il PRÉCÈDE toute échappatoire — ni
            # ``undo`` ni ``confirme_recul`` ne le déverrouillent.
            if serializer.instance.perdu:
                raise ConflitEtat(
                    {'stage': ['Lead perdu — étape non modifiable.']})
            if not _bulk_stage_allowed(current, target):
                # DEUX échappatoires, et deux seulement :
                # LB39 — l'annulation, validée serveur, du dernier
                # changement d'étape de ce lead (le toast « Annuler » de
                # VX95 PATCHait en arrière et se prenait un 400
                # systématique — l'undo était mort en production) ;
                # ordre fondateur 2026-08-01 — la confirmation humaine
                # explicite d'un recul volontaire (le client a montré une
                # boîte nommant le lead et les deux étapes). Sans l'un des
                # deux, un recul nu reste un 400 : le refus par défaut est
                # inchangé, c'est la seule manière d'empêcher un
                # glisser-déposer maladroit de défaire un pipeline.
                if not (confirme_recul
                        or (undo and serializer._undo_of_last_stage_change(current, target))):
                    raise ConflitEtat(
                        {'stage': ["On ne recule pas une étape."]})
            # ACVI9 — le Froid passe par ``parquer_lead`` (voir ``update``),
            # raison exigée ; annuler un mouvement ne parque pas.
            from . import stages as stage_mod
            if target == stage_mod.COLD and not (
                    undo and serializer._undo_of_last_stage_change(current, target)):
                from .fiche_funnel import REFUS_FROID_FICHE_SIGNEE, refus_mise_au_froid
                if current == stage_mod.SIGNED:
                    raise ConflitEtat({'stage': [REFUS_FROID_FICHE_SIGNEE]})
                raison = (serializer.initial_data or {}).get('parc_raison')
                refus = refus_mise_au_froid(serializer.instance, raison)
                if refus:
                    raise ConflitEtat({'parc_raison': [refus]})
                serializer._parc_raison = raison
            # L5F-274 — annuler un passage au Froid rend aussi le parcage
            # d'avant (voir ``update``) ; une sortie ordinaire le garde.
            serializer._froid_annule = (
                undo and current == stage_mod.COLD
                and serializer._undo_of_last_stage_change(current, target))


def lead_valider_gps(serializer, attrs):
    """L5F-018 — règle de ``LeadSerializer.validate`` : GPS jamais écrasé à vide."""
    # ORDRE FONDATEUR (24/08/2026) — le GPS ne doit JAMAIS être écrasé ni
    # supplanté par l'adresse. Le Lead Workspace (LW9, draftCore.js) ne
    # PATCH déjà que les clés réellement modifiées (dirty keys) — éditer
    # l'adresse seule n'envoie donc jamais gps_lat/gps_lng. Ce garde est
    # une DÉFENSE EN PROFONDEUR pour tout AUTRE appelant (import, script,
    # futur écran) : une mise à jour qui n'apporte pas de nouvelles
    # coordonnées EXPLICITES (vide/nulle) ne doit jamais effacer un GPS
    # déjà posé sur ce lead.
    # 08/09/2026 (relevé fondateur) — la garde bloquait AUSSI l'humain :
    # impossible d'EFFACER un GPS depuis le formulaire alors qu'on peut
    # le MODIFIER. L'écran envoie ``effacer_gps: true`` quand
    # l'utilisateur vide explicitement les champs : ce geste-là passe ;
    # tout autre appelant (import, script, webhook) reste protégé.
    effacer_gps = bool((serializer.initial_data or {}).get('effacer_gps'))
    if serializer.instance is not None and not effacer_gps:
        for gps_field in ('gps_lat', 'gps_lng'):
            if (gps_field in attrs and attrs[gps_field] in (None, '')
                    and getattr(serializer.instance, gps_field) is not None):
                attrs.pop(gps_field)
