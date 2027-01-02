"""AOOM1 — sélecteurs LECTURE SEULE de PRÉCHARGEMENT, pour les LISTES d'autres
apps qui sérialisent des devis.

Même famille que ``selectors_cadence`` / ``selectors_facturation`` : une surface
de lecture cross-app exposée par ``ventes``, que ``crm`` appelle sans jamais
importer ``apps.ventes.models`` (frontière M3).

Pourquoi un module à part et non ``selectors.py`` : ce dernier est un FICHIER
MUR de 2 079 lignes, dont la garde C20 (``scripts/check_forme_code.py``)
interdit la croissance — budget 0 ligne nette.
"""
from __future__ import annotations

import functools
import logging

logger = logging.getLogger(__name__)


def prefetch_devis_liste_leads(prefixe='devis'):
    """AOOM1 — LE préchargement des devis d'une LISTE de leads, SANS leur
    ``etude_params``.

    Rend le tuple à passer tel quel à ``prefetch_related(*…)`` depuis
    ``apps.crm`` : les devis, leurs lignes AVEC produit (ERR-PERF-CRM-N1 : la
    garde de cache de ``lignes_avec_produit`` n'économise la requête que si
    chaque ligne porte DÉJÀ son produit) et le successeur d'une V1 remplacée
    (``devis_modifiabilite`` lit ``superseded_by.reference``).

    CE QUI CHANGE (incident du 02/11/2026, mesuré sur la copie anonymisée de
    la production) : les devis arrivent ``defer('etude_params')`` + les seuls
    chemins que la liste lit (``scenario``, ``nombre_proprietes``,
    ``resync_apres_envoi.date``) ANNOTÉS en SQL —
    :data:`~apps.ventes.utils.annotations_devis.ANNOTATION_PAR_CLE` en est
    l'unique table. Les 225 devis d'une page de 200 leads portaient 39,3 Mio
    de JSON ``etude_params`` (jusqu'à 1,45 Mio pour un seul devis : l'étude
    horaire C&I), décodés en ~123 Mio d'objets Python à CHAQUE requête pour
    lire ces trois chemins — +254 Mio de RSS définitifs par worker, 3 Gio de
    conteneur saturés, 17 workers tués par le noyau dans la journée.

    Aucun montant ne change : les lecteurs passent tous par
    ``utils.annotations_devis.cle_etude``, qui rend la même valeur ET le même
    type. Un lecteur d'un chemin NON annoté coûterait une requête PAR DEVIS
    (champ déferré) — le budget de requêtes de
    ``apps/crm/tests_perf_n1_leads.py`` rougit alors, il ne se tait pas.
    """
    from django.db.models import Prefetch

    return (
        Prefetch(prefixe, queryset=_devis_sans_etude()),
        f'{prefixe}__lignes__produit',
        f'{prefixe}__superseded_by',
    )


def prefetch_devis_resume(prefixe='devis'):
    """ACVI94 — le préchargement RÉSUMÉ des devis d'une liste de leads (cockpit,
    objectifs, attribution) : statut, dates et montants sans le JSON d'étude.

    Les chemins de ``ANNOTATION_PAR_CLE`` restent annotés : ``total_ttc`` lit
    ``scenario`` et ``nombre_proprietes`` par ``cle_etude`` ; sans eux, chaque
    lecture de montant rechargerait la colonne déferrée, devis par devis."""
    from django.db.models import Prefetch

    return (Prefetch(prefixe, queryset=_devis_sans_etude()),)


def prefetch_devis_ordonnes():
    """L5F-058 — les devis d'un lead, du plus récent au plus ancien, avec leurs
    lignes, sous ``devis_ordonnes`` : lu par l'export .xlsx des leads du CRM,
    qui n'importe pas ``ventes.models``."""
    from django.db.models import Prefetch

    from .models import Devis

    return Prefetch(
        'devis',
        queryset=Devis.objects.order_by(
            '-date_creation').prefetch_related('lignes'),
        to_attr='devis_ordonnes')


def prefetch_lignes_avec_produit(prefixe='devis'):
    """Les lignes des devis d'une LISTE, leur produit JOINT : une requête pour les deux.

    À passer tel quel à ``prefetch_related(*…)`` sur un queryset qui porte déjà ses
    devis (``select_related``), depuis une autre app (frontière M3).
    """
    from django.db.models import Prefetch

    from .models import LigneDevis

    return (Prefetch(f'{prefixe}__lignes', queryset=LigneDevis.objects.select_related('produit')),)


def _chemins_d_etude():
    """``{nom annoté: expression}`` des seuls chemins d'``etude_params`` qu'une liste lit."""
    from django.db.models.fields.json import KeyTransform

    from .utils.annotations_devis import ANNOTATION_PAR_CLE

    def _extrait(chemin):
        """``etude_params -> … -> derniere_cle`` pour un chemin imbriqué.

        ``->`` (``KeyTransform``) à TOUS les niveaux, jamais ``->>`` : le
        résultat reste du jsonb, que Django redécode — un entier revient
        ``int``, une chaîne ``str``, comme la lecture du JSON. ``->>``
        ramènerait tout en texte et ``nombre_proprietes`` stocké ``3.0``
        deviendrait ``int('3.0')`` → ValueError → 1 villa : un TOTAL FAUX.
        """
        cles = (chemin,) if isinstance(chemin, str) else tuple(chemin)
        expression = 'etude_params'
        for cle in cles:
            expression = KeyTransform(cle, expression)
        return expression

    return {annote: _extrait(chemin) for chemin, annote in ANNOTATION_PAR_CLE.items()}


def _devis_sans_etude():
    """Les devis ``defer('etude_params')`` avec ses seuls chemins lus ANNOTÉS."""
    from .models import Devis

    return (Devis.objects
            # Le verdict d'un devis clos lit sa signature électronique.
            .select_related('signature')
            .defer('etude_params', 'signature__signature_image',
                   'signature__user_agent')
            .annotate(**_chemins_d_etude()))


# ---------------------------------------------------------------------------
# T4-X4-005 — la liste des devis (``/ventes/devis``) paginée PAR LE SERVEUR :
# l'écran chargeait TOUS les devis (590 pour un responsable ≈ 48 Mo) pour
# filtrer, chercher et compter dans le navigateur. Les filtres et la synthèse
# de l'en-tête sont calculés ici, sur la portée déjà bornée par la vue.
# ---------------------------------------------------------------------------
#: Statuts effectifs de la liste : le statut stocké, sauf qu'un devis en
#: attente dont la validité est passée se lit « expire » (T7, ``utils.expiry``).
STATUTS_EFFECTIFS = ('brouillon', 'envoye', 'accepte', 'refuse', 'expire')


def filtrer_liste_devis(qs, company, *, q=None, statut_effectif=None,
                        actifs=False, auteurs=None, recherche=False):
    """Recherche (référence ou nom du client), statut effectif, versions
    remplacées masquées, auteurs — les mêmes règles que l'écran appliquait
    aux devis chargés, appliquées en SQL.

    P95-04 — une RECHERCHE rend aussi le devis accepté dont la révision n'est
    pas encore acceptée : il reste la vente en vigueur (D-ADEV-1).
    ``recherche`` : l'appelant cherche par son propre texte (assistant)."""
    from django.db.models import Q
    from django.utils import timezone

    from .utils.expiry import q_expire_a_la_volee

    if q:
        qs = qs.filter(Q(reference__icontains=q) | Q(client__nom__icontains=q))
    if statut_effectif:
        expire = q_expire_a_la_volee(company, timezone.localdate())
        if statut_effectif == 'expire':
            qs = qs.filter(Q(statut='expire') | expire)
        elif statut_effectif in ('brouillon', 'envoye'):
            qs = qs.filter(statut=statut_effectif).exclude(expire)
        else:
            qs = qs.filter(statut=statut_effectif)
    if actifs:
        visibles = Q(is_active=True)
        if q or recherche:
            from .selectors import devis_signes_en_vigueur
            visibles |= Q(pk__in=devis_signes_en_vigueur(company).filter(
                superseded_by__isnull=False).values('pk'))
        qs = qs.filter(visibles)
    if auteurs:
        qs = qs.filter(created_by_id__in=auteurs)
    return qs


# ADEV162 — le total d'un devis est calculé par le MOTEUR du PDF
# (``display_totals``, 20 à 30 ms par devis, inexprimable en SQL) : sur 583
# devis la synthèse prenait 11 à 21 s à froid. Il est donc RANGÉ sur le devis
# (``total_affiche_range``) avec l'EMPREINTE de tout ce dont il a été calculé
# (``total_affiche_empreinte``), écrit hors de toute lecture par
# ``domain.etudes.ranger_totaux_affiches`` (après chaque écriture du devis et
# de ses lignes, balayage planifié, commande). La synthèse relit l'empreinte et
# ne sert le total rangé que si elle CONCORDE ; sinon elle recalcule (et ne
# range rien : un GET n'écrit jamais). L'empreinte couvre les DONNÉES que le
# calcul lit sans requête (la ligne du devis hors horodatage et colonnes
# rangées, ses lignes, leurs produits hors colonnes de stock, les fiches
# techniques, le client, la société et son profil) et le CODE : l'empreinte
# des sources de ``_SOURCES_DU_TOTAL`` — tout déploiement qui y touche
# périme tous les totaux rangés (le balayage les recalcule).
_HORS_EMPREINTE = frozenset({'updated_at', 'search_vector', 'lock_version',
                             'total_affiche_range', 'total_affiche_empreinte',
                             'range_le'})  # lot 7 : ranger un brouillon ne change aucun total
# Colonnes de ``stock.Produit`` réécrites par la vie du stock et que le calcul
# du total ne lit pas (prouvé par ``test_aprf6_liste_sans_conception``) :
# hors empreinte, sinon un mouvement de stock périmerait tous les devis du
# panneau courant. Toute AUTRE colonne, présente ou future, est hachée.
# D-ACAL-169 — ``panneau_par_defaut`` (le panneau désigné de la société) ne
# décide qu'une composition NOUVELLE (``domain.panneau_defaut.devis_a_naitre``) ;
# un devis existant lit le panneau de SES lignes : le total affiché ne le lit
# jamais, et désigner un autre panneau ne périme aucun total rangé.
PRODUIT_HORS_EMPREINTE = frozenset({
    'quantite_stock', 'seuil_alerte', 'date_mise_a_jour',
    'prix_achat', 'quantite_reappro_cible', 'delai_appro_jours', 'fournisseur_id',
    'panneau_par_defaut'})
# Les sources dont le total affiché dépend : tout ``apps/ventes`` (moteur,
# options, arrondis, classement, multivilla…), ``core`` (``core.money``),
# ``apps/parametres`` (profil, tarifs) et la ville de calcul du lead, hors
# tests et migrations ; ``test_aprf6_liste_sans_conception`` vérifie que chaque
# fichier du dépôt exécuté par ``display_totals`` y est.
_SOURCES_DU_TOTAL = ('apps/ventes', 'core', 'apps/parametres', 'apps/crm/devis_selectors.py')
# Les SEULES colonnes du lead que le calcul lit (``crm.ville_effective``, quand
# l'étude n'a pas figé sa ville) — relevé par le même test : le reste du lead
# (score, date de modification…) bouge chaque jour sans rien changer au total.
LEAD_LU_PAR_LE_TOTAL = ('ville', 'ville_reference')
PREFETCH_TOTAUX = ('lignes', 'lignes__produit', 'lignes__produit__fiche_technique')


def fichiers_du_total():
    """Les fichiers ``.py`` de ``_SOURCES_DU_TOTAL`` (chemins absolus, triés)."""
    import os

    from django.conf import settings
    trouves = []
    for source in _SOURCES_DU_TOTAL:
        chemin = os.path.join(str(settings.BASE_DIR), source)
        if source.endswith('.py'):
            trouves.append(chemin)
            continue
        for racine, dossiers, fichiers in os.walk(chemin):
            dossiers[:] = sorted(x for x in dossiers if x not in ('tests', 'migrations', '__pycache__'))
            trouves += [os.path.join(racine, f) for f in fichiers
                        if f.endswith('.py') and not f.startswith('test')]
    return sorted(trouves)


@functools.lru_cache(maxsize=1)
def empreinte_du_code():
    """Le hachage des octets des sources du total, calculé UNE fois par
    processus (≈ 1 000 fichiers lus au premier appel)."""
    import hashlib
    h = hashlib.sha256()
    for chemin in fichiers_du_total():
        with open(chemin, 'rb') as f:
            h.update(f.read())
    return h.hexdigest()


def _sql_empreinte_devis():
    """La grosse ligne du devis (étude de 60 Ko) et la ville du lead hachées par la
    base — en Python, 600 études coûtaient 1,4 s de ``repr``."""
    from django.db import connection

    from .models import Devis
    q = connection.ops.quote_name
    table = q(Devis._meta.db_table)
    colonnes = ', '.join('%s.%s' % (table, q(f.column)) for f in Devis._meta.concrete_fields
                         if f.attname not in _HORS_EMPREINTE)
    lead = q(Devis._meta.get_field('lead').related_model._meta.db_table)
    lus = ', '.join('l.%s' % q(c) for c in LEAD_LU_PAR_LE_TOTAL)
    # Sûr (bandit B608) : les cinq morceaux interpolés sont des IDENTIFIANTS, tous
    # passés par ``quote_name`` — table et colonnes tirées de ``Devis._meta``, table
    # du lead de ``_meta`` du modèle lié, colonnes du lead de la constante de module
    # ``LEAD_LU_PAR_LE_TOTAL``, ``lead_id`` littéral ; aucune valeur de requête,
    # de réglage ni de contenu de base.
    return ("md5(ROW(%s)::text) || COALESCE((SELECT md5(ROW(%s)::text) FROM %s l"  # nosec B608
            " WHERE l.id = %s.%s), '-')" % (colonnes, lus, lead, table, q('lead_id')))


def devis_pour_les_totaux(qs, *, leger=False):
    """Le jeu de lecture UNIQUE de la synthèse et de l'écrivain : mêmes
    lignes chargées, donc même empreinte des deux côtés. ``leger`` laisse en
    base les gros blocs JSON du devis (l'empreinte les hache en SQL) : la
    synthèse ne les charge que pour les devis à recalculer."""
    from django.db.models.expressions import RawSQL

    from .serializers import CHAMPS_RETIRES_LISTE_DEVIS
    # Sûr (bandit B611) : SQL fait des seuls identifiants cités de _sql_empreinte_devis, sans paramètre.
    empreinte = RawSQL(_sql_empreinte_devis(), ())  # nosec B611
    # ACAL1220 — ``signature`` : lue par le drapeau du une-page, sans requête par devis.
    qs = (qs.select_related('client', 'lead', 'company', 'signature').order_by('pk')
          .prefetch_related(None).prefetch_related(*PREFETCH_TOTAUX)
          .annotate(empreinte_sql_adev162=empreinte))
    return qs.defer(*CHAMPS_RETIRES_LISTE_DEVIS) if leger else qs


def profil_pour_les_totaux(company):
    """Le profil société relu EN BASE (un profil tout juste créé garde en
    mémoire ses valeurs par défaut non normalisées : l'empreinte différerait)."""
    from apps.parametres.models import CompanyProfile
    profil = CompanyProfile.lire(company)
    if getattr(profil, 'pk', None):
        profil.refresh_from_db()
    return profil


def _valeurs(obj, hors=_HORS_EMPREINTE):
    if obj is None:
        return None
    return [f.value_from_object(obj) for f in obj._meta.concrete_fields
            if f.attname not in hors]


def empreinte_total_affiche(devis, profil):
    """L'empreinte de ce que ``display_totals`` lit pour ce devis."""
    import hashlib
    lignes = sorted(((lg.pk, _valeurs(lg),
                      _valeurs(lg.produit if lg.produit_id else None,
                               _HORS_EMPREINTE | PRODUIT_HORS_EMPREINTE),
                      _valeurs(getattr(lg.produit, 'fiche_technique', None)
                               if lg.produit_id else None))
                     for lg in devis.lignes.all()), key=lambda t: t[0])
    contenu = repr((empreinte_du_code(), devis.empreinte_sql_adev162, lignes,
                    _valeurs(devis.client), _valeurs(devis.company), _valeurs(profil)))
    return hashlib.sha256(contenu.encode('utf-8')).hexdigest()


def total_du_moteur(devis, display_totals, donnees=None):
    """``donnees`` reste vide quand le moteur a échoué (total de repli)."""
    from decimal import Decimal
    return Decimal(str(display_totals(devis, lignes_prechargees=True,
                                      donnees=donnees)['total'] or 0))


#: ACAL2085 — le nombre de devis recalculés par paquet (une page de liste : mémoire bornée).
PAQUET_DE_TOTAUX = 50


def totaux_du_moteur(qs, cles):
    """ACAL2085 — ``{pk: (total, calculé)}`` des devis ``cles`` de ``qs``, recalculés par
    ``display_totals`` PAR PAQUETS lus comme une page de liste (``lignes_de_la_page`` +
    ``productible_de_liste`` : calepinages, leads, pièces météo et réglages de société lus une fois
    par paquet, le devis préchargé jamais relu) — le nombre de requêtes ne grandit plus avec le
    nombre de devis à recalculer (mesuré : 15 requêtes par devis sans le bloc). Mêmes valeurs que
    la colonne « Total TTC » de la liste. ``calculé`` est faux pour un total de REPLI (moteur en
    échec). Rien n'est écrit ; la mémoire du bloc ne survit pas au paquet."""
    from core import request_cache

    from .horaire.productible_pose import lignes_de_la_page, productible_de_liste
    from .quote_engine.builder import display_totals
    cles, totaux = list(cles), {}
    for debut in range(0, len(cles), PAQUET_DE_TOTAUX):
        paquet = list(devis_pour_les_totaux(qs.filter(pk__in=cles[debut:debut + PAQUET_DE_TOTAUX])))
        for company_id in sorted({devis.company_id for devis in paquet}):
            de_la_societe = [devis for devis in paquet if devis.company_id == company_id]
            # Lot 42 (S3-4) — hors requête (le balayage est une tâche), les réglages de société étaient
            # relus pour CHAQUE devis (14 requêtes par devis mesurées) : un mémo par paquet et par société.
            with request_cache.request_scope(), lignes_de_la_page(), \
                    productible_de_liste(de_la_societe, de_la_societe[0].company):
                for devis in de_la_societe:
                    donnees = {}
                    totaux[devis.pk] = (total_du_moteur(devis, display_totals, donnees), bool(donnees))
    return totaux


#: Lot 42 (S3-4) — préfixe de l'empreinte d'un total de REPLI (moteur en échec au rangement) : le
#: total est lu tel quel par la synthèse (c'est celui de la colonne) et le balayage le retente.
REPLI = 'repli:'

#: Lot 42 (S3-4) — une seule demande de rangement en tâche de fond par société et par fenêtre.
DELAI_DEMANDE_DE_RANGEMENT_S = 300


def total_range_valide(devis, profil):
    """Le total rangé si son empreinte concorde avec la relecture (total du moteur ou total de
    repli rangé pour CETTE empreinte), sinon None."""
    if devis.total_affiche_range is None:
        return None
    empreinte = empreinte_total_affiche(devis, profil)
    if devis.total_affiche_empreinte in (empreinte, REPLI + empreinte):
        return devis.total_affiche_range
    return None


def _demander_le_rangement(company):
    """Lot 42 (S3-4) — des totaux rangés sont périmés : le balayage part en tâche de fond (file
    ``scheduled``), une fois par fenêtre et par société. La lecture n'écrit rien en base."""
    from django.core.cache import cache

    from .scheduled import ranger_totaux_affiches_planifie
    if not cache.add('ventes:totaux_a_ranger:%s' % getattr(company, 'pk', ''), 1, DELAI_DEMANDE_DE_RANGEMENT_S):
        return
    try:
        ranger_totaux_affiches_planifie.apply_async()
    except Exception:  # noqa: BLE001 — file injoignable : le balayage planifié passera (D-ENF22-BLE001)
        logger.warning('S3-4 : rangement des totaux non demandé', exc_info=True)


def _devis_pour_le_noyau(qs):
    """Les devis dont le total rangé n'est pas à jour, lus pour ``Devis.total_ttc`` sans requête par
    devis : lignes et produits préchargés, gros JSON laissés en base, chemins lus ANNOTÉS. Le
    registre ``overrides`` (scénario déclaré) et ``clauses_appliquees`` (fiches figées à l'envoi)
    sont lus par le noyau : chargés."""
    return (qs.order_by('pk').select_related('company').prefetch_related(None)
            .prefetch_related('lignes', 'lignes__produit')
            .defer('etude_params', 'roof_layout', 'electrical_design', 'offres_tailles_config',
                   'custom_data')
            .annotate(**_chemins_d_etude()))


def montants_en_grand(qs, company):
    """``(devis lus, {pk: montant}, perimes)`` — LE montant de chaque devis, celui que la colonne
    « Total TTC » montre en grand (``total_affiche``) : l'option signée quand elle est connue, sinon
    l'option mise en avant par le document. Total de la vue, tri « Total TTC » et cartes par statut
    lisent TOUS cette fonction.

    Un total rangé à jour est servi tel quel. Périmé ou absent, il n'est JAMAIS lu : le montant vient
    du noyau (``Devis.total_ttc``, même règle d'option, au centime — la garde AMOT48 du moteur les
    compare), sans rappeler le moteur du PDF ; le rangement est demandé en tâche de fond."""
    profil = profil_pour_les_totaux(company)
    lus = list(devis_pour_les_totaux(qs, leger=True).iterator(chunk_size=100))
    montants = {devis.pk: total_range_valide(devis, profil) for devis in lus}
    perimes = [pk for pk, montant in montants.items() if montant is None]
    if perimes:
        for devis in _devis_pour_le_noyau(qs.filter(pk__in=perimes)).iterator(chunk_size=100):
            montants[devis.pk] = devis.total_ttc
        _demander_le_rangement(company)
    return lus, montants, perimes


def _totaux_par_statut(qs, company, jour):
    """``(par_statut, en_attente)`` — nombre et total par statut effectif des devis de ``qs``
    (:func:`montants_en_grand`) ; ``en_attente`` compte ceux dont le total rangé n'était pas à jour."""
    from decimal import Decimal

    from .utils.expiry import is_expired
    par_statut = {s: {'count': 0, 'total': Decimal('0')} for s in STATUTS_EFFECTIFS}
    lus, montants, perimes = montants_en_grand(qs, company)
    for devis in lus:
        cle = 'expire' if is_expired(devis, today=jour) else devis.statut
        cellule = par_statut.setdefault(cle, {'count': 0, 'total': Decimal('0')})
        cellule['count'] += 1
        cellule['total'] += montants[devis.pk] or Decimal('0')
    return par_statut, len(perimes)


def synthese_liste_devis(qs, company):
    """Les cartes de la liste sur TOUTE la portée (pas sur la page) : nombre et total par statut
    effectif, option batterie des acceptés — comptés sur les devis de la liste ouverte par défaut
    (ni version remplacée, ni vieux brouillon, ni brouillon rangé) —, devis à relancer (envoyés,
    validité ≤ 7 jours), versions remplacées. Le total est celui de la colonne « Total TTC »
    (:func:`montants_en_grand`)."""
    from django.utils import timezone

    from core.money import quantize_mad

    from .selectors_onglets_devis import PredicatsDevis
    jour = timezone.localdate()
    predicats = PredicatsDevis(company)
    en_jeu = qs.filter(is_active=True).filter(predicats.sans_vieux_ni_ranges)
    par_statut, en_attente = _totaux_par_statut(en_jeu, company, jour)
    for cellule in par_statut.values():  # une seule règle d'arrondi de l'argent (core.money)
        cellule['total'] = float(quantize_mad(cellule['total']))
    a_relancer = (qs.filter(predicats.expirent_bientot)
                  .values('id', 'reference'))
    acceptes = en_jeu.filter(statut='accepte')
    return {
        'total': qs.count(),
        'remplaces': qs.filter(is_active=False).count(),
        'par_statut': par_statut,
        # Faux : ``totaux_en_attente`` montants viennent du noyau, leur total rangé n'étant pas à jour.
        'totaux_a_jour': not en_attente, 'totaux_en_attente': en_attente,
        'a_relancer': [{'id': d['id'], 'reference': d['reference']}
                       for d in a_relancer],
        'batterie': {
            'avec': acceptes.filter(option_acceptee='avec_batterie').count(),
            'sans': acceptes.filter(option_acceptee='sans_batterie').count(),
        },
    }


def devis_de_la_societe(company_id, devis_ids):
    """ACHT1983 — les devis ``devis_ids`` de la société ``company_id``, en une
    requête. Lus par ``installations`` (montant contracté d'un programme)."""
    from .models import Devis
    return Devis.objects.filter(company_id=company_id, id__in=devis_ids)


def options_sous_la_pose(devis, layout):
    """R5 — voir ``domain.compte_de_la_pose.options_sous_la_pose``. Lecture seule."""
    from apps.ventes.domain.compte_de_la_pose import options_sous_la_pose as lire
    return lire(devis, layout)
