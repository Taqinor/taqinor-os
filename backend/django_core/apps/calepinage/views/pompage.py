"""CAL159 (moitié serveur) — la porte HTTP du dimensionnement de pompage.

POURQUOI CETTE VUE EXISTE
-------------------------
``services/pompage.py`` (CAL155-CAL158) porte tout le dimensionnement — besoin
en eau, HMT itérée sur la courbe du puits, 12 volumes pondérés PVGIS, pompe et
variateur assortis — et AUCUNE porte HTTP ne l'exposait. L'écran de pompage du
module (CAL159) aurait donc dû, pour afficher quoi que ce soit, interpoler la
courbe de pompe lui-même : exactement ce que sa tâche interdit (« toutes les
valeurs viennent du backend, aucune interpolation de courbe côté écran ») et
exactement le mode de panne « deux implémentations d'une seule formule » que la
docstring de ``_debit_a_hmt`` combat déjà entre Python et JavaScript.

ELLE EST MINCE, ET DÉLIBÉRÉMENT. Elle ne calcule RIEN : elle lit la saisie,
va chercher le vivier de pompes/variateurs chez ``apps.stock`` par son SEUL
``selectors.py`` (frontière inter-apps), appelle les fonctions PURES du service
et assemble le dictionnaire figé par l'échantillon de contrat
``contract_samples/calepinage_pompage.json`` (PACT10, posé avant les deux
moitiés).

ELLE N'ÉCRIT QUE LE DERNIER RENDU (ACAL831) : un calcul complet, demandé par
``calepinage_gerer`` hors verrou, est rangé dans ``resultat['pompage_dernier']``
pour le rapport d'étude — aucun statut, aucune version, aucune variante, aucune
ligne de devis. POST plutôt que GET parce que l'entrée est une SAISIE (puits, besoin,
réservoir, débit souhaité), pas un identifiant.

FICHIER À PART DE ``views/calepinages.py`` pour la MÊME raison que
``views/equipements.py`` (CAL243) : d'autres lanes travaillent sur ce fichier,
l'action est donc posée ici et rattachée au viewset par une affectation
d'attribut de classe, importée depuis ``urls.py`` AVANT ``router.register``.

ZÉRO CHIFFRE INVENTÉ : une donnée manquante NOMME son champ dans ``erreurs``
(l'écran la pose sous le champ fautif) et fait tomber le bloc concerné à
``None`` — jamais un zéro, jamais une valeur par défaut. En particulier, aucune
pompe sans ``courbe_pompe`` n'est candidate, donc aucun m³/jour n'est jamais
publié pour une pompe sans courbe.
"""
from __future__ import annotations

from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from core.champs_stricts import ChaineStricte
from core.pompage.conception import comparaison_direct_reservoir, controle_pompes_par_variateur, heures_pic
from core.pompage.hydraulique import debit_a_hmt, hmt_mensuelle
from core.pompage.selection import (
    TENSION_MONO_V, alertes_pose_pompe, selection_pompe, selection_variateur, tension_produit, type_produit)
from core.pompage.volumes import bilan_reservoir_journalier, couverture_besoin_eau

from ..permissions import PeutVoirCalepinage
from ..serializers import forme_du_contrat
from ..services import pompage as dim
from .calepinages import CalepinageViewSet, contexte_conception
from ..services.valeurs import nombre as _nombre

import logging
import math

logger = logging.getLogger(__name__)

__all__ = ['pompage']

#: Valeurs par défaut de FORME (pas de grandeur physique) : le type de pompe et
#: l'alimentation sont des CHOIX d'écran à deux options, jamais des mesures.
#: ``heures_pompage`` reste le 7 h éditable déjà en vigueur côté devis
#: (CLAUDE.md « Pompage sizing ») — publié dans ``entrees`` pour que l'écran
#: montre TOUJOURS la valeur employée.
_TYPE_POMPE_DEFAUT = 'immerge'
_ALIM_DEFAUT = 'tri'
_HEURES_DEFAUT = 7.0


def _produit_pompage(produit):
    """Un ``Produit`` du catalogue → le dict attendu par le service.

    AUCUN prix d'achat, AUCUNE marge : seul ``prix_vente`` transite, et
    uniquement parce que le service refuse de coter un produit sans prix.
    """
    return {
        'id': produit.id,
        'nom': produit.nom,
        'pompe_kw': produit.pompe_kw,
        'courbe_pompe': produit.courbe_pompe,
        'tension_v': produit.tension_v,
        'prix_vente': produit.prix_vente,
        'type_pompe': getattr(produit, 'type_pompe', ''),  # le type déclaré prime sur le nom (tour 3, 20/12)
    }


#: D-ACAL-322 — la réponse à « quelle pompe garder ? » : celle que vend le devis, ou celle du calcul.
POMPES_GARDEES = ('devis', 'calcul')
SANS_POMPE_AU_DEVIS = 'aucun devis de pompage de ce lead ne porte de pompe : le calcul a choisi la sienne'
#: D-ACAL-106 — la pompe d'un devis n'est jamais nommée à qui ne lit pas les devis.
POMPE_DU_DEVIS_SANS_DROIT = 'garder la pompe du devis demande le droit de lire les devis : le calcul a choisi la sienne'


def _choisir_la_pompe(calepinage, corps, hmt_m, debit_souhaite, avertissements, user=None):
    """``(choix, type_pompe, alim)`` — ``selection_pompe`` sur le catalogue de la société, ou sur la SEULE pompe du
    devis quand l'utilisateur la garde (``pompe_gardee: 'devis'``). Elle passe les mêmes contrôles ; si elle ne
    convient pas, ``choix['phrase']`` dit pourquoi et aucune autre pompe ne prend sa place. Le devis n'est que lu."""
    from apps.stock.selectors import produits_par_type_equipement

    from ..services import devis as _devis
    from ..services.ecart_devis import pompe_du_devis

    lit_les_devis = _devis.lit_les_devis  # lu à l'appel : la garde reste remplaçable en test
    vivier = [_produit_pompage(p) for p in produits_par_type_equipement(
        calepinage.company, 'pompe', avec_prix=False)]
    type_pompe, alim = corps.get('type_pompe'), corps.get('alim')
    gardee, garder = None, corps.get('pompe_gardee') == 'devis'
    if garder and not lit_les_devis(user):  # D-ACAL-106 — jamais nommée à qui ne lit pas les devis
        garder = False
        avertissements.append(POMPE_DU_DEVIS_SANS_DROIT)
    if garder:
        vendue = pompe_du_devis(calepinage) or {}
        gardee = next((p for p in vivier if p['id'] == vendue.get('produit')), None)
        if gardee is None:
            avertissements.append(SANS_POMPE_AU_DEVIS)
    if gardee is not None:
        # Le panneau n'envoie ni type ni alimentation : ceux de la pompe gardée, jamais les valeurs par défaut.
        if not type_pompe:
            surface = type_produit(gardee) == 'surface'
            type_pompe = 'surface' if surface else _TYPE_POMPE_DEFAUT
            gardee = dict(gardee, type_pompe='surface' if surface else 'immergee')
        if not alim and tension_produit(gardee) == TENSION_MONO_V:
            alim = 'mono'
        vivier = [gardee]
    type_pompe, alim = str(type_pompe or _TYPE_POMPE_DEFAUT), str(alim or _ALIM_DEFAUT)
    choix = selection_pompe(vivier, hmt=hmt_m, debit_souhaite_m3h=debit_souhaite,
                            type_pompe=type_pompe, alim=alim)
    if gardee is not None and choix['pompe'] is None and not choix['sans_prix'] and hmt_m and debit_souhaite:
        choix['phrase'] = _pourquoi_pas_la_pompe_du_devis(gardee, hmt_m, debit_souhaite)
    return choix, type_pompe, alim


def _pourquoi_pas_la_pompe_du_devis(pompe, hmt_m, debit_souhaite):
    """Pourquoi la pompe gardée ne peut pas être dimensionnée, en mots."""
    debit = debit_a_hmt(pompe['courbe_pompe'], hmt_m) if pompe.get('courbe_pompe') else None
    if not pompe.get('courbe_pompe'):
        cause = 'n’a pas de courbe constructeur : son débit à cette HMT est inconnu'
    elif not _nombre(pompe.get('pompe_kw')):
        cause = 'n’a pas de puissance (kW) renseignée'
    elif debit is None or debit < debit_souhaite:
        cause = 'ne délivre pas le débit demandé à cette HMT (%s m³/h demandés à %s m%s)' % (
            _fr(debit_souhaite, 1), _fr(hmt_m, 1), ', elle en donne %s' % _fr(debit, 1) if debit else '')
    else:
        cause = 'n’est pas du type ou de l’alimentation électrique demandés'
    return 'la pompe du devis « %s » %s ; aucun volume n’est publié' % (pompe.get('nom') or '', cause)


def _site(calepinage, request):
    """Le point GPS et la ville du calepinage, pour l'irradiation RÉELLE.

    Lus dans le contexte de conception déjà servi (CAL231) : jamais une ville
    devinée ni des coordonnées de repli — sans pin ni ville, PVGIS n'est pas
    interrogé et seuls les volumes plats sont publiés, annoncés comme tels.
    """
    try:
        contexte = contexte_conception(calepinage, request)
    except Exception:  # le pompage survit à une carte muette
        logger.warning("site : échec ignoré, comportement dégradé", exc_info=True)
        return None, None, None
    pin = ((contexte or {}).get('geometrie') or {}).get('pin') or {}
    ville = ((contexte or {}).get('calepinage') or {}).get('client_ville') or None
    return pin.get('lat'), pin.get('lng'), ville


def _angle_du_devis_lie(calepinage):
    """Revue du 03/12/2026 (constat 5) — l'inclinaison de l'étude de pompage RANGÉE
    du devis lié (30° si elle n'en porte pas), sinon la règle du jour (20°) : les
    volumes de cet écran ne s'affichent jamais à un autre angle que le devis."""
    from apps.ventes.domain.inclinaison_etudes import angle_de_l_etude_pompage
    return angle_de_l_etude_pompage(getattr(calepinage, 'devis', None))


def _kwc_retenu(calepinage):
    """AGR125 — le kWc du champ arrêté (une variante RETENUE) de ce calepinage.

    Lot 69 (D-ACAL-278) — lu sur la POSE COURANTE (``_resume_retenu``), comme
    ``selectors.calepinage_retenu_pour_devis`` (ACAL107). Aucune variante
    retenue ⇒ ``None``.
    """
    return _resume_retenu(calepinage, 'kwc')


def _modules_retenus(calepinage):
    """ACAL810 — modules POSÉS de la pose courante ; aucune variante retenue ⇒ ``None``."""
    valeur = _resume_retenu(calepinage, 'modules')
    return int(valeur) if valeur is not None else None


def _resume_retenu(calepinage, cle):
    """Lot 69 (D-ACAL-278) — UN SEUL compte de panneaux : celui de la pose courante.

    Retenir une variante l'écrit comme conception courante (ACAL107) : le compte se lit donc sur le document du
    calepinage par ``mesures_du_document`` (la lecture de l'en-tête et de l'onglet Variantes), plus jamais sur le
    ``resultat['pose']`` rangé de la variante, qui peut décrire une pose d'avant (20 modules lus contre 12 posés).
    """
    from ..models import CalepinageVariante
    from ..services.asbuilt import SOURCE_CALEPINAGE, conception_du_chantier
    from ..services.mesures import mesures_du_document

    if not CalepinageVariante.objects.filter(calepinage=calepinage, retenue=True).exists():
        return None
    # Le MÊME document que le chantier (ACAL107) : l'instantané FIGÉ de la version acceptée du devis lié, sinon la
    # pose courante. Le ``resultat`` rangé ne décrit que la pose courante : jamais lu avec un instantané figé.
    document, source = conception_du_chantier(calepinage)
    resultat = calepinage.resultat if source == SOURCE_CALEPINAGE and isinstance(calepinage.resultat, dict) else None
    return _nombre(mesures_du_document(document, resultat).get(cle))


def _salissure_societe(company):
    """Le supplément de salissure RÉGLÉ par la société (AGR107), ou ``None``.

    Le MÊME réglage que lit le devis (``ventes.domain.pompage``) : jamais un
    défaut appliqué d'office.
    """
    return _reglage_societe(company, 'agricole_salissure_supp_pct')


def _reglage_societe(company, champ):
    """Un réglage pompage du profil société (AGR107), ou ``None`` — jamais un défaut."""
    from apps.parametres.models import CompanyProfile

    profil = CompanyProfile.objects.filter(company=company).first()
    return _nombre(getattr(profil, champ, None))


def _rendement_mppt(company, variateur_id):
    """Rendement MPPT PUBLIÉ par la fiche du variateur (fraction), ou ``None``."""
    produit = _element_pompage(company, variateur_id)
    if produit is None:
        return None
    pct = _nombre((produit.get('fiche') or {}).get('var_rendement_mppt_pct'))
    return pct / 100.0 if pct else None


def _element_pompage(company, produit_id):
    """L'élément ``produits_pompage`` (avec sa fiche) de ce produit, ou ``None``."""
    if produit_id is None:
        return None
    from apps.stock.selectors import produits_pompage

    return next((p for p in produits_pompage(company)
                 if p.get('id') == produit_id), None)


def _chaines_variateur(calepinage, variateur_id, serie, paralleles):
    """ACAL810 — ``controle_chaine_variateur`` (noyau) sur le module RETENU
    (``resoudre_materiel``) et les températures du site, plus les modules
    posés ; aucune adaptation du champ."""
    from core.pompage.champ import controle_chaine_variateur

    materiel, module, temperatures, variateur = _materiel_du_champ(
        calepinage, variateur_id, serie)
    bloc = controle_chaine_variateur(variateur, module, serie or 0,
                                     paralleles or 1, temperatures)
    if serie is None:
        bloc['motif'] = 'nombre de modules par chaîne non saisi'
    elif variateur is None:
        bloc['motif'] = 'aucun variateur retenu'
    elif not module:
        bloc['motif'] = next((t for t in materiel.get('absents') or ()
                              if t.startswith('module PV')), bloc['motif'])
    bloc.update(serie=serie, paralleles=paralleles or 1,
                modules_poses=_modules_retenus(calepinage),
                champ='modules_en_serie' if serie is None else None)
    return bloc


def _materiel_du_champ(calepinage, variateur_id, serie):
    """ACAL810/ACAL820 — ``(materiel, module, temperatures, variateur)`` : le
    module RETENU (``resoudre_materiel``), les températures du site et
    l'élément ``produits_pompage`` du variateur ; rien sans longueur saisie."""
    from ..services.electrique import (
        entree_stockee, resoudre_materiel, temperatures_pour_calepinage)

    if serie is None:
        return {}, None, None, None
    entree = entree_stockee(calepinage)
    materiel = resoudre_materiel(calepinage.company, entree, calepinage=calepinage)
    module = materiel.get('module') or None
    site = temperatures_pour_calepinage(calepinage, saisie=entree, module_specs=module)
    temperatures = None
    if site.source is not None:
        temperatures = {'froid_c': float(site.froid_c),
                        'chaud_c': float(site.chaud_c), 'source': site.source}
    return materiel, module, temperatures, _element_pompage(calepinage.company, variateur_id)


def _appoint_variateur(calepinage, variateur_id, serie, appoint):
    """ACAL820 — ``controle_appoint`` (ACAL818) sur le variateur retenu et le
    module du calepinage ; ``None`` sans appoint choisi (réseau ou groupe)."""
    if appoint not in APPOINTS:
        return None
    from core.pompage.champ import controle_appoint

    _materiel, module, temperatures, variateur = _materiel_du_champ(calepinage, variateur_id, serie)
    bloc = controle_appoint(variateur, module, serie or 0, temperatures)
    if serie is None:
        bloc['motif'] = 'nombre de modules par chaîne non saisi'
    elif variateur is None:
        bloc['motif'] = 'aucun variateur retenu'
    return dict(bloc, appoint=appoint)


#: ACAL820 — appoint du variateur : réseau ou groupe électrogène ; vide = aucun.
APPOINTS = ('reseau', 'groupe')


def _bilans_reservoir(corps, besoin_jour_mois, pvgis, profils, reservoir, motif_volumes=None):
    """ACAL1114 / ACAL815 — ``(bilan_reservoir, comparaison)`` : le bilan du réservoir jour par jour (production
    PVGIS ÷ jours du mois), puis le pompage direct (fenêtre de demande saisie) contre le réservoir déclaré
    (heures-pic de chaque profil PVGIS déjà lu), à production égale."""
    production_jour = [m / j for m, j in zip(pvgis, dim.JOURS_PAR_MOIS)] if pvgis else None
    bilan_reservoir = bilan_reservoir_journalier(
        besoin_m3_jour_mois=besoin_jour_mois, volume_reservoir_m3=reservoir,
        production_m3_jour_mois=production_jour)
    comparaison = comparaison_direct_reservoir(
        besoin_m3_jour_mois=besoin_jour_mois, production_m3_jour_mois=production_jour,
        heures_pic_mois=[heures_pic(p) for p in profils] if profils and len(profils) == 12 else None,
        heures_demande_h=_nombre(corps.get('heures_demande_h')), volume_reservoir_m3=reservoir)
    if bilan_reservoir.get('motif') == 'production non calculée' and motif_volumes:  # Lot 66 — la vraie cause
        bilan_reservoir['motif'] = 'production non calculée — ' + motif_volumes
        # relecture L66A : le bloc « Avec le réservoir » aussi ; relecture lot 70 : « Pompage direct » de même.
        for cle in ('avec_reservoir', 'direct'):
            option = (comparaison or {}).get(cle)
            if isinstance(option, dict) and option.get('motif_bilan') == 'production non calculée':
                option['motif_bilan'] = bilan_reservoir['motif']
    # Lot 69 — la carte « Avec le réservoir » absente disait le motif sans la cause : on la joint, comme le direct.
    sans_heures = 'heures de soleil équivalent non calculées'
    if motif_volumes and isinstance(comparaison, dict) and sans_heures in (comparaison.get('motif') or ''):
        comparaison['motif'] = comparaison['motif'].replace(
            sans_heures, sans_heures + ' — ' + motif_volumes)
    return bilan_reservoir, comparaison


#: Lot 66 — la cause qu'on peut corriger quand la série physique manque faute de champ : la variante à retenir.
#: Lot 69 (ACAL2158) — la puissance du champ n'est lue QUE sur la variante retenue (``_kwc_retenu``) : la pose de
#: l'atelier, même complète, ne la fixe pas. La phrase dit ce fait, puis le geste et l'onglet qui le portent
#: (« Comparer les variantes », lien posé par l'écran) ; l'écran n'a aucun champ kWc, il n'est plus proposé.
SANS_VARIANTE = ('la puissance du champ solaire n’est pas encore arrêtée : aucune variante du champ n’est retenue. '
                 'Retenez-en une dans « Comparer les variantes » pour calculer les volumes mois par mois')


def _cause_sans_production(volumes, kwc, choix, erreurs):
    """Lot 66 — la VRAIE cause d'une production mensuelle absente, servie une fois (``motif_volumes``) et reprise par
    le bilan du réservoir : variante non retenue, pompe sans prix, aucune pompe sur sa courbe, saisie incomplète ;
    ``None`` quand la série physique est calculée."""
    if volumes is not None:
        if volumes.get('m3_mois_pvgis') is not None:
            return None
        if kwc is None or kwc <= 0:
            volumes['motif_mensuel'] = SANS_VARIANTE
        return volumes.get('motif_mensuel')
    if erreurs:
        return 'la saisie est incomplète : ' + dim.phrase_des_erreurs(erreurs)  # relecture L66B : dit une fois
    if choix.get('phrase'):  # D-ACAL-322 — la pompe du devis, gardée, ne convient pas
        return choix['phrase']
    if choix.get('sans_prix'):
        return ('des pompes conviennent mais n’ont pas de prix renseigné : '
                + ', '.join(str(n) for n in choix['sans_prix'] if n))
    return 'aucune pompe à courbe ne délivre le débit demandé à cette HMT'


def _fr(valeur, chiffres=None):
    """Un nombre servi dans une phrase, à la française : virgule décimale, jamais un point."""
    texte = '%.*f' % (chiffres, valeur) if chiffres is not None else '%g' % valeur
    return texte.replace('.', ',')


def _pompes_sur_variateur(corps, variateur_servi):
    """ACAL821 — plusieurs pompes sur le variateur SERVI (``None`` sans liste saisie)."""
    if not corps.get('pompes_variateur'):
        return None
    pompes_variateur = controle_pompes_par_variateur(
        pompes=corps['pompes_variateur'], variateur=variateur_servi, mode=corps.get('mode_pompes'))
    if variateur_servi is None and pompes_variateur['verdict'] == 'non_verifiable' \
            and pompes_variateur['motif'] == 'plaque du variateur (kW) non publiée':
        pompes_variateur['motif'] = 'aucun variateur retenu'
    return pompes_variateur


_NOMBRES_POMPAGE = (
    'hmt_saisie', 'debit_souhaite_m3h', 'heures_pompage',
    'volume_reservoir_m3', 'besoin_m3_jour', 'niveau_statique_m',
    'niveau_dynamique_m', 'coefficient_rabattement_m_par_m3h',
    'longueur_tuyauterie_m', 'coefficient_frottement',
    'hauteur_refoulement_m', 'denivele_m', 'diametre_interieur_mm',
    'c_hazen_williams', 'pertes_singulieres_m', 'pression_service_bar',
    'kwc', 'niveau_statique_ete_m', 'niveau_statique_hiver_m',
    'profondeur_calage_m', 'diametre_tubage_mm',  # ACAL1113 — contrôles de pose
    'debit_exploitation_m3h',  # ACAL1114 — plafond du forage
    'heures_demande_h')  # ACAL815 — fenêtre de demande du pompage direct


class FlottantFini(serializers.FloatField):
    """Nombre FINI : ``1e999`` (lu ``inf`` par le JSON) etait « conforme » au
    schema (un nombre) puis, une fois calcule, faisait lever le rendu JSON de
    la reponse (``Out of range float values``) - un 500 HTML hors enveloppe."""

    def to_internal_value(self, data):
        valeur = super().to_internal_value(data)
        if not math.isfinite(valeur):
            self.fail('invalid')
        return valeur


def _sans_non_fini(valeur):
    """La reponse SANS ``inf`` / ``nan`` (``None`` a la place) : un calcul qui
    deborde sur une saisie enorme ne doit jamais faire echouer le rendu."""
    if isinstance(valeur, float):
        return valeur if math.isfinite(valeur) else None
    if isinstance(valeur, dict):
        return {cle: _sans_non_fini(sous) for cle, sous in valeur.items()}
    if isinstance(valeur, (list, tuple)):
        return [_sans_non_fini(sous) for sous in valeur]
    return valeur


def _champs_corps():
    """Les champs du corps — UNE déclaration pour le schéma ET la validation.

    Les nombres restent ``null``-ables (un ``null`` vaut « non renseigné »,
    comme l'absence) ; les trois choix texte sont des chaînes STRICTES : un
    ``"type_pompe": 0`` est un 400 nommé, jamais un choix par défaut
    silencieux (api-fuzz). Fabrique : un champ DRF ne se lie qu'une fois."""
    return {
        **{nom: FlottantFini(required=False, allow_null=True)
           for nom in _NOMBRES_POMPAGE},
        'type_pompe': ChaineStricte(required=False),
        'alim': ChaineStricte(required=False),
        'materiau_conduite': ChaineStricte(required=False),
        'besoin_m3_mois': serializers.ListField(
            child=FlottantFini(allow_null=True), required=False),
        'mois_niveau_bas': serializers.ListField(
            child=serializers.IntegerField(min_value=1, max_value=12),
            required=False, allow_null=True),
        'modules_en_serie': serializers.IntegerField(
            min_value=1, required=False, allow_null=True),
        'chaines_paralleles': serializers.IntegerField(
            min_value=1, required=False, allow_null=True),
        # ACAL821 — plusieurs pompes sur le variateur retenu (kW de plaque saisis).
        'pompes_variateur': serializers.ListField(child=type('PompeSurVariateur', (serializers.Serializer,), {
            'nom': ChaineStricte(required=False, allow_blank=True),
            'kw': FlottantFini(required=False, allow_null=True)})(), required=False, allow_null=True),
        'mode_pompes': ChaineStricte(required=False),
        'pompe_gardee': serializers.ChoiceField(choices=POMPES_GARDEES, required=False),  # D-ACAL-322
        'appoint': ChaineStricte(required=False, allow_blank=True)}  # ACAL820 — APPOINTS, vide = aucun


@extend_schema(
    request=inline_serializer('CalepinagePompageCorps', _champs_corps()),
    responses=forme_du_contrat('CalepinagePompageReponse',
                               'calepinage_pompage.json'))
@action(detail=True, methods=['post'], url_path='pompage',
        permission_classes=[PeutVoirCalepinage],
        parser_classes=[JSONParser])  # corps JSON seul : un multipart n'a pas de null
def pompage(self, request, pk=None):
    """CAL159 — puits, besoin, réservoir, pompe/variateur et volumes mensuels.

    Forme de la réponse : ``contract_samples/calepinage_pompage.json``.
    Calcul borné société par ``get_queryset`` ; seul le dernier rendu complet
    est enregistré (``_enregistrer_dernier``, ACAL831).
    """
    from apps.stock.selectors import produits_par_type_equipement

    calepinage = self.get_object()
    type('CalepinagePompageCorps', (serializers.Serializer,), _champs_corps())(
        data=request.data).is_valid(raise_exception=True)
    corps = request.data if isinstance(request.data, dict) else {}

    heures = _nombre(corps.get('heures_pompage'))
    if heures is None or heures <= 0:
        heures = _HEURES_DEFAUT
    debit_souhaite = _nombre(corps.get('debit_souhaite_m3h'))
    reservoir = _nombre(corps.get('volume_reservoir_m3'))
    besoin_jour = _nombre(corps.get('besoin_m3_jour'))
    besoin_mois = corps.get('besoin_m3_mois')
    if not isinstance(besoin_mois, list) or len(besoin_mois) != 12:
        besoin_mois = None

    erreurs = {}
    avertissements = []

    # ── 1. La HMT : MÊME calcul que le devis (AGR111/AGR125), sinon SAISIE ─
    saisie_puits = dict(
        hmt_saisie=_nombre(corps.get('hmt_saisie')),
        debit_m3h=debit_souhaite,
        niveau_statique_m=_nombre(corps.get('niveau_statique_m')),
        niveau_dynamique_m=_nombre(corps.get('niveau_dynamique_m')),
        coefficient_rabattement_m_par_m3h=_nombre(
            corps.get('coefficient_rabattement_m_par_m3h')),
        longueur_tuyauterie_m=_nombre(corps.get('longueur_tuyauterie_m')),
        coefficient_frottement=_nombre(corps.get('coefficient_frottement')),
        hauteur_refoulement_m=_nombre(corps.get('hauteur_refoulement_m')),
        denivele_m=_nombre(corps.get('denivele_m')),
        diametre_interieur_mm=_nombre(corps.get('diametre_interieur_mm')),
        materiau_conduite=corps.get('materiau_conduite') or None,
        c_hazen_williams=_nombre(corps.get('c_hazen_williams')),
        pertes_singulieres_m=_nombre(corps.get('pertes_singulieres_m')),
        pression_service_bar=_nombre(corps.get('pression_service_bar')),
    )
    # ACAL806 — niveau statique de chaque mois : été sur `mois_niveau_bas`,
    # hiver ailleurs ; la plus haute des 12 HMT choisit la pompe.
    niveau_ete = _nombre(corps.get('niveau_statique_ete_m'))
    niveau_hiver = _nombre(corps.get('niveau_statique_hiver_m'))
    mois_bas = sorted({int(m) for m in corps.get('mois_niveau_bas') or []})
    hmt_par_mois = None
    if (niveau_ete is not None or niveau_hiver is not None) and not mois_bas:
        erreurs['mois_niveau_bas'] = (
            'Indiquez les mois où le niveau d’eau est bas (été) : sans eux, '
            'le niveau d’été et le niveau d’hiver ne peuvent pas être répartis.')
    elif niveau_ete is not None or niveau_hiver is not None:
        niveaux = [niveau_ete if m in mois_bas else niveau_hiver
                   for m in range(1, 13)]
        hmt_par_mois = hmt_mensuelle(
            niveaux_statiques_m_mois=niveaux,
            **dim.parametres_hmt_du_puits(**saisie_puits))
        effectifs = [saisie_puits['niveau_statique_m'] if n is None else n
                     for n in niveaux]
        saisie_puits['niveau_statique_m'] = max(
            (n for n in effectifs if n is not None), default=None)
    hmt = dim.hmt_du_puits(**saisie_puits)
    if hmt_par_mois and hmt_par_mois['valeurs_m']:
        hmt['hmt_m'] = max(hmt_par_mois['valeurs_m'])
    manquantes = hmt.pop('manquantes', None) or []
    for alerte in hmt.pop('alertes', None) or []:
        avertissements.append(alerte.get('message') or str(alerte))
    if hmt['hmt_m'] is None:  # Lot 66 — chaque erreur sous le champ qui manque
        erreurs.update(dim.erreurs_hmt(saisie_puits, manquantes))
    if debit_souhaite is None or debit_souhaite <= 0:
        erreurs['debit_souhaite_m3h'] = (
            'Le débit souhaité (m³/h) est obligatoire : sans lui, '
            'aucune pompe ne peut être choisie sur sa courbe.')

    # ── 2. La pompe, puis le variateur assorti ─────────────────────────────
    choix, type_pompe, alim = _choisir_la_pompe(
        calepinage, corps, hmt['hmt_m'], debit_souhaite, avertissements, request.user)

    pompe_servie = None
    variateur_servi = None
    if choix['pompe'] is not None:
        produit = choix['pompe']
        courbe = produit.get('courbe_pompe') or {}
        pompe_servie = {
            'produit': produit.get('id'),
            'nom': produit.get('nom'),
            'pompe_kw': produit.get('pompe_kw'),
            'tension_v': tension_produit(produit),
            'debit_hmt_m3h': choix['debit_hmt_m3h'],
            'courbe': {
                'debits_m3h': courbe.get('debits_m3h'),
                'hmt_m': courbe.get('hmt_m'),
            },
            # Le point de fonctionnement est CALCULÉ ICI, une seule fois :
            # l'écran le trace, il ne le cherche pas sur la courbe.
            'point_fonctionnement': {
                'debit_m3h': choix['debit_hmt_m3h'],
                'hmt_m': hmt['hmt_m'],
            },
            'sans_prix': choix['sans_prix'],
            'ecart_phase': choix['ecart_phase'],
        }
        assorti = selection_variateur(
            [_produit_pompage(p) for p in produits_par_type_equipement(
                calepinage.company, 'variateur', avec_prix=False)],
            choix['kw'], alim)
        if assorti['variateur'] is not None:
            variateur_servi = {
                'produit': assorti['variateur'].get('id'),
                'nom': assorti['variateur'].get('nom'),
                'pompe_kw': assorti['variateur'].get('pompe_kw'),
                'tension_v': tension_produit(assorti['variateur']),
                'insuffisant': False,
            }
        elif assorti['insuffisant']:
            avertissements.append(
                'aucun variateur du catalogue n’atteint la puissance de la '
                'pompe retenue — aucun variateur sous-dimensionné n’est '
                'proposé à sa place')
        if choix['ecart_phase']:
            avertissements.append(
                'des pompes compatibles existent dans l’autre tension '
                'd’alimentation : vérifiez le choix mono/triphasé')
    elif not erreurs:
        # ACAL1267 — des pompes à courbe sans prix DÉLIVRENT : seules les pompes CHIFFRÉES manquent.
        avertissements.append(
            choix.get('phrase') or 'aucune pompe à courbe %sne délivre le débit demandé à cette HMT — '
            'aucun m³/jour n’est publié (une pompe sans courbe ne produit '
            'jamais de volume chiffré)' % ('chiffrée ' if choix['sans_prix'] else ''))
        if choix['sans_prix']:
            avertissements.append(
                'des pompes conviennent mais n’ont pas de prix renseigné : '
                + ', '.join(str(n) for n in choix['sans_prix'] if n))

    # ACAL1113 — les contrôles de pose DU DEVIS, sur la seule pompe retenue (aucun défaut).
    calage, tubage = _nombre(corps.get('profondeur_calage_m')), _nombre(corps.get('diametre_tubage_mm'))
    alertes = []
    if pompe_servie is not None and (calage is not None or tubage is not None):
        alertes = alertes_pose_pompe(
            (_element_pompage(calepinage.company, pompe_servie['produit']) or {}).get('fiche'),
            diametre_tubage_mm=tubage, profondeur_calage_m=calage,
            niveau_dynamique_m=_nombre(corps.get('niveau_dynamique_m')))

    # ACAL1114 — plafond du forage : débit d'exploitation × part réglée par la
    # société (le débit entier sans ce réglage), MÊME règle que la conception du devis.
    exploitation = _nombre(corps.get('debit_exploitation_m3h'))
    part = _reglage_societe(calepinage.company, 'agricole_part_debit_forage_pct')
    plafond = (exploitation * part / 100.0 if part else exploitation) \
        if exploitation is not None and exploitation > 0 else None

    # ── 3. Les volumes — JAMAIS sans pompe à courbe retenue ────────────────
    # AGR125 — MÊME calcul que le devis : production heure par heure sur le
    # MÊME profil PVGIS du site (``ventes.domain.pompage.profils_horaires_site``),
    # pour le kWc du champ (saisi, sinon variante retenue) et la plaque de la
    # pompe retenue. Le calcul plat reste publié à côté.
    volumes = profils = kwc = None
    if pompe_servie is not None and choix['debit_hmt_m3h']:
        from apps.parametres.pvgis_profils import productible_mensuel
        from apps.ventes.domain.pompage import profils_horaires_site
        from core.pompage.selection import kw_pompe

        lat, lon, ville = _site(calepinage, request)
        profils = profils_horaires_site(ville=ville, lat=lat, lon=lon, angle_deg=_angle_du_devis_lie(calepinage))
        source_irradiation = None
        if profils is not None:
            resolu = productible_mensuel(ville=ville, lat=lat, lon=lon, angle_deg=_angle_du_devis_lie(calepinage))
            source_irradiation = resolu[1] if resolu else None
        kwc = _nombre(corps.get('kwc'))
        if kwc is None or kwc <= 0:
            kwc = _kwc_retenu(calepinage)
        plaque_kw, _source_kw = kw_pompe(choix['pompe'])
        volumes = dim.volumes_mensuels(
            debit_hmt_m3h=choix['debit_hmt_m3h'], pumping_hours=heures,
            courbe_pompe=choix['pompe'].get('courbe_pompe'),
            hmt_m=hmt['hmt_m'], kwc=kwc, p_plaque_kw=plaque_kw,
            rendement_mppt=_rendement_mppt(
                calepinage.company, (variateur_servi or {}).get('produit')),
            salissure_pct=_salissure_societe(calepinage.company),
            profils_horaires=profils, source_irradiation=source_irradiation,
            hmt_m_mois=(hmt_par_mois or {}).get('valeurs_m'), plafond_m3h=plafond)
        if volumes['plafond_atteint']:  # ACAL1114 — fabriquée du seul `plafond_atteint`
            alertes.append({'code': 'plafond_forage', 'champ': 'debit_exploitation_m3h', 'message': (
                'Le forage ne donne que %s m³/h : le débit de la pompe est plafonné à cette valeur, '
                'le volume pompé est réduit d’autant.' % _fr(volumes['plafond_forage_m3h'], 1))})

    # ACAL1114 — bilan du réservoir jour par jour (besoin déclaré, production PVGIS ÷ jours du mois).
    besoin_jour_mois = [besoin_jour] * 12 if besoin_jour is not None else (
        [b / j if b is not None else None for b, j in zip(besoin_mois, dim.JOURS_PAR_MOIS)] if besoin_mois else None)
    pvgis = (volumes or {}).get('m3_mois_pvgis')
    motif_volumes = _cause_sans_production(volumes, kwc, choix, erreurs)
    bilan_reservoir, comparaison = _bilans_reservoir(
        corps, besoin_jour_mois, pvgis, profils, reservoir, motif_volumes)

    # ── 3 bis. ACAL810 — les chaînes du champ posé contre le variateur ──────
    serie = corps.get('modules_en_serie')
    paralleles = corps.get('chaines_paralleles')
    chaines = _chaines_variateur(
        calepinage, (variateur_servi or {}).get('produit'),
        int(serie) if serie is not None else None,
        int(paralleles) if paralleles is not None else None)
    if chaines['modules_poses'] is not None and chaines['serie'] is not None \
            and chaines['serie'] * chaines['paralleles'] != chaines['modules_poses']:
        avertissements.append(
            '%d chaîne(s) de %d modules ne font pas les %d modules posés de la '
            'variante retenue' % (chaines['paralleles'], chaines['serie'],
                                  chaines['modules_poses']))

    pompes_variateur = _pompes_sur_variateur(corps, variateur_servi)  # ACAL821

    besoin = couverture_besoin_eau(
        besoin_m3_jour=besoin_jour, besoin_m3_mois=besoin_mois,
        volume_reservoir_m3=reservoir,
        production_m3_mois=(volumes or {}).get('m3_mois_pvgis')
        or (volumes or {}).get('m3_mois_plat'))

    reponse = _sans_non_fini({
        'calepinage': calepinage.id,
        'entrees': {
            'hmt_saisie': _nombre(corps.get('hmt_saisie')),
            'debit_souhaite_m3h': debit_souhaite,
            'type_pompe': type_pompe,
            'alim': alim,
            'heures_pompage': heures,
            'volume_reservoir_m3': reservoir,
            'besoin_m3_jour': besoin_jour,
            'niveau_statique_ete_m': niveau_ete,
            'niveau_statique_hiver_m': niveau_hiver,
            'mois_niveau_bas': mois_bas,
            'profondeur_calage_m': calage,
            'diametre_tubage_mm': tubage,
            'debit_exploitation_m3h': exploitation,
        },
        'hmt': hmt,
        'hmt_mensuelle': hmt_par_mois,
        'pompe': pompe_servie,
        'variateur': variateur_servi,
        'volumes': volumes,
        'motif_volumes': motif_volumes,
        'chaines_variateur': chaines,
        'besoin': besoin,
        'bilan_reservoir': bilan_reservoir,
        'comparaison_reservoir': comparaison,
        'pompes_variateur': pompes_variateur,
        'appoint_variateur': _appoint_variateur(  # ACAL820 — absent sans appoint
            calepinage, (variateur_servi or {}).get('produit'), chaines['serie'], corps.get('appoint')),
        'erreurs': erreurs,
        'avertissements': avertissements,
        'alertes': alertes,
    })
    reponse['enregistre'], reponse['motif_non_enregistre'] = _enregistrer_dernier(
        calepinage, request, reponse,
        # Les heures RETENUES (7 h par défaut) : panneau et rapport lisent la même valeur.
        dict(_saisie_recue(corps), heures_pompage=heures))
    return Response(reponse)


#: ACAL831 — la clé de ``Calepinage.resultat`` qui garde le DERNIER rendu.
CLE_POMPAGE_DERNIER = 'pompage_dernier'


#: La clé de ``Calepinage.resultat`` qui garde la SAISIE du dernier rendu enregistré.
CLE_POMPAGE_SAISIE = 'pompage_saisie'


def _saisie_recue(corps):
    """Ce que l'utilisateur a saisi : les champs déclarés et renseignés, tels
    quels (le panneau les recharge à la réouverture)."""
    return _sans_non_fini({cle: corps[cle] for cle in _champs_corps()
                           if corps.get(cle) not in (None, '', [])})


def _enregistrer_dernier(calepinage, request, reponse, saisie):
    """ACAL831 — range le dernier dimensionnement COMPLET (sans ``calepinage``
    ni ``erreurs``) dans ``resultat['pompage_dernier']`` par l'écrivain unique,
    seulement pour ``calepinage_gerer`` et hors verrou ; rend
    ``(enregistre, motif_non_enregistre)`` — le calcul reste servi."""
    from django.utils import timezone

    from ..permissions import PeutGererCalepinage
    from ..services.resultat import modifier_resultat
    from ..services.verrou import VerrouilleRefuse, verifier_ecriture_autorisee

    if reponse['erreurs']:
        return False, 'calcul incomplet : ' + ', '.join(sorted(reponse['erreurs']))
    if not PeutGererCalepinage().has_permission(request, None):
        return False, 'droit calepinage_gerer manquant'
    try:
        verifier_ecriture_autorisee(calepinage, champ='pompage')
    except VerrouilleRefuse as refus:
        # Le refus du Directeur porte aussi ``detail`` (une PHRASE, pas une
        # liste) et des marques (``passe_outre``…) : seul le message du champ
        # ``pompage`` est le motif.
        messages = refus.detail.get('pompage') or [refus.detail.get('detail', '')]
        return False, ' '.join(str(m) for m in messages)
    import json

    from rest_framework.utils.encoders import JSONEncoder

    # Le bloc rangé est EXACTEMENT ce que la réponse sert : l'encodeur de DRF
    # (celui du rendu JSON) convertit les ``Decimal`` du catalogue comme à
    # l'écran — la colonne JSON ne sait pas les enregistrer telles quelles.
    bloc = json.loads(json.dumps(
        {cle: valeur for cle, valeur in reponse.items()
         if cle not in ('calepinage', 'erreurs')}, cls=JSONEncoder))
    bloc['enregistre_le'] = timezone.now().isoformat()

    def _poser(resultat):
        resultat[CLE_POMPAGE_DERNIER] = bloc
        resultat[CLE_POMPAGE_SAISIE] = saisie

    modifier_resultat(calepinage, _poser)
    return True, None


# Rattachement au viewset PIVOT — voir la docstring du module.
CalepinageViewSet.pompage = pompage
