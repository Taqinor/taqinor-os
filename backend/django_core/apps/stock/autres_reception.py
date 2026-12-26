"""ASTK291 — « autre chose est arrivé » : des articles livrés sans être dans
la commande.

Rien n'entre en stock à la confirmation : chaque article ouvre une ligne
« à vérifier » (trop-reçu, rien d'attendu) qu'un responsable tranche. La
saisie est gardée sur le détail de la réception. Aucun prix.
"""
from rest_framework import serializers

from core.champs_stricts import ChaineStricte, EntierStrict, QUANTITE_MAX
from core.refus_numero import NumeroRefuse

from .erreurs_achats import ConflitEtat, EtatIncompatible
from .models import DetailReception, PointAVerifier, Produit, ReceptionFournisseur
from .utils.params import ID_MAX


class ListeAutres(serializers.ListSerializer):
    """En lecture, la liste vient du détail de la réception."""

    def get_attribute(self, reception):
        lot = self.context.get('lot') or {}
        return presenter_autres(reception, lot.get('noms'))


class AutreArticleSerializer(serializers.Serializer):
    """Un article arrivé sans avoir été commandé."""
    produit = EntierStrict(min_value=1, max_value=ID_MAX)
    quantite = EntierStrict(min_value=1, max_value=QUANTITE_MAX)
    numeros_serie = serializers.ListField(
        child=ChaineStricte(max_length=100), required=False, allow_null=True)
    nom = serializers.CharField(read_only=True)

    class Meta:
        list_serializer_class = ListeAutres


def autres_saisis(reception):
    detail = getattr(reception, 'detail', None)
    return (detail.saisie or {}).get('autres') or [] if detail else []


def saisie_gardee(reception):
    """La saisie, relue en base (l'instance en main peut dater d'avant)."""
    detail = DetailReception.objects.filter(
        company=reception.company, reception=reception).first()
    return detail.saisie or {} if detail else {}


def autres_gardes(reception):
    return saisie_gardee(reception).get('autres') or []


def noms_des_autres(company, receptions):
    """``{id: nom}`` des articles non commandés de ces réceptions."""
    ids = [a['produit'] for r in receptions for a in autres_saisis(r)]
    if not ids:
        return {}
    return dict(Produit.objects.filter(
        company=company, pk__in=ids).values_list('pk', 'nom'))


def presenter_autres(reception, noms=None):
    saisis = autres_saisis(reception)
    if not saisis:
        return []
    if noms is None:
        noms = noms_des_autres(reception.company, [reception])
    return [{**a, 'nom': noms.get(a['produit'], '')} for a in saisis]


def brouillons_avec_article(produit):
    """Les réceptions en brouillon qui citent cet article comme « autre » :
    ``{(nom, nom au pluriel): nombre}``, vide si aucune. La saisie n'a pas de
    clé étrangère, la suppression de l'article ne les verrait pas."""
    nombre = ReceptionFournisseur.objects.filter(
        company_id=produit.company_id, statut=ReceptionFournisseur.Statut.BROUILLON,
        detail__saisie__autres__contains=[{'produit': produit.pk}]).count()
    meta = ReceptionFournisseur._meta
    return {(str(meta.verbose_name), str(meta.verbose_name_plural)): nombre} if nombre else {}


def valider_autres(company, bon_commande, autres):
    """La saisie nettoyée ; 400 si un article est inconnu de la société, déjà
    dans la commande, répété, ou porte plus de numéros que d'unités."""
    from .services import motif_series_en_trop
    ids = [a['produit'] for a in autres]
    noms = dict(Produit.objects.filter(company=company, pk__in=ids).values_list('pk', 'nom'))
    commandes = set(bon_commande.lignes.values_list('produit_id', flat=True))
    propres = []
    for autre in autres:
        produit, numeros = autre['produit'], [
            n.strip() for n in autre.get('numeros_serie') or [] if n.strip()]
        en_trop = motif = motif_series_en_trop(len(numeros), autre['quantite'])
        if produit not in noms:
            motif = 'Article inconnu.'
        elif produit in commandes:
            raise ConflitEtat(
                f'« {noms[produit]} » est dans la commande : saisissez-le sur sa ligne.')
        elif ids.count(produit) > 1:
            raise ConflitEtat(f'« {noms[produit]} » est saisi deux fois.')
        if motif and motif == en_trop:
            raise NumeroRefuse('autres', motif, produit, numeros[autre['quantite']])
        if motif:
            raise serializers.ValidationError({'autres': [motif]})
        propres.append({'produit': produit, 'quantite': autre['quantite'],
                        'numeros_serie': numeros})
    return propres


def ouvrir_points_autres(reception, user):
    """À la confirmation : un point « à vérifier » par article non commandé."""
    for autre in autres_gardes(reception):
        produit = Produit.objects.filter(
            company=reception.company, pk=autre['produit']).first()
        if produit is None:
            raise EtatIncompatible(
                'Un article hors commande de cette réception n’existe plus : '
                'corrigez la réception.')
        quantite = autre['quantite']
        accord = 's' if quantite > 1 else ''
        message = (f'{quantite} {produit.nom} arrivé{accord} sans être commandé{accord} '
                   f'à la réception {reception.reference}.')
        PointAVerifier.objects.create(
            company=reception.company, type=PointAVerifier.Type.TROP_RECU,
            message=message[:300], produit=produit, quantite=quantite,
            reception=reception, created_by=user)


def lignes_autres(reception, points, noms=None):
    """Les entrées ``trop_recu`` des articles non commandés : rien d'attendu."""
    sortie = []
    for autre in presenter_autres(reception, noms):
        point = next((p for p in points if p.produit_id == autre['produit']
                      and p.quantite == autre['quantite']), None)
        if point is None:
            continue
        points.remove(point)
        sortie.append({
            'produit_id': autre['produit'], 'nom': autre['nom'], 'attendu': 0,
            'compte': autre['quantite'], 'entre': 0, 'en_trop': autre['quantite'],
            'point_id': point.pk})
    return sortie
