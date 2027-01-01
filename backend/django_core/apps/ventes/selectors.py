"""Sélecteurs LECTURE SEULE du domaine Ventes exposés aux AUTRES apps.

Point d'entrée cross-app : les autres apps lisent les devis à travers ces
fonctions plutôt qu'en important `apps.ventes.models` directement (voir
CLAUDE.md, règle de modularité). Comportement strictement identique aux requêtes
inline d'origine.
"""

# ENF20 — le noyau d'argent PUR (aucun import d'app) vit dans
# ``domain/noyau_totaux`` : ``facturation.totaux`` et ``domain.argent`` le
# lisent sans tirer ce module ni ses lectures inter-domaines. Ré-export.
from .domain.noyau_totaux import _canonical_totaux
from .domain.noyau_totaux import (  # ré-export (ENF20)
    _absorber_arrondi, ligne_compte_dans_totaux, totaux_multi_proprietes,
    tva_buckets,
)
import logging

# Noms ré-exportés volontairement (façade) : pas la surface complète du module.
__all__ = [
    'DECLENCHEUR_PEREMPTION_JOURS', '_absorber_arrondi', 'acompte_paye_pour_devis',
    'acomptes_des_ventes', 'acomptes_payes_par_devis',
    'analyse_facturation', 'annotations_engagement_proposition', 'ca_devis_factures_par_clients',
    'calepinage_du_devis', 'carnet_commande_par_mois', 'classer_produit_nom',
    'cles_des_tranches_a_emettre',
    'comparaison_calepinage_devis', 'compatibilite_du_materiel', 'compatibilites_du_produit', 'comportement_paiement',
    'compter_factures', 'config_carte', 'contexte_conception_devis', 'date_encaissement_prevue',
    'dates_declencheurs', 'declencheurs_actifs', 'devis_a_facturer',
    'devis_accepted_totals_by_lead', 'devis_action_requise', 'devis_brouillon_pour_layout',
    'devis_concevables', 'devis_deja_facture', 'devis_du_client_portail',
    'devis_du_client_portail_obj', 'devis_envoyes_du_client', 'devis_utilisant_produit',
    'devis_value_for_lead', 'devis_view_tracking_segments', 'dossier_8221_resume',
    'encours_clients_par_tiers', 'encours_ouvert_par_tiers', 'engagement_proposition_du_lead',
    'etat_recouvrement_client', 'etat_vente', 'etat_vente_map', 'expired_devis_contacts',
    'facture_du_client_portail', 'facture_est_payable_portail', 'factures_du_client_portail',
    'factures_du_devis', 'factures_echues', 'factures_via_bon_commande', 'faits_temoignage_devis',
    'frequence_co_achat', 'get_facture_scoped', 'jours_impaye_facture', 'kpis_factures',
    'ligne_compte_dans_totaux', 'lignes_produits_calepinage', 'marquer_declencheur',
    'nombre_proprietes', 'paiements_des_factures', 'paiements_totaux_par_mode',
    'peremption_layout_devis', 'prochaine_tranche_a_emettre',
    'puissance_kwc_projet', 'references_avoirs', 'references_factures',
    'releve_client_pdf_bytes', 'releve_client_portail', 'resume_dossier_8221',
    'resume_portail_client', 'schema_unifilaire_svg', 'logo_entete_html', 'logos_societe_html',
    'signature_velocity_by_month_and_mode',
    'signed_clients_cross_sell_segments', 'totaux_multi_proprietes', 'tranche_facturee', 'tranches_facturees',
    'echeances_a_venir',
    'tva_buckets', 'verdict_batterie_onduleur', 'verdict_panneau_onduleur',
    'conception_courante', 'historique_conception', 'manques_du_moteur', 'ecart_devis', 'champs_entrees',
]

logger = logging.getLogger(__name__)


def compter_devis(company):
    """SCA22 — nombre de devis d'une société (console fondateur). Point d'entrée
    cross-app en LECTURE : ``authentication`` lit ce compteur sans importer
    ``apps.ventes.models``."""
    from .models import Devis
    return Devis.objects.filter(company=company).count()


def devis_en_jeu(qs):
    """ADEV9 (C-ADEV-003) — LE filtre unique des devis « en jeu » : la version
    COURANTE de chaque installation (``is_active=True``).

    Un devis révisé garde sa V1 (``is_active=False``, ``superseded_by`` posé,
    statut inchangé — souvent ``envoye``) à côté de sa V2 : tout lecteur
    AGRÉGÉ (tableau de bord, KPI kWc, cartes de synthèse, relances) qui ne
    filtre pas compte la même installation deux fois (1 envoyé → 2, 74 800 →
    146 600 MAD). Tous ces lecteurs passent par CE sélecteur ; un devis jamais
    révisé est ``is_active=True`` et compte comme avant. Lecture pure."""
    return qs.filter(is_active=True)


def devis_for_lead(lead, ids):
    """Devis d'un lead (dans la société du lead), pour les ids donnés, triés par
    id. Liste matérialisée — comportement identique au filtre inline d'origine."""
    from .models import Devis
    return list(
        Devis.objects.filter(id__in=ids, lead=lead, company=lead.company)
        .order_by('id'))


def devis_avec_totaux(qs):
    """APRF7 (C-APRF-004) — LE préchargement unique de ce que lit
    ``Devis.total_ttc`` / ``total_ht``, pour un devis mono-option ET un devis à
    deux options : ``lignes__produit``.

    ``Devis.total_*`` → ``domain.argent.totaux`` → ``utils.options.
    option_effective`` → ``deux_options_declarees`` → ``lignes_avec_produit``,
    puis (deux options) ``_lignes_du_devis(avec_produit=True)`` → encore
    ``lignes_avec_produit``. Ce lecteur ne sert le cache que si CHAQUE ligne
    porte déjà son produit : avec ``prefetch_related('lignes')`` seul, il
    retombait sur ``select_related('produit')`` — +1 requête par devis mono,
    +2 par devis deux options (sondes V_VA F/G/G2). ``lignes__produit`` peuple
    les deux caches ; ``ligne.devis`` est reposé par le prefetch inverse.

    Prend et rend un QUERYSET (chaînable, aucune évaluation). Aucun montant ne
    change : mêmes lignes, même ordre, mêmes objets. Lecture seule."""
    return qs.prefetch_related('lignes__produit')


def devis_lecture_seule_pour_lead(lead):
    """VT3 — les devis d'un lead, en LECTURE SEULE, pour un panneau externe.

    Écrit pour le panneau « client + devis » de la visite technique terrain
    (``apps/crm``) : c'est la SEULE porte par laquelle crm lit un devis — la
    frontière M3 interdit d'importer ``ventes.models`` depuis une autre app
    domaine.

    CE QUI SORT, ET RIEN D'AUTRE : référence, statut, date, total TTC, et les
    lignes PRODUIT de l'option retenue (``option_lines``) (désignation, quantité, prix
    unitaire TTC, total TTC). ``prix_achat`` — et toute donnée de coût ou de
    marge — ne franchit JAMAIS cette fonction : le panneau est montré au
    commercial ET dérivé d'un document client.

    Les montants TTC sont dérivés du HT de chaque ligne par son taux de TVA
    EFFECTIF (celui de la ligne, sinon celui du devis) : aucune valeur
    inventée, aucun taux par défaut codé ici.
    """
    from decimal import ROUND_HALF_UP, Decimal

    from .models import Devis
    from .utils.options import option_lines

    cent = Decimal('0.01')
    dossiers = []
    # APRF7 — préchargement unique des totaux (lignes ET leur produit).
    devis_qs = devis_avec_totaux(
        Devis.objects.filter(lead=lead, company=lead.company).order_by('-id'))
    for devis in devis_qs:
        lignes = []
        for ligne in option_lines(devis):  # AANA88 — l'option retenue seule
            taux = Decimal(str(ligne.taux_tva_effectif or 0))
            coefficient = Decimal('1') + (taux / Decimal('100'))
            unitaire = Decimal(str(ligne.prix_unitaire or 0)) * coefficient
            total = Decimal(str(ligne.total_ht)) * coefficient
            lignes.append({
                'designation': ligne.designation,
                'quantite': str(Decimal(str(ligne.quantite or 0))),
                'prix_unitaire_ttc': str(
                    unitaire.quantize(cent, rounding=ROUND_HALF_UP)),
                'total_ttc': str(
                    total.quantize(cent, rounding=ROUND_HALF_UP)),
            })
        dossiers.append({
            'id': devis.id,
            'numero': devis.reference,
            'statut': devis.statut,
            'date': (devis.date_creation.date().isoformat()
                     if devis.date_creation else None),
            'total_ttc': str(
                Decimal(str(devis.total_ttc)).quantize(
                    cent, rounding=ROUND_HALF_UP)),
            'lignes': lignes,
        })
    return dossiers


def get_devis_by_pk(pk, *, avec_signature=False):
    """Devis par pk (ou None). Lecture seule, non scopé — l'appelant vérifie la
    société comme avant. ``avec_signature`` : la ``DevisSignature`` vient dans
    la MÊME requête (``selectors_calepinage.devis_est_signe`` sans requête de plus)."""
    from .models import Devis
    return (Devis.objects.select_related('signature') if avec_signature else Devis.objects).filter(pk=pk).first()


def is_devis_accepte(devis):
    """Vrai si le devis est au statut « Accepté » (sans exposer l'enum)."""
    from .models import Devis
    return devis.statut == Devis.Statut.ACCEPTE


def devis_et_onduleur_du_moteur(devis_id, company):
    """Lot 69 (liste des devis touchés par les décisions du 21/12) — LECTURE seule : ``{devis,
    reference, statut, date_envoi, onduleur_du_moteur}`` du devis ``devis_id`` de ``company``,
    ``None`` s'il n'existe pas dans cette société. ``onduleur_du_moteur`` = l'onduleur que le
    moteur du devis donne à la simulation de la pose, lu sur les lignes RANGÉES du devis par LA
    règle du moteur (``conception.moteur._materiel_des_lignes`` : l'option « avec » d'abord)."""
    from types import SimpleNamespace

    from .conception.moteur import _materiel_des_lignes
    from .models import Devis

    devis = Devis.objects.filter(pk=devis_id, company=company).first()
    if devis is None:
        return None
    lignes = list(devis.lignes.select_related('produit').order_by('id'))
    materiel = _materiel_des_lignes(SimpleNamespace(lignes=lignes), devis)
    return {'devis': devis.pk, 'reference': devis.reference or '', 'statut': devis.statut,
            'date_envoi': devis.date_envoi, 'onduleur_du_moteur': materiel.get('onduleur')}


def production_attendue_pour_devis(devis_id):
    """YSERV8 — production annuelle attendue (kWh) calculée au devis.

    Point d'entrée cross-app en LECTURE SEULE pour ``apps.monitoring`` (jamais
    un import direct de ``ventes.models``) : lit la production annuelle stockée
    dans ``Devis.etude_params['production_annuelle']`` (semée par le moteur
    solaire à la création). Renvoie un ``Decimal`` positif, ou ``None`` si le
    devis n'existe pas, n'a pas d'étude, ou porte une valeur non exploitable.
    """
    from decimal import Decimal, InvalidOperation

    from .domain.scenario import figure_production_du_devis
    from .models import Devis
    devis = Devis.objects.filter(pk=devis_id).first()
    if devis is None:
        return None
    # ACAL101 — la figure RECALÉE sur les lignes quand elle vient du
    # calepinage (``production_source``), sinon la valeur stockée.
    raw = figure_production_du_devis(devis)
    if raw is None:
        return None
    try:
        val = Decimal(str(raw))
    except (InvalidOperation, ValueError, TypeError):
        return None
    return val if val > 0 else None


def kwc_dernier_devis(lead, company):
    """CIQ515 — kWc du DERNIER devis du lead : la taille retenue du moteur
    C&I (contrat CIQ2, ``etude_params['etude_ci']['taille']['retenue_kwc']``),
    sinon la conception calepinée (``conception_pour_lead``). ``None`` si
    rien n'est connu — jamais un chiffre fabriqué. Scopé société."""
    from .models import Devis
    lead_id = getattr(lead, 'pk', None)
    if not lead_id or company is None:
        return None
    devis = (Devis.objects.filter(lead_id=lead_id, company=company)
             .only('etude_params').order_by('-date_creation', '-id').first())
    if devis is not None:
        etude = (devis.etude_params or {}).get('etude_ci') or {}
        taille = etude.get('taille') if isinstance(etude, dict) else None
        kwc = (taille or {}).get('retenue_kwc') if isinstance(
            taille, dict) else None
        try:
            if kwc not in (None, '') and float(kwc) > 0:
                return float(kwc)
        except (TypeError, ValueError):
            pass
    kwc = (conception_pour_lead(lead, company) or {}).get('kwc')
    try:
        return float(kwc) if kwc not in (None, '') else None
    except (TypeError, ValueError):
        return None


def promesse_production_devis(devis_id, company):
    """CIQ627 — promesse de production d'un devis C&I, lue dans la sortie du
    moteur serveur (contrat CIQ2, ``etude_params['etude_ci']``) :
    ``{production_annuelle_kwh, pr_modelise, source}`` ou ``None`` si le
    devis n'a pas d'étude C&I (jamais une valeur devinée).

    ``pr_modelise`` = 1 − pertes système du moteur (hypothèse ``pertes_pct``
    de l'étude, PVGIS) ; ``None`` si l'hypothèse est absente. Scopé société.
    Aucune garantie annoncée."""
    from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

    from .models import Devis
    devis = (Devis.objects.filter(pk=devis_id, company=company)
             .only('etude_params').first())
    if devis is None:
        return None
    etude = (devis.etude_params or {}).get('etude_ci') or {}
    if not isinstance(etude, dict):
        return None
    try:
        production = Decimal(str((etude.get('bilan') or {}).get(
            'production_kwh')))
    except (InvalidOperation, ValueError, TypeError):
        return None
    if not production.is_finite() or production <= 0:
        return None
    pr = None
    for hypothese in etude.get('hypotheses') or []:
        if isinstance(hypothese, dict) and hypothese.get('cle') == 'pertes_pct':
            try:
                pertes = Decimal(str(hypothese.get('valeur')))
            except (InvalidOperation, ValueError, TypeError):
                break
            if 0 <= pertes < 100:
                # ENF15 — moitié-vers-le-haut, la politique du dépôt
                # (docs/money-convention.md), jamais l'arrondi bancaire.
                pr = float((1 - pertes / 100).quantize(
                    Decimal('0.001'), rounding=ROUND_HALF_UP))
            break
    return {'production_annuelle_kwh': float(production),
            'pr_modelise': pr, 'source': 'estimation moteur'}


def pr_initial_pour_chantier(installation_id):
    """YSERV8 — énergie annuelle attendue (kWh) du test de performance FG278.

    Point d'entrée cross-app en LECTURE SEULE pour ``apps.monitoring`` : renvoie
    l'``energie_attendue_kwh`` du dernier ``TestPerformanceReception`` (PR
    initial de recette, FG278) lié au chantier donné, ou ``None`` s'il n'y en a
    pas de valeur exploitable. Le PR de recette prime sur l'étude du devis quand
    il existe (mesure terrain > prévision).
    """
    from decimal import Decimal, InvalidOperation

    from .models import TestPerformanceReception
    raw = (TestPerformanceReception.objects
           .filter(chantier_id=installation_id,
                   energie_attendue_kwh__isnull=False,
                   energie_attendue_kwh__gt=0)
           .order_by('-date_mesure', '-created_at')
           .values_list('energie_attendue_kwh', flat=True)
           .first())
    if raw is None:
        return None
    try:
        val = Decimal(str(raw))
    except (InvalidOperation, ValueError, TypeError):
        return None
    return val if val > 0 else None


# ── XPRJ21 — devis accepté → projet (gestion_projet) ─────────────────────────
_MOTS_CLES_MO = (
    'pose', 'installation', 'main d’œuvre', "main d'œuvre",
    'main d’oeuvre', "main d'oeuvre", 'mo ', 'montage',
)


def devis_pour_projet(devis_id, company):
    """Devis ACCEPTÉ prêt pour création de projet (XPRJ21) — scopé société.

    Thin selector cross-app pour ``apps.gestion_projet`` (jamais un import de
    ``ventes.models``) : renvoie ``None`` si le devis n'existe pas, n'est pas
    de la société demandée, ou n'est pas ACCEPTÉ. Sinon un dict LECTURE SEULE
    avec les données nécessaires à la création du projet + du budget v1
    ventilé matériel/main-d'œuvre (classification par mots-clés de la
    désignation, alignée sur ``frontend/src/features/ventes/solar.js``).
    """
    from .models import Devis
    from .utils.options import option_lines
    devis = (
        Devis.objects.filter(pk=devis_id, company=company)
        .select_related('client')
        .prefetch_related('lignes__produit')
        .first())
    if devis is None or devis.statut != Devis.Statut.ACCEPTE:
        return None

    lignes_mo, lignes_materiel = [], []
    for ligne in option_lines(devis):  # AANA89 — l'option retenue seule
        cible = lignes_mo if _est_main_oeuvre(ligne.designation) \
            else lignes_materiel

        cible.append({
            'designation': ligne.designation,
            'total_ht': ligne.total_ht,
        })

    montant_mo = sum((ligne['total_ht'] for ligne in lignes_mo), 0)
    montant_materiel = sum(
        (ligne['total_ht'] for ligne in lignes_materiel), 0)

    return {
        'id': devis.id,
        'reference': devis.reference,
        'client_id': devis.client_id,
        'lead_id': devis.lead_id,
        'montant_materiel': montant_materiel,
        'montant_main_oeuvre': montant_mo,
        'nb_lignes_materiel': len(lignes_materiel),
        'nb_lignes_main_oeuvre': len(lignes_mo),
    }


def _est_main_oeuvre(designation):
    d = (designation or '').lower()
    return any(mot in d for mot in _MOTS_CLES_MO)


def devis_card(devis_id, company):
    """S8 — fiche-carte LECTURE SEULE d'un devis pour le partage dans la
    messagerie. Scopée société : None si le devis n'appartient pas à la société.
    Format {label, subtitle, url}. N'expose aucun prix d'achat/marge."""
    from .models import Devis
    devis = (Devis.objects.filter(pk=devis_id, company=company)
             .select_related('client').first())
    if devis is None:
        return None
    parts = []
    try:
        parts.append(devis.get_statut_display())
    except Exception:  # pragma: no cover - défensif
        logger.warning("selectors.devis_card : erreur ignorée (mode dégradé)", exc_info=True)
    client = getattr(devis, 'client', None)
    if client is not None:
        parts.append(str(client))
    return {
        'label': f'Devis {devis.reference}',
        'subtitle': ' · '.join(p for p in parts if p),
        'url': f'/devis/{devis.pk}',
    }


# ── DC23 — UN référentiel TVA + UN selector `tva_par_taux` ──────────────────
# La ventilation de la TVA par taux était copiée à l'identique dans trois
# propriétés (Devis/Facture/Avoir) ; FEC (exports.py) et DGI (dgi/) la
# reconsommaient. `tva_buckets` est désormais l'UNIQUE implémentation : un
# panier par taux effectif, réconcilié au centime. Les trois modèles et les
# exports DGI/FEC y délèguent → une seule logique de bucket, comportement
# strictement identique (mono-taux : formule d'origine HT×taux sans arrondi par
# panier → figures historiques inchangées ; taux mixtes : panier arrondi au
# centime dont la somme = total TVA).

# Référentiel des taux de TVA marocains (réforme 2024–2026). Source unique de
# vérité côté backend pour les contrôles/labels ; les taux EFFECTIFS d'un
# document restent portés par chaque ligne (taux_tva_effectif) ou le profil
# société (CompanyProfile.tva_standard / tva_panneaux). Ne fixe AUCUNE valeur
# en dur dans les calculs — sert de table de référence partagée.
TAUX_TVA_REFERENTIEL = {
    'standard': 20,     # équipements et prestations
    'panneaux': 10,     # panneaux photovoltaïques (réforme)
    'exonere': 0,       # opérations exonérées
}


# ── QJ29 — Multi-propriétés : totaux par villa + total général ───────────────
# Un seul document, jamais scindé. Deux modes, tous deux additifs :
#   (A) ×N villas identiques : multiplicateur ``etude_params['nombre_proprietes']``
#       (défaut 1) appliqué aux totaux HT/TVA/TTC et à la production/économies.
#   (B) villas différentes : les lignes portent ``groupe_index`` (0 = commun,
#       1..N = villa N) → sous-totaux par villa + total général.
# Quand rien n'est utilisé (pas de groupe, N=1), le chemin mono-système reste
# STRICTEMENT inchangé (aucune de ces fonctions n'est appelée sur ce chemin).


def multi_villa_totaux(devis):
    """QJ29 — totaux par villa + total général d'un devis multi-propriétés.

    Renvoie None quand le devis n'est PAS multi-villa (aucune ligne groupée) :
    le chemin mono-système reste inchangé. Sinon :
        {
          'groupes': [{'index', 'label', 'totaux': {...}}, ...],  # trié par index
          'grand_total': {...},   # chaîne canonique sur TOUTES les lignes
        }
    ``index`` 0 = équipement commun. Company scoping : on lit uniquement les
    lignes du devis fourni (déjà borné à sa société par l'appelant).
    """
    lignes = list(devis.lignes.all())
    grouped = [li for li in lignes if getattr(li, 'groupe_index', None) is not None]
    if not grouped:
        return None

    fallback = devis.taux_tva
    remise = devis.remise_globale
    by_index = {}
    labels = {}
    for li in lignes:
        idx = getattr(li, 'groupe_index', None)
        if idx is None:
            continue
        by_index.setdefault(idx, []).append(li)
        lbl = (getattr(li, 'groupe_label', '') or '').strip()
        if lbl and idx not in labels:
            labels[idx] = lbl

    groupes = []
    for idx in sorted(by_index):
        default_label = 'Équipement commun' if idx == 0 else f'Villa {idx}'
        groupes.append({
            'index': idx,
            'label': labels.get(idx, default_label),
            'totaux': _canonical_totaux(
                by_index[idx], remise_globale_pct=remise,
                fallback_taux=fallback),
        })

    # QJR8 — les lignes SANS groupe_index ne disparaissent plus : elles
    # rejoignent une rubrique nommée « Hors groupe » plutôt que d'être omises
    # du détail par villa (elles restaient déjà comptées nulle part avant ce
    # correctif, ni dans un sous-total, ni dans le total général).
    hors_groupe = [
        li for li in lignes if getattr(li, 'groupe_index', None) is None]
    if hors_groupe:
        groupes.append({
            'index': None,
            'label': 'Hors groupe',
            'totaux': _canonical_totaux(
                hors_groupe, remise_globale_pct=remise,
                fallback_taux=fallback),
        })

    # QJR8 — le total général porte désormais la MÊME population de lignes que
    # la chaîne canonique du document entier (`ligne_compte_dans_totaux`
    # honoré via `_canonical_totaux`), groupées ou non : avant ce correctif, ne
    # sommer que les lignes groupées rendait `grand_total` < total du document
    # dès qu'une ligne hors groupe existait — deux chiffres irréconciliables
    # sur la même page d'un PDF client.
    # ARRONDI-100 — le total général EST l'argent du devis (``Devis.total_ttc``
    # passe par le même palier) ; les sous-totaux par villa restent exacts.
    from apps.ventes.domain.argent import PAS_ARRONDI_DEVIS, centaine_remontee
    grand_total = _canonical_totaux(
        lignes, remise_globale_pct=remise, fallback_taux=fallback,
        arrondi_pas=PAS_ARRONDI_DEVIS, arrondi_montee=centaine_remontee(devis))
    return {'groupes': groupes, 'grand_total': grand_total}


from .multivilla import nombre_proprietes, puissance_kwc_projet  # noqa: E402 — ré-export (D-ENF22)


def montants_devis(devis_ids, company):
    """CHT12 — Montants HT/TTC d'une liste de devis, EN BATCH.

    Point d'entrée cross-app en LECTURE SEULE (ex. le P&L projet de
    ``gestion_projet``, via ``installations.selectors``) — jamais un import
    direct de ``ventes.models``, façon batch de ``ca_devis_factures_par_
    clients``. Renvoie ``{devis_id: {'ht': Decimal, 'ttc': Decimal}}`` ; un id
    inconnu ou d'une autre société n'apparaît PAS dans le résultat."""
    from decimal import Decimal

    from .selectors_listes import _devis_sans_etude

    devis_ids = list(devis_ids or [])
    if not devis_ids:
        return {}
    out = {}
    # APRF7 — préchargement unique, requêtes constantes (mono ET deux options) ;
    # ACVI101 — sans décoder le JSON d'étude.
    for devis in devis_avec_totaux(
            _devis_sans_etude().filter(company=company, id__in=devis_ids)):
        try:
            ht = Decimal(str(devis.total_ht or 0))
            ttc = Decimal(str(devis.total_ttc or 0))
        except Exception:  # noqa: BLE001 — jamais casser l'appelant (D-ENF22-BLE001)
            logger.warning("selectors.montants_devis : erreur ignorée (mode dégradé)", exc_info=True)
            ht = ttc = Decimal('0')
        out[devis.id] = {'ht': ht, 'ttc': ttc}
    return out


def lignes_louables_devis(devis, produit_ids_louables):
    """ZCTR6 — Lignes d'un devis dont le produit est LOUABLE.

    Point d'entrée cross-app en LECTURE SEULE (rattachement d'ordres de
    location à un devis accepté) — jamais un import direct de
    ``apps.ventes.models`` depuis l'extérieur. L'appelant
    fournit ``produit_ids_louables`` (résolu via
    ``stock.selectors.produits_louables_qs`` — jamais réimporté ici, aucune
    dépendance directe à ``stock``). Renvoie une liste de dicts
    ``{'produit_id', 'quantite', 'ligne_id'}`` — une ligne dont le produit
    n'est PAS louable est simplement absente (ignorée par l'appelant)."""
    from .models import LigneDevis

    if not produit_ids_louables:
        return []
    lignes = (
        LigneDevis.objects
        .filter(devis=devis, produit_id__in=produit_ids_louables)
        .order_by('id')
    )
    return [
        {
            'ligne_id': ligne.id,
            'produit_id': ligne.produit_id,
            'quantite': ligne.quantite,
        }
        for ligne in lignes
    ]


def resoudre_plan_commission(company, owner):
    """XSAL6 — Point d'entrée cross-app (reporting/insights) pour résoudre le
    plan de commission d'un commercial.

    Ordre : plan actif dédié à ``owner`` → plan actif par défaut de la société
    (``owner=None``) → ``None`` (l'appelant retombe alors sur
    ``CompanyProfile.commission_mode``, comportement historique inchangé).
    Lecture seule ; ne consulte jamais ``prix_achat`` ici (la base
    ``marge_interne`` reste calculée et gardée ADMIN-ONLY côté appelant)."""
    from .models import PlanCommission

    if company is None:
        return None
    qs = PlanCommission.objects.filter(company=company, actif=True)
    if owner is not None:
        plan = qs.filter(owner=owner).first()
        if plan is not None:
            return plan
    return qs.filter(owner__isnull=True).first()


def _iso_jalon(d):
    """ADOC112 — date ISO d'un jalon, ou None. Au niveau MODULE (et non
    imbriquée dans :func:`devis_milestones`) : scripts/check_api_shapes.py lit
    TOUS les ``return`` du corps de la fonction, fonctions internes comprises."""
    return d.isoformat() if d is not None else None


def devis_milestones(token):
    """QX34 — jalons post-signature d'un devis, résolus depuis un jeton
    ShareLink (lecture seule, public, tokenisé). Rien n'est muté.

    Dérive la timeline à partir des LIGNES EXISTANTES (aucun nouveau statut) :
    accepté → acompte reçu (Paiement encaissé) → matériel (jalon portail
    `appro`) → installation (jalon portail `pose`) → facturé (facture hors
    brouillon/annulée).

    Renvoie ``None`` si le jeton est invalide/expiré/sans devis, sinon un dict
    ``{reference, milestones: [{key, label, done, date}]}``. Multi-tenant :
    le jeton borne un unique devis d'une seule société (aucune fuite d'une
    autre société), et jamais de prix d'achat/marge.
    """
    from django.utils import timezone
    from .models import ShareLink

    link = (ShareLink.objects
            .select_related('devis', 'devis__company')
            .filter(token=token).first())
    if link is None or not link.is_valid or not link.devis_id:
        # ADOC112 — ``return`` NU (vaut None) : scripts/check_api_shapes.py
        # ignore un retour sans valeur et lit donc la forme du dict ci-dessous,
        # confrontée au contrat contract_samples/suivi_public.json
        # (`forme_serveur: complete`). Un ``return None`` explicite rendait
        # toute la vue illisible statiquement.
        return
    devis = link.devis

    # 1) Accepté.
    accepte = devis.statut in ('accepte',) or devis.date_acceptation is not None
    date_accepte = getattr(devis, 'date_acceptation', None)

    # 2) Acompte reçu — un Paiement ENCAISSÉ (jamais rejeté : ADOC121) sur une
    #    facture liée au devis ou à son bon de commande.
    from django.db.models import Q
    from .models import Paiement
    paiement = (Paiement.objects
                .filter(Q(facture__devis=devis)
                        | Q(facture__bon_commande__devis=devis))
                .exclude(statut__in=Paiement.STATUTS_NON_COMPTES)
                .order_by('date_paiement', 'id')
                .first())
    acompte_recu = paiement is not None

    # 3) et 4) Matériel / Installation — D-ADOC-3 : lus des jalons portail
    #    SYNCHRONISÉS du chantier (phases `appro` / `pose`), la MÊME ligne que
    #    « Mes chantiers », datée par la même règle (ACHT1924). Pas de
    #    chantier, ou chantier annulé ⇒ rien n'est fait. Cross-app via
    #    sélecteurs uniquement.
    chantier = None
    try:
        from apps.installations.selectors import installation_for_devis
        chantier = installation_for_devis(devis, company=devis.company)
    except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning("selectors.devis_milestones : erreur ignorée (mode dégradé)", exc_info=True)
        chantier = None
    jalons_phase = {}
    if chantier is not None and not getattr(chantier, 'annule', False):
        try:
            from apps.installations.selectors_lot import dates_dites_des_jalons
            from apps.portail.selectors import jalons_du_chantier
            jalons_phase = dates_dites_des_jalons(
                devis.company, chantier.id, jalons_du_chantier(devis.company, chantier.id))
        except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
            logger.warning("selectors.devis_milestones : erreur ignorée (mode dégradé)", exc_info=True)
            jalons_phase = {}

    # 5) Facturé — au moins une facture HORS brouillon / annulée.
    # AUD114 — `bc.factures` N'EXISTE PAS : l'accesseur inverse de
    # `Facture.bon_commande` est `facture` au SINGULIER ; requête explicite.
    from .models import Facture as _Facture
    bc = getattr(devis, 'bon_commande', None)
    q_fact = Q(devis=devis)
    if bc is not None:
        q_fact |= Q(bon_commande=bc)
    facture = (_Facture.objects
               .filter(q_fact)
               .exclude(statut__in=[_Facture.Statut.BROUILLON,
                                    _Facture.Statut.ANNULEE])
               .order_by('date_emission', 'id')
               .first())

    milestones = [
        {'key': 'accepte', 'label': 'Proposition acceptée',
         'done': bool(accepte), 'date': _iso_jalon(date_accepte)},
        {'key': 'acompte', 'label': 'Acompte reçu',
         'done': bool(acompte_recu),
         'date': _iso_jalon(getattr(paiement, 'date_paiement', None))},
        {'key': 'materiel', 'label': 'Matériel commandé',
         'done': 'appro' in jalons_phase,
         'date': _iso_jalon(jalons_phase.get('appro'))},
        {'key': 'installation', 'label': 'Installation',
         'done': 'pose' in jalons_phase,
         'date': _iso_jalon(jalons_phase.get('pose'))},
        {'key': 'facture', 'label': 'Facturé',
         'done': facture is not None,
         'date': _iso_jalon(getattr(facture, 'date_emission', None))},
    ]
    # ADOC130 — « Mis à jour le » = date du jalon fait le plus récent (jamais
    # l'horloge de la requête) ; null si aucun jalon fait. ISO => max lexical.
    dates_faites = [m['date'] for m in milestones
                    if m['done'] and m['date']]
    return {
        'reference': devis.reference,
        'generated_at': timezone.now().isoformat(),
        'mis_a_jour_le': max(dates_faites) if dates_faites else None,
        'milestones': milestones,
    }


def devis_events_for_lead(lead_id, company):
    """QX32be — événements de cycle de vie des devis d'un LEAD (lecture seule).

    Point d'entrée cross-app UNIQUE pour que ``crm`` fusionne les jalons devis
    (envoyé/ouvert/signé/refusé) + un résumé d'engagement dans son historique
    lead, SANS importer ``apps.ventes.models``. Multi-tenant : borné à la
    société fournie (jamais de fuite d'une autre société). Jamais de
    ``prix_achat``/marge.

    Renvoie une liste d'événements triés (plus récents d'abord) :
    ``[{devis_id, reference, kind, label, at, engagement}]`` où ``kind`` ∈
    {sent, opened, signed, refused}. ``engagement`` (résumé par section) n'est
    posé que sur l'événement ``opened``.
    """
    from core.user_display import nom_affiche

    from .models import Devis
    from .selectors_cadence import lectures_jalons_par_devis

    if not lead_id:
        return []
    devis_qs = (Devis.objects
                .filter(lead_id=lead_id, company=company).order_by('-date_creation')
                .only('reference', 'statut', 'date_envoi', 'date_acceptation', 'date_refus'))

    # Résumé d'engagement (dernier ShareLink vu) et dernière acceptation (ACAL1233) par devis.
    eng_by_devis, first_view_by_devis, acceptations = lectures_jalons_par_devis(lead_id, company)

    def _iso(d):
        return d.isoformat() if d is not None else None

    events = []
    for devis in devis_qs:
        ref = devis.reference
        if devis.date_envoi is not None:
            events.append({
                'devis_id': devis.id, 'reference': ref, 'kind': 'sent',
                'label': 'Devis envoyé', 'at': _iso(devis.date_envoi),
                'engagement': None,
            })
        fv = first_view_by_devis.get(devis.id)
        if fv is not None:
            events.append({
                'devis_id': devis.id, 'reference': ref, 'kind': 'opened',
                'label': 'Proposition ouverte', 'at': _iso(fv),
                'engagement': eng_by_devis.get(devis.id) or {},
            })
        if devis.statut == 'accepte' and devis.date_acceptation is not None:
            # ACAL1233 — l'heure réelle est celle de l'activité d'acceptation ;
            # sans activité, la date seule (aucune heure inventée).
            acte = acceptations.get(devis.id)
            events.append({
                'devis_id': devis.id, 'reference': ref, 'kind': 'signed',
                'label': 'Devis signé',
                'at': _iso(acte.created_at if acte else devis.date_acceptation),
                # ACAL1235 — l'auteur de l'acceptation (nom complet, comme le
                # chatter ; login en dernier recours) ; None sans acteur.
                'user_nom': nom_affiche(getattr(acte, 'user', None)),
                'engagement': None,
            })
        if devis.statut == 'refuse' and devis.date_refus is not None:
            events.append({
                'devis_id': devis.id, 'reference': ref, 'kind': 'refused',
                'label': 'Devis refusé', 'at': _iso(devis.date_refus),
                'engagement': None,
            })
    events.sort(key=lambda e: (e['at'] or ''), reverse=True)
    return events


def devis_ouverts_ratio_client(company, client_id, *, limit=200):
    """CAD140 — pour chaque devis NON-BROUILLON du client ``client_id``, a-t-il
    été ouvert au moins une fois par le client (``ShareLink.view_count`` > 0,
    compteur de visites DISTINCTES fiabilisé par CAD137) ?

    Reprend le signal comportemental (ouverture de proposition) que
    ``apps.crm.engagement`` cite depuis sa création mais n'a jamais pu porter,
    faute d'un sélecteur PAR CLIENT côté ``ventes`` — ``devis_view_tracking_
    segments`` (PUB58) n'agrège qu'en PANIER de contacts (email/téléphone),
    jamais par ``client_id``.

    Renvoie ``{'total': int, 'ouverts': int}`` — jamais un ratio pré-calculé,
    pour ne rien arrondir deux fois côté appelant (même patron que
    ``_ratio_devis_acceptes_score``/``devis_du_client_portail``). Un client
    sans aucun devis non-brouillon renvoie ``{'total': 0, 'ouverts': 0}`` —
    zéro documents, jamais une pénalité fantôme.

    Lecture seule. Jamais un import de ``apps.crm.models`` : ``client_id``
    suffit, exactement le même contrat que ``devis_du_client_portail``.
    """
    from .models import Devis

    if company is None or not client_id:
        return {'total': 0, 'ouverts': 0}
    qs = (Devis.objects
          .filter(company=company, client_id=client_id)
          .exclude(statut=Devis.Statut.BROUILLON)
          .prefetch_related('share_links')
          .order_by('-date_creation')[:limit])
    total = 0
    ouverts = 0
    for devis in qs:
        total += 1
        views = [sl.view_count for sl in devis.share_links.all()]
        if views and max(views) > 0:
            ouverts += 1
    return {'total': total, 'ouverts': ouverts}


def devis_modifiabilite(devis, geste='ENTETE'):
    """QJR516 (contrat QJR500) — le verdict de modifiabilité d'un devis pour
    un AUTRE app (la ligne devis de la fiche lead, ``crm/serializers``) :
    ``{modifiable, raison_non_modifiable, revision_possible, is_active}``.
    Même prédicat que ``DevisSerializer`` (``domain/modifiabilite``), jamais
    une règle recopiée côté crm.

    ACAL42 — ``geste`` (clé de ``domain.modifiabilite.GESTES``, ``ENTETE``
    par défaut, comportement inchangé) : le calepinage passe ``CALEPINAGE``
    pour que son verrou soit EXACTEMENT ce verdict."""
    from .domain.modifiabilite import verdict
    resultat = dict(verdict(devis, geste))
    resultat['is_active'] = bool(devis.is_active)
    return resultat


def ca_par_entite(company, entite_ids):
    """NTADM25 — CA (devis retenus + factures) agrégé PAR ENTITÉ (NTADM2).

    Point d'entrée cross-app sanctionné pour ``apps.entites`` (vue consolidée
    « Groupe »), jamais un import direct de ``ventes.models``. MÊME règle de
    calcul que ``ca_devis_factures_par_clients`` — aucune logique dupliquée :
    devis REFUSÉS et factures ANNULÉES exclus, ``total_ttc`` sommé tel quel.

    Renvoie ``{entite_id: {'ca_devis': Decimal, 'ca_factures': Decimal,
    'nb_devis': int, 'nb_factures': int}}`` ; une entité sans document
    n'apparaît PAS (l'appelant fournit un défaut à zéro). Lecture seule,
    bornée à ``company`` — jamais de fuite cross-société.
    """
    from decimal import Decimal

    from .models import Devis, Facture

    ids = [i for i in (entite_ids or []) if i is not None]
    if not ids:
        return {}

    def _vide():
        return {
            'ca_devis': Decimal('0'), 'ca_factures': Decimal('0'),
            'nb_devis': 0, 'nb_factures': 0,
        }

    out = {}
    # APRF7 — préchargement unique des totaux (``total_ttc`` sommé plus bas).
    devis_qs = devis_avec_totaux(
        Devis.objects
        .filter(company=company, entite_id__in=ids)
        .exclude(statut=Devis.Statut.REFUSE))
    for devis in devis_qs:
        entry = out.setdefault(devis.entite_id, _vide())
        try:
            entry['ca_devis'] += Decimal(str(devis.total_ttc or 0))
        except Exception:  # noqa: BLE001 — jamais casser la consolidation (D-ENF22-BLE001)
            logger.warning("selectors.ca_par_entite : erreur ignorée (mode dégradé)", exc_info=True)
        entry['nb_devis'] += 1

    facture_qs = (Facture.objects
                  .filter(company=company, entite_id__in=ids)
                  .exclude(statut=Facture.Statut.ANNULEE))
    for facture in facture_qs:
        entry = out.setdefault(facture.entite_id, _vide())
        try:
            entry['ca_factures'] += Decimal(str(facture.total_ttc or 0))
        except Exception:  # noqa: BLE001 — jamais casser la consolidation (D-ENF22-BLE001)
            logger.warning("selectors.ca_par_entite : erreur ignorée (mode dégradé)", exc_info=True)
        entry['nb_factures'] += 1
    return out


def devis_envoyes_periode(company, *, date_debut=None, date_fin=None,
                          commercial_id=None, en_vigueur=False):
    """NTCPQ24 — Devis ENVOYÉS (ou au-delà) d'une société sur une période.

    Point d'entrée cross-app en LECTURE (sans importer
    ``apps.ventes.models``). La période porte
    sur ``date_envoi`` ; bornes optionnelles (ouvertes si absentes). Précharge
    les lignes/produits (le calcul de conformité les parcourt)."""
    from .models import Devis
    qs = Devis.objects.filter(company=company, date_envoi__isnull=False)
    # AANA87 — ``en_vigueur`` : + la V1 acceptée puis révisée (vente en vigueur).
    qs = (qs.filter(is_active=True) | qs.filter(pk__in=devis_signes_en_vigueur(company).values('pk'))
          if en_vigueur else devis_en_jeu(qs)).select_related('client', 'created_by').prefetch_related(
        'lignes__produit__categorie')
    if date_debut:
        qs = qs.filter(date_envoi__date__gte=date_debut)
    if date_fin:
        qs = qs.filter(date_envoi__date__lte=date_fin)
    if commercial_id is not None:  # ALEC55 — un id, ou l'ensemble des ids de la portée du rôle
        qs = qs.filter(created_by_id__in=[commercial_id] if isinstance(commercial_id, int) else commercial_id)
    return qs.order_by('date_envoi', 'id')


def taux_acceptation_periode(company, date_debut, date_fin, commercial_id=None):
    """D-AANA-VER-1 — LE taux d'acceptation : acceptés ÷ devis envoyés dans la
    période (versions en jeu, révisions remplacées exclues). `None` sans envoi."""
    envoyes = devis_envoyes_periode(company, date_debut=date_debut, date_fin=date_fin,
                                    commercial_id=commercial_id, en_vigueur=True)
    n, acceptes = envoyes.count(), envoyes.filter(pk__in=devis_signes_en_vigueur(company).values('pk')).count()
    return {'envoyes': n, 'acceptes': acceptes,
            'taux_pct': round(acceptes / n * 100, 1) if n else None}


def devis_envoyes_en_attente(company, since=None):
    """MRY23 — Devis ENVOYÉS et TOUJOURS en attente de réponse depuis ``since``.

    Point d'entrée cross-app en LECTURE (``apps.crm`` démarre sa cadence
    « après devis » dessus sans importer ``apps.ventes.models``). Différence
    avec ``devis_envoyes_periode``, qui reste inchangé : le statut est
    contraint à ``ENVOYE``. Sans ce filtre, la reprise MRY23 relançait un
    client sur une proposition qu'il avait déjà ACCEPTÉE (ou refusée, ou qui
    avait expiré) — « alors, ce PDF ? » trois jours après la signature.

    ``since`` est un datetime (borne basse sur ``date_envoi``, ouverte si
    absente)."""
    from .models import Devis
    qs = devis_en_jeu(Devis.objects.filter(
        company=company, statut=Devis.Statut.ENVOYE,
        date_envoi__isnull=False))
    if since is not None:
        qs = qs.filter(date_envoi__gte=since)
    return qs.order_by('date_envoi', 'id')


def devis_par_mode_pour_lead(lead_id, company):
    """AGR405 (D-AGR-9) — les devis d'UN lead, en lecture MINCE :
    ``[{id, reference, mode_installation, statut}]``, du plus ancien au plus
    récent. Lecture cross-app pour ``apps.crm`` (le drapeau
    ``incoherence_segment`` du DÉTAIL d'un lead, jamais la liste), bornée par
    ``company`` : un devis d'une autre société n'est jamais vu. Lecture
    seule — le type du lead n'est jamais touché ici."""
    from .models import Devis
    if not lead_id or company is None:
        return []
    return list(Devis.objects.filter(company=company, lead_id=lead_id)
                .order_by('id')
                .values('id', 'reference', 'mode_installation', 'statut'))


def devis_envoyes_par_lead(company, lead_ids):
    """AGR540 — les devis SORTIS du brouillon (``date_envoi`` posée) des
    leads ``lead_ids``, en lecture mince : ``[{lead_id, mode_installation,
    date_envoi}]``. Lecture cross-app pour ``apps.crm`` (mesure par segment,
    en LECTURE SEULE), bornée par ``company`` ; une requête pour N leads."""
    from .models import Devis
    ids = list(lead_ids or [])
    if not ids or company is None:
        return []
    return list(Devis.objects.filter(
        company=company, lead_id__in=ids, date_envoi__isnull=False,
    ).order_by('lead_id', 'date_envoi', 'id').values(
        'lead_id', 'mode_installation', 'date_envoi'))


def leads_avec_devis_de_mode(company, lead_ids, mode):
    """AGR540 — sous-ensemble de ``lead_ids`` portant AU MOINS un devis de
    ``mode_installation == mode`` (tous statuts), bornée par ``company``.
    Une requête ; sert le compteur ``incoherents`` de la mesure par segment."""
    from .models import Devis
    ids = list(lead_ids or [])
    if not ids or company is None:
        return set()
    return set(Devis.objects.filter(
        company=company, lead_id__in=ids, mode_installation=mode,
    ).values_list('lead_id', flat=True))


def lead_a_un_devis(lead):
    """MRY11 — Ce lead a-t-il déjà REÇU une proposition (devis sorti du
    brouillon : envoyé, accepté, refusé ou expiré) ?

    Lecture cross-app pour ``apps.crm`` (choix du gabarit de réveil : un lead
    jamais chiffré ne doit pas lire « vous aviez reçu un devis chez nous »).
    Un brouillon jamais envoyé ne compte pas."""
    from .models import Devis
    if lead is None or not getattr(lead, 'pk', None):
        return False
    return Devis.objects.filter(
        company_id=lead.company_id, lead=lead,
    ).exclude(statut=Devis.Statut.BROUILLON).exists()


def resultats_devis_periode(company, lead_ids, *, depuis, depuis_jour):
    """COCKPIT-CONTRÔLE (30/09/2026) — deux RÉSULTATS du bloc « Contrôle du
    suivi » du CRM, sur les leads ``lead_ids`` (itérable ou sous-requête
    d'identifiants) : les devis passés « envoyé » depuis ``depuis`` (instant
    aware, sur ``date_envoi`` — posée une fois au passage brouillon → envoyé)
    et les devis passés « accepté » depuis ``depuis_jour`` (sur
    ``date_acceptation``, une date). Lecture cross-app pour ``apps.crm``
    (frontière M3), bornée par ``company``. Deux COUNT.

    Rend ``{'envoyes': int, 'acceptes': int}``."""
    from .models import Devis

    base = Devis.objects.filter(company=company, lead_id__in=lead_ids)
    return {
        'envoyes': base.filter(date_envoi__gte=depuis).count(),
        # AANA68 : une vente par révision. ``lead_ids`` peut être une
        # sous-requête : filtrée en SQL, jamais matérialisée.
        'acceptes': devis_signes_en_vigueur(company).filter(
            lead_id__in=lead_ids, date_acceptation__gte=depuis_jour).count(),
    }


def leads_ayant_recu_un_devis(company, lead_ids):
    """Chaîne commerciale (décision fondateur du 25/09/2026) — sous-ensemble
    de ``lead_ids`` ayant déjà REÇU une proposition : la version EN LOT de
    ``lead_a_un_devis`` (devis sorti du brouillon : envoyé, accepté, refusé ou
    expiré). Renvoie un ``set`` d'identifiants de leads.

    Lecture cross-app pour ``apps.crm`` (les compteurs du cockpit « joints
    sans devis » / « visites à venir sans devis ») : une requête pour N leads,
    jamais une par lead."""
    from .models import Devis
    ids = list(lead_ids or [])
    if not ids:
        return set()
    return set(Devis.objects.filter(
        company=company, lead_id__in=ids,
    ).exclude(statut=Devis.Statut.BROUILLON).values_list('lead_id', flat=True))


def dernier_devis_relancable_du_lead(lead, brouillon_compris=False):
    """QJ-INVARIANT (fondateur 07/09/2026) — le devis le PLUS RÉCENT du lead
    encore relançable (ni refusé, ni expiré, ni accepté). ``None`` si aucun.

    RELANCE-SUITE (fondateur 08/09/2026, lead test1 aa) : par défaut seul un
    devis ENVOYÉ compte — « je fais le devis, je l'envoie, PUIS les étapes de
    suivi viennent ». Un BROUILLON n'est retenu que sur demande explicite
    (``brouillon_compris``), quand l'humain vient de cocher l'étape « préparer
    et envoyer le devis » : devis parti par WhatsApp hors ERP, statut resté
    brouillon (cas AR du 07/09).

    Lecture cross-app pour ``apps.crm`` (le filet « jamais un lead actif sans
    prochaine étape » choisit entre plan après-devis et étape générique)."""
    from .models import Devis
    if lead is None or not getattr(lead, 'pk', None):
        return None
    # M4 (revue Fable 07/09/2026) — ACCEPTE exclu aussi : relancer « alors,
    # cette proposition ? » un client qui a dit oui est exactement ce que
    # ``leads_avec_devis_accepte`` (placement) veut éviter.
    exclus = [Devis.Statut.REFUSE, Devis.Statut.EXPIRE, Devis.Statut.ACCEPTE]
    if not brouillon_compris:
        exclus.append(Devis.Statut.BROUILLON)
    # ADEV9 — une version remplacée n'est jamais « le dernier devis » à relancer.
    return (devis_en_jeu(Devis.objects
                         .filter(company_id=lead.company_id, lead=lead))
            .exclude(statut__in=exclus)
            .order_by('-id').first())


def leads_avec_devis_accepte(company, lead_ids):
    """MRY30 — sous-ensemble de ``lead_ids`` portant AU MOINS un devis
    ACCEPTÉ. Renvoie un ``set`` d'identifiants de leads.

    Lecture cross-app pour ``apps.crm`` (le placement des anciens leads doit
    ÉCARTER un dossier déjà accepté : le relancer reviendrait à demander
    « alors, ce devis ? » à quelqu'un qui a dit oui — il n'attend qu'un
    passage en Signé, à la main). EN LOT : le placement traite plusieurs
    centaines de leads, une requête par lead serait un N+1 assumé."""
    from .models import Devis
    ids = list(lead_ids or [])
    if not ids:
        return set()
    return set(Devis.objects.filter(
        company=company, lead_id__in=ids, statut=Devis.Statut.ACCEPTE,
    ).values_list('lead_id', flat=True))


def dernier_devis_envoye_par_lead(company, lead_ids):
    """MRY30 — ``{lead_id: Devis}`` du devis ENVOYÉ le PLUS RÉCENT de chaque
    lead demandé (statut ``envoye`` uniquement, ``date_envoi`` renseignée).

    Lecture cross-app pour ``apps.crm`` : le placement des anciens leads date
    la cadence « après devis » depuis l'envoi RÉEL. Le statut compte autant
    que la date — un devis accepté, refusé ou expiré n'attend plus de
    réponse. EN LOT, pour la même raison que ci-dessus."""
    from .models import Devis
    ids = list(lead_ids or [])
    if not ids:
        return {}
    par_lead = {}
    # Tri CROISSANT : la dernière ligne écrite pour un lead est donc la plus
    # récente. `id` départage deux envois à la même seconde.
    for devis in Devis.objects.filter(
            company=company, lead_id__in=ids,
            statut=Devis.Statut.ENVOYE, date_envoi__isnull=False,
    ).order_by('lead_id', 'date_envoi', 'id'):
        par_lead[devis.lead_id] = devis
    return par_lead


def devis_en_cours(company):
    """NTCPQ23 — Devis NON encore acceptés d'une société (brouillon/envoyé).

    Point d'entrée cross-app en LECTURE (tableau de bord de marge interne,
    sans importer ``apps.ventes.models``).
    Précharge les lignes et leurs produits (le calcul de marge les parcourt)."""
    from .models import Devis
    return Devis.objects.filter(
        company=company,
        statut__in=(Devis.Statut.BROUILLON, Devis.Statut.ENVOYE),
    ).select_related('client', 'created_by').prefetch_related(
        'lignes__produit__categorie').order_by('-date_creation')


def lots_totaux(devis):
    """NTCPQ18 — Sous-total PAR LOT + total consolidé d'un devis multi-sites.

    Renvoie ``None`` quand le devis ne porte AUCUN lot (chemin mono-site
    strictement inchangé). Sinon ::

        {
          'lots': [{'id', 'nom_lot', 'adresse_site', 'totaux': {...}}, ...],
          'hors_lot': {...} | None,      # lignes non rattachées à un lot
          'total_consolide': {...},      # TOUTES les lignes du devis
        }

    Chaque bloc de totaux passe par la MÊME chaîne canonique
    (``_canonical_totaux`` : HT brut → remise → TVA par taux → TTC) que les
    totaux du devis, donc la somme des lots + hors-lot recolle au total
    consolidé au centime — à l'``arrondi`` près (ARRONDI-100), que seul le
    total consolidé porte. Company scoping : seules les lignes du devis fourni
    (déjà borné à sa société par l'appelant) sont lues."""
    lots = list(devis.lots.all())
    if not lots:
        return None

    lignes = list(devis.lignes.all())
    fallback = devis.taux_tva
    remise = devis.remise_globale
    par_lot = {}
    for ligne in lignes:
        par_lot.setdefault(ligne.lot_id, []).append(ligne)

    blocs = [{
        'id': lot.id,
        'nom_lot': lot.nom_lot,
        'adresse_site': lot.adresse_site,
        'totaux': _canonical_totaux(
            par_lot.get(lot.id, []), remise_globale_pct=remise,
            fallback_taux=fallback),
    } for lot in lots]

    orphelines = par_lot.get(None, [])
    hors_lot = _canonical_totaux(
        orphelines, remise_globale_pct=remise,
        fallback_taux=fallback) if orphelines else None

    # ARRONDI-100 — le total consolidé EST l'argent du devis : même palier que
    # ``Devis.total_ttc`` (les blocs par lot restent exacts).
    from apps.ventes.domain.argent import PAS_ARRONDI_DEVIS, centaine_remontee
    return {
        'lots': blocs,
        'hors_lot': hors_lot,
        'total_consolide': _canonical_totaux(
            lignes, remise_globale_pct=remise, fallback_taux=fallback,
            arrondi_pas=PAS_ARRONDI_DEVIS, arrondi_montee=centaine_remontee(devis)),
    }


# ── NTCPQ17 — Remises automatiques par palier de VOLUME, en cascade ──────────

def _paliers_volume_actifs(company):
    from .models import PalierRemiseVolume
    return list(PalierRemiseVolume.objects.filter(
        company=company, actif=True))


def _meilleur_palier(paliers, produit, quantite):
    """Palier le plus fort satisfait par ``quantite`` pour ce produit.

    Ordre de préférence : ``priorite`` décroissante, puis ``quantite_min``
    la plus élevée atteinte, puis la remise la plus forte."""
    from decimal import Decimal
    quantite = Decimal(str(quantite or 0))
    candidats = [
        p for p in paliers
        if p.matches_produit(produit) and quantite >= p.quantite_min]
    if not candidats:
        return None
    candidats.sort(
        key=lambda p: (p.priorite, p.quantite_min, p.remise_pct),
        reverse=True)
    return candidats[0]


def _categories_ayant_atteint_leur_seuil(paliers, lignes):
    """Noms de catégories dont le VOLUME cumulé atteint un palier dédié.

    ``lignes`` : itérable de ``{produit, quantite}``. Seuls les paliers portant
    une catégorie comptent ici (un palier « tout le catalogue » n'identifie
    aucune catégorie)."""
    from collections import defaultdict
    from decimal import Decimal
    volumes = defaultdict(Decimal)
    for ligne in lignes:
        produit = ligne.get('produit')
        cat = getattr(getattr(produit, 'categorie', None), 'nom', None)
        if cat:
            volumes[cat] += Decimal(str(ligne.get('quantite') or 0))
    atteintes = set()
    for palier in paliers:
        nom = palier.categorie_nom
        if not nom:
            continue
        if volumes.get(nom, Decimal('0')) >= palier.quantite_min:
            atteintes.add(nom)
    return atteintes


def decomposition_remise_volume(*, company, produit, quantite, lignes=None):
    """NTCPQ17 — DÉCOMPOSITION de la remise volume (remise ligne + cascade).

    * **Remise de ligne** : le meilleur palier satisfait par la quantité de
      CETTE ligne (comportement palier simple, comme XSAL2).
    * **Cascade globale** : quand au moins DEUX catégories du panier atteignent
      chacune leur seuil, les paliers marqués ``cumulable`` dont la
      ``quantite_min`` est couverte par le volume TOTAL du panier s'ajoutent,
      dans l'ordre de ``priorite`` décroissante.

    ``lignes`` : le panier complet (``[{produit, quantite}, ...]``) ; absent, la
    cascade ne se déclenche pas (une seule ligne ne peut pas couvrir deux
    catégories). Renvoie ``{remise_ligne_pct, cascade, remise_totale_pct}`` —
    les remises se COMPOSENT (jamais une addition naïve qui dépasserait 100 %).
    Aucune donnée de marge / ``prix_achat`` n'entre dans ce calcul."""
    from decimal import Decimal, ROUND_HALF_UP

    cent = Decimal('0.01')
    paliers = _paliers_volume_actifs(company)
    vide = {'remise_ligne_pct': '0.00', 'cascade': [],
            'remise_totale_pct': '0.00'}
    if not paliers:
        return vide

    ligne_palier = _meilleur_palier(paliers, produit, quantite)
    remise_ligne = (
        Decimal(str(ligne_palier.remise_pct)) if ligne_palier
        else Decimal('0'))

    cascade = []
    lignes = list(lignes or [])
    if len(lignes) > 1:
        atteintes = _categories_ayant_atteint_leur_seuil(paliers, lignes)
        if len(atteintes) >= 2:
            volume_total = sum(
                (Decimal(str(li.get('quantite') or 0)) for li in lignes),
                Decimal('0'))
            cumulables = [
                p for p in paliers
                if p.cumulable and volume_total >= p.quantite_min
                and (ligne_palier is None or p.id != ligne_palier.id)]
            cumulables.sort(
                key=lambda p: (p.priorite, p.quantite_min), reverse=True)
            cascade = [{
                'palier_id': p.id,
                'categorie_nom': p.categorie_nom,
                'quantite_min': str(p.quantite_min),
                'remise_pct': str(p.remise_pct),
                'portee': 'global',
            } for p in cumulables]

    reste = Decimal('1') - remise_ligne / Decimal('100')
    for entree in cascade:
        reste *= Decimal('1') - Decimal(entree['remise_pct']) / Decimal('100')
    totale = ((Decimal('1') - reste) * Decimal('100')).quantize(
        cent, rounding=ROUND_HALF_UP)

    return {
        'remise_ligne_pct': str(remise_ligne.quantize(cent, rounding=ROUND_HALF_UP)),
        'remise_ligne_palier_id': ligne_palier.id if ligne_palier else None,
        'cascade': cascade,
        'remise_totale_pct': str(totale),
    }


# ── NTEXT6 — source de liste whitelistée pour les boucles d'automatisation ──

def lignes_devis_pour_automatisation(devis_id, company, *, limite=200):
    """Lignes d'un devis, en LECTURE SEULE, pour une boucle d'automatisation.

    Thin selector cross-app (``apps.automation`` n'importe JAMAIS
    ``ventes.models``) : renvoie une liste de dicts bornée à ``limite``, scopée
    société, n'exposant AUCUN prix d'achat ni marge — uniquement ce qu'une
    sous-action a besoin de connaître d'une ligne. Les décimales sont rendues
    en CHAÎNES : le contexte d'une boucle peut être gelé en JSON (NTEXT7).
    Liste vide si le devis n'existe pas ou appartient à une autre société.
    """
    from .models import Devis

    devis = (Devis.objects.filter(pk=devis_id, company=company)
             .prefetch_related('lignes').first())
    if devis is None:
        return []
    lignes = []
    for ligne in list(devis.lignes.all())[:max(0, int(limite))]:
        lignes.append({
            'id': ligne.pk,
            'designation': ligne.designation,
            'quantite': ('' if ligne.quantite is None
                         else str(ligne.quantite)),
            'produit_id': ligne.produit_id,
            'total_ht': str(ligne.total_ht),
        })
    return lignes


def share_link_niveau_map(devis_ids):
    """L-NIV-UI (24/08/2026) — ``niveau``/``otp_lecture`` des ``ShareLink``
    DÉJÀ EXISTANTS (jamais un mint) pour un lot de devis.

    Sert à ``apps.crm.serializers`` (fiche lead, onglet Devis) pour que le
    badge de niveau s'affiche dès le chargement de la fiche sans attendre un
    premier clic — le bug corrigé ici : avant, seul un POST ``share-link``
    (mint/re-mint explicite) alimentait l'état affiché côté écran, donc rien
    n'apparaissait après un simple rechargement tant que l'utilisateur n'avait
    pas ré-interagi. Lecture seule pure : ne crée jamais de lien, n'expose
    aucun token (aucun besoin pour le badge) — un devis sans lien encore minté
    est simplement absent du dict retourné."""
    from django.utils import timezone

    from .models import ShareLink
    ids = [i for i in (devis_ids or []) if i is not None]
    if not ids:
        return {}
    rows = (
        ShareLink.objects
        .filter(devis_id__in=ids, expires_at__gt=timezone.now())
        .order_by('devis_id', '-expires_at')
        .values('devis_id', 'niveau', 'otp_lecture', 'sections')
    )
    out = {}
    for row in rows:
        devis_id = row['devis_id']
        if devis_id in out:  # garde la plus récente (première rencontrée)
            continue
        out[devis_id] = {
            'niveau': row['niveau'],
            'otp_lecture': row['otp_lecture'],
            # L-SECT (24/08/2026) — sections déjà posées sur CE lien, pour que
            # le dialogue « Envoyer au client » rouvre sur les cases réellement
            # en vigueur plutôt que sur les défauts. Dict vide = aucune case
            # décochée (comportement par défaut).
            'sections': row['sections'] or {},
        }
    return out


def share_link_lecture_map(devis_ids):
    """QJ-VUES (fondateur 09/09/2026 — « un endroit où je vois combien de fois
    le devis a été consulté, sur chaque fiche lead ») — statistiques de LECTURE
    CLIENT par devis, agrégées sur TOUS ses ``ShareLink`` (expirés compris :
    un lien re-minté après expiration ne remet jamais le compteur du devis à
    zéro), en UNE requête.

    Distinct de ``share_link_niveau_map`` (juste au-dessus) et PAS fusionné
    dedans : le badge de niveau ne doit exister que si un lien VALIDE existe
    (sa requête filtre les expirés), alors que le compteur de lectures est un
    HISTORIQUE — les deux sémantiques divergent. Lecture seule pure ; sert à
    ``apps.crm.serializers`` (fiche lead, onglet Devis). Un devis jamais
    partagé est absent du dict (le front affiche alors « jamais ouvert »).

    Les vues comptées ici sont celles de ``ShareLink.view_count`` — depuis
    QJ-ROBOTS (public_views), les robots d'aperçu (WhatsApp qui pré-charge la
    vignette du lien, crawlers) n'y entrent plus : le chiffre montré au
    commercial est une lecture HUMAINE."""
    from django.db.models import Max, Min, Sum

    from .models import ShareLink
    ids = [i for i in (devis_ids or []) if i is not None]
    if not ids:
        return {}
    rows = (
        ShareLink.objects
        .filter(devis_id__in=ids)
        .values('devis_id')
        .annotate(
            nombre_vues=Sum('view_count'),
            premiere_consultation=Min('first_viewed_at'),
            derniere_consultation=Max('last_viewed_at'),
        )
    )
    out = {}
    for row in rows:
        premiere = row['premiere_consultation']
        derniere = row['derniere_consultation']
        out[row['devis_id']] = {
            'nombre_vues': row['nombre_vues'] or 0,
            'premiere_consultation': (
                premiere.isoformat() if premiere else None),
            'derniere_consultation': (
                derniere.isoformat() if derniere else None),
        }
    return out


# ── CAD59 (21/09/2026) — LA date de validité, celle que le PDF affiche ─────

def date_validite_effective(devis):
    """La date de validité RÉELLE d'un devis — celle qu'imprime le PDF.

    ``date_validite`` si elle est posée, sinon date de création + le réglage
    société ``quote_validity_days`` : exactement la règle que
    ``utils/expiry.date_expiration`` applique déjà pour le moteur de devis et
    le portail client. ``None`` si elle est indéterminable — l'appelant OMET
    alors sa phrase plutôt que d'inventer une date.

    Surface de LECTURE cross-app (le CRM la consomme depuis
    ``message_pour_etape``) : sans elle, le message WhatsApp ne lisait que
    ``devis.date_validite`` et supprimait sa phrase de validité pendant que le
    PDF, lui, affichait « valable jusqu'au X » — deux voix contradictoires sur
    le même dossier.
    """
    from apps.ventes.utils.expiry import date_expiration
    if devis is None:
        return None
    try:
        return date_expiration(devis)
    except Exception:  # noqa: BLE001 — jamais une date inventée en repli (D-ENF22-BLE001)
        logger.warning("selectors.date_validite_effective : erreur ignorée (mode dégradé)", exc_info=True)
        return None


def devis_envoyes_expirant(company, limite, lead_ids):
    """APRF23 — devis ENVOYÉS des leads ``lead_ids`` (déjà bornés à la
    portée par l'appelant) dont la date de validité EFFECTIVE (ACRM29 :
    ``date_validite``, sinon création + ``quote_validity_days`` — la règle de
    ``utils.expiry.date_expiration``) tombe au plus tard le ``limite``.

    Filtré EN SQL (statut + date), totaux préchargés (``devis_avec_totaux``,
    APRF7), lead chargé : requêtes constantes, quel que soit le nombre de
    leads et de devis non concernés. Renvoie une liste de
    ``{'devis': Devis, 'date_expiration': date}``. Lecture seule."""
    import datetime

    from django.db.models import Q

    from .models import Devis
    from .utils.expiry import _validity_days

    lead_ids = list(lead_ids or [])
    if company is None or not lead_ids:
        return []
    jours = _validity_days(company)
    # ``date_creation.date() + jours <= limite`` ⇔ création AVANT le
    # lendemain de ``limite - jours`` (date UTC de l'horodatage, comme
    # ``date_expiration``).
    borne = datetime.datetime.combine(
        limite - datetime.timedelta(days=jours - 1), datetime.time.min,
        tzinfo=datetime.timezone.utc)
    qs = (Devis.objects
          .filter(company=company, lead_id__in=lead_ids,
                  statut=Devis.Statut.ENVOYE)
          .filter(Q(date_validite__lte=limite)
                  | Q(date_validite__isnull=True, date_creation__lt=borne))
          .select_related('lead', 'company'))
    out = []
    for devis in devis_avec_totaux(qs):
        exp = (devis.date_validite
               or devis.date_creation.date() + datetime.timedelta(days=jours))
        out.append({'devis': devis, 'date_expiration': exp})
    return out


def devis_predecesseurs_revision_ids(devis):
    """QJR559 — les ids des versions que ``devis`` REMPLACE, par révision
    (relation inverse ``remplace`` = ``superseded_by``), toute la chaîne
    (v3 → v2 → v1, du plus proche au plus ancien), même société. Jamais
    ``version_parent`` : il est partagé avec les variantes et les gammes, qui
    ne remplacent rien.

    Lu par ``installations`` (chantier unique), ``sav`` (contrat unique),
    ``crm`` (cadence de suivi) et le cycle de vie ventes (aval financier) —
    aucun import de ``ventes.models`` hors de cette app. Liste vide pour un
    objet non persisté."""
    from .models import Devis

    pk = getattr(devis, 'pk', None)
    company_id = getattr(devis, 'company_id', None)
    if pk is None or company_id is None:
        return []
    vus = {pk}
    ordre = []
    frontiere = [pk]
    while frontiere:
        suivants = [
            i for i in Devis.objects.filter(
                company_id=company_id, superseded_by_id__in=frontiere)
            .values_list('pk', flat=True)
            if i not in vus]
        vus.update(suivants)
        ordre.extend(suivants)
        frontiere = suivants
    return ordre


def predecesseurs_acceptes(devis):
    """VNT51 — les versions ACCEPTÉES que ``devis`` remplace par révision
    (``superseded_by``, jamais ``version_parent``), même société, de la plus
    proche à la plus ancienne. Liste vide pour une première vente ou pour la
    V2 d'un devis refusé / expiré / dés-accepté."""
    from .models import Devis

    preds = devis_predecesseurs_revision_ids(devis)
    if not preds:
        return []
    acceptes = list(Devis.objects.filter(
        pk__in=preds, company_id=devis.company_id,
        statut=Devis.Statut.ACCEPTE))
    acceptes.sort(key=lambda d: preds.index(d.pk))
    return acceptes


def predecesseur_accepte(devis):
    """VNT51 — LA lecture « cette acceptation est-elle un AVENANT ? » : le
    prédécesseur de révision accepté le plus proche, ou ``None``. Porté par
    ``devis_accepted`` (kwarg ``avenant_de``) et lu par ``revision.py``."""
    acceptes = predecesseurs_acceptes(devis)
    return acceptes[0] if acceptes else None


def racine_groupe(devis):
    """VNT104 — l'OBJET racine du GROUPE DE PROPOSITION de ``devis``.

    Trois notions qui ne se confondent jamais :

    * le GROUPE de proposition (``version_parent``) : la racine et les devis
      rattachés à elle — versions, variantes de taille, gammes sœurs ;
    * la CHAÎNE de révision (``superseded_by``) : V1 → V2 d'UNE vente, lue par
      :func:`devis_predecesseurs_revision_ids` ;
    * la VENTE (``etat_vente``) : ce qui est signé, facturé et payé.

    Lit ``devis.version_parent`` (une requête si la relation n'est pas
    chargée)."""
    return devis.version_parent or devis


def groupe_proposition(devis):
    """VNT104 — le queryset du GROUPE DE PROPOSITION de ``devis`` (racine +
    devis dont ``version_parent`` est la racine), sans filtre de société, de
    statut, ni tri ni verrou : l'appelant garde ses ``select_related`` /
    ``select_for_update`` / ``filter`` / ``order_by``. La racine est lue par
    son id (aucune requête). Voir :func:`racine_groupe`."""
    from django.db.models import Q
    from .models import Devis

    racine = devis.version_parent_id or devis.pk
    return Devis.objects.filter(Q(pk=racine) | Q(version_parent_id=racine))


def instantane_accepte_en_vigueur(devis_id, company):
    """ACAL107 (D-ACAL-23) — l'instantané FIGÉ de la version ACCEPTÉE en
    vigueur de la chaîne de révision de ``devis_id``, ou ``None``.

    On remonte d'abord la chaîne jusqu'à sa tête (``superseded_by``), puis on
    la redescend (``devis_predecesseurs_revision_ids``) du plus récent au plus
    ancien : la PREMIÈRE version au statut ``accepte`` est celle en vigueur
    (V1 tant que la V2 n'est pas acceptée, V2 dès son acceptation). Rend
    ``{'devis_id', 'roof_layout'}`` — ``roof_layout`` est le
    ``Devis.roof_layout`` figé à l'envoi (D-ACAL-1). Lecture pure, bornée
    ``company`` ; ``None`` sans aucune version acceptée."""
    from .models import Devis

    if company is None or not devis_id:
        return None
    company_id = getattr(company, 'pk', company)
    devis = Devis.objects.filter(pk=devis_id, company_id=company_id).first()
    if devis is None:
        return None
    vus = {devis.pk}
    tete = devis
    while tete.superseded_by_id and tete.superseded_by_id not in vus:
        suivant = Devis.objects.filter(
            pk=tete.superseded_by_id, company_id=company_id).first()
        if suivant is None:
            break
        vus.add(suivant.pk)
        tete = suivant
    ordre = [tete.pk] + devis_predecesseurs_revision_ids(tete)
    statuts = dict(Devis.objects.filter(pk__in=ordre, company_id=company_id)
                   .values_list('pk', 'statut'))
    for pk in ordre:
        if statuts.get(pk) == Devis.Statut.ACCEPTE:
            roof_layout = (Devis.objects.filter(pk=pk)
                           .values_list('roof_layout', flat=True).first())
            return {'devis_id': pk, 'roof_layout': roof_layout}
    return None


# ── AGR206 — économie de pompage DÉCLARÉE, lecture publique ────────────────

def devis_de_la_societe(devis_id, company):
    """AGR206 — le devis ``devis_id`` DE la société, ou ``Devis.DoesNotExist``
    (inconnu ou d'une autre société). Lecture seule ; sert le module PUR
    ``economie_pompage`` qui n'écrit aucune requête lui-même."""
    from .models import Devis
    return Devis.objects.get(pk=devis_id, company=company)


def economie_pompage_publique_pour_devis(devis_id, company):
    """AGR206 — le bloc ``economie_pompage`` SANS ``vue_interne`` (D3 :
    /proposition et PDF). ``None`` si le devis est introuvable dans la
    société ou si une saisie est refusée (le rendu omet le bloc, jamais un
    500). Jamais ``prix_achat`` (investissement = total TTC client)."""
    from .economie import EconomieInvalide
    from .economie_pompage import (
        economie_pompage_pour_devis, economie_pompage_publique)
    from .models import Devis
    try:
        bloc = economie_pompage_pour_devis(devis_id, company)
    except (Devis.DoesNotExist, EconomieInvalide):
        return None
    return economie_pompage_publique(bloc)


def economie_pompage_publiable(devis_id, company):
    """AGR206 — vrai si l'économie de pompage du devis peut être citée à un
    client (D5 : messages). Faux si introuvable, omise ou non publiable."""
    bloc = economie_pompage_publique_pour_devis(devis_id, company)
    return bool(bloc and bloc.get('publiable_client'))


def cible_depuis_lead(lead, company):
    """ACAL194 — LA taille que le devis automatique donnerait à ce lead.

    Sélecteur MINCE pour le calepinage (lecture seule, rien n'est écrit) : le
    MÊME dimensionnement que ``build_devis_auto`` — la taille souhaitée du
    lead est SOUVERAINE (``source: 'lead'``, conversion kWc → panneaux de
    ``_residential_panel_count``), sinon ``pipeline.decider_taille`` demande
    au moteur horaire (``source: 'factures'``). Jamais un second
    dimensionnement, jamais un repli forfaitaire : un refus du moteur est
    rendu NOMMÉ (``refus``, la phrase de ``AutoDevisError``).

    Rend ``{panneaux, panel_watt, kwc, source, refus, motif_code}`` (ACAL1145) ; ``None`` sans lead.
    """
    from decimal import Decimal, InvalidOperation

    from .domain.pipeline import (
        ORIGINE_AUTO, IntentionDevis, decider_taille,
    )
    from .domain import panneau_defaut, taille as domaine_taille  # D-ACAL-169 : le panneau automatique

    if lead is None:
        return None

    def refus(message, source='factures', code=None):
        return {'panneaux': None, 'panel_watt': None, 'kwc': None,
                'source': source, 'refus': message, 'motif_code': code}

    marche = (getattr(lead, 'type_installation', '') or '').lower()
    if marche == 'agricole':
        return refus("Lead agricole : le pompage se chiffre depuis l'écran "
                     "devis agricole.", 'lead')
    if marche and marche != 'residentiel':
        return refus("Lead commercial/industriel : la taille se décide par "
                     "l'étude C&I de l'écran devis.", 'lead')

    taille = getattr(lead, 'taille_souhaitee_kwc', None)
    try:
        taille_ok = taille not in (None, '') and Decimal(str(taille)) > 0
    except (InvalidOperation, TypeError, ValueError):
        taille_ok = False
    if taille_ok:
        panneaux, watt = panneau_defaut.panneaux_de_la_taille(company, taille)
        return {'panneaux': panneaux, 'panel_watt': watt,
                'kwc': round(panneaux * watt / 1000, 2),
                'source': 'lead', 'refus': None, 'motif_code': None}

    # Même garde que le devis automatique : un kWh déclaré que les factures
    # contredisent n'est jamais dimensionné en silence.
    from .etude_horaire import controle_kwh_declare_du_lead
    from .horaire.conso import MESSAGE_KWH_INCOHERENT
    controle = controle_kwh_declare_du_lead(lead, company)
    if controle is not None and not controle['coherent']:
        return refus(MESSAGE_KWH_INCOHERENT)
    try:
        cible = decider_taille(IntentionDevis(
            origine=ORIGINE_AUTO, company=company, lead=lead))
    except domaine_taille.AutoDevisError as erreur:
        return refus(str(erreur), code=getattr(erreur, 'motif', None))
    if cible is None or not cible.nb_panneaux:
        return refus("Le devis n'a pas pu être dimensionné depuis la fiche "
                     "du lead.")
    watt = int(float(cible.panel_watt))  # decider_taille pose toujours la puissance (D-ACAL-169)
    return {'panneaux': int(cible.nb_panneaux), 'panel_watt': watt,
            'kwc': round(int(cible.nb_panneaux) * watt / 1000, 2),
            'source': 'factures', 'refus': None, 'motif_code': None}


def promesse_pompage_devis(devis_id, company):
    """AGR609 — la PROMESSE de pompage que le devis imprime, pour la recette
    du chantier (installations) et les relevés du portail (AGR617).

    Clés v1 écrites par le moteur serveur (AGR122/AGR123) : ``debit_hmt_m3h``,
    ``hmt_m``, ``m3_jour``, ``heures_pompage`` (``None`` quand le devis ne
    les porte pas — jamais un défaut) + ``devis_reference`` ; et, pour
    information, les ENTRÉES v2 ``mode_pompe`` / ``besoin`` du contrat AGR2.
    ``None`` si le devis est inconnu ou d'une autre société. Lecture seule ;
    jamais un prix ni ``prix_achat``.
    """
    from .models import Devis
    devis = (Devis.objects.filter(pk=devis_id, company=company)
             .only('id', 'reference', 'etude_params').first())
    if devis is None:
        return None
    etude = devis.etude_params if isinstance(devis.etude_params, dict) else {}

    def _nombre(valeur):
        if valeur is None or isinstance(valeur, bool):
            return None
        try:
            return float(valeur)
        except (TypeError, ValueError):
            return None

    return {
        'debit_hmt_m3h': _nombre(etude.get('debit_hmt_m3h')),
        'hmt_m': _nombre(etude.get('hmt_m')),
        'm3_jour': _nombre(etude.get('m3_jour')),
        'heures_pompage': _nombre(etude.get('heures_pompage')),
        'devis_reference': devis.reference,
        'mode_pompe': etude.get('mode_pompe'),
        'besoin': etude.get('besoin'),
    }


from .selectors_reglementaire import (  # noqa: E402 — ré-export (CIQ617) (D-ENF22)
    dossier_8221_resume,
    resume_dossier_8221,
)
from .selectors_facturation import (  # noqa: E402 — ré-export (SPL143) (D-ENF22)
    compter_factures,
    factures_echues,
    get_facture_scoped,
    releve_client_portail,
    releve_client_pdf_bytes,
    paiements_des_factures,
    paiements_totaux_par_mode,
    comportement_paiement,
    date_encaissement_prevue,
    references_factures,
    references_avoirs,
    encours_clients_par_tiers,
    encours_ouvert_par_tiers,
    ca_devis_factures_par_clients,
    acompte_paye_pour_devis, acomptes_payes_par_devis,
    etat_recouvrement_client,
    analyse_facturation,
    devis_a_facturer,
    tranche_facturee, tranches_facturees, echeances_a_venir,
    jours_impaye_facture,
    carnet_commande_par_mois,
    factures_via_bon_commande,
    factures_du_devis,
    devis_deja_facture,
    kpis_factures,
)


from .selectors_calepinage import (  # noqa: E402 — ré-export (SPL144) (D-ENF22)
    conception_pour_lead,
    calepinage_du_devis,
    schema_unifilaire_svg, logo_entete_html, logos_societe_html,
    lignes_produits_calepinage,
    peremption_layout_devis,
    devis_brouillon_pour_layout,
    comparaison_calepinage_devis,
    devis_concevables,
    contexte_conception_devis,
    config_carte, compatibilite_du_materiel,
)


from .selectors_cadence import (  # noqa: E402 — ré-export (SPL145) (D-ENF22)
    devis_action_requise,
    DECLENCHEUR_PEREMPTION_JOURS,
    dates_declencheurs,
    marquer_declencheur,
    declencheurs_actifs,
    engagement_proposition_du_lead,
    annotations_engagement_proposition,
)


from .selectors_publicite import (  # noqa: E402 — ré-export (SPL146) (D-ENF22)
    devis_value_for_lead,
    devis_view_tracking_segments,
    expired_devis_contacts,
    signed_clients_cross_sell_segments,
    devis_accepted_totals_by_lead,
    signature_velocity_by_month_and_mode,
    faits_temoignage_devis,
)


from .selectors_portail import (  # noqa: E402 — ré-export (SPL147) (D-ENF22)
    devis_envoyes_du_client,
    devis_du_client_portail,
    devis_du_client_portail_obj,
    factures_du_client_portail,
    facture_du_client_portail,
    facture_est_payable_portail,
    resume_portail_client,
)


from .selectors_stock import (  # noqa: E402 — ré-export (SPL147) (D-ENF22)
    frequence_co_achat,
    compatibilites_du_produit,
    verdict_panneau_onduleur,
    verdict_batterie_onduleur,
    classer_produit_nom,
    devis_utilisant_produit,
)
from .selectors_conception import (  # noqa: E402 — ré-export (ADEV137) (D-ENF22)
    conception_courante, historique_conception, manques_du_moteur, ecart_devis, champs_entrees,
)
from .selectors_sorties_vente import sorties_de_la_vente  # noqa: E402,F401 — ré-export (ASTK257) (D-ENF22)

# VNT23 — l'état de la vente se lit par la FAÇADE (contrat import-linter
# ``vente-lue-par-la-facade``) ; défini UNE fois dans ``vente_facturation``.
# Exception C20 : FACADE backend/django_core/apps/ventes/selectors.py car :
# frontière M3, lecture cross-app par `selectors`.
from .vente_facturation import (  # noqa: E402 — ré-export (VNT23) (D-ENF22)
    acomptes_des_ventes,
    cles_des_tranches_a_emettre,
    etat_vente,
    etat_vente_map,
    prochaine_tranche_a_emettre,
)


def factures_de_la_vente(devis, *, inclure_annulees=False, emises=False):
    """VNT109 — LES factures de la vente de ``devis`` pour les autres
    domaines (``vente_facturation.factures_de_la_vente`` : toute la chaîne de
    versions, les quatre portes ; définie UNE fois, jamais recopiée).
    ``emises`` ne garde que les ÉMISES (``STATUTS_EMIS`` : un brouillon est
    prévu, jamais facturé)."""
    from .vente_facturation import STATUTS_EMIS
    from .vente_facturation import factures_de_la_vente as lire
    factures = lire(devis, inclure_annulees=inclure_annulees)
    return [f for f in factures if f.statut in STATUTS_EMIS] if emises \
        else factures


def devis_acceptes_actifs(company, *, lead_id=None, client_id=None,
                          exclure_id=None):
    """Décision fondateur (08/10/2026) — les devis ACCEPTÉS et actifs d'un
    lead (ou d'un client), du plus ancien au plus récent. Lecture cross-app
    pour ``apps.crm`` (dés-acceptation à la sortie de « Signé », retour de la
    commission / du parrainage) sans importer ``apps.ventes.models``.
    ``exclure_id`` écarte un devis (celui qu'on vient de dés-accepter).
    Sans ``lead_id`` ni ``client_id`` : liste vide (jamais toute la société).

    VNT22 — re-basé sur :func:`devis_signes_en_vigueur` (le jumeau ne filtre
    plus ``is_active`` seul : une V1 acceptée dont la révision n'est pas
    acceptée reste la vente en vigueur, ADEV46)."""
    if company is None or (lead_id is None and client_id is None):
        return []
    qs = devis_signes_en_vigueur(company)
    if lead_id is not None:
        qs = qs.filter(lead_id=lead_id)
    if client_id is not None:
        qs = qs.filter(client_id=client_id)
    if exclure_id is not None:
        qs = qs.exclude(pk=exclure_id)
    return list(qs.order_by('pk'))


def devis_signes_en_vigueur(company=None, *, lead_ids=None):
    """VNT22 (couvre ADEV46, D-ADEV-1) — LES ventes signées en vigueur :
    QuerySet des devis ACCEPTÉS qui sont le dernier accepté de leur chaîne de
    RÉVISION (``superseded_by`` — jamais ``version_parent``, partagé avec les
    variantes et les gammes).

    Une V1 acceptée reste la vente tant que sa révision n'est pas acceptée
    (V2 brouillon, envoyée, refusée, expirée) ; elle sort dès qu'une version
    suivante est acceptée — ou l'A ÉTÉ (preuve ``DevisSignature`` gardée par
    la dés-acceptation : V2 dés-acceptée ⇒ aucune version de la chaîne en
    vigueur). Un devis archivé hors révision (``is_active`` faux, aucun
    remplaçant) n'est pas une vente en vigueur.

    ``company=None`` = toutes sociétés (superutilisateur, ``co={}``) ; les
    chaînes ne traversent jamais une société (FK de révision intra-société).
    ``lead_ids`` restreint aux leads donnés."""
    from django.db.models import Q

    from .models import Devis, DevisSignature
    base = Devis.objects.filter(statut=Devis.Statut.ACCEPTE)
    if company is not None:
        base = base.filter(company=company)
    if lead_ids is not None:
        base = base.filter(lead_id__in=list(lead_ids))
    base = base.filter(Q(is_active=True) | Q(superseded_by__isnull=False))
    revises = dict(base.filter(superseded_by__isnull=False)
                   .values_list('pk', 'superseded_by_id'))
    if not revises:
        return base
    suivant, statut = {}, {}
    frontiere = set(revises.values())
    while frontiere:
        lus = Devis.objects.filter(pk__in=frontiere).values_list(
            'pk', 'superseded_by_id', 'statut')
        frontiere = set()
        for pk, remplacant, st in lus:
            suivant[pk], statut[pk] = remplacant, st
            if remplacant and remplacant not in statut:
                frontiere.add(remplacant)
    signes = set(DevisSignature.objects.filter(
        devis_id__in=list(statut)).values_list('devis_id', flat=True))
    exclus = []
    for pk, remplacant in revises.items():
        vus = {pk}
        while remplacant and remplacant not in vus:
            if (statut.get(remplacant) == Devis.Statut.ACCEPTE
                    or remplacant in signes):
                exclus.append(pk)
                break
            vus.add(remplacant)
            remplacant = suivant.get(remplacant)
    return base.exclude(pk__in=exclus)


def modules_vendus_du_devis(devis):
    """ACAL274 / règle #4 — nombre de panneaux VENDUS d'un devis (lignes produit
    non optionnelles, règle unique ``quote_engine.builder.panneaux_et_watt_lu``),
    ou ``None`` quand les lignes n'en disent rien. Porte de lecture des autres
    apps : le moteur de devis ne s'importe jamais hors d'``apps.ventes``."""
    from .quote_engine.builder import panneaux_et_watt_lu

    lignes = [li for li in devis.lignes.select_related('produit').all()
              if getattr(li, 'type_ligne', 'produit') == 'produit'
              and not getattr(li, 'optionnelle', False)]
    nb, _watt = panneaux_et_watt_lu(lignes)
    return int(nb) if nb else None


def unite_par_energie():
    """AGQ19 — la table unique énergie → unité de consommation
    (``economie_pompage.UNITE_PAR_ENERGIE``), copie neuve."""
    from .economie_pompage import UNITE_PAR_ENERGIE
    return dict(UNITE_PAR_ENERGIE)


def profil_charge_prerequis_ci(rythme, categorie=None, *, company=None, mode=None,
                               cle_profil=None, en_champs_lead=False):
    """ADEV76 (D-ACI-5=a) — LA règle des prérequis du profil de charge C&I,
    exposée aux autres apps (la fiche lead la LIT, jamais une copie).

    ``rythme`` : bloc ``rythme`` du moteur (``jours_ouverts``, ``plages``,
    ``equipes``, ``debut_equipe_h``, ``reponses_categorie``…). ``company`` +
    ``mode`` + ``cle_profil`` (catégorie commerciale ou secteur industriel)
    : le profil SAISI par la société n'est retenu que sur sa clé exacte (même
    lecture que le moteur). Rend les feuilles manquantes, ou — avec
    ``en_champs_lead`` — les champs du LEAD qui les posent, dans l'ordre."""
    from .domain.etude_ci import CHAMP_LEAD_DES_ALERTES, _profil_societe
    from .moteur_ci.charge import profil_charge_prerequis

    profil = _profil_societe(company, mode, cle_profil) if company is not None else None
    feuilles = profil_charge_prerequis(rythme, categorie, profil)
    if not en_champs_lead:
        return feuilles
    return [CHAMP_LEAD_DES_ALERTES[f] for f in feuilles]


#: ALEA50 / ADEV157 — les postes fixes viennent du moteur
#: (``moteur_ci.composition.postes_fixes_sans_prix``), jamais d'une liste ici.
_TTL_CATALOGUE_CI_S = 300
CLE_CATALOGUE_CI = 'ventes:catalogue_ci_pret:%s'  # vidée par receivers.py


def catalogue_ci_pret(company_id):
    """ALEA50 — ``{pret, manquants}`` : les postes fixes C&I SANS prix (forfaits
    de ``CompanyProfile.forfaits_ci`` non réglés, rôles d'article sans aucun
    article actif à prix de vente > 0). Mis en cache 5 min par société, vidé à
    l'écriture d'un article ou du profil (receivers.py) ; prend l'ID (une liste de leads ne charge pas
    N sociétés). Lecture seule, jamais ``prix_achat``."""
    from django.core.cache import cache

    cle = CLE_CATALOGUE_CI % company_id
    resultat = cache.get(cle)
    if resultat is None:
        resultat = _calculer_catalogue_ci_pret(company_id)
        cache.set(cle, resultat, _TTL_CATALOGUE_CI_S)
    return resultat


MANQUE_FORFAIT_CI = 'Forfait « %s » (Paramètres › Devis › Prestations C&I)'
MANQUE_ARTICLE_CI = 'Article « %s » (fiche produit)'


def _forfait_regle(forfait, _d):
    """Même règle que ``moteur_ci.composition._prestation`` : une source ET au
    moins un montant."""
    forfait = forfait or {}
    return bool((forfait.get('source') or '').strip()) and any(
        _d(forfait.get(k)) is not None
        for k in ('fixe_ht', 'par_kwc_ht', 'par_panneau_ht'))


def _calculer_catalogue_ci_pret(company_id):
    from apps.stock.selectors import produits_ci
    from authentication.models import Company
    from core.product_roles import LIBELLES_ROLES_CI

    from .domain.etude_ci import _reglages_societe
    from .moteur_ci.composition import postes_fixes_sans_prix, prestations_manquantes

    company = Company.objects.get(pk=company_id)
    forfaits = getattr(_reglages_societe(company), 'forfaits_ci', None) or {}
    articles = produits_ci(company)
    manquants = [
        (MANQUE_ARTICLE_CI if article else MANQUE_FORFAIT_CI) % LIBELLES_ROLES_CI[cle]
        for cle, article in prestations_manquantes(forfaits, articles, _forfait_regle)]
    manquants += ['%s (fiche produit)' % nom for nom in postes_fixes_sans_prix(articles)]
    return {'pret': not manquants, 'manquants': manquants}


def postes_pret_devis_residentiel(company):
    """RSIZ11 — tableau « prêt pour le devis résidentiel » (lecture seule)."""
    from .domain.pret_devis_residentiel import postes_pret_devis_residentiel as f
    return f(company)


def tolerance_kwc_calepinage_ratio():
    """Lot 69 — l'écart de kWc toléré entre le devis et le calepinage (registre de cohérence), lu par
    la porte selectors : un appelant hors ventes n'importe jamais ``coherence.registre``."""
    from .coherence.registre import TOLERANCES
    return TOLERANCES['kwc_calepinage_ratio']


def kwc_de_la_resynchro(layout):
    """Lot 69 (critique, point 7) — ``{avant, vendu}`` : le kWc que la resynchronisation lisait avant
    ACAL968 (``result`` racine, sinon le toit) et celui des panneaux VENDUS qu'elle lit
    (``domain.resynchronisation.kwc_vendu_du_layout``). Pure : aucune requête."""
    from .domain.resynchronisation import kwc_avant_acal968, kwc_vendu_du_layout
    return {'avant': kwc_avant_acal968(layout), 'vendu': kwc_vendu_du_layout(layout)}
