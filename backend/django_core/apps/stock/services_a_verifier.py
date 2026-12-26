"""Laisser passer, puis vérifier (L5 Stock, D10 et D12).

Une sortie, un chargement ou un retour qui dépasse n'est pas bloqué : le
premier envoi répond ``Depassement`` (409, ``code=depassement``, rien n'est
écrit), le second, confirmé, passe et ouvre un ``PointAVerifier``.
"""
from rest_framework import status
from rest_framework.exceptions import APIException

from .camionnettes_chargees import autres_chantiers
from .droits_gestes import chantiers_lus


class Depassement(APIException):
    """409 — le geste dépasse ce qui est libre ; à renvoyer confirmé.

    ``lignes`` : la forme ``exemple_409_depassement`` de
    ``contract_samples/gestes_stock.json``."""

    status_code = status.HTTP_409_CONFLICT
    default_code = 'depassement'

    def __init__(self, lignes):
        n = len(lignes)
        sujet = '1 article dépasse' if n == 1 else f'{n} articles dépassent'
        demande = all(isinstance(ligne, LigneAuDelaDuBesoin) for ligne in lignes)
        phrase = f'{sujet} {"ce que le chantier demande" if demande else "ce qui est libre"}.'
        super().__init__(phrase, code='depassement')
        self.detail = {'detail': phrase, 'code': 'depassement', 'lignes': lignes}


def inscrire_point(*, company, type, message, produit, quantite, user, emplacement=None,
                   installation=None, ligne_geste=None, mouvement=None, reception=None):
    """Ouvre une ligne « à vérifier ». À appeler dans la transaction du geste."""
    from .models import PointAVerifier
    return PointAVerifier.objects.create(
        company=company, type=type, message=message[:300], produit=produit, quantite=quantite,
        created_by=user, emplacement=emplacement, installation=installation,
        ligne_geste=ligne_geste, mouvement=mouvement, reception=reception)


def depassements(company, demandes, emplacement=None, installation=None, lecteur=None):
    """Les articles demandés au-delà de ce qui est libre, forme du 409.

    ``demandes`` : ``{produit (verrouillé): quantité}``. Libre pour CE geste =
    disponible + ce qui est promis à CE chantier − ce qu'il a déjà chargé
    ailleurs − ce que les autres ont chargé sans promesse ; jamais plus que ce
    que le lieu de départ contient, moins ce que cette camionnette porte pour
    d'autres chantiers. Liste vide : rien ne dépasse. ``lecteur`` : les phrases
    taisent les chantiers qu'il ne lit pas."""
    from .camionnettes_chargees import charge_pour_les_autres, charge_sans_promesse, dont_charges_pour
    from .lieux import quantite_du_lieu
    from .profil_article import poser_noms_courts
    from .quantites import quantites
    from .services import _own_reservation_map
    propres = _own_reservation_map(installation) if installation is not None else {}
    deja = _deja_charge_ailleurs(company, installation, emplacement)
    pour_les_autres = charge_pour_les_autres(company, demandes, emplacement, installation)
    sans_promesse = charge_sans_promesse(company, demandes, installation)
    hors_besoin = _au_dela_du_besoin(company, demandes, emplacement, installation)
    lignes = []
    for produit, demande in demandes.items():
        mots = quantites(produit)
        au_lieu = quantite_du_lieu(produit, emplacement.pk) if emplacement is not None else max(mots.en_stock, 0)
        autres = pour_les_autres.get(produit.pk, {})
        libre = max(mots.disponible + propres.get(produit.pk, 0) - deja.get(produit.pk, 0)
                    - sans_promesse.get(produit.pk, 0), 0)
        a_prendre = max(au_lieu - sum(autres.values()), 0)
        libre_ici = demande <= min(libre, a_prendre)
        besoin = hors_besoin.get(produit.pk)
        if libre_ici and besoin is None:
            continue
        promis_a = _promis_aux_autres(company, produit, installation, lecteur)
        phrase = _phrase(demande, au_lieu, libre, emplacement, promis_a)
        if autres and demande > a_prendre:
            phrase = (f'« {emplacement.nom} » en compte {au_lieu}, '
                      f'dont {dont_charges_pour(company, autres, lecteur)}.')
        ligne = {
            'produit_id': produit.pk, 'nom': produit.nom, 'demande': demande, 'au_lieu': au_lieu,
            'disponible': min(libre, a_prendre) if autres else libre, 'promis_a': promis_a, 'message': phrase}
        if besoin is not None:
            reste, deja_dit = besoin
            ligne = LigneAuDelaDuBesoin(ligne, disponible=min(ligne['disponible'], reste),
                                        message=deja_dit if libre_ici else f'{deja_dit} {phrase}')
        lignes.append(ligne)
    return poser_noms_courts(company, lignes)


class LigneAuDelaDuBesoin(dict):
    """Une ligne de dépassement du besoin du chantier : même forme servie."""


def _au_dela_du_besoin(company, demandes, emplacement, installation):
    """``{article: (ce que le chantier peut encore prendre, la phrase)}`` des
    articles de son besoin que ce geste ferait dépasser : encore en camionnette
    hors du lieu de départ, plus posé ou sorti, plus la demande."""
    if installation is None:
        return {}
    from apps.installations.selectors_promesses import besoins_du_chantier
    from .bilan_chantier import bilans
    besoins = besoins_du_chantier(installation, [produit.pk for produit in demandes])
    if not besoins:
        return {}
    charges = {}
    for ligne in bilans(company, [installation])[installation.pk]:
        if emplacement is None or ligne['emplacement'].pk != emplacement.pk:
            charges[ligne['produit'].pk] = charges.get(ligne['produit'].pk, 0) + ligne['a_rendre']
    trop = {}
    for produit, demande in demandes.items():
        if produit.pk not in besoins:
            continue
        promis, sorti = besoins[produit.pk]
        charge = charges.get(produit.pk, 0)
        if charge + demande <= promis:
            continue
        verbe = 'chargé ou sorti' if sorti else 'chargé'
        phrase = (f'Déjà {verbe} pour ce chantier : {charge + sorti} sur {promis + sorti}.' if charge + sorti
                  else f'Ce chantier n’en demande que {promis}.')
        trop[produit.pk] = (max(promis - charge, 0), phrase)
    return trop


def _deja_charge_ailleurs(company, installation, emplacement):
    """``{article: quantité}`` que ce chantier porte déjà en camionnette : sa
    promesse est servie d'autant. Ce que le lieu de départ porte pour lui reste
    à lui : il peut l'en sortir."""
    if installation is None:
        return {}
    from .bilan_chantier import reste_charge
    deja = {}
    for (produit, lieu), quantite in reste_charge(company, installation).items():
        if emplacement is None or lieu != emplacement.pk:
            deja[produit] = deja.get(produit, 0) + quantite
    return deja


def _phrase(demande, au_lieu, libre, emplacement, promis_a):
    """La phrase de l'écran (A2 Mouvements) : le lieu d'abord, puis les promesses."""
    if demande > au_lieu:
        lieu = f'« {emplacement.nom} »' if emplacement is not None else 'Le stock'
        return f'{lieu} en compte {au_lieu}.'
    reste = reste_de_libre(libre)
    noms = [p['nom'] for p in promis_a if p['nom'] != autres_chantiers(1)]
    if len(noms) < len(promis_a):
        noms.append(autres_chantiers(len(promis_a) - len(noms)))
    if not noms:
        return f'{reste}.'
    suite = noms[0] if len(noms) == 1 else f'{", ".join(noms[:-1])} et {noms[-1]}'
    return f'{reste} : les autres sont promis à {suite}.'


def reste_de_libre(libre, passe=False):
    """« Il n’en reste qu’un de libre » ; ``passe`` : au passé, en suite de phrase."""
    debut = 'il n’en restait' if passe else 'Il n’en reste'
    return {0: f'{debut} aucun de libre', 1: f'{debut} qu’un de libre'}.get(libre, f'{debut} que {libre} de libres')


def _promis_aux_autres(company, produit, installation, lecteur):
    """Les autres chantiers qui attendent cet article, la pose la plus proche d'abord."""
    from .selectors_promis import promis_a
    promis = [{cle: p[cle] for cle in ('installation_id', 'nom', 'quantite', 'date_pose')}
              for p in promis_a(company, produit) if p['installation_id'] != getattr(installation, 'pk', None)]
    lus = chantiers_lus(company, lecteur, [p['installation_id'] for p in promis])
    return [p if p['installation_id'] in lus else {**p, 'nom': autres_chantiers(1)} for p in promis]


def points_visibles(user):
    """Les points de la société ; qui ne gère pas le magasin et n'a qu'une
    portée restreinte ne lit que ceux qu'il a créés."""
    from core.scoping import visible_user_ids

    from .droits_magasin import gere_le_magasin
    from .models import PointAVerifier
    points = PointAVerifier.objects.filter(company=user.company).select_related(
        'produit', 'emplacement__profil', 'installation__client', 'ligne_geste', 'created_by', 'regle_par')
    if not gere_le_magasin(user) and visible_user_ids(user) is not None:
        points = points.filter(created_by=user)
    return points


def points_servis(points):
    """Forme ``contract_samples/points_a_verifier.json``, sans prix."""
    from django.utils.timezone import localtime

    from apps.installations.sorties_de_stock import chantiers_servis
    from core.user_display import nom_affiche

    from .lieux import lieu_servi
    from .profil_article import poser_noms_courts
    points = list(points)
    chantiers = chantiers_servis({p.installation for p in points if p.installation_id})

    def personne(user):
        return {'id': user.pk, 'nom': nom_affiche(user)} if user is not None else None

    servis = [{
        'id': p.pk, 'type': p.type, 'message': p.message,
        'produit': {'id': p.produit_id, 'nom': p.produit.nom, 'sku': p.produit.sku},
        'quantite': p.quantite, 'emplacement': lieu_servi(p.emplacement),
        'installation': chantiers.get(p.installation_id),
        'geste_id': p.ligne_geste.geste_id if p.ligne_geste_id else None,
        'mouvement_id': p.mouvement_id, 'reception_id': p.reception_id,
        'par': personne(p.created_by), 'cree_le': localtime(p.created_at).isoformat(),
        'ouvert': p.regle_le is None, 'regle_par': personne(p.regle_par),
        'regle_le': localtime(p.regle_le).isoformat() if p.regle_le else None,
        'note_reglement': p.note_reglement,
    } for p in points]
    return poser_noms_courts(points[0].company_id, servis) if points else servis


def regler_point(*, company, pk, user, note='', decision=None):
    """Règle UN point, une seule fois. « Reçu en trop » demande une décision,
    appliquée dans la même transaction. ``None`` : inconnu dans la société."""
    from django.db import transaction
    from django.utils import timezone
    from rest_framework.exceptions import ValidationError

    from .erreurs_achats import ConflitEtat
    from .models import PointAVerifier, ReceptionFournisseur
    with transaction.atomic():
        # La réception d'abord, comme son annulation : sinon les deux gestes
        # s'attendent l'un l'autre.
        reception = PointAVerifier.objects.filter(company=company, pk=pk).values('reception_id')
        list(ReceptionFournisseur.objects.select_for_update().filter(company=company, pk__in=reception))
        point = PointAVerifier.objects.select_for_update().filter(company=company, pk=pk).first()
        if point is None:
            return None
        if point.regle_le is not None:
            raise ConflitEtat('Ce point est déjà réglé.')
        if point.type == PointAVerifier.Type.TROP_RECU:
            if not decision:
                raise ValidationError({'decision': ['Dites si vous gardez ou rendez ce qui est reçu en trop.']})
            from .trop_recu import trancher
            trancher(point, decision, user)
            point.decision = decision
        point.regle_le, point.regle_par, point.note_reglement = timezone.now(), user, note
        point.save(update_fields=['regle_le', 'regle_par', 'note_reglement', 'decision', 'updated_at'])
    return point
