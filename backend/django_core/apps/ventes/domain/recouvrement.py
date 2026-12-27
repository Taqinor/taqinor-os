"""Recouvrement — relances, rejets, contentieux, expiration.

Le versant « la facture n'est pas payée / le devis n'a pas abouti » du
domaine ventes : cadence de relance (nudges FR/AR), rejet d'un paiement,
abandon de solde, anomalies d'émission, blocage crédit, avertissements de
vente, dossier contentieux, contestation portail, et l'expiration
automatique des devis avec son hygiène de funnel.

QJR69 (M3) — DÉPLACEMENT PUR depuis ``apps/ventes/services.py``. Les corps
sont recopiés à l'identique ; la SEULE retouche est mécanique et obligatoire :
un corps descendu d'un cran (`apps/ventes/` → `apps/ventes/domain/`) voit son
point de départ relatif descendre avec lui, donc `from .x import y` devient
`from ..x import y` — MÊME cible (`apps.ventes.x`), au caractère près.

ORDRE DE CHARGEMENT (voir ``domain/bordereau.py``) : ``services.py`` importe
``domain/`` à la toute fin ; un module de ``domain/`` importe en BAS de fichier
les noms qu'il lit ailleurs. Quel que soit le module chargé le premier, chaque
attribut lu à l'import existe déjà.

NOM DU LOGGER FIGÉ sur ``apps.ventes.services`` : des tests capturent ce nom
précis (``assertLogs('apps.ventes.services')``). Un déplacement pur ne change
pas le nom sous lequel une ligne de journal est émise.
"""
import logging

from core.societes_essai import hors_societes_essai

logger = logging.getLogger("apps.ventes.services")


# Note des relances automatiques programmées (chemin scheduler). La séquence de
# relance compte ces traces pour reprendre au bon niveau ; on les neutralise au
# paiement intégral (U10) pour remettre l'escalade à zéro.
RELANCE_AUTO_NOTE = 'Relance automatique programmée (email).'
RELANCE_AUTO_NOTE_RESOLUE = (
    'Relance automatique programmée (email). [résolue — facture soldée]')


def reset_relance_escalation(facture):
    """U10 — remet à zéro l'escalade de relance d'une facture soldée.

    Quand un paiement amène ``montant_du <= 0`` et que la facture passe
    « Payée », l'escalade de recouvrement doit s'arrêter : sinon la facture
    continue d'afficher un ancien niveau de relance en retard et le scheduler
    (``relance_reminders``) pourrait reprendre la séquence là où elle s'était
    arrêtée. On efface donc ``prochaine_relance`` ET on neutralise les traces
    de relance AUTOMATIQUE consignées (le compteur qui pilote le niveau
    courant) — sans détruire l'historique : les ``RelanceLog`` sont conservés,
    leur note est seulement marquée « résolue » pour qu'ils ne soient plus
    comptés dans l'escalade. Idempotent : rien à faire si aucune escalade n'est
    en cours. Renvoie True si quelque chose a été réinitialisé."""
    changed = False
    if facture.prochaine_relance is not None:
        facture.prochaine_relance = None
        facture.save(update_fields=['prochaine_relance'])
        changed = True
    # AFAC46 — la neutralisation porte un booléen sur TOUTES les relances
    # (manuelles comme automatiques), plus une réécriture de la note des
    # seules automatiques : la cadence repart au niveau 1 si la facture rouvre.
    n = facture.relances.filter(compte_dans_cadence=True).update(
        compte_dans_cadence=False)
    if n:
        changed = True
    # XFAC5 — une facture soldée referme toute promesse de paiement encore
    # « en_cours » (tenue) et lève l'exclusion de relance expirante posée par
    # la promesse.
    from ..models import PromessePaiement
    tenues = facture.promesses_paiement.filter(
        statut=PromessePaiement.Statut.EN_COURS,
    ).update(statut=PromessePaiement.Statut.TENUE)
    if tenues:
        changed = True
    if facture.exclu_relances_jusquau is not None:
        facture.exclu_relances_jusquau = None
        facture.save(update_fields=['exclu_relances_jusquau'])
        changed = True
    return changed


def _rouvrir_facture_apres_rejet(facture, user=None):
    """YLEDG5/AUD104 — recalcule le statut d'une facture après un rejet.

    ATOT8 — la réouverture vit désormais dans LE service unique
    ``encaissements.recalculer_statut_paiement`` (aussi appelé à la création
    et à l'annulation d'un avoir) : reste exigible > 0 → ÉMISE (ou EN_RETARD
    si l'échéance est dépassée) ; une retenue de garantie non libérée ne
    rouvre pas (CIQ214) ; états terminaux préservés. Idempotent."""
    from .encaissements import recalculer_statut_paiement
    recalculer_statut_paiement(facture, user=user, source='rejet_paiement')
    # AFAC46 — une facture ROUVERTE en retard reçoit sa prochaine relance par
    # la MÊME règle que la bascule (échéance + délai du premier niveau).
    facture.refresh_from_db()
    amorcer_cadence(facture)


# ── AFAC46 (C-AFAC-034 + C-AFAC-037) — UNE cadence de relance ───────────────
def niveaux_cadence(company):
    """Niveaux de relance de la société, UN seul tri (``ordre``,
    ``delai_jours``) pour l'aperçu, la liste, les relances et le beat."""
    from ..models import FollowupLevel
    return list(FollowupLevel.objects.filter(company=company).order_by(
        'ordre', 'delai_jours', 'id'))


def prochain_niveau(facture, niveaux=None):
    """LE prochain niveau de relance d'une facture : celui qui suit le plus
    haut ``RelanceLog.niveau`` (ORDRE) EFFECTIF — tous canaux et auteurs,
    ``compte_dans_cadence`` vrai —, le premier s'il n'y en a aucun.

    Renvoie ``(niveau, deja_tous)`` : tous partis → ``(dernier, True)`` ;
    aucun niveau configuré → ``(None, False)``. Lit ``facture.relances.all()``
    (préchargé par la liste des impayés : aucune requête par ligne)."""
    if niveaux is None:
        niveaux = niveaux_cadence(facture.company)
    if not niveaux:
        return None, False
    ordres = [r.niveau for r in facture.relances.all()
              if r.niveau is not None and r.compte_dans_cadence]
    if not ordres:
        return niveaux[0], False
    plus_haut = max(ordres)
    suivant = next((n for n in niveaux if n.ordre > plus_haut), None)
    if suivant is None:
        return niveaux[-1], True
    return suivant, False


def amorcer_cadence(facture, *, echeance=None, niveaux=None, save=True):
    """Amorce ``prochaine_relance`` d'une facture EN RETARD qui n'en a pas :
    échéance (effective) + délai du PREMIER niveau. Une date déjà posée n'est
    JAMAIS écrasée ; sans niveau configuré, rien n'est posé. Renvoie True si
    une date a été posée."""
    from datetime import timedelta
    from ..models import Facture
    if facture.prochaine_relance is not None \
            or facture.statut != Facture.Statut.EN_RETARD:
        return False
    if niveaux is None:
        niveaux = niveaux_cadence(facture.company)
    if not niveaux:
        return False
    if echeance is None:
        from ..scheduled import _echeance_effective, casablanca_today
        echeance = _echeance_effective(facture, casablanca_today())
    if echeance is None:
        return False
    cible = echeance + timedelta(days=niveaux[0].delai_jours or 0)
    try:  # AMSG43 — DC19 : le 1er niveau tombe aussi sur un jour ouvré
        from apps.notifications.calendar_utils import prochain_jour_ouvre
        cible = prochain_jour_ouvre(cible, facture.company)
    except Exception:  # noqa: BLE001 — calendrier absent → date brute (D-ENF22-BLE001)
        logger.warning("recouvrement.amorcer_cadence : erreur ignorée (mode dégradé)", exc_info=True)
    facture.prochaine_relance = cible
    if save:
        facture.save(update_fields=['prochaine_relance'])
    return True


class PaiementRejectError(Exception):
    """YLEDG5 — erreur métier au rejet d'un paiement (message + conflict)."""

    def __init__(self, message, conflict=False):
        super().__init__(message)
        self.message = message
        self.conflict = conflict


def rejeter_paiement(*, paiement, motif, frais=None, date_rejet=None, user=None):
    """YLEDG5 — chemin d'exception « paiement rejeté » (chèque impayé /
    virement rejeté).

    Le paiement N'EST JAMAIS supprimé (piste d'audit) : il passe
    ``statut=rejete`` et sort du calcul ``Facture.montant_paye``/``statut`` —
    la facture redevient ouverte/en retard (recalculée : émise si l'échéance
    n'est pas dépassée, sinon en retard) et les relances existantes sont
    ré-armées (symétrique de ``reset_relance_escalation``). Émet
    ``paiement_rejete`` sur le bus core pour que compta contre-passe
    l'écriture d'encaissement (YLEDG4) et délettre (YLEDG6). Idempotent côté
    garde : rejeter un paiement déjà rejeté est refusé (jamais un double
    rejet)."""
    from django.utils import timezone
    from django.db import transaction
    from ..models import Paiement
    from core.events import paiement_rejete

    motif = (motif or '').strip()
    if not motif:
        raise PaiementRejectError('Le motif du rejet est obligatoire.')
    with transaction.atomic():
        # ACNC7 (C-ACNC-002) — statut RELU SOUS VERROU (patron
        # ``annuler_saisie_paiement``) : un 2e rejet, ou une annulation de
        # saisie croisée, voit l'état courant (409), jamais un 2e effet.
        paiement = Paiement.objects.select_for_update().get(pk=paiement.pk)
        if paiement.statut == Paiement.Statut.REJETE:
            raise PaiementRejectError(
                'Ce paiement est déjà marqué rejeté.', conflict=True)
        if paiement.statut == Paiement.Statut.ANNULE_SAISIE:
            # AFAC17 — une saisie annulée n'a jamais porté d'argent.
            raise PaiementRejectError(
                'Saisie annulée : ce paiement ne se rejette pas.',
                conflict=True)
        paiement.statut = Paiement.Statut.REJETE
        paiement.motif_rejet = motif[:255]
        paiement.frais_rejet = frais
        paiement.date_rejet = date_rejet or timezone.now().date()
        paiement.save(update_fields=[
            'statut', 'motif_rejet', 'frais_rejet', 'date_rejet'])

        facture = paiement.facture
        if facture is not None:
            _reprendre_abandon_auto(facture, paiement, user)
            _rouvrir_facture_apres_rejet(facture, user=user)
            from .. import activity
            activity.log_facture_paiement_rejete(facture, user, paiement, motif)
        else:
            # AUD104 — CAS DE L'AVANCE (``facture`` vide, le cas NORMAL d'un
            # règlement reçu sans facture : ``ventiler_avance`` refuse de
            # ventiler un paiement déjà rattaché). Le rejet ne touchait alors
            # RIEN : les factures que l'avance avait soldées restaient PAYÉES
            # avec l'argent d'un chèque revenu impayé. On recalcule chaque
            # facture servie par ses affectations et on ré-arme ses relances.
            for affectation in paiement.affectations.select_related('facture'):
                touchee = affectation.facture
                if touchee is None:
                    continue
                _rouvrir_facture_apres_rejet(touchee, user=user)
                from .. import activity
                activity.log_facture_paiement_rejete(
                    touchee, user, paiement, motif)

        paiement_rejete.send(
            sender=Paiement, paiement=paiement, facture=facture,
            montant=paiement.montant, company=paiement.company)
    return paiement


def _reprendre_abandon_auto(facture, paiement, user):
    """AARG55 — reprend l'abandon AUTO déclenché par ce paiement (jamais un manuel)."""
    from ..models import AbandonCreance, Facture
    abandon = AbandonCreance.objects.filter(
        facture=facture, auto=True, annule_le__isnull=True,
        date_abandon__gte=paiement.date_creation).order_by('date_abandon').first()
    if abandon is not None and facture.statut != Facture.Statut.ANNULEE:
        reprendre_abandon_creance(facture, user=user, motif='Paiement rejeté',
                                  abandon_id=abandon.pk)


def abandonner_solde_facture(facture, *, motif, user=None, auto=False,
                             date_abandon=None):
    """XFAC13 — abandonne le résiduel dû sur une facture (write-off).

    Passe la facture ``payee``, trace l'abandon (motif + montant + auteur +
    auto/manuel) et consigne le chatter. Idempotent : ne fait rien si le
    résiduel est déjà nul. Renvoie le montant abandonné (``Decimal('0')`` si
    rien à faire)."""
    from decimal import Decimal
    from django.utils import timezone
    from ..models import Facture
    if not auto and facture.statut != Facture.Statut.PAYEE:
        # AFAC9 — LA porte unique : un brouillon, une facture annulée ou un
        # acompte CAD122 avant J+7 ne s'abandonne pas (FactureNonEncaissable).
        from .encaissements import exiger_facture_encaissable
        exiger_facture_encaissable(facture)
    reste = facture.montant_du
    if reste <= 0:
        return Decimal('0')
    # AFAC34 (D-AFAC-C6) — un ENREGISTREMENT de plus, jamais un écrasement :
    # un second abandon (après rejet d'un chèque) CUMULE avec le premier.
    from ..models import AbandonCreance
    _assurer_abandons_enregistres(facture)
    auteur = user if (
        user and getattr(user, 'is_authenticated', False)) else None
    maintenant = timezone.now()
    AbandonCreance.objects.create(
        company=facture.company, facture=facture, montant=reste,
        motif=motif or '', auto=bool(auto), created_by=auteur,
        date_abandon=maintenant)
    facture.abandon_motif = motif
    facture.abandon_montant = _somme_abandons_actifs(facture)
    facture.abandon_date = maintenant
    facture.abandon_auto = bool(auto)
    facture.abandon_par = auteur
    facture.save(update_fields=[
        'abandon_motif', 'abandon_montant', 'abandon_date', 'abandon_auto',
        'abandon_par',
    ])
    # AUD102 (P7) — la bascule PAYÉE passe par LE service unique. ``force`` :
    # un abandon de créance SOLDE sans encaisser (le résiduel reste dû au sens
    # de ``montant_du``), c'est l'un des deux seuls gestes délibérés autorisés
    # à sauter la garde centime-près.
    from .encaissements import marquer_facture_soldee
    marquer_facture_soldee(
        facture, montant=reste, user=user, source='abandon_solde', force=True)
    from .. import activity
    motif_label = dict(Facture.MotifAbandon.choices).get(motif, motif)
    activity.log_facture_abandon(facture, user, reste, motif_label, auto=auto)
    return reste


def _assurer_abandons_enregistres(facture):
    """AFAC34 — une facture dont ``abandon_montant`` a été posé AVANT les
    enregistrements (donnée héritée non migrée, écriture directe) reçoit
    d'abord l'enregistrement qui le porte : la somme ne perd jamais l'ancien
    abandon."""
    from decimal import Decimal
    from django.utils import timezone
    from ..models import AbandonCreance
    ancien = facture.abandon_montant or Decimal('0')
    if ancien > 0 and not AbandonCreance.objects.filter(
            facture=facture).exists():
        AbandonCreance.objects.create(
            company=facture.company, facture=facture, montant=ancien,
            motif=facture.abandon_motif or '',
            auto=bool(facture.abandon_auto),
            created_by_id=facture.abandon_par_id,
            date_abandon=facture.abandon_date or timezone.now())


def _somme_abandons_actifs(facture):
    """AFAC34 — Σ des abandons ACTIFS (``annule_le`` vide) de la facture."""
    from decimal import Decimal
    from django.db.models import Sum
    from ..models import AbandonCreance
    total = AbandonCreance.objects.filter(
        facture=facture, annule_le__isnull=True).aggregate(
            s=Sum('montant'))['s']
    return total or Decimal('0')


class RepriseAbandonRefusee(Exception):
    """AFAC34 — reprise d'abandon impossible (message FR, prêt 400)."""

    def __init__(self, motif):
        super().__init__(motif)
        self.motif = motif


def reprendre_abandon_creance(facture, *, user=None, motif='',
                              abandon_id=None):
    """AFAC34 (D-AFAC-C6 option a) — REPRISE MANUELLE d'un abandon de
    créance (jamais automatique) : l'abandon visé (par défaut le plus récent
    encore actif) reçoit ``annule_le``/``annule_par``/``motif_reprise`` ; la
    somme des abandons actifs est recopiée dans ``abandon_montant`` ; le
    statut de paiement est re-dérivé (ATOT8 : la facture repasse ÉMISE / EN
    RETARD si un reste est dû) — un paiement tardif peut alors s'encaisser.
    Renvoie l'abandon repris. Lève ``RepriseAbandonRefusee``."""
    from django.db import transaction
    from django.utils import timezone
    from core.events import reste_du_facture_augmente
    from ..models import AbandonCreance, Facture
    motif = (motif or '').strip()
    if not motif:
        raise RepriseAbandonRefusee(
            'Motif obligatoire pour reprendre un abandon de créance.')
    with transaction.atomic():
        locked = Facture.objects.select_for_update().get(pk=facture.pk)
        if locked.statut == Facture.Statut.ANNULEE:
            raise RepriseAbandonRefusee(
                'Facture annulée : aucun abandon à reprendre.')
        _assurer_abandons_enregistres(locked)
        actifs = AbandonCreance.objects.select_for_update().filter(
            facture=locked, annule_le__isnull=True)
        if abandon_id not in (None, ''):
            abandon = actifs.filter(pk=abandon_id).first()
        else:
            abandon = actifs.order_by('-date_abandon', '-id').first()
        if abandon is None:
            raise RepriseAbandonRefusee(
                'Aucun abandon de créance actif à reprendre.')
        abandon.annule_le = timezone.now()
        abandon.annule_par = user if (
            user and getattr(user, 'is_authenticated', False)) else None
        abandon.motif_reprise = motif
        abandon.save(update_fields=['annule_le', 'annule_par',
                                    'motif_reprise'])
        locked.abandon_montant = _somme_abandons_actifs(locked)
        locked.save(update_fields=['abandon_montant'])
        from ..models import FactureActivity
        FactureActivity.objects.create(
            company=locked.company, facture=locked, user=abandon.annule_par,
            kind=FactureActivity.Kind.MODIFICATION,
            field='abandon', field_label='Abandon de créance',
            old_value=str(abandon.montant), new_value='repris',
            body=(f"Abandon de créance de {abandon.montant} MAD repris "
                  f"— motif : {motif}."))
        # ATOT8 — la facture « payée » par l'abandon revient au
        # recouvrement (ÉMISE / EN RETARD) dès qu'un reste est dû.
        from .encaissements import recalculer_statut_paiement
        recalculer_statut_paiement(
            locked, user=user, source='reprise_abandon')
        # Le reste dû remonte : un quitus émis se relit.
        reste_du_facture_augmente.send(
            sender=AbandonCreance, facture=locked, company=locked.company,
            source='reprise_abandon')
    return abandon


def anomalies_emission_facture(facture):
    """XFAC18 — anomalies à contrôler avant l'émission d'une facture.

    Liste (jamais bloquante — informative pour le valideur) :
      * doublon probable (même client + montant TTC à ±1 % sous 15 jours) ;
      * remise globale au-delà de ``remise_max_pct`` (réglage société) ;
      * client au-delà du plafond d'encours FG41.

    Renvoie une liste de dicts ``{'code', 'message'}`` (vide si rien à
    signaler)."""
    from datetime import timedelta
    from decimal import Decimal
    from django.utils import timezone
    from ..models import Facture

    anomalies = []

    # Doublon probable : même client, montant TTC proche, facture récente.
    montant = facture.total_ttc
    if montant and facture.client_id:
        seuil_jours = timezone.now().date() - timedelta(days=15)
        marge = montant * Decimal('0.01')
        doublons = Facture.objects.filter(
            client_id=facture.client_id, company=facture.company,
            date_emission__gte=seuil_jours,
        ).exclude(pk=facture.pk).exclude(
            statut=Facture.Statut.ANNULEE)
        for autre in doublons:
            if abs(autre.total_ttc - montant) <= marge:
                anomalies.append({
                    'code': 'doublon_probable',
                    'message': (
                        f'Doublon probable : facture {autre.reference} '
                        f'({autre.total_ttc} MAD) du même client, émise le '
                        f'{autre.date_emission}.'),
                })
                break

    # Remise globale au-delà du seuil société.
    from apps.parametres.models import CompanyProfile
    profile = CompanyProfile.lire(company=facture.company)
    remise_max = getattr(profile, 'remise_max_pct', None)
    if remise_max is not None and (facture.remise_globale or 0) > remise_max:
        anomalies.append({
            'code': 'remise_excessive',
            'message': (
                f'Remise globale ({facture.remise_globale} %) supérieure au '
                f'seuil société ({remise_max} %).'),
        })

    # Client au-delà de son plafond d'encours (FG41).
    if facture.client_id:
        from apps.crm.selectors import client_credit_warning
        warning = client_credit_warning(facture.client)
        if warning['depasse']:
            anomalies.append({
                'code': 'plafond_credit_depasse',
                'message': (
                    f"Encours client ({warning['encours']} MAD) au-delà du "
                    f"plafond ({warning['plafond']} MAD)."),
            })

    return anomalies


class CreditHoldError(Exception):
    """XFAC28 — levée quand un client est en hold crédit dur (sans override).

    Porte le détail chiffré (``motif``) pour un message 403 explicite."""

    def __init__(self, motif):
        super().__init__(motif)
        self.motif = motif


def verifier_credit_hold(client, *, override=False, user=None,
                         chatter_target=None, contexte=''):
    """XFAC28 — vérifie le hold crédit dur (étend FG41) avant une action
    sensible (accepter un devis, générer une facture).

    Flag OFF (``CompanyProfile.credit_hold_actif``) → no-op, comportement FG41
    intact (avertissement seul, jamais consulté ici). Flag ON et le client est
    en dépassement (plafond et/ou retard, voir
    ``apps.crm.selectors.credit_hold_check``) : lève ``CreditHoldError`` SAUF
    si ``override=True`` (responsable/admin explicite) — l'override est
    journalisé (chatter du devis si fourni + audit) mais laisse passer
    l'action. Ne renvoie rien ; lève ou passe silencieusement.

    Assiette : les factures ``emise``/``en_retard`` du client. Ne JAMAIS
    dupliquer ici un second calcul d'encours."""
    from apps.parametres.models import CompanyProfile
    profile = CompanyProfile.lire(company=client.company)
    if not getattr(profile, 'credit_hold_actif', False):
        return

    from apps.crm.selectors import credit_hold_check
    seuil = getattr(profile, 'credit_hold_retard_jours', 0) or 0
    result = credit_hold_check(client, retard_jours_seuil=seuil)
    if not result['bloque']:
        return

    if not override:
        raise CreditHoldError(result['motif'])

    # Override responsable/admin : journalise (chatter + audit société).
    from apps.parametres.models_audit import SettingsAuditLog
    qui = getattr(user, 'username', '?') if user else '?'
    SettingsAuditLog.log_change(
        company=client.company, user=user, section='credit_hold',
        field='override', field_label='Blocage crédit — override',
        old='bloque', new=f'débloqué par {qui} ({contexte})',
    )
    if chatter_target is not None:
        from .. import activity
        activity.log_devis_credit_hold_override(
            chatter_target, user, result['motif'])


class SaleWarningError(Exception):
    """ZSAL9 — levée quand un devis porte un avertissement de vente BLOQUANT
    (produit et/ou client) sans override responsable/admin.

    Porte le message concaténé (``motif``) pour un 403 explicite."""

    def __init__(self, motif):
        super().__init__(motif)
        self.motif = motif


def verifier_sale_warnings(devis, *, override=False, user=None,
                           chatter_target=None):
    """ZSAL9 — vérifie les avertissements de vente (« sale warnings ») avant une
    action sensible (accepter un devis, générer une facture).

    Collecte les messages BLOQUANTS du client du devis et des produits de ses
    lignes (lus via ``stock.selectors`` — jamais d'import de ``stock.models``).
    Sans message bloquant → no-op. Avec au moins un message bloquant : lève
    ``SaleWarningError`` SAUF si ``override=True`` (responsable/admin explicite),
    auquel cas l'override est journalisé (chatter du devis si fourni). Les
    avertissements NON bloquants n'empêchent jamais l'action (ils ne sont
    qu'affichés côté écran). Ne renvoie rien ; lève ou passe silencieusement."""
    motifs = []

    client = getattr(devis, 'client', None)
    if client is not None and getattr(client, 'avertissement_bloquant', False) \
            and (getattr(client, 'avertissement_vente', '') or '').strip():
        motifs.append(f'Client — {client.avertissement_vente.strip()}')

    from apps.stock import selectors as stock_selectors
    produit_ids = list(
        devis.lignes.exclude(produit__isnull=True)
        .values_list('produit_id', flat=True)
    )
    for row in stock_selectors.produits_avertissements(devis.company, produit_ids):
        if row.get('avertissement_bloquant') \
                and (row.get('avertissement_vente') or '').strip():
            motifs.append(
                f"Produit « {row.get('nom', '')} » — "
                f"{row['avertissement_vente'].strip()}")

    if not motifs:
        return

    motif = ' ; '.join(motifs)
    if not override:
        raise SaleWarningError(motif)

    # Override responsable/admin : journalise au chatter du devis.
    if chatter_target is not None:
        from .. import activity
        activity.log_devis_sale_warning_override(chatter_target, user, motif)


# ── QJ4 — Relance automatique cadencée des devis envoyés ─────────────────────
# Logique : pour chaque devis « envoyé » (statut ENVOYE) dont date_envoi est
# renseignée, on contrôle si l'un des paliers de la cadence est échu
# (aujourd'hui >= date_envoi + jours[niveau]) et s'il n'a pas encore été
# déclenché (pas de DevisNudgeLog pour ce niveau). On surface alors un draft
# wa.me au vendeur — ou on envoie un email si le canal email est configuré.
# La relance s'arrête dès que le statut passe à ACCEPTE ou REFUSE.

# Modèles de message de relance — FR et AR.
# Clés : ref (référence devis), jours (palier), client_nom, wa_url (lien
# public). Les accolades dobles {{ }} échappées en cas d'imbrication Django
# template — ici on utilise .format() directement, pas de template Django.
_NUDGE_MSG_FR = (
    "Bonjour,\n\n"
    "Le devis {ref} envoyé à {client_nom} il y a {jours} jours est toujours "
    "en attente de validation.\n\n"
    "Pensez à relancer votre client :\n{wa_url}\n\n"
    "Cordialement,\n{signature}"
)

_NUDGE_MSG_AR = (
    "مرحبا،\n\n"
    "لا يزال عرض "
    "{ref} المرسل إلى "
    "{client_nom} منذ {jours} أيام "
    "في انتظار الموافقة.\n\n"
    "يُرجى متابعة "
    "العميل:\n{wa_url}\n\n"
    "مع التحيات،\n"
    "{signature}"
)


def _build_wa_draft_url(phone, text):
    """Construit un lien wa.me pré-rempli vers un numéro E.164 (AMSG39 :
    ``normalize_phone_e164``, jamais les chiffres bruts) ; sinon None."""
    import urllib.parse
    from apps.ventes.utils.phone import normalize_phone_e164
    digits = normalize_phone_e164(phone)
    if not digits:
        return None
    encoded = urllib.parse.quote(text)
    return f'https://wa.me/{digits}?text={encoded}'


def _get_nudge_days():
    """Renvoie la cadence de relance depuis les settings (ou la valeur par défaut)."""
    from django.conf import settings
    from apps.ventes.models import DEVIS_NUDGE_DEFAULT_DAYS
    return getattr(settings, 'DEVIS_NUDGE_DAYS', DEVIS_NUDGE_DEFAULT_DAYS)


def _lead_ecarte(devis):
    """CADV8 + ASUP42 (D-ACVI-7) — le lead du devis est « ne plus contacter »
    (loi 09-08 art. 9, ACRM17), perdu, archivé ou à la corbeille (ASUP58) :
    ni notification, ni wa.me, ni DevisNudgeLog ; lead restauré ⇒ le palier
    part au passage suivant."""
    if not getattr(devis, 'lead_id', None):
        return False
    from apps.crm import selectors as crm_sel
    # ASUP58 — un lead mis à la corbeille est écarté aussi (lu avec_corbeille).
    lead = crm_sel.get_company_lead(devis.company, devis.lead_id, avec_corbeille=True)
    return lead is not None and (
        not crm_sel.peut_contacter(lead) or bool(getattr(lead, 'perdu', False))
        or bool(getattr(lead, 'is_archived', False)) or bool(getattr(lead, 'is_deleted', False)))


def _nudge_suppressed(devis, today, engagement_days=3):
    """QX13 — une relance de devis doit-elle être différée/sautée ?

    Trois signaux de réalité (la cadence était aveugle à l'activité) :
      * ``lead.relance_date`` est dans le FUTUR (le vendeur a déjà planifié un
        contact) → on ne double pas ;
      * une activité de contact MANUELLE existe récemment sur le lead (via un
        sélecteur crm optionnel, jamais un import de modèle crm) ;
      * un engagement proposition récent (< engagement_days) sur le ShareLink
        (le client vient de regarder → laisser respirer).

    Retourne True pour SUPPRIMER/différer, False pour laisser passer. Best-
    effort : toute erreur → False (on ne bloque jamais une relance par bug)."""
    from datetime import timedelta
    try:
        # CADV8 / ASUP42 — lead opposé, perdu ou archivé : aucune relance.
        if _lead_ecarte(devis):
            return True
        # MRY7 — QUATRIÈME signal, et le plus fort : ce devis porte-t-il une
        # cadence de relance MRY encore ouverte ? Si oui, le moteur de Meryem
        # s'en occupe déjà — laisser passer la relance vendeur enverrait DEUX
        # messages au même client, le même jour, depuis deux systèmes. Les
        # sociétés SANS cadence gardent QJ4 inchangé. Import LOCAL du
        # sélecteur crm, jamais de `crm.models` (frontière M3).
        from apps.crm.selectors import devis_a_cadence_active
        if devis_a_cadence_active(getattr(devis, 'pk', None)):
            return True
        lead_id = getattr(devis, 'lead_id', None)
        if lead_id:
            from apps.crm import selectors as crm_selectors
            lead = crm_selectors.get_company_lead(devis.company, lead_id)
            if lead is not None:
                relance = getattr(lead, 'relance_date', None)
                if relance and relance > today:
                    return True
                # Activité de contact manuelle récente — via sélecteur crm si
                # disponible (jamais un import de modèle crm). Coordination :
                # une fonction dédiée ``lead_recent_manual_contact`` pourra être
                # ajoutée côté crm ; en son absence, ce signal est ignoré.
                fn = getattr(crm_selectors, 'lead_recent_manual_contact', None)
                if callable(fn):
                    try:
                        if fn(devis.company, lead_id):
                            return True
                    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
                        logger.warning(
                            "recouvrement._nudge_suppressed : erreur ignorée (mode dégradé)", exc_info=True)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("recouvrement._nudge_suppressed : erreur ignorée (mode dégradé)", exc_info=True)
    # Engagement proposition récent (ShareLink — in-lane).
    try:
        from apps.ventes.models import ShareLink
        link = (ShareLink.objects
                .filter(devis=devis)
                .order_by('-created_at')
                .first())
        seen = getattr(link, 'last_viewed_at', None) if link else None
        if seen is not None:
            seen_date = seen.date() if hasattr(seen, 'date') else seen
            if seen_date >= today - timedelta(days=engagement_days):
                return True
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("recouvrement._nudge_suppressed : erreur ignorée (mode dégradé)", exc_info=True)
    return False


def send_devis_followup_nudges():
    """QJ4 — Déclenche les relances cadencées pour les devis « envoyés ».

    Pour chaque devis ENVOYE avec date_envoi renseignée :
    - parcourt les paliers de la cadence (j+2, j+5, j+10 par défaut) ;
    - si today >= date_envoi + jours[niveau] ET que ce niveau n'a jamais été
      déclenché (pas de DevisNudgeLog) → envoie la relance ;
    - préfère un email si le canal email est configuré, sinon surface un draft
      wa.me au vendeur (logged) ;
    - enregistre un DevisNudgeLog pour éviter tout doublon.

    Idempotent : safe à ré-exécuter sans effet si tous les niveaux dus ont déjà
    leur DevisNudgeLog. Renvoie le nombre total de nudges déclenchés.

    RULE #4 : ne touche JAMAIS au statut du Devis.
    Multi-tenant : chaque devis est scopé company (never trusts body company).
    """
    from django.utils import timezone
    try:
        from zoneinfo import ZoneInfo
        _tz = ZoneInfo('Africa/Casablanca')

        def _today():
            return timezone.now().astimezone(_tz).date()
    except Exception:
        logger.warning("recouvrement.send_devis_followup_nudges : erreur ignorée (mode dégradé)", exc_info=True)

        def _today():
            return timezone.localdate()

    from apps.ventes.models import Devis, DevisNudgeLog, ShareLink
    from apps.ventes.email_service import is_email_configured

    nudge_days = _get_nudge_days()
    today = _today()

    # Only look at envoye devis with a known send date.
    # QJR520 — une version remplacée (is_active=False) n'est jamais relancée.
    # AFAC43 — sociétés suspendues ignorées (SCA19), sociétés d'essai aussi.
    from authentication.selectors import active_company_ids
    candidates = hors_societes_essai(Devis.objects).filter(
        statut=Devis.Statut.ENVOYE,
        is_active=True,
        date_envoi__isnull=False,
        company_id__in=active_company_ids(),
    ).select_related('client', 'company', 'created_by').prefetch_related(
        'nudge_logs',
    )

    use_email = is_email_configured()
    total_sent = 0

    for devis in candidates:
        # Double-check: cadence stops on accept/refuse (belt-and-suspenders
        # since we filter on ENVOYE above, but guards concurrent transitions).
        if devis.statut in (Devis.Statut.ACCEPTE, Devis.Statut.REFUSE):
            continue

        # date_envoi is a DateTimeField — extract date in Casablanca tz.
        try:
            envoi_date = devis.date_envoi.astimezone(
                ZoneInfo('Africa/Casablanca')).date()
        except Exception:
            logger.warning("recouvrement.send_devis_followup_nudges : erreur ignorée (mode dégradé)", exc_info=True)
            envoi_date = devis.date_envoi.date()

        # Which levels already fired?
        fired = set(
            devis.nudge_logs.values_list('niveau', flat=True)
        )

        client = getattr(devis, 'client', None)
        client_nom = (getattr(client, 'nom', '') or '') if client else ''
        # ASOC90 — vendeur inactif ⇒ responsable actif du lead, sinon None
        # (les managers reçoivent alors la relance en in-app, jamais l'inactif).
        from apps.notifications.services import destinataire_actif
        vendeur = destinataire_actif(devis.created_by, lead=devis.lead)

        # QX13 — respecte la réalité : relance planifiée, contact manuel
        # récent, ou engagement proposition récent → on diffère ce tour.
        if _nudge_suppressed(devis, today):
            continue

        for idx, jours in enumerate(nudge_days):
            if idx in fired:
                continue  # already sent for this level — idempotent
            trigger_date = envoi_date + __import__('datetime').timedelta(days=jours)
            if today < trigger_date:
                continue  # not due yet

            # Build the public share link for the seller to use.
            # QX13 — via le builder UNIQUE client_links (chemin /proposition/,
            # jamais /proposal/ qui 404 sur le site). PV84 — nom du client
            # inclus dans l'URL (cosmétique, token toujours seul secret).
            try:
                share_link = ShareLink.for_devis(devis)
                from apps.ventes.utils.client_links import url_proposition
                proposal_url = url_proposition(devis, share_link.token)
            except Exception:
                logger.warning(
                    "recouvrement.send_devis_followup_nudges : erreur ignorée (mode dégradé)", exc_info=True)
                proposal_url = ''

            from apps.ventes.email_service import _signature
            signature = _signature(devis.company)  # AMSG39 — jamais « TAQINOR »
            msg_fr = _NUDGE_MSG_FR.format(
                ref=devis.reference,
                client_nom=client_nom or 'votre client',
                jours=jours,
                wa_url=proposal_url, signature=signature,
            )
            msg_ar = _NUDGE_MSG_AR.format(
                ref=devis.reference,
                client_nom=client_nom or 'عميلك',
                jours=jours,
                wa_url=proposal_url, signature=signature,
            )

            canal = DevisNudgeLog.Canal.WA_DRAFT

            # Bilingual body used for email (FR + AR separator).
            msg_bilingual = msg_fr + '\n\n---\n\n' + msg_ar

            if use_email and vendeur and getattr(vendeur, 'email', ''):
                # Send email to seller (bilingual FR + AR).
                _send_nudge_email(
                    to_email=vendeur.email,
                    devis_ref=devis.reference,
                    subject_fr=f'Relance devis {devis.reference} — niveau {idx + 1}',
                    body_fr=msg_bilingual,
                )
                canal = DevisNudgeLog.Canal.EMAIL
            else:
                # QX13 — brouillon wa.me vers le CLIENT (le lien proposition à
                # partager) ; AMSG86 — numéro du lead d'abord (AMSG33).
                # AMSG39 — le brouillon porte le texte DESTINÉ AU CLIENT
                # (gabarit `devis_unique` de la société), pas le mot au vendeur.
                wa_url = None
                try:
                    from apps.ventes.utils.whatsapp import (
                        build_single_devis_whatsapp, devis_recipient_phone)
                    texte_client, _lien = build_single_devis_whatsapp(None, devis)
                    wa_url = _build_wa_draft_url(
                        devis_recipient_phone(devis), texte_client)
                except Exception:  # noqa: BLE001 — pas de brouillon (D-ENF22-BLE001)
                    logger.warning('QJ4: brouillon client indisponible devis %s',
                                   devis.reference, exc_info=True)
                logger.info(  # AMSG87 — jamais le numéro ni le texte client
                    'QJ4 nudge wa_draft devis=%s niveau=%d j+%d vendeur=%s',
                    devis.reference, idx, jours,
                    getattr(vendeur, 'username', '?'))
                # QX13 — le brouillon wa.me ne partait qu'en LOG (invisible) :
                # crée une vraie Notification in-app au vendeur, avec le lien
                # proposition + le brouillon wa.me prêts et un deep-link devis.
                try:
                    from apps.notifications.services import (
                        notify, resolve_recipients)
                    from apps.notifications.types_evenements import (
                        EventType,
                    )
                    for dest in ([vendeur] if vendeur is not None else
                                 resolve_recipients(
                                     devis.company, EventType.DEVIS_NUDGE_DUE)):
                        notify(
                            dest, EventType.DEVIS_NUDGE_DUE,
                            title=(f'Relance à faire — devis {devis.reference} '
                                   f'(niveau {idx + 1})'),
                            body=(f'Aucune réponse depuis {jours} j. '
                                  f'Proposition : {proposal_url or "—"}'
                                  + (f'\nBrouillon WhatsApp : {wa_url}'
                                     if wa_url else '')),
                            link=f'/ventes/devis?devis={devis.id}',
                            company=devis.company, skip_email=vendeur is None)
                except Exception as exc:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
                    logger.warning(
                        'QX13: notification relance échec devis %s : %s',
                        devis.reference, exc)

            # Record the fired level — unique_together prevents duplicates.
            try:
                DevisNudgeLog.objects.create(
                    company=devis.company,
                    devis=devis,
                    niveau=idx,
                    jours=jours,
                    canal=canal,
                )
                total_sent += 1
                logger.info(
                    'QJ4: nudge N%d déclenché pour devis %s (j+%d, canal=%s)',
                    idx, devis.reference, jours, canal)
            except Exception as exc:
                # IntegrityError → already fired concurrently — safe to ignore.
                logger.warning(
                    'QJ4: DevisNudgeLog creation skipped for devis %s niveau=%d: %s',
                    devis.reference, idx, exc)

    logger.info('QJ4 send_devis_followup_nudges: %d nudge(s) déclenchés', total_sent)
    return total_sent


def _send_nudge_email(*, to_email, devis_ref, subject_fr, body_fr):
    """Envoie un email de relance au vendeur (NO-OP sans backend email configuré).

    Best-effort : ne lève jamais, consigne juste le résultat en log.
    """
    try:
        from django.core.mail import send_mail
        from django.conf import settings
        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@erp.local')
        send_mail(subject_fr, body_fr, from_email, [to_email], fail_silently=False)
        logger.info('QJ4: email relance envoyé à %s (devis %s)', to_email, devis_ref)
    except Exception as exc:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('QJ4: email relance échec pour %s: %s', devis_ref, exc)


# ── QJ5 — Expiration automatique des devis + hygiène funnel ──────────────────


def expire_stale_devis():
    """QJ5 — Bascule les devis envoyés dépassés en « expiré » et avance le funnel.

    Deux effets ATOMIQUEMENT SÉPARÉS (chaque devis est traité indépendamment) :

    1. ``envoye → expire`` pour tout devis dont la date de validité effective
       est dépassée. Délègue à ``ventes.utils.expiry.is_expired`` (même logique
       que l'indicateur à la volée, garantie de cohérence). Ne touche JAMAIS un
       devis ``accepte`` ou ``refuse`` (rule #4). Idempotent : un devis déjà
       ``expire`` est ignoré.

    2. Pour le lead lié au devis expiré (s'il en a un) : si le lead est à
       ``QUOTE_SENT`` il avance vers ``FOLLOW_UP``; s'il est déjà à ``FOLLOW_UP``
       depuis plus de COLD_DAYS jours (configurable, défaut 30) et n'a reçu
       aucune activité récente, il est parqué à ``COLD``. Ne recule JAMAIS un
       lead déjà plus avancé (SIGNED) et ignore les leads perdus (drapeau perdu).
       STAGES.py keys utilisées, jamais hardcodées.

    Renvoie un dict ``{expired, funnel_followup, funnel_cold}`` pour les tests.
    """
    from ..models import Devis

    # QX11 — date Casablanca-aware (comme ses tâches sœurs), plus
    # ``date.today()`` (fuseau serveur) qui pouvait décaler l'expiration d'un
    # jour selon l'UTC.
    from ..scheduled import casablanca_today
    today = casablanca_today()
    expired = 0
    funnel_followup = 0
    funnel_cold = 0

    # Candidats : devis envoyés uniquement (jamais accepte/refuse/expire).
    # QJR520 — une version remplacée n'expire pas (elle n'est plus en jeu).
    # AFAC43 — sociétés suspendues ignorées (SCA19).
    from authentication.selectors import active_company_ids
    candidates = Devis.objects.filter(
        statut=Devis.Statut.ENVOYE,
        is_active=True,
        company_id__in=active_company_ids(),
    ).select_related('lead', 'lead__company')

    for devis in candidates:
        from ..utils.expiry import is_expired
        if not is_expired(devis, today=today):
            continue

        # Flip to expired through the single status-change path: direct field
        # write + chatter log. Using the same field pattern as other beat jobs
        # (check_overdue_factures) — safe, reversible via git revert.
        # ADEV47 (C-ADEV-013) — écriture CONDITIONNELLE : un devis accepté
        # (ou refusé) entre la lecture et l'écriture reste dans SON statut ;
        # chatter et événement ne partent que si la ligne a vraiment changé.
        # La ligne est relue SOUS VERROU avec la condition `statut=ENVOYE`
        # (équivalent d'un UPDATE conditionnel) puis sauvée normalement : les
        # receveurs `pre_save`/`post_save` du devis (notifications, API
        # publique) restent appelés comme avant.
        from django.db import transaction
        with transaction.atomic():
            verrouille = Devis.objects.select_for_update().filter(
                pk=devis.pk, statut=Devis.Statut.ENVOYE).first()
            if verrouille is None:
                continue
            verrouille.statut = Devis.Statut.EXPIRE
            verrouille.save(update_fields=['statut'])
            # VNT56 (D-ADEV-1) — une révision V2 expirée réactive la V1 acceptée.
            from .revision import abandonner_revision
            abandonner_revision(verrouille, None)
            devis.statut = Devis.Statut.EXPIRE
            # ACEL69 (C-ACEL-011) — note, événement et avance du lead DANS la
            # transaction du statut : une mort dure du worker laisse le devis
            # « envoyé » et le passage suivant refait tout.
            fup, cold = _effets_expiration(devis, today)
        expired += 1
        funnel_followup += int(fup)
        funnel_cold += int(cold)

    logger.info(
        'QJ5 expire_stale_devis: %d expiré(s), %d → FOLLOW_UP, %d → COLD',
        expired, funnel_followup, funnel_cold)
    return {'expired': expired, 'funnel_followup': funnel_followup,
            'funnel_cold': funnel_cold}


def _effets_expiration(devis, today):
    """ACEL69 — chaque effet best-effort sous son ``atomic()`` imbriqué."""
    from django.db import transaction
    from ..models import Devis
    # Chatter entry via ventes.activity (exists for devis accepted/sent —
    # reuse the generic note pattern).
    try:
        with transaction.atomic():
            from apps.ventes import activity as _act
            _act.log_devis_note(
                devis, None,
                'Devis expiré automatiquement (date de validité dépassée).')
    except Exception as exc:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('QJ5: log chatter échec devis %s : %s',
                       devis.reference, exc)

    # YEVNT10 — une mutation AUTOMATIQUE (cron, hors requête HTTP) échappe
    # à l'audit par signaux request-scopé. Cette expiration est journalisée
    # « système » CÔTÉ audit, via un abonnement à l'événement
    # `devis_expired` émis ci-dessous (apps/audit/receivers.py) — jamais par
    # un import direct ventes→audit (M4 : les réactions passent par
    # core.events).

    # YEVNT2 — événement métier (notifications/audit s'abonnent), jamais
    # réémis pour un devis déjà expiré (garde amont via le queryset ENVOYE
    # + is_expired). Best-effort : ne casse jamais le sweep.
    try:
        with transaction.atomic():
            from core.events import devis_expired
            devis_expired.send(
                sender=Devis, devis=devis, ancien_statut='envoye')
    except Exception as exc:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('YEVNT2: devis_expired échoué pour devis %s : %s',
                       devis.reference, exc)

    # Funnel hygiene: advance QUOTE_SENT → FOLLOW_UP via crm.services.
    lead = devis.lead
    if lead is None:
        return False, False
    try:
        with transaction.atomic():
            return _advance_lead_on_expiry(lead, today=today)
    except Exception as exc:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning('QJ5: avance funnel échec lead %s : %s',
                       getattr(lead, 'pk', '?'), exc)
    return False, False


# Days a QUOTE_SENT lead stays at FOLLOW_UP before being parked COLD (no
# recent activity). Kept as a module-level constant so tests can patch it.
_COLD_AFTER_FOLLOWUP_DAYS = 30


#: CIQ523 — la ligne de journal quand le Froid est sauté.
NOTE_EXPIRATION_EN_ATTENTE = ("expiration : lead en attente d'un accord — "
                              'non parqué')


def _advance_lead_on_expiry(lead, today):
    """Avance l'étape du lead lié à un devis expiré (QUOTE_SENT → FOLLOW_UP,
    puis FOLLOW_UP → COLD si inactif depuis COLD_AFTER_FOLLOWUP_DAYS jours).

    Ne recule JAMAIS. Ignore les leads perdus. Utilise les clés STAGES.py.
    Renvoie (moved_to_followup: bool, moved_to_cold: bool).

    CRX20 — les deux écritures passent par ``apps.crm.services.
    appliquer_stage_lead`` (chemin canonique qui émet ``lead_stage_changed``)
    et les clés d'étape viennent d'``apps.crm.stages`` (donc de la STAGES.py
    racine, règle #2) — plus aucun littéral d'étape ici.
    """
    from datetime import timedelta
    from apps.crm import stages
    from apps.crm.services import appliquer_stage_lead
    # ADEV56 — le chatter du lead est lu/écrit par sa relation inverse
    # (`lead.activites`), jamais par un import de `apps.crm.models`.
    NOTE = 'note'  # LeadActivity.Kind.NOTE

    if lead.perdu:
        return False, False

    moved_fup = False

    if lead.stage == stages.QUOTE_SENT:
        # Only advance if lead is not already further.
        from apps.crm.services import _rang_funnel
        if _rang_funnel(lead.stage) < _rang_funnel(stages.FOLLOW_UP):
            ancien = lead.stage
            moved_fup = appliquer_stage_lead(lead, stages.FOLLOW_UP, user=None)
            if moved_fup:
                from apps.crm import activity as crm_activity
                # Pass raw stage keys; _display resolves choices labels.
                crm_activity.log_bulk_change(
                    lead, user=None,
                    field='stage',
                    old_val=ancien,
                    new_val=stages.FOLLOW_UP,
                )
        return moved_fup, False

    if lead.stage == stages.FOLLOW_UP:
        # Park COLD only if no activity in last _COLD_AFTER_FOLLOWUP_DAYS days.
        cutoff = today - timedelta(days=_COLD_AFTER_FOLLOWUP_DAYS)
        recent_activity = lead.activites.filter(
            created_at__date__gte=cutoff,
        ).exists()
        if recent_activity:
            return False, False
        # CIQ523 — un lead qui ATTEND une décision déclarée (étiquette
        # « En attente d'un accord », ou une relance datée à venir) n'est
        # jamais parqué au Froid par l'expiration de son devis : le passage
        # est SAUTÉ et journalisé. Aucune étape nouvelle (STAGES.py
        # intouché) ; le statut ``expire`` du devis reste posé (règle #4).
        from apps.crm.selectors import lead_en_attente_ou_veille
        if lead_en_attente_ou_veille(lead.pk, today, company=lead.company):
            lead.activites.create(
                company=lead.company, user=None, kind=NOTE,
                body=NOTE_EXPIRATION_EN_ATTENTE)
            return False, False
        # CADV84 (D-CADV-4) — LE point d'écriture du parcage : la raison reste
        # en champ. L'envoi du devis est la touche : ``exiger_touche=False``.
        from apps.crm.services import parquer_lead
        parquer_lead(lead, 'pas_maintenant_sans_date', None, None,
                     exiger_touche=False)
        return False, True

    return False, False
