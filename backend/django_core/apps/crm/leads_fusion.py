"""Fusion de leads (SPL22, extrait de crm/services.py : déplacement pur).

Module de type (a) de la scission : il n'importe ni ``.services`` ni un
module racine ; ``services`` réexporte ce qu'il faut (façade).
"""
import logging

from apps.records.provenance import ecrire_si_libre

from core.user_display import nom_affiche

from .cadence_filet import assurer_prochaine_etape_apres_succes
from .leads_doublons import _MERGE_FILL_FIELDS, _est_vide
from .leads_score import recompute_lead_score
from .models import Lead, LeadActivity, RelanceEtape
from .activity import creer_activite

logger = logging.getLogger(__name__)


#: Le motif porté par une touche que la FUSION retire du plan. Statut
#: ANNULEE (CKP1 : annulation MOTEUR, jamais un saut humain) — sans quoi la
#: fusion compterait autant de manquements d'adhérence que de touches.
FUSION_TOUCHE_NOTE = 'annulée — fusion de fiches'
NOTE_FUSION = '[Fusionné dans le lead #'  # ASUP9 — relu par la garde de restauration du lead


#: La définition unique d'une touche ouverte, lue aussi en lot par l'aperçu.
RELANCE_OUVERTE = {'statut': RelanceEtape.Statut.A_FAIRE}


def relances_ouvertes_de(lead):
    """Les touches encore À FAIRE d'un lead (l'aperçu et la fusion comptent
    la même chose — jamais deux définitions)."""
    return lead.relance_etapes.filter(**RELANCE_OUVERTE)


def reprendre_relances_apres_fusion(absorbed, survivor, user):
    """CAD106 — les relances SUIVENT le dossier quand deux fiches fusionnent.

    `merge_leads` déplaçait devis, chantiers, activités, pièces jointes et
    historique — et pas une seule relance. Les touches ouvertes restaient
    accrochées à une fiche ARCHIVÉE, donc invisibles dans la file (qui exclut
    les archivés), jamais passées en « annulée », et rien ne reposait de
    prochaine étape sur la survivante. Le cas est garanti d'arriver : le
    nouveau lead venait justement d'être privé de cadence par la garde
    « doublon ».

    Ce qu'on fait, et POURQUOI pas un simple déplacement : la survivante a
    souvent DÉJÀ une cadence active, et CADX interdit deux cadences en
    parallèle sur un lead. Les touches ouvertes de l'absorbée sont donc
    CLOSES en ANNULÉE avec le motif « fusion » — elles ne comptent alors
    comme un manquement nulle part (CKP1) — puis le FILET garantit à la
    survivante une prochaine étape, exactement comme à la reprise d'un lead
    dé-perdu (`unset_perdu`).

    Rend le nombre de touches retirées du plan de l'absorbée.
    """
    from django.utils import timezone

    ouvertes = list(relances_ouvertes_de(absorbed))
    if ouvertes:
        RelanceEtape.objects.filter(
            pk__in=[e.pk for e in ouvertes],
        ).update(statut=RelanceEtape.Statut.ANNULEE,
                 note=FUSION_TOUCHE_NOTE, traite_par=None,
                 traite_le=timezone.now())
        absorbed.relance_date = None
        absorbed.save(update_fields=['relance_date'])
    if survivor.ne_plus_contacter:  # ACVI21 — jamais de filet sur une opposée.
        return len(ouvertes)
    # QJ-INVARIANT — la survivante ne reste jamais sans prochaine étape.
    # Best-effort : une fusion n'échoue pas sur un filet.
    try:
        assurer_prochaine_etape_apres_succes(survivor, user)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning(
            'CAD106: filet non posé après fusion (lead #%s)',
            getattr(survivor, 'pk', '?'), exc_info=True)
    return len(ouvertes)


def _transferer_calepinages_apres_fusion(absorbed, survivor, user):
    """ACAL177 — fait suivre les calepinages de l'absorbé au survivant.

    Appel DIRECT du service ``apps.calepinage.services.liens.transferer_lead``
    (même patron que ``update_installation_lead`` : transactionnel, pas
    d'événement), import FONCTION-LOCAL (frontière inter-apps : jamais un
    modèle de calepinage). Sous-bloc ``atomic`` (savepoint) : un échec annule
    le seul transfert, la fusion continue, et le chatter du survivant le dit.
    """
    from django.db import transaction

    try:
        from apps.calepinage.services.liens import transferer_lead

        with transaction.atomic():
            transferer_lead(survivor.company, de_lead_id=absorbed.pk,
                            vers_lead_id=survivor.pk, user=user)
    except Exception:  # noqa: BLE001 — la fusion ne casse jamais ici (D-ENF22-BLE001)
        logger.exception(
            'ACAL177 : calepinages du lead #%s non transférés vers #%s',
            absorbed.pk, survivor.pk)
        creer_activite(
            company=survivor.company, lead=survivor, user=user,
            kind=LeadActivity.Kind.NOTE,
            body=(f'Fusion : les calepinages du lead #{absorbed.pk} n\'ont '
                  'pas pu être rattachés à cette fiche — rattachez-les depuis '
                  'le module Calepinage.'))


def raison_refus_suppression(lead):
    """ACAL177 — LA garde de corbeille d'un lead, écrite UNE fois.

    Sert les DEUX chemins de suppression (``LeadViewSet.destroy`` et
    l'opération en masse ``delete``). Rend ``None`` si le lead peut partir en
    corbeille, sinon un dict ``{detail, [calepinages]}`` (corps du 409) :

    * des devis liés : on n'orpheline jamais de pièces financières ;
    * un calepinage OUVERT (non archivé) : refus qui le NOMME. Un calepinage
      archivé ne bloque pas.
    """
    if lead.devis.exists():
        return {'detail': "Ce lead a des devis liés. Supprimer le lead "
                          "détacherait ces pièces — archivez-le plutôt."}
    from apps.calepinage.selectors import calepinages_ouverts_du_lead

    ouverts = calepinages_ouverts_du_lead(lead.company, lead.pk)
    if ouverts:
        premier = ouverts[0]
        titre = (getattr(premier, 'titre', '') or '').strip() or 'sans titre'
        return {
            'detail': (f'Ce lead porte le calepinage « {titre} » '
                       f'(#{premier.pk}) : archivez-le d\'abord ou ouvrez-le '
                       'depuis le module Calepinage'),
            'calepinages': [c.pk for c in ouverts],
        }
    return None


def _nom_fiche_client(client):
    """ACRM40 — « Nom Prénom (#id) » d'une fiche client, pour la note."""
    nom = f"{client.nom or ''} {client.prenom or ''}".strip() or 'Client'
    return f'{nom} (#{client.pk})'


def stage_apres_fusion(leads):
    """ACVI33 — l'étape que le survivant porte après la fusion : la plus avancée
    du groupe, dans l'ordre de STAGES.py (Froid est un parking, sous NEW). Lue
    par la fusion et par son aperçu."""
    from .fiche_funnel import _rang_funnel
    return max((lead.stage for lead in leads), key=_rang_funnel)


def _tracer_opposition_apres_fusion(survivor, others, oppose, champs_ecrits):
    """ACVI21 — après l'étape 6 : sous les identifiants complétés. D-ACVI-6 — un
    contact comblé sur un survivant déjà opposé porte aussi l'opposition ; sans
    contact neuf, rien de neuf à inscrire au registre. L'absorbé opposé garde
    l'opposition sous SES identifiants (ceux que le survivant ne reprend pas) ;
    un contact déjà tracé n'est pas réinscrit."""
    from .cadence_reponses import tracer_opposition_registre
    from .leads_doublons import empreintes_contact

    contact_comble = champs_ecrits & {'email', 'telephone', 'whatsapp'}
    if oppose or (survivor.ne_plus_contacter and contact_comble):
        tracer_opposition_registre(survivor, source='fusion de fiches')
    if not oppose:
        return
    deja = empreintes_contact(
        survivor.email, survivor.telephone, survivor.whatsapp)
    for absorbed in others:
        propres = empreintes_contact(
            absorbed.email, absorbed.telephone, absorbed.whatsapp)
        if absorbed.ne_plus_contacter and propres - deja:
            tracer_opposition_registre(absorbed, source='fusion de fiches')
            deja |= propres


class FusionRefusee(Exception):
    """La fiche gardée n'est plus active (archivée ou à la corbeille)."""


def merge_leads(survivor, others, user):
    """Fusionne `others` dans `survivor` SANS perte de données. Déplace devis,
    activités, pièces jointes, historique et chantiers ; complète les champs
    vides du survivant ; archive les leads absorbés avec une note. Ne laisse
    JAMAIS un devis/chantier orphelin. Tout est transactionnel.
    """
    from django.contrib.contenttypes.models import ContentType
    from django.db import transaction
    from django.utils import timezone

    from .cadence_plan import arreter_cadence
    from .cadence_reponses import MOTIF_NE_PLUS_CONTACTER, _marquer_lead_ne_plus_contacter

    others = [o for o in others if o.pk != survivor.pk
              and o.company_id == survivor.company_id]
    if not others:
        return survivor

    ct = ContentType.objects.get_for_model(Lead)
    relances_reprises = 0
    oppose = False
    # ACRM40 (C-ACRM-035) — les fiches client DISTINCTES rencontrées : le
    # survivant garde la sienne, les devis de l'autre restent sur l'autre.
    deux_clients = []
    with transaction.atomic():
        # ENF15 — verrou des fiches fusionnées (ordre de clé primaire : pas
        # d'interblocage) : deux fusions simultanées ne s'écrasent plus la note.
        list(Lead.objects.select_for_update()
             .filter(pk__in=[survivor.pk] + [o.pk for o in others])
             .order_by('pk').values_list('pk', flat=True))
        # ACVI34 — l'instance a été lue AVANT le verrou : relue, et l'écriture
        # finale bornée aux champs comblés (patron CRX25).
        survivor.refresh_from_db()
        # Incident du 07/12/2026 (Ali Moulay) : deux personnes ont fusionné
        # les mêmes doublons en sens inverse — la seconde fusion gardait une
        # fiche que la première venait d'archiver, et les DEUX fiches ont fini
        # archivées. Une fiche archivée ne peut plus être la fiche gardée.
        if survivor.is_archived or survivor.is_deleted:
            par = nom_affiche(survivor.archived_by) if survivor.archived_by_id else ''
            raise FusionRefusee(
                f"La fiche « {survivor.nom} » (#{survivor.pk}) est déjà "
                f"archivée{(' par ' + par) if par else ''}, probablement "
                "parce qu'elle vient d'être fusionnée dans une autre fiche. "
                "Rechargez la page et ouvrez la fiche restée active.")
        champs_ecrits = {'date_modification'}
        for absorbed in others:
            if (survivor.client_id and absorbed.client_id
                    and survivor.client_id != absorbed.client_id):
                deux_clients.append((
                    absorbed.client,
                    list(absorbed.devis.filter(client_id=absorbed.client_id)
                         .order_by('pk').values_list('reference', flat=True))))
            # 1) Devis → survivant (related_name='devis').
            absorbed.devis.update(lead=survivor)
            # 2) Chantiers liés au lead → survivant (FK SET_NULL, on réassigne).
            try:
                from apps.installations.selectors import (
                    update_installation_lead,
                )
                update_installation_lead(absorbed, survivor)
            except Exception:
                logger.warning('%s : échec ignoré (dégradé)', 'merge_leads', exc_info=True)
            # 2 bis) ACAL177 — les CALEPINAGES suivent le dossier (D06-T04).
            # Savepoint : un transfert qui échoue ne casse jamais la fusion,
            # mais il est tracé (journal + note au chatter du survivant).
            _transferer_calepinages_apres_fusion(absorbed, survivor, user)
            # 2 ter) ACVI22 — le survivant porte la visite dont il affiche la date.
            from apps.visites.services import rattacher_visites_au_lead
            rattacher_visites_au_lead(absorbed, survivor)
            for enfants in (absorbed.appointments, absorbed.points_contact,
                            absorbed.booking_links, absorbed.questionnaire_liens):
                enfants.update(lead=survivor)
            # 3) Activités + pièces jointes génériques → survivant.
            try:
                from apps.records.models import Activity, Attachment
                Activity.objects.filter(
                    content_type=ct, object_id=absorbed.id).update(
                    object_id=survivor.id)
                Attachment.all_objects.filter(  # corbeille comprise (DT-08)
                    content_type=ct, object_id=absorbed.id).update(
                    object_id=survivor.id)
            except Exception:
                logger.warning('%s : échec ignoré (dégradé)', 'merge_leads', exc_info=True)
            # 4) Historique chatter → survivant.
            LeadActivity.objects.filter(lead=absorbed).update(lead=survivor)
            # ACVI21 — l'opposition d'un absorbé suit la personne, AVANT le filet.
            if absorbed.ne_plus_contacter:
                oppose = True
                _marquer_lead_ne_plus_contacter(survivor, user)
                arreter_cadence(survivor, user=user, motif=MOTIF_NE_PLUS_CONTACTER)
            # 4 bis) CAD106 — les RELANCES suivent le dossier : les touches
            # ouvertes de l'absorbée sortent de son plan (annulées « fusion »,
            # donc jamais comptées comme des manquements) et le filet garantit
            # une prochaine étape à la survivante.
            relances_reprises += reprendre_relances_apres_fusion(
                absorbed, survivor, user)
            # 5) Client : adopter celui de l'absorbé si le survivant n'en a pas.
            if not survivor.client_id and absorbed.client_id:
                survivor.client = absorbed.client
                champs_ecrits.add('client')
            # 6) Compléter les champs VIDES du survivant — ACRM13 : vide au
            # sens de ``_est_vide`` (un 0 saisi du survivant SURVIT).
            for field in _MERGE_FILL_FIELDS:
                cur = getattr(survivor, field, None)
                if _est_vide(survivor, field, cur):
                    val = getattr(absorbed, field, None)
                    if not _est_vide(absorbed, field, val):
                        # AMET21 — une clé SAISIE du survivant n'est jamais remplacée.
                        if ecrire_si_libre(survivor, field, val, user=user):
                            champs_ecrits.add(field)
            # 7) Fusionner les tags (union).
            tags = set()
            for src in (survivor, absorbed):
                for t in (src.tags or '').split(','):
                    t = t.strip()
                    if t:
                        tags.add(t)
            if tags:
                survivor.tags = ', '.join(sorted(tags))[:500]
                champs_ecrits.add('tags')
            # 8) Archiver l'absorbé (jamais supprimé).
            absorbed.is_archived = True
            absorbed.archived_by = user
            absorbed.archived_at = timezone.now()
            absorbed.note = ((absorbed.note or '') +
                             f'\n{NOTE_FUSION}{survivor.id} '
                             f'par {nom_affiche(user) or "?"}]').strip()
            absorbed.save()
            creer_activite(
                company=survivor.company, lead=survivor, user=user,
                kind=LeadActivity.Kind.NOTE,
                body=(f"Fusion : lead « {absorbed.nom} {absorbed.prenom or ''} »"
                      f" (#{absorbed.id}) absorbé dans cette fiche."))
        # ACRM40 — DEUX fiches client pour une même personne : la fusion le
        # DIT (chatter du survivant + ``survivor._clients_distincts`` que la
        # vue rend) ; la fusion des clients reste un geste humain (outil de
        # fusion de clients, NTDATA18) — jamais automatique.
        survivor._clients_distincts = []
        if deux_clients:
            gardee = survivor.client
            survivor._clients_distincts = [gardee.pk] + [
                client.pk for client, _refs in deux_clients]
            for client, refs in deux_clients:
                devis_txt = (f"devis {', '.join(refs)} rattachés" if refs
                             else 'aucun devis rattaché')
                creer_activite(
                    company=survivor.company, lead=survivor, user=user,
                    kind=LeadActivity.Kind.NOTE,
                    body=(f'Deux fiches client pour ce lead : '
                          f'{_nom_fiche_client(gardee)} (gardée) et '
                          f'{_nom_fiche_client(client)} ({devis_txt}) — à '
                          'fusionner (outil de fusion des clients).'))
        for source, derivee in (('telephone', 'phone_normalise'),
                                ('email', 'email_normalise'),
                                ('whatsapp', 'whatsapp_normalise')):
            if source in champs_ecrits:
                champs_ecrits.add(derivee)
        survivor.save(update_fields=champs_ecrits)
        # ACVI33 — l'étape la plus avancée du groupe, par le point de passage
        # canonique (émission de ``lead_stage_changed``, crochet SIGNED).
        cible = stage_apres_fusion([survivor, *others])
        if cible != survivor.stage:
            from . import activity
            from .fiche_funnel import appliquer_stage_lead
            ancienne = survivor.stage
            appliquer_stage_lead(survivor, cible, user=user)
            activity.log_bulk_change(survivor, user, 'stage', ancienne, cible)
        _tracer_opposition_apres_fusion(survivor, others, oppose, champs_ecrits)
    if relances_reprises and not survivor.ne_plus_contacter:
        # CAD106 — la fusion DIT ce qu'elle a fait des relances : sans cette
        # ligne, des touches disparaissaient du plan sans un mot.
        creer_activite(
            company=survivor.company, lead=survivor, user=user,
            kind=LeadActivity.Kind.NOTE,
            body=(f'Fusion : {relances_reprises} relance(s) reprise(s) — '
                  'les touches des fiches absorbées sont retirées de leur '
                  'plan et le suivi continue sur cette fiche.'))
    # CRX33 — l'étape 6 complète les champs VIDES du survivant depuis les
    # absorbés (téléphone, e-mail, ville, facture, orientation…) : autant de
    # composantes du score. Sans ce recalcul, le survivant gardait le score
    # d'AVANT la fusion — une fiche enrichie restait « froide », et le badge
    # comme le tri mentaient jusqu'à la prochaine édition manuelle.
    recompute_lead_score(survivor)
    return survivor
