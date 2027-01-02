"""Lot 7 (V-F-03, V-F-04, V-F-12, V-E-07, V-E-08, V-E-17) — les PRÉDICATS de la
liste des devis : vieux brouillon, brouillon rangé, chaque onglet, devis corrigé
que le client n'a pas relu, vente à facturer.

Un seul endroit, trois lecteurs : les LIGNES d'un onglet (``filtrer_vue``), son
NOMBRE (``nombres_des_onglets``) et les drapeaux d'une ligne
(``annoter_lignes``). Le nombre d'un onglet est donc toujours le ``count`` de la
liste qu'il ouvre. Lecture seule ; contrats ``contract_samples/devis_onglets.json``
et ``devis_ranger_brouillons.json``.

« Pas touché par quelqu'un » se lit sur ``Devis.updated_at`` : le balayage des
totaux et les rendus n'y touchent pas (``update()``, ``update_fields``) ; une
resynchronisation du catalogue qui CHANGE un brouillon l'avance, et le brouillon
reste alors visible — l'erreur va dans le sens qui ne cache rien.
"""
from __future__ import annotations

from datetime import timedelta
from functools import cached_property

#: D-VENTES-3 — un brouillon resté 30 jours sans modification est « vieux ».
JOURS_VIEUX_BROUILLON = 30
#: « Expirent bientôt » : la règle « à relancer » de la synthèse.
JOURS_EXPIRE_BIENTOT = 7

ONGLETS = ('a_envoyer', 'jamais_ouverts', 'ouverts_sans_reponse',
           'expirent_bientot', 'acceptes_a_facturer')
BROUILLONS = ('recents', 'vieux', 'ranges')

#: ``?tri=`` → la colonne triée en base, sur toutes les pages.
COLONNES_DE_TRI = {
    'client': 'client__nom',
    'date_creation': 'date_creation',
    'modification': 'updated_at',
    'total': 'total_affiche_range',  # un total rangé pas à jour est remplacé (``_total_montre``)
}
TRIS = tuple(signe + cle for cle in COLONNES_DE_TRI for signe in ('', '-'))

#: Une date ISO que PostgreSQL sait convertir, et rien d'autre : un marqueur
#: abîmé (« hier », 2026-99-99, 30 février) n'atteint jamais la conversion.
_DATE_ISO = (
    r'^(20\d\d-('
    r'(0[1-9]|1[0-2])-(0[1-9]|1\d|2[0-8])'
    r'|(0[13-9]|1[0-2])-(29|30)'
    r'|(0[13578]|1[02])-31)'
    r'|20(0[48]|[2468][048]|[13579][26])-02-29)'
    r'[T ]([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?'
    r'(Z|[+-](0\d|1[0-4]):[0-5]\d)?$')


class PredicatsDevis:
    """Les prédicats d'une société à un instant ; chacun est calculé au plus
    une fois (réglages et ventes signées relus une fois par requête)."""

    def __init__(self, company, *, maintenant=None):
        from django.utils import timezone
        self.company = company
        self.maintenant = maintenant or timezone.now()
        self.jour = timezone.localdate(self.maintenant)

    # ── brouillons : vieux | rangé | récent, une partition exacte ──
    @cached_property
    def _touche_recemment(self):
        """Colonne de modification vide (vieux devis) : on lit la création."""
        from django.db.models import Q
        seuil = self.maintenant - timedelta(days=JOURS_VIEUX_BROUILLON)
        return (Q(updated_at__isnull=False, updated_at__gt=seuil)
                | Q(updated_at__isnull=True, date_creation__gt=seuil))

    @cached_property
    def brouillon_range(self):
        """Rangé ET pas retouché depuis : une retouche le ramène dans la liste."""
        from django.db.models import F, Q
        return (Q(statut='brouillon', range_le__isnull=False)
                & (Q(updated_at__isnull=True) | Q(updated_at__lte=F('range_le'))))

    @cached_property
    def _pas_range(self):
        from django.db.models import F, Q
        return (Q(range_le__isnull=True)
                | Q(updated_at__isnull=False, updated_at__gt=F('range_le')))

    @cached_property
    def vieux_brouillon(self):
        from django.db.models import Q
        seuil = self.maintenant - timedelta(days=JOURS_VIEUX_BROUILLON)
        return (Q(statut='brouillon') & self._pas_range
                & (Q(updated_at__isnull=False, updated_at__lte=seuil)
                   | Q(updated_at__isnull=True, date_creation__lte=seuil)))

    @cached_property
    def sans_vieux_ni_ranges(self):
        from django.db.models import Q
        return ~Q(statut='brouillon') | (self._pas_range & self._touche_recemment)

    # ── onglets ──
    @cached_property
    def _pas_expire(self):
        from .utils.expiry import q_expiration
        return q_expiration(self.company, apres=self.jour)

    @cached_property
    def _ouvert_par_le_client(self):
        from django.db.models import Exists, OuterRef

        from .models import ShareLink
        return Exists(ShareLink.objects.filter(
            devis=OuterRef('pk'), first_viewed_at__isnull=False))

    @cached_property
    def a_envoyer(self):
        from django.db.models import Q
        return Q(statut='brouillon') & self._pas_expire

    @cached_property
    def jamais_ouverts(self):
        from django.db.models import Q
        return Q(statut='envoye') & self._pas_expire & ~Q(self._ouvert_par_le_client)

    @cached_property
    def ouverts_sans_reponse(self):
        from django.db.models import Q
        return Q(statut='envoye') & self._pas_expire & Q(self._ouvert_par_le_client)

    @cached_property
    def expirent_bientot(self):
        """La règle « à relancer » de l'en-tête (``synthese_liste_devis``)."""
        from django.db.models import Q

        from .utils.expiry import q_expiration
        return Q(is_active=True, statut='envoye') & q_expiration(
            self.company, apres=self.jour,
            avant=self.jour + timedelta(days=JOURS_EXPIRE_BIENTOT))

    @cached_property
    def acceptes_a_facturer(self):
        """ZFAC12 — le sélecteur du rappel « à facturer », jamais recodé."""
        from django.db.models import Q

        from .selectors_facturation import devis_a_facturer_qs
        return Q(pk__in=devis_a_facturer_qs(self.company).values('pk'))

    @cached_property
    def corrige_non_relu(self):
        """V-F-12 — envoyé, corrigé après l'envoi (``etude_params.
        resync_apres_envoi.date``) et pas rouvert par le client depuis. Un
        marqueur sans date lisible n'est pas compté : rien ne dit quand."""
        from django.db.models import Case, DateTimeField, Exists, OuterRef, Q, When
        from django.db.models.fields.json import KeyTextTransform, KeyTransform
        from django.db.models.functions import Cast

        from .models import Devis, ShareLink
        date = KeyTextTransform('date', KeyTransform('resync_apres_envoi', 'etude_params'))
        rouvert = ShareLink.objects.filter(devis=OuterRef('pk')).filter(
            Q(last_viewed_at__gte=OuterRef('corrige_le'))
            | Q(first_viewed_at__gte=OuterRef('corrige_le')))
        corriges = (
            Devis.all_objects.filter(pk=OuterRef('pk'), statut='envoye')
            .annotate(corrige_texte=date)
            .annotate(corrige_le=Case(
                When(corrige_texte__regex=_DATE_ISO,
                     then=Cast('corrige_texte', DateTimeField())),
                default=None, output_field=DateTimeField()))
            .filter(corrige_le__isnull=False)
            .filter(~Exists(rouvert)))
        return Q(Exists(corriges))

    def onglet(self, cle):
        if cle not in ONGLETS:
            raise ValueError("Onglet inconnu : %r" % (cle,))
        return getattr(self, cle)


def filtrer_vue(qs, predicats, *, q='', brouillons=None, client=None,
                corriges_non_relus=False):
    """Les filtres de la vue, HORS onglet : ce que tous les onglets partagent.
    Une recherche lève le masquage des vieux brouillons : un devis cherché par
    sa référence se trouve toujours."""
    if client is not None:
        qs = qs.filter(client_id=client)
    if brouillons == 'vieux':
        qs = qs.filter(predicats.vieux_brouillon)
    elif brouillons == 'ranges':
        qs = qs.filter(predicats.brouillon_range)
    elif brouillons == 'recents' and not q:
        qs = qs.filter(predicats.sans_vieux_ni_ranges)
    if corriges_non_relus:
        qs = qs.filter(predicats.corrige_non_relu)
    return qs


def _total_montre(qs, company):
    """Le montant que la ligne montre, comme expression SQL : le total rangé, et pour les seuls devis
    dont il n'est pas à jour, le montant relu (``selectors_listes.montants_en_grand``)."""
    from django.db.models import Case, DecimalField, F, Value, When

    from .selectors_listes import montants_en_grand
    _lus, montants, perimes = montants_en_grand(qs, company)
    colonne = F(COLONNES_DE_TRI['total'])
    if not perimes:
        return colonne
    decimal = DecimalField(max_digits=14, decimal_places=2)
    return Case(*(When(pk=pk, then=Value(montants[pk], output_field=decimal)) for pk in perimes),
                default=colonne, output_field=decimal)


def trier(qs, tri, company):
    """L'ordre de TOUTE la vue ; un devis sans valeur va à la fin dans les deux
    sens, la clé primaire départage."""
    from django.db.models import F
    from django.db.models.functions import Lower
    if not tri:
        return qs
    descend, cle = tri.startswith('-'), tri.lstrip('-')
    colonne = _total_montre(qs, company) if cle == 'total' else F(COLONNES_DE_TRI[cle])
    if cle == 'client':
        colonne = Lower(colonne)
    ordre = colonne.desc(nulls_last=True) if descend else colonne.asc(nulls_last=True)
    return qs.order_by(ordre, '-pk' if descend else 'pk')


#: Le drapeau d'une ligne → l'attribut posé par la base.
DRAPEAUX = {
    'vieux_brouillon': 'vieux_brouillon',
    'brouillon_range': 'brouillon_range',
    'corrige_non_relu': 'corrige_non_relu',
    'a_facturer': 'acceptes_a_facturer',
    'expire_bientot': 'expirent_bientot',
}


def annoter_lignes(qs, predicats):
    """Les drapeaux des lignes, calculés par la base avec la page : aucune
    requête par devis."""
    from django.db.models import BooleanField, Case, Value, When
    return qs.annotate(**{
        'lot7_%s' % champ: Case(
            When(getattr(predicats, nom), then=Value(True)),
            default=Value(False), output_field=BooleanField())
        for champ, nom in DRAPEAUX.items()})


def drapeaux_de_la_ligne(devis):
    """``{drapeau: bool}`` d'un devis : ceux que la liste a posés, sinon les
    mêmes prédicats relus pour ce seul devis (ligne servie hors de la liste)."""
    from .models import Devis
    if not hasattr(devis, 'lot7_vieux_brouillon'):
        lu = None
        if devis.pk:
            lu = annoter_lignes(
                Devis.all_objects.filter(pk=devis.pk), PredicatsDevis(devis.company),
            ).values(*('lot7_%s' % champ for champ in DRAPEAUX)).first()
        for champ in DRAPEAUX:
            setattr(devis, 'lot7_%s' % champ, bool(lu and lu['lot7_%s' % champ]))
    return {champ: getattr(devis, 'lot7_%s' % champ) for champ in DRAPEAUX}


def nombres_des_onglets(qs, predicats):
    """``{'tous': n, <onglet>: n}`` de la vue filtrée, en UNE requête."""
    from django.db.models import Count
    return qs.order_by().aggregate(
        tous=Count('pk'),
        **{cle: Count('pk', filter=predicats.onglet(cle)) for cle in ONGLETS})


def nombres_de_la_portee(qs, predicats):
    """Vieux brouillons, brouillons rangés et devis corrigés non relus de la
    portée (sans la recherche ni l'onglet)."""
    from django.db.models import Count
    return qs.order_by().aggregate(
        vieux_brouillons=Count('pk', filter=predicats.vieux_brouillon),
        brouillons_ranges=Count('pk', filter=predicats.brouillon_range),
        corriges_non_relus=Count('pk', filter=predicats.corrige_non_relu))


def total_de_la_vue(qs, company):
    """``(total, en_attente)`` — V-E-17 : la somme, sur TOUTE la vue, du montant que chaque ligne
    montre en grand (``selectors_listes.montants_en_grand``). ``en_attente`` compte les devis dont le
    total rangé n'était pas à jour ; leur montant, relu, est compris dans le total."""
    from core.money import quantize_mad

    from .selectors_listes import montants_en_grand
    _lus, montants, perimes = montants_en_grand(qs, company)
    return float(quantize_mad(sum(montants.values()) or 0)), len(perimes)
