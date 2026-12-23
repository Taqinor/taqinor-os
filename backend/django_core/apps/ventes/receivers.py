"""Récepteurs d'événements métier (M6).

Abonne ``ventes`` aux événements du bus ``core.events`` exposés par d'autres
apps/la fondation, pour réagir à un changement d'état sans import direct.
Câblé au démarrage par ``VentesConfig.ready()``.
"""
import logging

from celery.signals import task_prerun
from django.core.signals import request_started
from django.db.models.signals import post_save
from django.dispatch import receiver

from core.events import (
    calepinage_simule, chantier_annule, devis_accepted, devis_refused, devis_sent,
    effet_rejete, payment_captured,
)

from .domain.suivi import on_devis_refused, on_devis_sent, on_lead_enregistre
from .quote_engine.montants import reinitialiser_regles

# ADEV97 (L3 lien public) — fin de vie automatique du lien public : refus,
# remplacement par une nouvelle version, lead perdu (``post_save`` de
# ``crm.Lead`` par RÉFÉRENCE PARESSEUSE : aucun import du modèle CRM).
# FIX-MOTEUR (audit Fable L3) — les drapeaux de règles du rendu (ContextVar de
# ``quote_engine/montants``) repartent des règles courantes à chaque requête et
# à chaque tâche Celery : jamais hérités du devis rendu juste avant.
request_started.connect(reinitialiser_regles, dispatch_uid='ventes_regles_rendu_requete')
task_prerun.connect(reinitialiser_regles, dispatch_uid='ventes_regles_rendu_tache')
devis_refused.connect(
    on_devis_refused, dispatch_uid='ventes_revoquer_lien_on_devis_refused')
# Décision de Reda du 20/12/2026 — la version remplacée perd son lien à
# l'ENVOI (ou l'acceptation) de la nouvelle, plus à la révision.
devis_sent.connect(
    on_devis_sent, dispatch_uid='ventes_revoquer_lien_on_devis_sent')
devis_accepted.connect(
    on_devis_sent, dispatch_uid='ventes_revoquer_lien_on_devis_accepted')
post_save.connect(
    on_lead_enregistre, sender='crm.Lead',
    dispatch_uid='ventes_revoquer_lien_on_lead_perdu')


def _sur_calepinage_simule(sender, calepinage=None, company_id=None, **kwargs):
    """Fondateur 04/12/2026 (D1) — une simulation enregistrée remet en file
    l'écrêtage de l'onduleur vendu de chaque devis que porte ce calepinage.
    Ne lève jamais (le calcul est déjà rangé côté calepinage)."""
    try:
        from apps.calepinage.selectors_devis import devis_ids_du_calepinage
        from .domain.ecretage_onduleur import mettre_en_file
        for devis_id in devis_ids_du_calepinage(calepinage):
            mettre_en_file(devis_id, company_id)
    except Exception:  # noqa: BLE001 — un abonné ne casse jamais la simulation (D-ENF22-BLE001)
        logging.getLogger(__name__).warning(
            'écrêtage onduleur : mise en file ratée', exc_info=True)


calepinage_simule.connect(_sur_calepinage_simule, dispatch_uid='ventes_ecretage_onduleur_simule')


def _sur_calepinage_simule_batterie(sender, calepinage=None, company_id=None, **kwargs):
    """D-ACAL-311 (lot 69, C2) — une simulation rangée rafraîchit, après validation de
    la transaction, l'étude des BROUILLONS que porte ce calepinage : un PDF de
    brouillon n'imprime jamais l'ancien bilan batterie. Les devis envoyés ou signés
    ne sont jamais touchés. Ne lève jamais."""
    try:
        from django.db import transaction

        from apps.calepinage.selectors_devis import devis_ids_du_calepinage
        from .domain.etudes import rafraichir_batterie_des_brouillons
        ids = list(devis_ids_du_calepinage(calepinage) or ())
        if ids and company_id:
            transaction.on_commit(lambda: rafraichir_batterie_des_brouillons(ids, company_id))
    except Exception:  # noqa: BLE001 — un abonné ne casse jamais la simulation (D-ENF22-BLE001)
        logging.getLogger(__name__).warning(
            'batterie des brouillons : rafraîchissement raté', exc_info=True)


calepinage_simule.connect(_sur_calepinage_simule_batterie, dispatch_uid='ventes_batterie_brouillons_simule')


def _sur_calepinage_simule_conception(sender, calepinage=None, company_id=None, **kwargs):
    """D-ACAL-324 — sans batterie, le bilan de la simulation fait foi aussi sur la fiche du lead :
    après validation de la transaction, la conception qui ne l'a pas lu est relancée. Ne lève jamais."""
    try:
        from django.db import transaction

        from .conception.receivers import suivre_la_simulation
        calepinage_id, lead_id = getattr(calepinage, 'pk', None), getattr(calepinage, 'lead_id', None)
        if company_id and calepinage_id and lead_id:
            transaction.on_commit(lambda: suivre_la_simulation(company_id, calepinage_id, lead_id), robust=True)
    except Exception:  # noqa: BLE001 — un abonné ne casse jamais la simulation (D-ENF22-BLE001)
        logging.getLogger(__name__).warning(
            'conception du lead : suivi de la simulation raté', exc_info=True)


calepinage_simule.connect(_sur_calepinage_simule_conception, dispatch_uid='ventes_conception_bilan_simule')


def _vider_catalogue_ci_pret(sender, instance, **kwargs):
    """CAD177 (nocturne e2e CIQ127) — « catalogue C&I prêt » (ALEA50, cache
    5 min par société) : un article ou des forfaits C&I enregistrés le rendent
    périmé TOUT DE SUITE. Sans cela l'administrateur tarifait ses postes et le
    bouton « Devis automatique » restait désactivé jusqu'à 5 min (« 11 postes
    sans prix »). Références paresseuses : aucun import des modèles."""
    from django.core.cache import cache

    from .selectors import CLE_CATALOGUE_CI
    if getattr(instance, 'company_id', None):
        cache.delete(CLE_CATALOGUE_CI % instance.company_id)


post_save.connect(_vider_catalogue_ci_pret, sender='stock.Produit',
                  dispatch_uid='ventes_catalogue_ci_pret_produit')
post_save.connect(_vider_catalogue_ci_pret, sender='parametres.CompanyProfile',
                  dispatch_uid='ventes_catalogue_ci_pret_profil')


# QJR48 (29/08/2026) — LES DEUX RÉCEPTEURS QX24 ONT ÉTÉ SUPPRIMÉS.
# Ils appelaient ``services.refresh_etude_consistency`` à chaque save/delete de
# ``LigneDevis`` et à chaque changement de remise globale, pour dériver
# ``etude_params['payback_annees']`` — une clé QUE PERSONNE NE LIT (voir le
# commentaire de suppression dans ``services.py`` et
# ``tests/test_qjr_coherence_etude.py``). Le coût était un ``Devis.save()`` par
# ligne PLUS une recomputation complète d'``option_totaux``, pour rien.


# QJR550 — ``_ntcpq20_snapshot_configuration`` et ``_register_qx24_signals``
# ONT ÉTÉ SUPPRIMÉS : l'instantané NTCPQ20 était pris par un signal
# ``post_save``/``post_delete`` de ``LigneDevis`` — ~N+1 instantanés (dont des
# états partiels) par enregistrement, jamais d'auteur. Il est désormais pris
# UNE fois par geste, avec son auteur (``domain.cycle_vie.instantane_de_geste``,
# appelé par le pipeline, ``LigneDevisViewSet`` et la resynchronisation
# catalogue).


@receiver(chantier_annule, dispatch_uid="ventes_alert_on_chantier_annule")
def _alert_devis_on_chantier_annule(sender, installation, user, company,
                                    **kwargs):
    """YSERV9 — à l'annulation d'un chantier (``apps.installations``), pose
    une activité/alerte (NOTE) sur le devis lié pour que le responsable
    décide avoir vs retenue sur un acompte déjà encaissé.

    NE change JAMAIS de statut (devis/facture restent intacts — règle #4,
    STATUT PRESERVATION) : simple note au chatter. No-op si le chantier n'a
    pas de devis lié (rien à signaler)."""
    from .models import Devis, DevisActivity

    devis_id = getattr(installation, 'devis_id', None)
    if not devis_id:
        return
    devis = Devis.objects.filter(id=devis_id, company=company).first()
    if devis is None:
        return
    ref = getattr(installation, 'reference', installation.pk)
    DevisActivity.objects.create(
        company=company, devis=devis, kind=DevisActivity.Kind.NOTE,
        user=user,
        body=(f'Chantier {ref} annulé — vérifier un éventuel avoir/retenue '
              "sur l'acompte encaissé."))


@receiver(effet_rejete, dispatch_uid="ventes_reopen_facture_on_effet_rejete")
def _reopen_facture_on_effet_rejete(sender, effet, paiement_id, frais,
                                    company, **kwargs):
    """YLEDG10 — un effet À RECEVOIR (chèque client) rejeté par la banque
    route vers le rejet de paiement existant (YLEDG5,
    ``services.rejeter_paiement``) : rouvre la facture, trace les frais,
    émet ``paiement_rejete`` (que compta consomme déjà pour délettrer,
    YLEDG6). Idempotent (``rejeter_paiement`` refuse un 2ᵉ rejet du même
    paiement — best-effort, ne remonte jamais d'exception ici). No-op si le
    paiement n'existe plus / n'est pas de cette société."""
    from .models import Paiement
    from . import services as ventes_services

    paiement = Paiement.objects.filter(
        id=paiement_id, company=company).first()
    if paiement is None or paiement.statut in Paiement.STATUTS_NON_COMPTES:
        return
    try:
        ventes_services.rejeter_paiement(
            paiement=paiement,
            motif=f"Chèque rejeté (effet #{effet.id})",
            frais=frais or None)
    except ventes_services.PaiementRejectError:
        pass


@receiver(payment_captured, dispatch_uid="ventes_materialize_paiement_on_payment_captured")
def _materialize_paiement_on_payment_captured(sender, transaction, company, **kwargs):
    """YLEDG12 — une transaction carte CAPTURÉE (FG370, core/payment.py)
    matérialise un ``Paiement`` si elle cible une ``Facture`` de la même
    société.

    ``core.PaymentTransaction`` documente déjà cette promesse (« pour que
    l'app comptable rapproche vers Paiement ») mais rien ne l'abonnait — sans
    passerelle carte configurée, ``payment_captured`` n'est jamais émis, donc
    ce récepteur reste no-op. Idempotent par référence externe (une
    transaction = un paiement, jamais deux) : réutilise le même bornage que
    le webhook PaymentLink (jamais de sur-paiement). Cross-company refusé
    (silencieusement ignoré — la cible appartient à une autre société)."""
    from decimal import Decimal

    from .models import Facture, Paiement

    target = getattr(transaction, 'target', None)
    if not isinstance(target, Facture):
        return
    if target.company_id != company.id:
        return
    if target.statut == Facture.Statut.ANNULEE:
        return

    external_ref = (transaction.external_ref or '')[:120]
    # Idempotence : une transaction déjà matérialisée en Paiement ne l'est
    # jamais deux fois (recapture webhook, ré-émission du signal…).
    if external_ref and Paiement.objects.filter(
            facture=target, reference=external_ref,
            mode=Paiement.Mode.CARTE).exists():
        return

    from django.db import transaction as db_transaction
    from django.utils import timezone

    with db_transaction.atomic():
        locked = Facture.objects.select_for_update().get(pk=target.pk)
        if locked.statut == Facture.Statut.ANNULEE:
            return
        # ACNC14 (C-ACNC-019) — idempotence relue SOUS le verrou : la référence
        # externe, puis la transaction elle-même (même sans `external_ref`).
        from core.idempotency import dedupe_event
        if external_ref and Paiement.objects.filter(
                facture=locked, reference=external_ref,
                mode=Paiement.Mode.CARTE).exists():
            return
        if not dedupe_event(company=company, source='payment_captured',
                            event_id=str(transaction.pk)):
            return
        # AFAC9 — LA porte unique d'encaissement (brouillon, soldée, acompte
        # CAD122 avant J+7) : aucun Paiement n'est matérialisé.
        from .domain.encaissements import enregistrer_paiement, motif_non_encaissable
        if motif_non_encaissable(locked, timezone.localdate()):
            return
        reste = locked.montant_du
        montant = transaction.montant
        if montant > reste:
            montant = reste
        if montant <= Decimal('0'):
            return
        enregistrer_paiement(
            facture=locked, montant=montant,
            date_paiement=timezone.localdate(), mode=Paiement.Mode.CARTE,
            reference=external_ref,
            note='Paiement carte en ligne (transaction capturée).')
        locked.refresh_from_db()
        # AUD102 (P9) — ce chemin posait PAYEE et n'émettait que
        # ``facture_paid`` ; ``facture_payee`` — LE signal auquel compta
        # branche le lettrage — manquait. Il rejoint le service unique.
        from .domain.encaissements import marquer_facture_soldee
        marquer_facture_soldee(
            locked, montant=montant, source='paiement_carte_capture')
