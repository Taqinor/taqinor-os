"""Déléguer ses dossiers (fondateur, 17/11/2026) — « mes leads deviennent ceux
de la commerciale », en un geste.

Une touche de relance n'a PAS de responsable propre : l'écran la montre au
responsable de son lead. Changer le responsable des leads déplace donc leurs
touches ouvertes. Le geste passe par ``reattribuer_lead`` (jamais un
``update()``) : le nouveau responsable est notifié de ce qu'il hérite, la
touche de passation « prévenir le client » n'est posée, sur demande, que sur
un dossier déjà contacté et hors Froid ; la file est recalée.

PÉRIMÈTRE — « tout ce qui peut encore produire une tâche » : les leads de
``de`` ni perdus, ni archivés, ni opposés (``ne_plus_contacter``), ni
supprimés (le gestionnaire ``objects`` les exclut) ; un lead SIGNÉ seulement
s'il porte encore une touche ouverte (« Confirmer la signature », acompte).
Les leads Froid suivent, qu'ils aient une touche ouverte ou non : un réveil
futur leur en créera une. Seul retour possible : déléguer à nouveau.
"""
from django.db import transaction
from django.db.models import Exists, OuterRef, Q

from . import activity, stages
from .cadence_plan import sync_relance_activity
from .cadence_reponses import reattribuer_lead


class DelegationRefusee(Exception):
    """Refus NOMMÉ : ``champ`` dit sous quel champ l'écran l'affiche,
    ``statut`` le code HTTP : 400 valeur mal formée, 403 hors portée, 404 collègue
    introuvable, 409 état (compte désactivé, sans CRM, même personne) — ENF11."""

    def __init__(self, champ, message, statut=400):
        super().__init__(message)
        self.champ = champ
        self.message = message
        self.statut = statut


def _utilisateur_de_la_societe(company, valeur, champ):
    from authentication.models import CustomUser

    if isinstance(valeur, bool) or not isinstance(valeur, (int, str)):
        raise DelegationRefusee(champ, 'Collègue invalide.')
    try:
        pk = int(valeur)
    except (TypeError, ValueError):
        raise DelegationRefusee(champ, 'Collègue invalide.') from None
    cible = CustomUser.objects.filter(pk=pk, company=company).first()
    if cible is None:
        raise DelegationRefusee(
            champ, 'Collègue introuvable dans cette société.', statut=404)
    return cible


def resoudre_delegation(user, corps, *, exiger_vers=True):
    """``(de, vers)`` validés : société, portée, cible active, ``de`` ≠ ``vers``.

    ``de`` absent = l'appelant. ``de`` ≠ appelant exige que ``de`` soit dans la
    portée de visibilité de l'appelant (``visible_user_ids`` — la règle du CRM,
    ``None`` = tout)."""
    from core.scoping import visible_user_ids

    company = user.company
    brut_vers = corps.get('vers')
    # Aperçu sans cible (GET nu) : les chiffres de ce qui partirait.
    vers = (None if not exiger_vers and brut_vers in (None, '', 'null')
            else _utilisateur_de_la_societe(company, brut_vers, 'vers'))
    brut_de = corps.get('de')
    de = (user if brut_de in (None, '', 'null')
          else _utilisateur_de_la_societe(company, brut_de, 'de'))
    # ENF11 — un ÉTAT (compte désactivé, même personne) est un 409, jamais un 400.
    if vers is not None and not vers.is_active:
        raise DelegationRefusee(
            'vers', 'Ce collègue est désactivé : choisissez un compte actif.',
            statut=409)
    if vers is not None and not _a_acces_au_crm(vers):
        raise DelegationRefusee(
            'vers', 'Ce collègue n’a pas accès au CRM : choisissez un autre '
                    'compte.', statut=409)
    if vers is not None and de.pk == vers.pk:
        raise DelegationRefusee(
            'vers', 'Ces dossiers appartiennent déjà à cette personne : '
                    'choisissez un autre collègue.', statut=409)
    if de.pk != user.pk:
        visibles = visible_user_ids(user)
        if visibles is not None and de.pk not in visibles:
            raise DelegationRefusee(
                'de', "Vous ne pouvez déléguer que les dossiers de votre "
                      "périmètre.", statut=403)
    return de, vers


def _a_acces_au_crm(cible):
    """La cible peut-elle travailler la file du CRM ? La règle de lecture d'un
    module (admin et compte sans rôle fin passent)."""
    from authentication.permissions import peut_lire_module

    return peut_lire_module(cible, 'crm')


def leads_a_deleguer(user, de):
    """Les leads de ``de`` (société de ``user``, portée de ``user``) qui
    peuvent encore produire une tâche. UNE définition : l'aperçu et l'écriture
    la lisent toutes les deux."""
    from .models import RelanceEtape
    from .portee_selectors import leads_visibles

    ouverte = RelanceEtape.objects.filter(
        lead_id=OuterRef('pk'), statut=RelanceEtape.Statut.A_FAIRE)
    return leads_visibles(user, user.company).filter(
        owner=de, perdu=False, is_archived=False, ne_plus_contacter=False,
    ).annotate(delegation_touche_ouverte=Exists(ouverte)).filter(
        ~Q(stage=stages.SIGNED) | Q(delegation_touche_ouverte=True))


def apercu_delegation(user, de):
    """Les trois chiffres de la boîte de dialogue : dossiers, touches ouvertes
    (``a_faire``), dont en retard (la règle de la pastille, L5S-042)."""
    from core.dates import aujourd_hui_local

    from .controle_suivi import compter_en_retard, seuil_retard
    from .models import RelanceEtape

    leads = leads_a_deleguer(user, de)
    today = aujourd_hui_local()
    ouvertes = RelanceEtape.objects.filter(
        company=user.company, statut=RelanceEtape.Statut.A_FAIRE,
        lead_id__in=leads.values('id'))
    echues = ouvertes.filter(due_date__lt=seuil_retard(user.company, today))
    return {
        'dossiers': leads.count(),
        'etapes_ouvertes': ouvertes.count(),
        'etapes_en_retard': compter_en_retard(echues, user.company, today),
    }


def liste_a_blanc(user, de):
    """L5S-214 — ce que « Confier » ferait des dossiers de ``de`` : l'aperçu de
    la boîte, les rappels promis et les fiches signées qui partiraient, ce qui
    resterait chez ``de``, et les identifiants des fiches (la liste d'avant,
    pour pouvoir revenir). Des nombres et des identifiants, aucun nom ;
    lectures seules."""
    from .file_suivi import est_un_rappel_promis
    from .models import RelanceEtape
    from .portee_selectors import leads_visibles

    partants = leads_a_deleguer(user, de)
    ids = list(partants.order_by('pk').values_list('pk', flat=True))
    ouvertes = RelanceEtape.objects.filter(
        company=user.company, statut=RelanceEtape.Statut.A_FAIRE)
    convenues = ouvertes.filter(
        lead_id__in=ids, rappel_convenu_le__isnull=False)
    restants = leads_visibles(user, user.company).filter(
        owner=de).exclude(pk__in=ids)
    return {
        **apercu_delegation(user, de),
        'rappels_promis': sum(map(est_un_rappel_promis, convenues)),
        'fiches_signees': partants.filter(stage=stages.SIGNED).count(),
        'fiches_restantes': restants.count(),
        'etapes_ouvertes_restantes': ouvertes.filter(
            lead_id__in=restants.values('pk')).count(),
        'lead_ids': ids,
    }


def deleguer_dossiers(user, de, vers, *, prevenir_clients=False):
    """Confie à ``vers`` les leads de ``de`` : une transaction, ``reattribuer_lead``
    par dossier, la ligne d'Historique « en masse » de la réattribution en lot.

    Renvoie l'aperçu pris AVANT l'écriture (ce que l'écran a annoncé) plus le
    nombre de dossiers confiés et de touches de passation posées."""
    chiffres = apercu_delegation(user, de)
    confies = passations = 0
    with transaction.atomic():
        for lead in leads_a_deleguer(user, de).select_related('owner'):
            ancien = lead.owner
            etape = reattribuer_lead(
                lead, user, vers, prevenir_client=prevenir_clients)
            activity.log_bulk_change(lead, user, 'owner', ancien, vers)
            sync_relance_activity(lead, user)
            confies += 1
            passations += 1 if etape is not None else 0
    return {**chiffres, 'confies': confies, 'passations_posees': passations}
