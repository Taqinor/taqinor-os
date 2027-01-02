"""ADEV147 / ADEV148 (D-ACAL-97, réponse Q2 du fondateur, 23/11/2026) — les
BROUILLONS d'un lead nés d'une version de conception plus ancienne.

* Un brouillon que personne n'a retouché SUIT la nouvelle conception
  (:func:`suivre_la_conception`, en tâche après chaque version rangée) :
  recomposé comme le devis automatique né d'elle — résidentiel par la décision
  qui lit la recommandation rangée, commercial / industriel / agricole par LA
  décision du devis automatique (``decider_ci`` / ``decider_agricole``, blocs
  de la version copiés) —, lignes, études et totaux ; son pointeur porté à la
  nouvelle version, une ligne d'historique qui nomme ce qui a changé.
* Un brouillon RETOUCHÉ à la main (:func:`est_retouche` : surcharge, quantité
  ou prix tapés, remise de ligne, ligne ajoutée, section ou note — tout ce
  qu'une recomposition effacerait) garde ses valeurs ; il est listé
  (``brouillons_a_mettre_a_jour``) et se réaligne SUR DEMANDE
  (:func:`appliquer_a_la_demande`, route ``mettre-a-jour-conception``) par
  « Reprendre les valeurs du lead » (mode RÉCONCILIER). Hors résidentiel ce
  mode ne redimensionne pas : le pointeur n'avance que si la taille du
  brouillon est celle de la conception (sinon la mise à jour reste PROPOSÉE).

Chaque brouillon est réaligné sous UNE transaction, devis VERROUILLÉ puis RELU :
devenu envoyé, inactif (ou retouché, pour le suivi) entre la sélection et
l'écriture ⇒ rien n'est écrit (tâche) / 409 (route). Jamais un devis envoyé,
accepté, refusé ou expiré ; aucun statut n'est écrit (règle #4). Le suivi seul ne
concerne que les devis nés d'une conception (``Devis.conception_source``, ADEV143) ;
« Mettre à jour » est aussi proposé au brouillon retouché né sans elle (lot 69).
"""
import logging
import re

from apps.ventes.selectors_listes import BLOCS_LOURDS

logger = logging.getLogger(__name__)

MOTIF_RETOUCHE = 'retouché à la main'
#: Un brouillon intact dont le nouveau total se confirme (``cable_dc.longueur_a_montrer``).
MOTIF_TOTAL_A_CONFIRMER = 'laissé tel quel, sa longueur de câble demande de confirmer le nouveau total'
MESSAGE_PARTI = 'Ce devis est parti : réviser le devis pour suivre la conception.'


def _lignes_retouchees():
    """Relecture E4 m2 — une ligne que la recomposition ne reproduirait pas :
    quantité ou prix tapés, remise de ligne, ligne ajoutée à la main
    (``ligne_composee=False``), section ou note."""
    from django.db.models import Q
    return (Q(quantite_manuelle=True) | Q(prix_manuel=True) | Q(ligne_composee=False)
            | Q(type_ligne__in=('section', 'note')) | Q(remise__gt=0) | Q(remise__lt=0))


def _brouillons_nes_avant(company_id, lead_id, version, sans_pointeur=()):
    """Les brouillons actifs du lead nés d'une version < ``version``, annotés
    ``_lignes_manuelles`` (une ligne retouchée, :func:`_lignes_retouchees`).
    ``sans_pointeur`` : les ids de brouillons nés d'AUCUNE conception à joindre."""
    from django.db.models import Exists, OuterRef, Q

    from apps.ventes.models import Devis, LigneDevis

    nes_avant = Q(conception_source__version__lt=version)
    if sans_pointeur:
        nes_avant |= Q(conception_source__isnull=True, pk__in=list(sans_pointeur))
    manuelles = LigneDevis.objects.filter(devis=OuterRef('pk')).filter(_lignes_retouchees())
    return (Devis.objects.filter(company_id=company_id, lead_id=lead_id, statut=Devis.Statut.BROUILLON,
                                 is_active=True).filter(nes_avant)
            .annotate(_lignes_manuelles=Exists(manuelles)).order_by('pk'))


#: T4-X6-012 — « enregistré depuis l'écran avec des lignes changées », rangé DANS le
#: pointeur ``Devis.conception_source`` (jamais servi) : un nombre de panneaux recomposé
#: à l'écran ne pose aucun verrou de ligne, et le suivi effaçait la retouche du vendeur.
CLE_RETOUCHE_ECRAN = 'retouche_ecran'


def empreinte_des_lignes(devis):
    """Ce que le vendeur voit d'une ligne (produit, désignation, quantité, prix, remise,
    option) : deux empreintes égales = aucune retouche des lignes."""
    return list(devis.lignes.order_by('ordre', 'pk').values_list(
        'type_ligne', 'produit_id', 'designation', 'quantite', 'prix_unitaire', 'remise', 'variante',
        'optionnelle'))


def marquer_retouche_ecran(devis, avant):
    """T4-X6-012 — un BROUILLON né d'une conception, enregistré depuis l'écran avec des
    lignes différentes de ``avant`` (:func:`empreinte_des_lignes`), devient « retouché » :
    il ne suit plus seul la conception du lead, « Mettre à jour » lui est proposé. Appelé
    sous la transaction de l'écriture, AVANT tout suivi. Rend vrai quand il marque.

    Le statut ET le pointeur sont RELUS sous le verrou de la ligne (``select_for_update``) :
    un devis parti entre la lecture de l'instance et ce geste n'est ni marqué ni dit marqué,
    et un pointeur changé entre-temps par un suivi est gardé (seule la clé est ajoutée)."""
    from django.db import transaction

    from apps.ventes.models import Devis

    if not devis.conception_source or empreinte_des_lignes(devis) == avant:
        return False
    with transaction.atomic():
        # Le pointeur AUSSI est relu sous le verrou : un suivi de la conception
        # committé entre la lecture de l'instance et ce geste n'est jamais écrasé
        # par l'ancien pointeur.
        ligne = (Devis.objects.select_for_update().filter(pk=devis.pk)
                 .values('statut', 'conception_source').first())
        if ligne is None or ligne['statut'] != Devis.Statut.BROUILLON:
            return False
        source = ligne['conception_source']
        if not source or source.get(CLE_RETOUCHE_ECRAN):
            return False
        marque = dict(source, **{CLE_RETOUCHE_ECRAN: True})
        Devis.objects.filter(pk=devis.pk).update(conception_source=marque)
    devis.conception_source = marque
    return True


def est_retouche(devis):
    """« Retouché à la main » (règle (4) de la consolidation C4) : une
    surcharge déclarée (``Devis.overrides`` non vide), un enregistrement de l'écran qui
    a changé les lignes (:func:`marquer_retouche_ecran`) ou une ligne retouchée
    (:func:`_lignes_retouchees`). Seule définition."""
    if devis.overrides or (devis.conception_source or {}).get(CLE_RETOUCHE_ECRAN):
        return True
    manuelles = getattr(devis, '_lignes_manuelles', None)
    if manuelles is None:
        manuelles = devis.lignes.filter(_lignes_retouchees()).exists()
    return bool(manuelles)


def motif_de_garde(devis):
    """Pourquoi ce brouillon ne suit pas SEUL la conception du lead : retouché à la main, ou une longueur de câble
    inhabituelle entre dans son prix (son nouveau total se confirme) ; ``None`` quand il la suit."""
    from apps.ventes.domain.cable_dc import longueur_a_montrer

    if est_retouche(devis):
        return MOTIF_RETOUCHE
    return None if longueur_a_montrer(devis) is None else MOTIF_TOTAL_A_CONFIRMER


def brouillons_a_mettre_a_jour(company_id, lead_id, version, en_ecart=()):
    """ADEV148 — ``[{devis, reference, motif}]`` du contrat : les brouillons nés d'une version plus ancienne que
    ``version`` (numéro) qui ne la suivent pas seuls (:func:`motif_de_garde`). Lot 69 (AGEN12) — ``en_ecart`` : les
    ids des brouillons d'une autre taille que la conception ; ceux qu'aucune conception n'a fait naître
    (générateur, simulation) n'ont pas de version à comparer, leur taille en décide."""
    nes = _brouillons_nes_avant(company_id, lead_id, version, en_ecart).defer(*BLOCS_LOURDS)
    motifs = [(devis, motif_de_garde(devis)) for devis in nes]
    return [{'devis': devis.pk, 'reference': devis.reference, 'motif': motif} for devis, motif in motifs if motif]


def _comptes(devis):
    """``{option: panneaux}`` (« '' » = commune) — classement du moteur PDF : le rôle
    RANGÉ d'abord (``domain.classe_ligne.role_de_ligne``), sinon les mots-clés."""
    from apps.ventes.domain.role_ligne import role_de_ligne

    par_option = {}
    for ligne in devis.lignes.filter(type_ligne='produit', optionnelle=False).select_related('produit'):
        if role_de_ligne(ligne, getattr(ligne.produit, 'nom', '') or ligne.designation, devis=devis) == 'panneau':
            option = ligne.variante or ''
            par_option[option] = par_option.get(option, 0) + int(ligne.quantite)
    return par_option


def _panneaux(devis):
    """Les panneaux du devis, PAR OPTION quand il en porte deux (« sans 11 / avec 16 »)."""
    par_option = _comptes(devis)
    if set(par_option) <= {''}:
        return str(par_option.get('', 0))
    return ' / '.join('%s %d' % (option or 'commun', nombre) for option, nombre in sorted(par_option.items()))


def _taille_de_la_conception(devis, version):
    """Relecture E4 M3 — les panneaux du brouillon, option par option, sont-ils
    ceux de la conception ``version`` ?"""
    comptes = _comptes(devis)
    attendus = {option: (valeurs.get('nb_panneaux') or {}).get('valeur')
                for option, valeurs in (version.valeurs or {}).items()}
    return all(comptes.get(option, comptes.get('')) == nombre for option, nombre in attendus.items()
               if nombre is not None)


def _panneaux_de_la_conception(devis, version):
    """Lot 90, C9 — le compte que ``version`` donne à CE brouillon : celui de l'option qu'il garde, sinon le
    premier rangé (« sans » quand il y en a deux) ; ``None`` sans compte rangé."""
    option = _option_gardee(devis, version)
    valeurs = version.valeurs or {}
    rangees = [valeurs[option]] if option in valeurs else [
        valeurs[cle] for cle in sorted(valeurs, key=lambda cle: cle != 'sans')]
    return next((nombre for nombre in ((v.get('nb_panneaux') or {}).get('valeur') for v in rangees) if nombre), None)


def _ce_qui_a_change(version):
    """Les entrées nommées par leur libellé (jamais leurs valeurs : une ligne
    du devis survit à l'effacement du lead), sinon le motif de l'origine. Relecture E5
    (c) — accord en français simple, sans « (s) » : « champ modifié : Facture mensuelle (MAD/mois) »,
    « champs modifiés : Facture mensuelle (MAD/mois), Ville » (le genre des libellés n'est pas connu)."""
    from apps.ventes.conception.batterie_dite import CHAMP_BATTERIE
    from apps.ventes.conception.service import MOTIFS_ORIGINE, libelle_champ

    # Lot 69 : la batterie est un effet du recalcul, pas un champ que quelqu'un a modifié.
    champs = [c.get('champ') for c in (version.declencheur or {}).get('champs') or []
              if c.get('champ') != CHAMP_BATTERIE]
    if champs:
        libelles = ', '.join(libelle_champ(version.lead, c) for c in champs)
        return ('champ modifié : %s' if len(champs) == 1 else 'champs modifiés : %s') % libelles
    return MOTIFS_ORIGINE.get((version.declencheur or {}).get('origine'), 'conception recalculée')


#: AGEN12 (constat en direct) — « Mettre à jour » emprunte le chemin réconcilier
#: (``domain/resynchronisation.py``), qui parle du CALEPINAGE ; sur ce geste la cause
#: est la conception du LEAD : ses deux phrases sont redites ici (le chemin réconcilier,
#: quand un calepinage est la cause, garde les siennes).
_PANNEAUX_DU_CALEPINAGE = re.compile(r'^La conception 3D porte le devis de (\d+) à (\d+) panneaux\.$')
_ECART_DU_CALEPINAGE = 'Écart de calepinage non entièrement appliqué'


def _dit_pour_la_conception(avertissement, version):
    """La phrase que lit le vendeur sur « Mettre à jour » : elle nomme la conception
    du lead et ce qui a changé (:func:`_ce_qui_a_change`), jamais un calepinage."""
    texte = str(avertissement)
    panneaux = _PANNEAUX_DU_CALEPINAGE.match(texte)
    if panneaux:
        return 'La conception du lead porte le devis de %s à %s panneaux (%s).' % (
            panneaux.group(1), panneaux.group(2), _ce_qui_a_change(version))
    if texte.startswith(_ECART_DU_CALEPINAGE):
        return ("La conception du lead n'a pas pu être entièrement appliquée (%s) : corrigez la cause "
                'ci-dessus puis cliquez de nouveau « Mettre à jour ».' % _ce_qui_a_change(version))
    return texte


#: Relecture E6 M5 — les valeurs d'une option qui décident des LIGNES du devis.
VALEURS_COMPOSEES = ('nb_panneaux', 'puissance_kwc', 'module_produit', 'onduleurs', 'batterie_produit')


def _contenu_compose(version):
    """Ce qu'un devis recevrait de ``version`` : par option, la taille et le matériel
    (:data:`VALEURS_COMPOSEES`, valeurs seules), et les blocs que le devis copie
    (``creation_auto.blocs_a_apporter`` : sans la provenance horodatée), le marqueur
    d'imposition réduit à son contenu (jamais son auteur ni son heure)."""
    from apps.ventes.domain.composition_imposee import CLE_MARQUEUR
    from apps.ventes.domain.creation_auto import blocs_a_apporter

    blocs = dict(blocs_a_apporter(version))
    if isinstance(blocs.get(CLE_MARQUEUR), dict):
        blocs[CLE_MARQUEUR] = {cle: blocs[CLE_MARQUEUR].get(cle) for cle in ('demande', 'produits')}
    from apps.ventes.conception.societe import MOTIFS

    tailles = {option: {cle: (valeurs.get(cle) or {}).get('valeur') for cle in VALEURS_COMPOSEES}
               for option, valeurs in (version.valeurs or {}).items()}
    # Les prix et la TVA que les lignes recevraient : le catalogue de vente et les taux rangés.
    prix = {cle: ((version.entrees_utilisees or {}).get(cle) or {}).get('valeur')
            for cle in MOTIFS}
    return {'valeurs': tailles, 'blocs': blocs, 'prix': prix}


def _meme_contenu(devis, version):
    """Relecture E6 M5 — la version dont le brouillon est né (``conception_source``)
    porte-t-elle le même :func:`_contenu_compose` que ``version`` ? Une source illisible
    ⇒ ``False`` (le brouillon est recomposé, comme avant)."""
    from apps.ventes.models import ConceptionLead

    nee_de = (devis.conception_source or {}).get('version')
    source = (ConceptionLead.objects.filter(company_id=devis.company_id, lead_id=devis.lead_id, version=nee_de)
              .only('valeurs', 'blocs', 'entrees_utilisees').first() if nee_de is not None else None)
    return source is not None and _contenu_compose(source) == _contenu_compose(version)


def _option_gardee(devis, version):
    """Lot 61 — un brouillon à UNE option (``'sans'`` / ``'avec'``, son scénario qui fait foi) quand ``version`` en
    porte deux : il la GARDE (il ne gagne jamais une seconde option tout seul, seul un devis neuf en porte deux) ;
    sinon ``None`` (le brouillon suit la version, comme avant)."""
    from apps.ventes.domain.scenario import SCENARIO_AVEC_BATTERIE, SCENARIO_SANS_BATTERIE, scenario_effectif

    if len(getattr(version, 'valeurs', None) or {}) < 2:
        return None
    scenario = scenario_effectif(devis, (devis.etude_params or {}).get('scenario'))
    return {SCENARIO_SANS_BATTERIE: 'sans', SCENARIO_AVEC_BATTERIE: 'avec'}.get(scenario)


def _imposition_de_la_version(version, lead, company, devis=None, option=None):
    """Relecture E6 M5 — l'imposition avec laquelle ``version`` a été calculée (matériel
    désigné, pose ajustée : le marqueur rangé dans ses blocs), refaite par la MÊME
    préparation que le moteur (``composition_imposee.preparer_imposition``) ; ``None``
    sans imposition. Une option unique rangée (ou ``option``, celle gardée par le brouillon) = le scénario imposé.

    R27-3 — un onduleur HYBRIDE désigné sans batterie (le moteur le range « avec
    batterie ») reprend la batterie que ``devis`` porte déjà (la V2 clonée de la V1) :
    sans elle, la préparation refusait « indiquez la capacité de la batterie »."""
    from apps.ventes.domain.composition_imposee import CLE_MARQUEUR, preparer_imposition

    demande = ((version.blocs or {}).get(CLE_MARQUEUR) or {}).get('demande')
    if not demande:
        return None
    demande = dict(demande, **_batterie_du_devis_pour_l_hybride(demande, devis, company))
    options = list(version.valeurs or {})
    scenario = option or (options[0] if len(options) == 1 else None)
    # ACAL2175 / P100-03 — le compte d'une version RANGÉE vient de la pose ou du moteur, jamais d'une saisie
    # (le moteur a déjà borné une saisie avant de ranger) : la borne de saisie ne le juge pas une seconde fois.
    return preparer_imposition(
        company=company, lead=lead, imposes=demande, scenario=scenario,
        nb_de_la_pose=demande.get('nb_panneaux'))[0]


def _garde_les_deux_options(version, imposition, option):
    """MAJEUR1m — un module désigné vaut pour les deux options (D-ACAL-109) : quand ``version`` en porte deux et que
    le brouillon n'en garde pas une seule (``option``), sa recomposition reste à deux options, comme la conception.
    Un onduleur ou une batterie désignés restent à une option (``etape_composer.composer`` refuse le contraire)."""
    return (imposition is not None and not option and len(version.valeurs or {}) == 2
            and imposition.onduleur_impose is None and imposition.batterie_imposee is None)


def _taille_avec_de_la_version(version, decision):
    """MAJEUR1m — la taille de l'option « avec batterie » de ``version`` quand elle n'est pas celle de l'option
    « sans » (sans pose, chaque option a son propre compte) ; ``None`` : la même pour les deux."""
    nombre = ((version.valeurs.get('avec') or {}).get('nb_panneaux') or {}).get('valeur')
    if not nombre or int(nombre) == decision.panneaux:
        return None
    return {'nb_panneaux': int(nombre), 'panel_watt': decision.watt,
            'kwc': round(int(nombre) * decision.watt / 1000, 2)}


def _batterie_du_devis_pour_l_hybride(demande, devis, company):
    """R27-3 — ``{'batterie_produit_id': …}`` de la batterie du devis quand la demande
    impose un onduleur hybride sans batterie ; ``{}`` sinon (rien n'est deviné)."""
    from apps.ventes.domain import resolution_catalogue as rc
    from apps.ventes.domain.catalogue import classer_produit

    if devis is None or not demande.get('onduleur_produit_id') or (
            demande.get('batterie_produit_id') or demande.get('batterie_kwh')):
        return {}
    entree = rc.entree_du_produit(company, demande['onduleur_produit_id'])
    if getattr(entree, 'famille', None) != rc.FAMILLE_HYBRIDE:
        return {}
    for ligne in devis.lignes.filter(produit__isnull=False).order_by('ordre', 'pk'):
        if classer_produit(ligne.designation or '') == 'batterie':
            return {'batterie_produit_id': ligne.produit_id}
    return {}


def _verrouiller(devis, version, *, a_la_demande):
    """Relecture E4 M1 — le devis VERROUILLÉ et relu, ou ``None`` s'il ne peut
    plus suivre : parti ou inactif (route : ``MiseAJourRefusee``), déjà né de
    ``version`` ou plus récente, ou retouché depuis la sélection (suivi)."""
    from apps.ventes.models import Devis

    verrou = Devis.objects.select_for_update().filter(pk=devis.pk, company_id=devis.company_id).first()
    if verrou is None or verrou.statut != Devis.Statut.BROUILLON or not verrou.is_active:
        if a_la_demande:
            raise MiseAJourRefusee(MESSAGE_PARTI)
        return None
    if (verrou.conception_source or {}).get('version', 0) >= version.version:
        return None
    if not a_la_demande and est_retouche(verrou):
        return None
    return verrou


def _realigner(devis, version, user=None, *, a_la_demande=False, total_confirme=None, total_montre=False):
    """Réaligne UN brouillon sur ``version`` sous une transaction (devis
    verrouillé, relu) : intact ⇒ recomposé comme le devis automatique ;
    retouché ⇒ ``reappliquer_lead`` (mode RÉCONCILIER). Rend ``None`` quand
    rien n'est écrit, sinon ``(suivi, avertissements)`` — ``suivi`` faux quand
    le pointeur reste (taille gardée hors résidentiel). Un nouveau total où entre une
    longueur de câble inhabituelle lève ``ApercuAConfirmer`` (tout est annulé) tant
    qu'il n'est pas confirmé (``cable_dc.exiger_total_confirme``)."""
    from django.db import transaction

    from apps.ventes import activity
    from apps.ventes.domain.cable_dc import exiger_total_confirme
    from apps.ventes.domain.modifiabilite import ttc_du_devis
    from apps.ventes.domain.pipeline import pointeur_de_conception, reappliquer_lead
    from apps.ventes.models import Devis

    with transaction.atomic():
        verrou = _verrouiller(devis, version, a_la_demande=a_la_demande)
        if verrou is None:
            return None
        avant, residentiel = _panneaux(verrou), (verrou.mode_installation or 'residentiel') == 'residentiel'
        avertissements, suit, ttc_avant = [], True, ttc_du_devis(verrou)
        if not est_retouche(verrou) and _meme_contenu(verrou, version):
            # Relecture E6 M5 — rien de ce que le devis recevrait n'a changé (saut de
            # VERSION_MOTEUR, filet de lecture…) : seul le pointeur avance, sans historique.
            Devis.objects.filter(pk=verrou.pk, statut=Devis.Statut.BROUILLON).update(
                conception_source=pointeur_de_conception(version))
            devis.refresh_from_db()
            return True, []
        if not est_retouche(verrou):
            recomposer = _recomposer_residentiel if residentiel else _recomposer_par_la_decision
            avertissements = recomposer(verrou, version, user)
        else:  # quantités tapées gardées (mode réconcilier)
            avertissements = [_dit_pour_la_conception(a, version) for a in (
                reappliquer_lead(verrou, user=user, company=verrou.company, total_montre=True,
                                 nb_panneaux=_panneaux_de_la_conception(verrou, version))
                .get('avertissements') or [])]
            suit = residentiel or _taille_de_la_conception(verrou, version)
        if suit:
            Devis.objects.filter(pk=verrou.pk, statut=Devis.Statut.BROUILLON).update(
                conception_source=pointeur_de_conception(version))
        verrou.refresh_from_db()
        activity.log_devis_note(verrou, user, 'Mis à jour : panneaux %s → %s (%s)' % (
            avant, _panneaux(verrou), _ce_qui_a_change(version)))
        exiger_total_confirme(verrou, ttc_avant=ttc_avant, total_confirme=total_confirme, total_montre=total_montre)
    devis.refresh_from_db()
    return suit, avertissements


#: Lot 90, A2 et C4 — l'avertissement d'une ligne remise telle quelle.
LIGNE_GARDEE = '%s : ligne hors conception, gardée'
#: Lot 90, C7 — la même, quand une ligne du même genre est déjà là (hors révision qui recompose, D-ACAL-387).
LIGNE_GARDEE_A_VERIFIER = '%s : gardée, à vérifier : peut faire double avec « %s »'


def _dire_les_lignes_gardees(gardees):
    """``[(désignation, double possible)]`` de ``garder_les_lignes_non_decidees`` en phrases pour le vendeur."""
    return [LIGNE_GARDEE_A_VERIFIER % (nom, double) if double else LIGNE_GARDEE % nom for nom, double in gardees]


def _recomposer_residentiel(devis, version, user):
    """Un brouillon résidentiel INTACT recomposé comme le devis automatique né
    de ``version`` (ADEV142) : la décision lit la recommandation rangée
    (aucun moteur horaire rappelé), le pipeline réécrit ses lignes, ses études
    et ses totaux. Rend les avertissements de la composition."""
    from dataclasses import replace

    from apps.ventes.conception.decisions import decider_taille_residentielle, verifier_composition_residentielle
    from apps.ventes.conception.porte_calepinage import cablage_de_la_pose_du_devis
    from apps.ventes.domain import creation_auto_residentiel as R
    from apps.ventes.domain.cable_dc import pose_du_cable
    from apps.ventes.domain.pipeline import appliquer
    from apps.ventes.domain.revision_lignes import RELATIONS, garder_les_lignes_non_decidees

    lead, company = devis.lead, devis.company
    # Relecture E6 M5 — l'imposition de la version (matériel désigné) passe à la recomposition.
    option = _option_gardee(devis, version)  # lot 61 : un brouillon à une option la garde
    imposition = _imposition_de_la_version(version, lead, company, devis, option=option)
    deux_options = _garde_les_deux_options(version, imposition, option)
    decision = decider_taille_residentielle(
        lead=lead, company=company, imposition=imposition, plafond_toit=None,
        scenario='les_deux' if deux_options else option or getattr(imposition, 'scenario', None),
        dimensionner=R.dimensionneur_de_la_conception(version),
        batterie_a_taille=R.batterie_de_la_conception(version))
    if deux_options and decision.deux_options:
        avec = _taille_avec_de_la_version(version, decision)
        if avec:  # à tailles différentes la composition lit le panneau préféré : le module désigné, aux deux options
            decision = replace(decision, optimum_avec=avec, panneau_prefere_id=imposition.panneau_id)
    structure_produit_id, structure_type = verifier_composition_residentielle(
        decision, lead=lead, company=company, taux_tva=devis.taux_tva, imposition=imposition)
    intention = R.intention_auto_residentielle(
        decision, lead=lead, company=company, user=user, taux_tva=devis.taux_tva,
        remise_globale=devis.remise_globale, structure_produit_id=structure_produit_id,
        structure_type=structure_type, imposition=imposition)
    # Lot 49 (ACAL2136) — un brouillon lié à un calepinage juge le couple sur SA pose, comme le moteur.
    # À un autre compte de panneaux, la longueur de câble du calepinage reste.
    pose = cablage_de_la_pose_du_devis(devis)
    if not pose or pose.get('nb_panneaux') != intention.cible.nb_panneaux:
        pose = pose_du_cable(devis)
    if pose:
        intention = replace(intention, cible=replace(intention.cible, pose_cablee=pose))
    # Lot 90 — les lignes que la conception ne décide pas reviennent AVANT les études, qui les comptent.
    avant, completer, gardees = list(devis.lignes.select_related(*RELATIONS)), intention.completer_etude, []

    def remettre_puis_completer(ecrit):
        gardees.extend(garder_les_lignes_non_decidees(ecrit, avant))
        if completer is not None:
            completer(ecrit)
    # Lot 92, U4 (D-ACAL-39) — un toit incliné à panneaux affleurants garde son kit, ni structure ni socle.
    intention = replace(intention, completer_etude=remettre_puis_completer,
                        pose_portee=getattr(devis, 'roof_layout', None))
    avertissements = list(appliquer(devis, intention).get('avertissements') or [])
    avertissements.extend(_dire_les_lignes_gardees(gardees))
    devis.refresh_from_db()
    R._poser_marqueur_impose(devis, imposition)  # comme la création : les recompositions ne la défont pas
    return avertissements


def _recomposer_par_la_decision(devis, version, user):
    """Relecture E4 M3 — un brouillon commercial / industriel / agricole INTACT
    recomposé comme le devis automatique né de ``version`` (ADEV142, forme
    faisable) : UNE décision (``decider_ci`` / ``decider_agricole``) compose
    les lignes au prix du jour, l'étude de création est posée sous les blocs
    rangés de la version, puis l'écrivain (``MODE_ECRIRE``) et les études
    (``MODE_RAFRAICHIR``) du pipeline, comme ``_ecrire_devis_auto_par_pipeline``."""
    import contextlib

    from apps.ventes.conception.decisions import decider_agricole, decider_ci, etude_params_creation_ci
    from apps.ventes.domain.creation_auto import (
        alertes_journal_ci, blocs_et_creation, marquer_rapide, specs_des_lignes_moteur)
    from apps.ventes.domain.creation_auto_agricole import alertes_journal_agricole, etude_params_creation_agricole
    from apps.ventes.domain.pipeline import MODE_ECRIRE, MODE_RAFRAICHIR, ORIGINE_AUTO, IntentionDevis, appliquer
    from apps.ventes.domain.pompage import etude_precalculee
    from apps.ventes.domain.revision_lignes import RELATIONS, garder_les_lignes_non_decidees

    lead, company, marche = devis.lead, devis.company, devis.mode_installation
    journal = 'journal_auto' in (devis.etude_params or {})
    if marche == 'agricole':
        decision = decider_agricole(lead=lead, company=company)
        lignes, entrees = decision.lignes, etude_params_creation_agricole(decision, lead)
        contexte = etude_precalculee(lead, decision.sortie)
    else:
        etude, lignes, scenario = decider_ci(lead=lead, company=company)
        entrees, contexte = etude_params_creation_ci(etude, mode=marche, scenario=scenario), contextlib.nullcontext()
    _poser_l_etude_de_creation(devis, blocs_et_creation(version, entrees))
    commun = {'origine': ORIGINE_AUTO, 'company': company, 'user': user, 'lead': lead,
              'mode_installation': marche}
    avant = list(devis.lignes.select_related(*RELATIONS))
    with contexte:
        appliquer(devis, IntentionDevis(mode=MODE_ECRIRE, composition=specs_des_lignes_moteur(lignes), **commun))
        # Lot 90, C4 — comme en résidentiel : remises AVANT les études, qui les comptent.
        gardees = garder_les_lignes_non_decidees(devis, avant)
        appliquer(devis, IntentionDevis(mode=MODE_RAFRAICHIR, **commun))
    devis.refresh_from_db()
    alertes = (alertes_journal_agricole(decision.sortie, decision.omises) if marche == 'agricole'
               else alertes_journal_ci(etude, devis))
    marquer_rapide(devis, {'alertes': alertes} if journal else None)
    return _dire_les_lignes_gardees(gardees)


def _poser_l_etude_de_creation(devis, etude):
    """L'étude du brouillon devient ``etude`` (celle que la création poserait)
    par L'écrivain unique (``etude_schema.ecrire``), chaque clé réservée écrite
    par SON propriétaire déclaré ; les clés de l'ancienne version absentes de
    ``etude`` sont retirées (``None``, règle Z2) — jamais une affectation en bloc."""
    from apps.ventes.domain import etude_schema as es

    cles = dict({cle: None for cle in (devis.etude_params or {}) if cle not in etude}, **etude)
    par_proprietaire = {}
    for cle, valeur in cles.items():
        regle = es.SCHEMA.get(cle) or {}
        reservee = regle.get('nature') == es.DERIVEE or regle.get('exclusif')
        par_proprietaire.setdefault(regle.get('proprietaire') if reservee else None, {})[cle] = valeur
    for proprietaire, lot in par_proprietaire.items():
        es.ecrire(devis, proprietaire=proprietaire, **lot)


def suivre_la_conception(version):
    """ADEV147 — la conception ``version`` vient d'être rangée : chaque
    brouillon NON retouché né d'une version plus ancienne la suit. Rend les
    ids réalignés. Un brouillon en échec est journalisé, jamais propagé ; celui dont le
    nouveau total se confirme reste tel quel, et il est PROPOSÉ (:func:`motif_de_garde`)."""
    from apps.ventes.domain.cable_dc import ApercuAConfirmer

    if version is None or not version.lead_id or version.etat != 'complet':
        return []
    suivis = []
    for devis in _brouillons_nes_avant(version.company_id, version.lead_id, version.version):
        if est_retouche(devis):
            continue
        try:
            if (_realigner(devis, version) or (False,))[0]:
                suivis.append(devis.pk)
        except ApercuAConfirmer as attente:
            logger.info('ADEV147 : brouillon %s laissé tel quel (%s)', devis.reference, attente)
        except Exception:  # noqa: BLE001 — un brouillon en échec n'arrête pas les autres (D-ENF22-BLE001)
            logger.warning('ADEV147 : brouillon %s non réaligné sur la conception #%s',
                           devis.reference, version.pk, exc_info=True)
    return suivis + _rafraichir_les_brouillons_sans_pointeur(version)


#: Lot 64 (T2) — R27-6 dit dans l'historique du brouillon : seules ses études ont suivi la facture corrigée.
NOTE_ETUDES_SUIVIES = ('Économie annuelle mise à jour avec la nouvelle facture du lead (%s) : %s ; '
                       'lignes, onduleur et total du devis inchangés.')
_LIBELLES_OPTION = {'sans': 'sans batterie', 'avec': 'avec batterie'}


def _economies_portees(devis):
    """``{option: économie annuelle rangée}`` des options que le devis porte (ses deux options déclarées,
    sinon celle de son scénario), lues comme la fiche du lead les lit (``valeurs._bilan``)."""
    from types import SimpleNamespace

    from apps.ventes.domain.scenario import SCENARIO_AVEC_BATTERIE, scenario_effectif
    from apps.ventes.utils.options import deux_options_declarees

    from .valeurs import _bilan

    if deux_options_declarees(devis):
        options = ('sans', 'avec')
    else:
        scenario = scenario_effectif(devis, (devis.etude_params or {}).get('scenario'))
        options = ('avec' if scenario == SCENARIO_AVEC_BATTERIE else 'sans',)
    porte = SimpleNamespace(marche='residentiel', etude_params=devis.etude_params or {})
    return {option: _bilan(porte, option)[4] for option in options}


def _noter_les_etudes_suivies(devis, avant, version):
    """Lot 64 (T2) — une note SYSTÈME dans l'historique du brouillon quand son économie annuelle a changé
    (montants d'avant et d'après, la cause nommée) ; rien quand aucun montant n'a bougé."""
    from apps.ventes import activity
    from apps.ventes.selectors_conception import _mad

    apres = _economies_portees(devis)
    changees = [o for o in apres if avant.get(o) is not None and apres[o] is not None
                and round(float(avant[o])) != round(float(apres[o]))]
    if not changees:
        return
    montants = ' ; '.join('%s%s MAD par an, contre %s' % (
        _LIBELLES_OPTION[o] + ' : ' if len(apres) > 1 else '', _mad(apres[o]), _mad(avant[o])) for o in changees)
    activity.log_devis_note(devis, None, NOTE_ETUDES_SUIVIES % (_ce_qui_a_change(version), montants))


def _rafraichir_les_brouillons_sans_pointeur(version):
    """R27-6 — le brouillon résidentiel INTACT né hors de la conception (``generer_devis`` de la
    simulation : aucun ``conception_source``) garde ses lignes, mais ses ÉTUDES suivent les entrées
    du lead (facture corrigée) : ``MODE_RAFRAICHIR`` seul, sous le verrou, statut et pointeur relus ;
    aucune ligne, aucune option, aucun pointeur, aucun statut écrit. Lot 64 (T2) : l'historique du brouillon
    dit l'économie d'avant et d'après (:func:`_noter_les_etudes_suivies`). Rend les ids rafraîchis."""
    from django.db import transaction
    from django.db.models import Q

    from apps.ventes.domain.pipeline import MODE_RAFRAICHIR, ORIGINE_AUTO, IntentionDevis, appliquer
    from apps.ventes.models import Devis

    if version.marche != 'residentiel':
        return []
    rafraichis = []
    for pk in Devis.objects.filter(company_id=version.company_id, lead_id=version.lead_id, is_active=True,
                                   statut=Devis.Statut.BROUILLON, conception_source__isnull=True).filter(
            Q(mode_installation__isnull=True)
            | Q(mode_installation__in=('', 'residentiel'))).values_list('pk', flat=True):
        try:
            with transaction.atomic():
                verrou = Devis.objects.select_for_update().filter(
                    pk=pk, statut=Devis.Statut.BROUILLON, is_active=True, conception_source__isnull=True).first()
                if verrou is None or est_retouche(verrou):
                    continue
                avant = _economies_portees(verrou)
                appliquer(verrou, IntentionDevis(
                    mode=MODE_RAFRAICHIR, origine=ORIGINE_AUTO, company=verrou.company, lead=verrou.lead,
                    mode_installation='residentiel'))
                verrou.refresh_from_db()
                _noter_les_etudes_suivies(verrou, avant, version)
                rafraichis.append(pk)
        except Exception:  # noqa: BLE001 — un brouillon en échec n'arrête pas les autres (D-ENF22-BLE001)
            logger.warning('R27-6 : études du brouillon #%s non rafraîchies', pk, exc_info=True)
    return rafraichis


def reviser_sur_la_conception(devis, user, *, non_appliquees=None):
    """Lane E6e (T4-X5-011) — « Réviser le devis » de l'atelier : la V2 (``revision.
    reviser_devis``, le devis envoyé jamais touché) est composée sur la conception COURANTE
    du lead par LA recomposition des brouillons (:func:`appliquer_a_la_demande`), sous UNE
    transaction : une recomposition refusée n'a créé aucune V2 (l'exception remonte).

    R6-N1 (suite) — avec un calepinage lié à la V1, le clonage ne calcule plus d'études
    (la recomposition les refait, et le calcul forcé du commit, après la re-liaison, a le
    dernier mot) : UN calcul forcé, hors du verrou de la V1, sur la V2 recomposée et re-liée.
    Sans calepinage : comme hier. ``total_montre`` : la V2 est un brouillon NEUF, comme à la
    génération, que le vendeur relit avant de l'envoyer ; le devis envoyé n'est pas touché.

    Lot 90 — le calepinage est re-lié DANS la transaction, après la recomposition : l'abonné du commit
    n'attend plus aucun verrou une fois la V2 créée. ``non_appliquees`` (liste) reçoit ce que la mise à
    jour n'a pas pris, et pourquoi."""
    from django.db import transaction

    from apps.ventes.conception.porte_calepinage import synchroniser_sans_changer_une_ligne
    from apps.ventes.domain.revision import (
        ETUDES_APRES_RECOMPOSITION, relier_calepinage_de_la_revision, reviser_devis)
    from apps.ventes.domain.revision_lignes import doubles_retires

    with transaction.atomic(), doubles_retires():
        nouveau = reviser_devis(devis, user=user, etudes=ETUDES_APRES_RECOMPOSITION)
        bilan = appliquer_a_la_demande(nouveau, user, total_montre=True)
        if relier_calepinage_de_la_revision(devis, nouveau, user=user):
            synchroniser_sans_changer_une_ligne(nouveau, user)
    if non_appliquees is not None:
        non_appliquees.extend(bilan['non_appliquees'])
    nouveau.refresh_from_db()
    return nouveau


#: Lot 90 — dite avec une version créée pendant une panne de la source météo.
MESSAGE_SIMULATION_A_RELANCER = (
    'La source météo ne répond pas : la nouvelle version est créée avec les valeurs de référence. '
    'Simulation à relancer quand la source répondra.')


def reviser_et_dire(devis, user, *, sur_la_conception=False):
    """Lot 90 — la révision demandée à l'écran, et ce qu'elle a changé : ``(V2, bilan)``. La source météo n'y
    est attendue qu'UNE fois : dès son premier échec, le reste se calcule sans elle et le bilan le dit."""
    from apps.parametres.pvgis_profils import source_meteo_a_un_essai
    from apps.ventes.domain.modifiabilite import ttc_du_devis
    from apps.ventes.domain.revision import reviser_devis
    from apps.ventes.domain.revision_lignes import doubles_possibles, lignes_changees

    non_appliquees = []
    with source_meteo_a_un_essai() as meteo:
        nouveau = (reviser_sur_la_conception(devis, user, non_appliquees=non_appliquees) if sur_la_conception
                   else reviser_devis(devis, user=user))
    # Lot 90, C15 — une version retouchée ou copiée ne passe pas par la recomposition, seule à dire les doubles.
    dites = {avis['raison'] for avis in non_appliquees}
    non_appliquees.extend({'champ': 'composition', 'raison': raison} for raison in _dire_les_lignes_gardees(
        doubles_possibles(nouveau)) if raison not in dites)
    return nouveau, {
        'lignes_changees': lignes_changees(devis, nouveau),
        'total_ttc_avant': '%.2f' % ttc_du_devis(devis), 'total_ttc_apres': '%.2f' % ttc_du_devis(nouveau),
        'non_appliquees': non_appliquees,
        'simulation_a_relancer': meteo.en_panne,
        'message_simulation': MESSAGE_SIMULATION_A_RELANCER if meteo.en_panne else '',
    }


class MiseAJourRefusee(ValueError):
    """ADEV148 — le devis n'est pas un brouillon actif (409 « Réviser le devis »)."""


def appliquer_a_la_demande(devis, user, *, total_confirme=None, total_montre=False):
    """ADEV148 — « Mettre à jour » : le brouillon (même retouché) est
    réaligné sur la conception COURANTE complète de son lead. Les quantités
    tapées restent (``_quantite_verrouillee`` du mode réconcilier) et sont
    NOMMÉES. Rend ``{devis_id, appliquees, non_appliquees}`` ; un brouillon déjà
    né de la version courante n'est pas réécrit (``appliquees`` vide) ; hors
    résidentiel, une taille gardée est nommée et le pointeur ne bouge pas.
    ``total_confirme`` / ``total_montre`` : :func:`_realigner`."""
    from apps.ventes.models import ConceptionLead, Devis

    if devis.statut != Devis.Statut.BROUILLON or not devis.is_active:
        raise MiseAJourRefusee(MESSAGE_PARTI)
    version = ConceptionLead.objects.filter(company_id=devis.company_id, lead_id=devis.lead_id,
                                            courante=True, etat=ConceptionLead.Etat.COMPLET).first()
    if version is None or (devis.conception_source or {}).get('version') == version.version:
        return {'devis_id': devis.pk, 'appliquees': [], 'non_appliquees': []}
    realigne = _realigner(devis, version, user=user, a_la_demande=True, total_confirme=total_confirme,
                          total_montre=total_montre)
    if realigne is None:  # né de cette version entre-temps : rien de plus
        return {'devis_id': devis.pk, 'appliquees': [], 'non_appliquees': []}
    suit, avertissements = realigne
    verrouillees = [{'champ': 'quantite', 'raison': ligne.designation + ' : quantité saisie à la main, gardée'}
                    for ligne in devis.lignes.filter(quantite_manuelle=True).order_by('ordre', 'pk')]
    if not suit:
        verrouillees.append({'champ': 'taille', 'raison': (
            'Taille gardée : ce devis porte %s panneaux, la conception v%d en propose %s.' % (
                _panneaux(devis), version.version, ' / '.join(
                    str((v.get('nb_panneaux') or {}).get('valeur')) for v in (version.valeurs or {}).values())))})
    return {'devis_id': devis.pk, 'appliquees': ['conception_v%d' % version.version] if suit else [],
            'non_appliquees': verrouillees + [{'champ': 'composition', 'raison': str(a)} for a in avertissements]}
