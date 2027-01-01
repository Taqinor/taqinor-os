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


#: L5S-096 — le nombre de fiches cochées qu'un geste peut confier.
FICHES_MAX = 200


def resoudre_fiches(user, de, corps):
    """L5S-096 — les fiches cochées (``lead_ids``) à confier, ``None`` si le
    corps n'en porte pas (tous les dossiers de ``de``, le geste d'origine).

    Une fiche hors du périmètre de ``leads_a_deleguer`` (autre société, hors
    portée, à quelqu'un d'autre, signée, perdue…) refuse tout le geste."""
    brut = corps.get('lead_ids')
    if brut is None:
        return None
    if (not isinstance(brut, list) or not brut or any(
            isinstance(i, bool) or not isinstance(i, int) for i in brut)):
        raise DelegationRefusee(
            'lead_ids', 'Choisissez au moins une fiche à confier.')
    ids = set(brut)
    if len(ids) > FICHES_MAX:
        raise DelegationRefusee(
            'lead_ids', f'{FICHES_MAX} fiches au plus à la fois '
                        f'({len(ids)} choisies).')
    # Comparés en Python : un entier géant déborderait la colonne en base.
    confiables = set(leads_a_deleguer(user, de).values_list('pk', flat=True))
    absentes = len(ids - confiables)
    if absentes:
        raise DelegationRefusee(
            'lead_ids', f'{absentes} fiche(s) choisie(s) ne font pas partie '
                        'des dossiers à confier de cette personne : rien n’a '
                        'été confié.', statut=404)
    return sorted(ids)


def leads_a_deleguer(user, de, lead_ids=None):
    """Les leads de ``de`` (société de ``user``, portée de ``user``) qui
    peuvent encore produire une tâche ; jamais une fiche signée, même avec une
    étape ouverte (D-SUIVI-25). UNE définition : l'aperçu et l'écriture la
    lisent toutes les deux. ``lead_ids`` : seulement ces fiches
    (``resoudre_fiches``)."""
    from .portee_selectors import leads_visibles

    leads = leads_visibles(user, user.company).filter(
        owner=de, perdu=False, is_archived=False, ne_plus_contacter=False,
    ).exclude(stage=stages.SIGNED)
    return leads if lead_ids is None else leads.filter(pk__in=lead_ids)


def apercu_delegation(user, de, lead_ids=None):
    """Les trois chiffres de la boîte de dialogue : dossiers, touches ouvertes
    (``a_faire``), dont en retard (la règle de la pastille, L5S-042)."""
    from core.dates import aujourd_hui_local

    from .controle_suivi import compter_en_retard, seuil_retard
    from .models import RelanceEtape

    leads = leads_a_deleguer(user, de, lead_ids)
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
    la boîte et les rappels promis qui partiraient, ce qui resterait chez
    ``de`` (dont les fiches signées, D-SUIVI-25), et les identifiants des fiches (la liste d'avant,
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
        'fiches_signees': restants.filter(stage=stages.SIGNED).count(),
        'fiches_restantes': restants.count(),
        'etapes_ouvertes_restantes': ouvertes.filter(
            lead_id__in=restants.values('pk')).count(),
        'lead_ids': ids,
    }


def deleguer_dossiers(user, de, vers, *, prevenir_clients=False,
                      lead_ids=None):
    """Confie à ``vers`` les leads de ``de`` (ou les seules fiches
    ``lead_ids``, L5S-096) : une transaction, ``reattribuer_lead``
    par dossier, la ligne d'Historique « en masse » de la réattribution en lot.

    Renvoie l'aperçu pris AVANT l'écriture (ce que l'écran a annoncé) plus le
    nombre de dossiers confiés et de touches de passation posées."""
    chiffres = apercu_delegation(user, de, lead_ids)
    confies = passations = 0
    with transaction.atomic():
        for lead in leads_a_deleguer(
                user, de, lead_ids).select_related('owner'):
            ancien = lead.owner
            etape = reattribuer_lead(
                lead, user, vers, prevenir_client=prevenir_clients)
            activity.log_bulk_change(lead, user, 'owner', ancien, vers)
            sync_relance_activity(lead, user)
            confies += 1
            passations += 1 if etape is not None else 0
    return {**chiffres, 'confies': confies, 'passations_posees': passations}
