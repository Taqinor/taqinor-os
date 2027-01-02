"""Scénario, option recommandée, puissance — ce qu'un devis DÉCLARE.

Les trois scénarios batterie, le scénario effectif et l'option recommandée
d'un devis — tous deux lus via le REGISTRE de surcharges (QJR64), pour
qu'une déclaration humaine survive à tout recalcul aval — et l'UNIQUE
propriétaire du kWc d'un devis (QJR63) : son écriture estampillée
(`poser_puissance_kwc`) et sa lecture (`puissance_kwc_du_devis`).

QJR76 (M3) — DÉPLACEMENT PUR depuis ``apps/ventes/services.py``, dernier de la
vague : après lui, ``services.py`` n'est plus qu'une façade de ré-exports. Les
corps sont recopiés à l'identique ; la seule retouche possible est mécanique
(`from .x` → `from ..x`, MÊME cible).

ORDRE DE CHARGEMENT : ``services.py`` importe ``domain/`` à la toute fin ; un
module de ``domain/`` importe en BAS de fichier les noms qu'il lit ailleurs, et
il vise TOUJOURS le module qui porte le corps — jamais la façade.

NOM DU LOGGER FIGÉ sur ``apps.ventes.services`` : des tests capturent ce nom.
"""
import logging

logger = logging.getLogger("apps.ventes.services")


# PVSCE — vocabulaire du choix de scénario, tel que le moteur PDF le LIT dans
# ``etude_params['scenario']`` (quote_engine/builder.py, QF6). Le LIBELLÉ
# FRANÇAIS est le contrat : un 'reseau'/'avec_batterie' n'y serait pas reconnu
# et le moteur retomberait sur l'inférence par les lignes — c'est-à-dire sur le
# repli qu'on cherche précisément à ne plus dépendre.
SCENARIO_SANS_BATTERIE = 'Sans batterie'
SCENARIO_AVEC_BATTERIE = 'Avec batterie'
#: U2 — devis à DEUX OPTIONS : le client compare « sans » et « avec » dans un
#: seul document. Libellé RECONNU TEL QUEL par le moteur PDF
#: (``quote_engine/builder.py``) : ne pas le reformuler.
SCENARIO_LES_DEUX = 'Les deux (Sans + Avec)'


def scenario_servable(demande_les_deux, *, a_reseau, a_hybride, a_batterie,
                      a_offgrid=False):
    """QJR97 / QJR607 — LE LIBELLÉ à ranger dans ``etude_params['scenario']``.

    Dérivé de ``utils.options.familles_servables`` — le prédicat que lit le
    moteur PDF — et de ``deux_options_depuis_paniers`` : « Les deux » quand
    les deux paniers sont servables ET l'alternative est demandée (BAT-DIFF
    compris : hybride face au réseau, batterie différée, ordre du 17/09) ;
    sinon « Avec batterie » seulement avec une batterie RÉELLE derrière un
    onduleur hybride ou AUTONOME (site isolé) ; sinon « Sans batterie ».

    Fonction PURE : elle ne lit ni base ni registre. La DÉCLARATION humaine,
    elle, prime toujours et se lit par :func:`scenario_effectif`.
    """
    from apps.ventes.utils.options import (
        deux_options_depuis_paniers, familles_servables)
    sans_ok, avec_ok = familles_servables(
        has_reseau=a_reseau, has_hybride=a_hybride, has_offgrid=a_offgrid,
        has_batterie=a_batterie)
    if deux_options_depuis_paniers(sans_ok, avec_ok,
                                   alternative_declaree=demande_les_deux):
        return SCENARIO_LES_DEUX
    if avec_ok and a_batterie:
        return SCENARIO_AVEC_BATTERIE
    return SCENARIO_SANS_BATTERIE


def scenario_effectif(devis, auto):
    """QJR64 — LE SCÉNARIO QUI FAIT FOI : le registre d'abord, la dérivation
    moteur seulement en son ABSENCE.

    CE QUI ÉTAIT FAUX. ``etude_params['scenario']`` était protégé par un CAS
    PARTICULIER CODÉ EN DUR dans la fusion ``etude_extra`` de
    ``build_devis_auto``, et RE-DÉRIVÉ sans condition par la resynchro : selon
    le chemin emprunté, un « Les deux (Sans + Avec) » déclaré par un humain
    pouvait redevenir « Avec batterie » sans que personne ne l'ait demandé —
    et le PDF cessait alors de rendre la comparaison.

    LA RÈGLE (décision fondateur D12) : ``scenario`` est un chemin du REGISTRE
    de surcharges. Un scénario DÉCLARÉ survit à TOUT recalcul aval ; la
    dérivation moteur ne s'applique qu'en son absence. Un changement de marché
    PROPOSE (il pose un override, ou n'en pose pas), il n'écrase plus.

    Une valeur surchargée qui n'est pas un scénario connu est IGNORÉE (on
    retombe sur ``auto``) : une surcharge illisible ne doit pas rendre un
    document muet.
    """
    from apps.ventes.domain.overrides import effectif

    connus = (SCENARIO_SANS_BATTERIE, SCENARIO_AVEC_BATTERIE,
              SCENARIO_LES_DEUX)
    try:
        valeur, source = effectif(devis, 'scenario', auto)
    except Exception:  # noqa: BLE001 — un registre illisible ne décide rien (D-ENF22-BLE001)
        logger.warning("scenario.scenario_effectif : erreur ignorée (mode dégradé)", exc_info=True)
        return auto
    if source == 'auto' or valeur not in connus:
        return auto
    return valeur


def recommended_option_effective(devis, auto):
    """QJR64 — jumelle de :func:`scenario_effectif` pour l'option MISE EN AVANT.

    ``recommended_option`` désigne laquelle des deux options le document
    recommande. Même règle : la déclaration du vendeur (registre) prime, la
    dérivation moteur ne joue qu'à défaut. Une valeur inconnue est ignorée.
    """
    from apps.ventes.domain.overrides import effectif

    connus = (SCENARIO_SANS_BATTERIE, SCENARIO_AVEC_BATTERIE)
    try:
        valeur, source = effectif(devis, 'recommended_option', auto)
    except Exception:  # noqa: BLE001 — un registre illisible ne décide rien (D-ENF22-BLE001)
        logger.warning("scenario.recommended_option_effective : erreur ignorée (mode dégradé)", exc_info=True)
        return auto
    if source == 'auto' or valeur not in connus:
        return auto
    return valeur


def ligne_panneau_dominante(lignes, devis=None):
    """La ligne PANNEAU qui porte le plus grand nombre de panneaux, ou ``None``.

    QJR217 — c'est l'argument que :func:`domain.overrides.preseance_nb_panneaux`
    attend : la ligne sur laquelle un ``quantite_manuelle`` du vendeur peut
    contredire la surcharge de NIVEAU DEVIS. Le critère de dominance est celui
    que ``domain/resynchronisation`` applique déjà (le plus grand compte), et le
    prédicat panneau est le lecteur unique ``solar_design.is_panel`` — jamais
    une seconde définition.

    Lecteurs aval (suite 3) — le rôle RANGÉ d'abord (``domain.classe_ligne.est``,
    ``devis`` porte la coupure ``COUPURE_CLASSE_PAR_ROLE``), sinon ce prédicat.
    """
    from apps.ventes import solar_classification as _sc
    from apps.ventes.domain.classe_ligne import est

    panneaux = [
        li for li in lignes
        if est(li, _sc.is_panel, lambda li=li: _sc.is_panel(
            getattr(li, 'designation', '') or '',
            getattr(getattr(li, 'produit', None), 'nom', '') or ''), devis=devis)]
    if not panneaux:
        return None
    return max(panneaux,
               key=lambda li: float(getattr(li, 'quantite', 0) or 0))


def _lignes_du_kwc(devis, *, lignes_prechargees=False, option=''):
    """``(lignes, lignes_kwc)`` : les lignes produit non optionnelles d'un devis et, parmi elles, le panier
    de l'option dont le kWc fait foi (QJR410) — LA sélection de :func:`puissance_kwc_du_devis`, lue aussi
    par :func:`panneaux_composes_du_devis` (jamais une seconde règle de répartition).
    ACAL2085 — ``lignes_prechargees`` (page de liste) : les lignes PRÉCHARGÉES par la vue
    (mêmes lignes, même ordre ``Meta.ordering``), jamais relues ; sans préchargement, la requête.
    ``option`` — l'option à lire d'un devis à deux options (celle que le client a acceptée) ;
    vide : celle que le document met en avant."""
    prechargees = (lignes_prechargees
                   and 'lignes' in (getattr(devis, '_prefetched_objects_cache', None) or {}))
    source = devis.lignes.all() if prechargees else devis.lignes.select_related(
        'produit', 'produit__fiche_technique').all()
    lignes = [li for li in source
              if getattr(li, 'type_ligne', 'produit') == 'produit'
              and not getattr(li, 'optionnelle', False)]
    # ── QJR410 (c) / S8-F7 — LE kWc D'UN DEVIS EST CELUI D'**UNE** OPTION ────
    # Cette dérivation sommait les lignes panneau des DEUX variantes : sur un
    # devis à deux options aux champs PV divergents (22 panneaux « sans »,
    # 26 « avec »), elle stockait un compte — 48 — qui n'existe sur AUCUNE des
    # deux options. On lit donc le panier de l'option que le document met en
    # avant (l'option AVEC, comme les clés legacy du moteur), par le filtre
    # d'option du noyau — jamais une seconde règle de répartition.
    # (Constat abaissé à « low » par la ronde V2 : aucune surface client
    # prouvée, le kWc du PDF n'étant pas affecté. Le corriger reste juste ;
    # aucun impact client ne lui est inventé.)
    lignes_kwc = lignes
    try:
        from apps.ventes.domain.regles_calcul import REGLES_CORRIGEES_2710, regles_au_moins
        from apps.ventes.utils.options import (
            AVEC_BATTERIE, deux_options_declarees, est_mode_ci, filter_lines_for_option,
            option_effective,
        )
        if deux_options_declarees(devis):
            # CE2E1 — un C&I porte son total sur l'offre RÉSEAU (CIQ302) : le
            # kWc est celui de l'option du total (``option_effective``), plus
            # celui de l'option « avec ». Nouveaux rendus seulement (niveau 3).
            if not option:
                option = AVEC_BATTERIE
                if est_mode_ci(devis) and regles_au_moins(devis, REGLES_CORRIGEES_2710):
                    option = option_effective(devis) or AVEC_BATTERIE
            lignes_kwc = filter_lines_for_option(lignes, option, devis=devis)
    except Exception:  # noqa: BLE001 — une lecture de kWc ne casse jamais (D-ENF22-BLE001)
        logger.warning("scenario.puissance_kwc_du_devis : erreur ignorée (mode dégradé)", exc_info=True)
        lignes_kwc = lignes
    return lignes, lignes_kwc


def puissance_kwc_du_devis(devis, *, avertissements=None, lignes_prechargees=False, option=''):
    """QJR63 — LE kWc D'UN DEVIS. Une règle, un propriétaire, deux sources.

    CE QUI ÉTAIT FAUX. ``etude_params['puissance_kwc']`` avait QUATRE
    écrivains : ``build_devis_from_layout`` (depuis le layout),
    ``sync_devis_from_layout`` (depuis le layout, MÊME quand la règle de
    plafond de variante avait fait atterrir le devis sur un AUTRE compte),
    ``build_devis_auto`` (depuis ``target_kwc`` / la taille souhaitée du lead),
    et une RE-DÉRIVATION au rendu par ``quote_engine.builder`` (PVUNI, depuis
    les LIGNES — qui recalibrait et gagnait). Le kWc STOCKÉ pouvait donc
    décrire une installation NON VENDUE, et ``models.Devis.save`` le figeait
    ensuite pour toujours dans ``prix_par_kwc``.

    LA RÈGLE, désormais unique :

    1. le REGISTRE de surcharges (décision fondateur D12) — ``taille.kwc`` s'il
       est posé, sinon ``taille.nb_panneaux`` × le wattage RÉELLEMENT LU sur
       les lignes ;
    2. sinon la DÉRIVATION DEPUIS LES LIGNES —
       ``quote_engine.builder.panneaux_et_watt_lu``, exactement celle de PVUNI
       (« les lignes sont la source unique ») ; jamais une seconde dérivation.

    ``None`` quand rien n'est lisible : aucun panneau, ou un compte sans
    wattage. On n'invente pas un kWc à partir d'un wattage supposé (M3), et le
    calepinage 3D n'est PAS une source ici — il modélise à 720 W constants,
    ce n'est pas le panneau vendu.

    QJR217 — LA RÈGLE DE PRÉSÉANCE R4-A S'APPLIQUE ICI, ET ELLE LE DIT.
    ``domain.overrides.preseance_nb_panneaux`` écrivait la règle en trois
    phrases et n'avait AUCUN appelant de production : quand une ligne panneau
    VERROUILLÉE (``quantite_manuelle``) contredisait ``taille.nb_panneaux``, ce
    lecteur suivait silencieusement le niveau DEVIS pendant que le moteur PDF
    (``quote_engine.builder``, qui ne lit que ``taille.kwc``) suivait les
    LIGNES — deux consommateurs de kWc qui divergeaient sans que personne ne
    le sache. Désormais : le verrou de ligne gagne pour la quantité de CETTE
    ligne (phrase 1), le chemin de niveau devis reste LU tel quel par
    ``decider_taille`` (phrase 2 — cette étape ne passe pas ici), et un
    désaccord émet l'avertissement FR qui NOMME la ligne (phrase 3) dans
    ``avertissements`` quand une liste est fournie.

    QJR304 (01/09/2026) — LA PHRASE 2 A ENFIN SON APPELANT, ET IL N'EST PAS
    ICI. ``pipeline.decider_taille`` lit désormais le ``taille.nb_panneaux`` du
    registre par ``overrides.cible_dimensionnement_du_devis`` (il ne le lisait
    JAMAIS : il ne dérivait son compte que du dimensionneur horaire). Ce
    lecteur-ci est INCHANGÉ — il continue de ne consulter que
    ``verdict.cible_dimensionnement`` pour le kWc : les deux canaux de la table
    R4-A restent DISTINCTS, et aucun montant ne bouge de ce côté.

    ``option`` — voir :func:`_lignes_du_kwc`. Le PDF et le kWc rangé ne la
    passent pas : leur chiffre ne bouge pas à l'acceptation.

    LECTURE PURE (règle #4).
    """
    from apps.ventes.domain.overrides import (
        SOURCE_DEVIS, effectif, preseance_nb_panneaux,
    )
    from apps.ventes.quote_engine.builder import panneaux_et_watt_lu
    from apps.ventes.quote_engine.lignes_classement import kwc_des_lignes

    lignes, lignes_kwc = _lignes_du_kwc(
        devis, lignes_prechargees=lignes_prechargees, option=option)
    nb_lu, watt_lu = panneaux_et_watt_lu(lignes_kwc)
    # AGNR70 — niveau 12 : Σ quantité × watt lu de chaque ligne (AGNR69).
    auto = kwc_des_lignes(lignes_kwc, nb_lu, watt_lu, devis)

    kwc_surcharge, source = effectif(devis, 'taille.kwc', None)
    if source != 'auto' and kwc_surcharge:
        try:
            return round(float(kwc_surcharge), 2)
        except (TypeError, ValueError):
            pass
    verdict = preseance_nb_panneaux(
        devis, ligne_panneau_dominante(lignes, devis),
        avertissements=avertissements)
    # Seule la préséance de NIVEAU DEVIS déplace le kWc : quand la ligne est
    # verrouillée (R4-A phrase 1), le kWc décrit ce qui est RÉELLEMENT vendu,
    # c'est-à-dire les lignes — et l'avertissement vient d'être émis.
    if (verdict.source_ligne == SOURCE_DEVIS
            and verdict.cible_dimensionnement and watt_lu):
        try:
            return round(
                int(verdict.cible_dimensionnement) * float(watt_lu) / 1000, 2)
        except (TypeError, ValueError):
            pass
    return auto


def panneaux_composes_du_devis(devis):
    """Les lignes panneau que le devis VEND, lues comme :func:`puissance_kwc_du_devis` les lit (même
    panier d'option, même watt lu : fiche produit puis désignation) : ``[(quantité, watt | None)]``,
    ``[]`` sans panneau. Entiers EXACTS des deux côtés — ce que la garde du module substitué compare,
    sans passer par le kWc composé (arrondi à deux décimales par ``kwc_lu_des_panneaux``)."""
    from apps.ventes.quote_engine.lignes_classement import paires_panneaux_lues

    return paires_panneaux_lues(_lignes_du_kwc(devis)[1])


#: ACAL101 — la clé du ``result`` du layout qui porte chaque figure.
_CLE_DU_LAYOUT = {'production_annuelle': 'annualKwh',
                  'economies_annuelles': 'savings'}


def figure_production_du_devis(devis, *, cle='production_annuelle',
                               puissance_kwc=None):
    """ACAL101 (C-ACAL-113) — LA production (ou, ``cle=
    'economies_annuelles'``, l'économie) du devis, RECALÉE sur les lignes.

    La provenance est LUE, jamais devinée par égalité numérique :

    * ``etude_params['production_source'] == 'calepinage'`` — la figure vient
      du calepinage (modélisé à puissance unitaire constante, 720 W) : elle
      est ramenée à la puissance des LIGNES (``puissance_kwc``, sinon
      :func:`puissance_kwc_du_devis`) par le facteur ``kWc lignes / kWc du
      layout``, sur la figure BRUTE du layout (décimales comprises), sinon
      sur la valeur stockée ;
    * ``'saisie'`` ou absente — la valeur stockée, telle quelle (une étude
      saisie reste souveraine).

    ``None`` sans figure stockée. Arrondie à l'entier (jamais tronquée).
    LECTURE PURE (règle #4).
    """
    etude = getattr(devis, 'etude_params', None) or {}
    stockee = etude.get(cle)
    if stockee in (None, ''):
        return None
    from apps.ventes.domain.etude_schema import PRODUCTION_CALEPINAGE
    if etude.get('production_source') != PRODUCTION_CALEPINAGE:
        return stockee

    def _nombre(valeur):
        try:
            return float(valeur)
        except (TypeError, ValueError):
            return 0.0

    layout = getattr(devis, 'roof_layout', None)
    resultat = ((layout.get('result') or {}) if isinstance(layout, dict)
                else {})
    brut = _nombre(resultat.get(_CLE_DU_LAYOUT.get(cle, ''))) or _nombre(
        stockee)
    kwc_layout = _nombre(resultat.get('kwc'))
    if puissance_kwc is None:
        puissance_kwc = puissance_kwc_du_devis(devis)
    puissance = _nombre(puissance_kwc)
    if kwc_layout > 0 and puissance > 0:
        return int(round(brut * puissance / kwc_layout))
    return int(round(brut))


def poser_puissance_kwc(devis):
    """QJR63 — L'UNIQUE ÉCRIVAIN de ``etude_params['puissance_kwc']``.

    La clé devient un CACHE de :func:`puissance_kwc_du_devis` : elle n'est plus
    une valeur d'origine différente selon le chemin qui l'a posée. Écrite par
    l'écrivain unique d'``etude_params`` (QJR62), donc en fusion et sans
    toucher ni statut, ni ligne, ni total (règle #4).

    ``None`` (rien de lisible) RETIRE la clé — règle Z2 : mieux vaut une
    absence qu'un kWc qui décrit une autre installation. Ne lève jamais.
    """
    from apps.ventes.domain.etude_schema import CALEPINAGE, ecrire
    try:
        ecrire(devis, proprietaire=CALEPINAGE,
               puissance_kwc=puissance_kwc_du_devis(devis))
    except Exception:  # noqa: BLE001 — un cache raté ne casse jamais un devis (D-ENF22-BLE001)
        logger.warning('puissance_kwc non posée sur %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
    # QJR669 — le prix / kWc suit le kWc ET le total que ce geste vient de
    # fixer (``ecrire`` ne re-sauve pas un etude_params inchangé : un total
    # modifié seul passerait sinon inaperçu).
    poser_prix_par_kwc(devis)
    return (devis.etude_params or {}).get('puissance_kwc')


def poser_prix_par_kwc(devis):
    """QJR669 (décision fondateur 01/10) — ``prix_par_kwc`` SUIT LE DEVIS.

    La mesure BI n'est plus gelée au premier enregistrement : le propriétaire
    du kWc la repose chaque fois qu'il repose le kWc (création, Édition
    complète, replace-lines, correction sur place d'un envoyé — D-QJR5-1),
    même quand ``etude_params`` n'a pas bougé (un total modifié seul).

    Le calcul et l'écriture CIBLÉE de la colonne sont
    ``Devis.rafraichir_prix_par_kwc`` (aussi appelé par ``Devis.save`` ; le
    modèle ne peut pas importer ce module — contrat import-linter M1) : ni
    ``updated_at`` (jeton du verrou optimiste QJR545) ni le statut ne
    bougent (règle #4). La pose d'une surcharge
    (``domain.overrides.ecrire_colonne``) ne passe toujours pas ici. Donnée
    interne : jamais sur un PDF. Ne lève jamais."""
    if devis is None or getattr(devis, 'pk', None) is None:
        return None
    try:
        return devis.rafraichir_prix_par_kwc()
    except Exception:  # noqa: BLE001 — une mesure BI ne casse jamais un devis (D-ENF22-BLE001)
        logger.warning('prix_par_kwc non recalculé sur %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return getattr(devis, 'prix_par_kwc', None)
