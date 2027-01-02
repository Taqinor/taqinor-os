"""Les papiers d'un appareil du parc (certificat du fabricant…), fondateur, 02/01/2027.

Le SAV tient les appareils, leurs dates et leurs alertes ; la bibliothèque tient
les fichiers. Rien ne s'allume tant que le SAV ne déclare pas ``sav.equipement``
dans les ``record_targets`` de son manifeste : avant, aucun lien ne peut se poser.
"""
from django.db.models import Q

from . import selectors
from .models import DocumentLien

APPAREIL = 'sav.equipement'
MAX_FICHES = 200


def _ouverts(user):
    """Les appareils que ``user`` lit (droit et portée de l'écran du SAV), ou ``None``."""
    from apps.records.models import ALLOWED_TARGETS
    from apps.sav.selectors_assistant import equipements_visibles
    from core.permissions import _user_has_or_legacy
    if (tuple(APPAREIL.split('.')) not in ALLOWED_TARGETS or getattr(user, 'company_id', None) is None
            or not _user_has_or_legacy(user, 'equipement_voir')):
        return None
    return equipements_visibles(user)


def _critere(client, lead, chantier, q, mots, fiches):
    from core.recherche_fts import contient
    if fiches is not None:
        return Q(pk__in=fiches.get(APPAREIL, ()))
    critere = Q(pk__in=[])
    if q:
        for champ in ('numero_serie', 'installation__client__nom', 'installation__client__prenom',
                      'client_vente__nom', 'client_vente__prenom'):
            critere |= contient(champ, q)
    for mot in mots:  # un nom de fichier ne désigne un appareil que par son numéro
        if any(signe.isdigit() for signe in mot):
            critere |= contient('numero_serie', mot)
    if client:
        critere |= Q(installation__client_id=client) | Q(client_vente_id=client)
    if lead:
        critere |= Q(installation__lead_id=lead) | Q(installation__devis__lead_id=lead)
    if chantier:
        critere |= Q(installation_id=chantier)
    return critere


def fiches_a_pieces(user, *, client=None, lead=None, chantier=None, q='', mots=(), fiches=None, **_autres):
    """Même forme que les sélecteurs du CRM, des ventes et des chantiers (DT-35)."""
    ouverts = _ouverts(user)
    if ouverts is None or not (client or lead or chantier or q or mots or (fiches or {}).get(APPAREIL)):
        return []
    lignes = ouverts.filter(_critere(client, lead, chantier, q, mots, fiches)).order_by('-pk').distinct().values(
        'pk', 'numero_serie', 'produit__nom', 'client_vente_id', 'client_vente__prenom', 'client_vente__nom',
        'installation__client_id', 'installation__client__prenom', 'installation__client__nom')
    return [_fiche(ligne) for ligne in (lignes if fiches is not None else lignes[:MAX_FICHES])]


def _fiche(ligne):
    par = 'installation__client' if ligne['installation__client_id'] else 'client_vente'
    numero = f'n° {ligne["numero_serie"]}' if ligne['numero_serie'] else ''
    return {
        'model': APPAREIL, 'id': ligne['pk'], 'client': ligne[f'{par}_id'],
        'client_nom': ' '.join(filter(None, (ligne[f'{par}__prenom'], ligne[f'{par}__nom']))),
        'libelle': ' '.join(filter(None, ('matériel', ligne['produit__nom'], numero)))}


def papiers_des_appareils(user, ids):
    """``{appareil: [fichiers]}`` pour ceux de ``ids`` que ``user`` ouvre : les
    pièces jointes et les documents reliés, récents d'abord, même forme que le
    volet d'une fiche. Liste vide : aucun papier. Un certificat couvre plusieurs
    appareils : il paraît sous chacun."""
    from .pieces_fiche import avec_details, cibles, ligne_de_document, ligne_de_piece, pieces_lisibles
    fiches = fiches_a_pieces(user, fiches={APPAREIL: list(ids)})
    papiers = {fiche['id']: [] for fiche in fiches}
    if not papiers:
        return papiers
    critere, _index = cibles(fiches)
    for piece in pieces_lisibles(user).filter(critere):
        papiers[piece.object_id].append(ligne_de_piece(piece, user, None))
    liens = list(DocumentLien.objects.filter(critere, document__in=selectors.document_ids_visibles(user)))
    documents = {d.pk: d for d in avec_details(
        selectors.documents_visible_to_user(user).filter(pk__in={lien.document_id for lien in liens}))}
    for lien in liens:
        papiers[lien.object_id].append(ligne_de_document(documents[lien.document_id], None, lien.pk))
    for lignes in papiers.values():
        lignes.sort(key=lambda ligne: ligne['date'], reverse=True)
    return papiers
