"""COP-G4 — libellés des devis et des factures nommés dans l'aperçu d'une
proposition de l'assistant, pour ``GET /api/django/agent/libelles/``.

Lecture seule, bornée à la SOCIÉTÉ et à la PORTÉE de l'utilisateur, avec la
règle de visibilité des viewsets (créateur dans la portée ; pour un devis, le
responsable du lead voit aussi les devis de SON lead ; périmètre d'entités).
Un objet inconnu, d'une autre société ou hors portée est ABSENT du résultat,
jamais une erreur. Le montant d'un devis est son total TTC, celui d'une facture
son total TTC et son reste dû — jamais un prix d'achat ni une marge. Montants
formatés par le formateur unique ``core.formats_fr`` (comme les documents).

Point d'entrée cross-app : ``apps.ventes.selectors`` (façade) a atteint les 2 000
lignes et ne grossit plus — l'app ``agent`` importe CE module de sélecteurs.
"""
from decimal import Decimal

from core.formats_fr import formater_montant, formater_nombre

DEVISE = 'MAD'


def _montant_ttc(valeur):
    return f'{formater_montant(Decimal(str(valeur or 0)), DEVISE)} TTC'


def _client_nom(document):
    client = getattr(document, 'client', None)
    return (getattr(client, 'nom', '') or '').strip()


def _assembler(*morceaux):
    return ' — '.join(m for m in morceaux if m)


def _devis_visibles(user):
    """Devis de la société que ``user`` voit (même règle que ``DevisViewSet``)."""
    from django.db.models import Q

    from authentication.scoping import visible_user_ids
    from core.entite_scoping import scope_entite_queryset

    from apps.crm.selectors import lead_ids_du_responsable

    from .models import Devis

    qs = Devis.objects.filter(company_id=user.company_id)
    visibles = visible_user_ids(user)
    if visibles is not None:
        qs = qs.filter(Q(created_by__in=visibles)
                       | Q(lead_id__in=lead_ids_du_responsable(user)))
    return scope_entite_queryset(qs, user, 'entite')


def _factures_visibles(user):
    from authentication.scoping import scope_queryset
    from core.entite_scoping import scope_entite_queryset

    from .models import Facture

    qs = scope_queryset(
        Facture.objects.filter(company_id=user.company_id), user,
        ['created_by'])
    return scope_entite_queryset(qs, user, 'entite')


def bons_commande_visibles(user):
    """Bons de commande que ``user`` voit (règle de ``BonCommandeViewSet``)."""
    from core.scoping import scope_queryset

    from .models import BonCommande

    return scope_queryset(BonCommande.objects.filter(company_id=user.company_id),
                          user, ['devis__created_by'])


def dossiers_reglementaires_visibles(user):
    """Dossiers réglementaires que ``user`` voit : la société ; pour un lecteur
    entré par ses chantiers, ceux de SES chantiers (``BorneAuChantierMixin``)."""
    from .gardes_lecture import lecteur_sans_code_ventes
    from .models import RegulatoryDossier

    qs = RegulatoryDossier.objects.filter(company_id=user.company_id)
    if not lecteur_sans_code_ventes(user):
        return qs
    from apps.installations.selectors import chantiers_visibles

    return qs.filter(devis_id__in=chantiers_visibles(user).values('devis_id'))


def _libelle_devis(devis):
    """« DEV-202611-0045 — Benali — 84 500,00 MAD TTC (envoyé) »."""
    from .selectors import montants_devis

    ttc = montants_devis([devis.pk], devis.company).get(
        devis.pk, {}).get('ttc')
    return _assembler(devis.reference, _client_nom(devis),
                      _montant_ttc(ttc)) + f' ({devis.get_statut_display().lower()})'


def _libelle_facture(facture):
    """« FAC-202611-0012 — Benali — 25 350,00 MAD TTC, reste dû 25 350,00 »."""
    montant = _montant_ttc(facture.total_ttc)
    du = formater_nombre(Decimal(str(facture.montant_du or 0)), decimales=2)
    return _assembler(facture.reference, _client_nom(facture),
                      f'{montant}, reste dû {du}')


def libelles_ventes(user, *, devis=None, facture=None):
    """``{'devis': …, 'facture': …}`` pour les identifiants donnés qui existent
    dans la société ET la portée de ``user`` (les autres clés manquent). Un
    utilisateur sans société, ou sans le droit de LIRE les ventes
    (``ventes_voir``, la garde des listes devis et factures), ne voit rien."""
    from core.permissions import _user_has_or_legacy

    if (getattr(user, 'company_id', None) is None
            or not _user_has_or_legacy(user, 'ventes_voir')):
        return {}
    out = {}
    if devis:
        trouve = (_devis_visibles(user).filter(pk=devis)
                  .select_related('client', 'company').first())
        if trouve is not None:
            out['devis'] = _libelle_devis(trouve)
    if facture:
        trouve = (_factures_visibles(user).filter(pk=facture)
                  .select_related('client').first())
        if trouve is not None:
            out['facture'] = _libelle_facture(trouve)
    return out


def devis_ids_des_sujets(company_id, *, leads=(), clients=()):
    """ATCH60 — ids des devis de la société dont le lead ou le client est
    listé, tous statuts. Listes vides ⇒ ``[]`` sans requête. Lecture pure."""
    leads, clients = list(leads), list(clients)
    if not leads and not clients:
        return []
    from django.db.models import Q

    from .models import Devis

    return list(Devis.objects.filter(
        Q(lead_id__in=leads) | Q(client_id__in=clients),
        company_id=company_id).values_list('pk', flat=True))


def devis_fige_par_statut(devis):
    """P95-09 — le mot du statut (« accepté », « refusé », « expiré ») d'un
    devis ACTIF que ``domain/modifiabilite`` gèle par son statut, ``''`` sinon.
    Un tel devis ne se resynchronise pas : il se révise. Lecture pure."""
    from .domain.modifiabilite import _libelle_statut, gel_par_statut

    return _libelle_statut(devis).lower() if gel_par_statut(devis) else ''


#: Fiches rendues au plus par une recherche de pièces (``q``).
MAX_FICHES = 200


def fiches_a_pieces(user, *, client=None, lead=None, devis=None, q='', telephone='', mots=(), fiches=None):
    """DT-35 — devis et factures dont les pièces se lisent depuis une fiche
    ``client``, ``lead`` ou ``devis``, ou dont le client ou la référence
    contient ``q`` (ou l'un des ``mots``) : ``[{'model', 'id', 'libelle', 'reference', 'client',
    'client_nom'}]``, dans la portée de ``user``. Aucun montant. ``fiches`` :
    ``{modèle: [ids]}``, celles-là seulement."""
    from django.db.models import Q

    from authentication.permissions import peut_lire_module
    from core.recherche_fts import contient

    if getattr(user, 'company_id', None) is None or not peut_lire_module(user, 'ventes'):
        return []
    if fiches is not None:
        du_devis, de_la_facture = (
            Q(pk__in=fiches.get(modele, ())) for modele in ('ventes.devis', 'facturation.facture'))
    elif q or mots:
        du_devis = Q(pk__in=[])
        for mot in mots or [q]:
            du_devis |= (contient('client__nom', mot) | contient('client__prenom', mot)
                         | contient('reference', mot))
        de_la_facture = du_devis
    elif telephone:
        # Un numéro est une coordonnée : il ne se cherche qu'avec ``client_pii_voir``.
        du_devis = contient('client__telephone', telephone) if user.can_view_client_pii else Q(pk__in=[])
        de_la_facture = du_devis
    elif client:
        du_devis = de_la_facture = Q(client_id=client)
    elif devis or lead:
        du_devis = Q(pk=devis) if devis else Q(lead_id=lead)
        de_la_facture = Q(devis_id=devis) if devis else Q(lead_id=lead) | Q(devis__lead_id=lead)
    else:
        return []
    return [
        {'model': modele, 'id': pk, 'reference': reference, 'client': du_client,
         'client_nom': ' '.join(filter(None, (prenom, nom))), 'libelle': f'{mot} {reference}'}
        for modele, mot, qs in (
            ('ventes.devis', 'devis', _devis_visibles(user).filter(du_devis)),
            ('facturation.facture', 'facture', _factures_visibles(user).filter(de_la_facture)))
        for pk, reference, du_client, prenom, nom in qs.order_by('-pk').values_list(
            'pk', 'reference', 'client_id', 'client__prenom', 'client__nom').distinct()[:MAX_FICHES]]
