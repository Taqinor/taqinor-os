"""ACAL756 — la section « Synthèse » du rapport d'étude : une page de chiffres.

Placée juste après la page de garde, elle répond d'emblée à « combien
produit-on, est-ce conforme » avec les grandeurs que le résultat sert déjà :
puissance crête, modules, onduleurs, P50/P90, productible spécifique, PR,
pertes, contrôles électriques non conformes, écart PVGIS, couverture et
autoconsommation.

LU, jamais calculé : la seule conversion est fraction × 100 pour les deux taux
(``pourcentage``, par ``Decimal`` pour ne pas imprimer 57,99999). Une valeur
absente s'imprime « non calculé » (accordé avec la ligne) avec son motif quand le résultat en sert
un — jamais 0. Aucun graphique, aucun montant : une pièce technique.
"""
from __future__ import annotations

from decimal import Decimal
from html import escape

from . import (energie_kwh_fr, nombre_tel_que_servi, phrase_batterie_du_devis, pourcentage_fr, puissance_kwc_fr,
               valeur_au_chemin)
from ..documents.libelles_document import LIBELLES, libelle, non_calcule, texte_servi
from .champs_lisibles import motif_lisible
from .pompage import cause_sans_volumes
from .production import mention_borne_haute, texte_non_publie

__all__ = ['CSS_SECTION', 'NON_CALCULEE', 'html_de_section', 'pourcentage']

NON_CALCULEE = 'non calculée'

CSS_SECTION = (
    '.synthese th{width:48%;text-align:left;}'
    '.synthese td{text-align:right;}'
    # ACAL1701 — la mention « borne haute » se lit : 9 pt, plus 7,5 pt gris.
    '.synthese .detail{display:block;font-size:9pt;color:#555;}'
)


def pourcentage(fraction):
    """Fraction servie × 100 (seule conversion de la section), ou ``None``."""
    if fraction is None or isinstance(fraction, bool):
        return None
    return float(Decimal(repr(fraction)) * 100)


def _present(resultat, chemin):
    present, valeur = valeur_au_chemin(resultat, chemin)
    return valeur if present else None


def _valeur(valeur, motif=None, *, unite='', langue='fr', code=None):
    """La cellule : la valeur telle que servie, ou « non calculé » + motif.

    Le séparateur décimal et le « non calculé » suivent ``langue`` ; ce dernier
    s'accorde avec le libellé ``code`` de la ligne ; le motif
    servi par le moteur se traduit s'il est une phrase FIXE connue (``texte_servi``), sinon il reste dans sa langue
    d'origine (voir ``libelles_document``)."""
    if valeur is None:
        texte = non_calcule(code, langue)
        if motif:
            texte += ' — %s' % escape(texte_servi(motif_lisible(str(motif)), langue))  # ACAL1928
        return texte
    # D5 — un seul format par grandeur dans tout le document : kWh entier, % à une décimale, kWc à deux au plus.
    formateurs = {'kWh': energie_kwh_fr, '%': pourcentage_fr, 'kWc': puissance_kwc_fr}
    formateur = formateurs.get(unite.strip(), nombre_tel_que_servi)
    return formateur(valeur, langue) + unite


def _ligne(code, cellule, langue='fr'):
    return '<tr><th>%s</th><td>%s</td></tr>' % (
        escape(libelle(code, langue)), cellule)


#: ACAL1677 — le motif d'une ligne électrique vide quand l'onduleur manque.
MOTIF_SANS_ONDULEUR = 'aucun onduleur désigné'
#: … et quand un onduleur est désigné sans chaîne (ni motif servi).
MOTIF_SANS_CHAINE = 'aucune chaîne calculée'


def _liste_onduleurs(resultat):
    return [o for o in (resultat.get('electrique') or {}).get('onduleurs')
            or () if isinstance(o, dict)]


#: T4-U2-014 — les débuts des phrases SERVIES (``electrique.resoudre_materiel``
#: ``absents`` et ``chaines.concevoir_par_pan`` ``manquantes``, toutes deux dans
#: ``resultat.avertissements``) qui disent pourquoi aucune chaîne n'est calculée.
_ONDULEUR_ABSENT = ('onduleur non désigné', 'onduleur introuvable')
_CAUSES_SANS_CHAINE = ('module PV non désigné', 'module PV introuvable',
                       'module : ', 'onduleur : ')


def _motif_sans_onduleur(resultat, langue='fr'):
    """Pourquoi ``electrique.onduleurs`` est vide, LU dans les avertissements.

    Vide veut dire « aucune chaîne », pas « aucun onduleur » : l'onduleur
    choisi à l'étape Électrique (la même ``resoudre_materiel``) ne s'évalue
    qu'avec des chaînes. « aucun onduleur désigné » n'est dit que si
    l'absence de l'onduleur est SERVIE ; sinon la cause servie, sinon la
    chaîne absente seule."""
    servis = [str(a).strip() for a in resultat.get('avertissements') or ()]
    if any(a.startswith(_ONDULEUR_ABSENT) for a in servis):
        return libelle('syn_sans_onduleur', langue)
    cause = next((a for a in servis if a.startswith(_CAUSES_SANS_CHAINE)), '')
    sans_chaine = libelle('syn_sans_chaine', langue)
    return '%s : %s' % (sans_chaine, cause) if cause else sans_chaine


def _onduleurs(resultat, langue='fr'):
    liste = _liste_onduleurs(resultat)
    if not liste:
        return _valeur(None, _motif_sans_onduleur(resultat, langue),
                       langue=langue, code='syn_onduleurs')
    return '<br>'.join(escape('%s × %s (%s kW)' % (
        o.get('reference') or '—',
        nombre_tel_que_servi(o.get('nombre'), langue),
        nombre_tel_que_servi(o.get('taille_kw'), langue))) for o in liste)


def _motif_sans_verdict(resultat, langue='fr'):
    """Le motif servi sur l'onduleur, sinon ce qui manque (ACAL1677)."""
    liste = _liste_onduleurs(resultat)
    if not liste:
        return _motif_sans_onduleur(resultat, langue)
    return next((str(o['motif']) for o in liste if o.get('motif')),
                libelle('syn_sans_chaine', langue))


def _controles(resultat, langue='fr', bloquants=()):
    verdicts = [v for v in (resultat.get('electrique') or {}).get('verdicts')
                or () if isinstance(v, dict)]
    faux = [str(v.get('libelle') or v.get('code') or '—') for v in verdicts
            if v.get('conforme') is False]
    # P96-16 — les mêmes blocages que l'écran ; les tensions et courants ne
    # sont repris que si aucun verdict ne les nomme déjà (pas de doublon).
    faux += [c['libelle'] for c in bloquants or ()
             if not faux or c['code'] in _BLOCAGES_HORS_VERDICTS]
    if not faux and not verdicts:
        return _valeur(None, _motif_sans_verdict(resultat, langue),
                       langue=langue, code='syn_controles')
    if not faux:
        return libelle('syn_aucun_controle', langue)
    return '<br>'.join(escape(texte_servi(libelle_, langue)) for libelle_ in faux)


#: Les contrôles de l'écran qu'aucun verdict moteur ne porte.
_BLOCAGES_HORS_VERDICTS = ('orientation_mppt', 'chutes_tension', 'terre_protections')


#: Le libellé de la ligne où chaque grandeur servie s'imprime (l'accord de
#: « non calculé » en dépend).
_CODE_DE_LA_CLE = {
    'p50_kwh': 'syn_p50', 'p90_kwh': 'syn_p90',
    'specific_yield_kwh_kwc': 'syn_specifique',
    'performance_ratio': 'syn_pr',
}


def _p50(total, cle='p50_kwh', unite=' kWh', langue='fr'):
    """``cle`` servie + la mention « borne haute » d'un résultat incomplet —
    le P50 ET le productible spécifique (ACAL1701 : P50 ÷ kWc, la même borne
    haute)."""
    p50 = _present(total, cle)
    texte = _valeur(p50, unite=unite, langue=langue,
                    code=_CODE_DE_LA_CLE.get(cle))
    mention = mention_borne_haute(total)
    if p50 is None or not mention:
        return texte
    return '%s<span class="detail">%s</span>' % (texte, escape(mention))


def _pertes_totales(pertes, total, langue='fr'):
    """Lot 66 — le total des pertes servi et, sur un résultat incomplet, la mention SERVIE « partiel — N pertes non
    renseignées… » (``production.total.mention_pertes``) : le total ne se lit jamais comme complet."""
    texte = _valeur(pertes, unite=' %', langue=langue, code='syn_pertes')
    mention = str(total.get('mention_pertes') or '') if total.get('complete') is False else ''
    if pertes is None or not mention:
        return texte
    return '%s<span class="detail">%s</span>' % (texte, escape(mention))


#: Les quantiles de production : leur motif servi (``chaine_pertes._motif_quantile``,
#: le ``commentaire`` de ``p50p90.bankable``) s'adresse à l'INSTALLATEUR
#: (« Renseignez … dans les réglages de simulation ») ; le rapport client ne l'imprime pas.
QUANTILES_DE_PRODUCTION = ('p75_kwh', 'p90_kwh', 'p95_kwh')


def _motif_client_du_quantile(total, langue='fr'):
    """R58 obs. 6 — pourquoi un quantile n'est pas calculé, dit au CLIENT, lu dans
    les grandeurs servies (jamais dans le texte du motif) — ``None`` sans cause servie.

    Les deux causes de ``p50p90.bankable`` : pas de P50 positif à décaler, ou aucune
    incertitude (σ) établie pour l'étude."""
    p50 = _present(total, 'p50_kwh')
    if p50 is None:
        return libelle('syn_quantile_sans_p50', langue)
    if isinstance(p50, (int, float)) and not isinstance(p50, bool) and p50 <= 0:
        return libelle('syn_quantile_p50_nul', langue)
    if total.get('annual_variability') is None:
        return libelle('syn_quantile_sans_incertitude', langue)
    return None


def _quantile(total, cle, unite, langue='fr'):
    non_publie = texte_non_publie(total, cle, langue)
    if non_publie is not None:
        return escape(non_publie)
    if cle in QUANTILES_DE_PRODUCTION:
        motif = _motif_client_du_quantile(total, langue)
    else:
        motif = total.get('%s_motif' % cle)
    return _valeur(_present(total, cle), motif, unite=unite, langue=langue,
                   code=_CODE_DE_LA_CLE.get(cle))


def _ecart(resultat, langue='fr'):
    validation = resultat.get('validation') or {}
    ecart = validation.get('ecart_pct')
    if ecart is None:
        # ACAL756 — le motif SERVI (``validation._bloc_vide`` le range sous
        # ``motif``) ; ``avertissement`` n'est que le repli d'un ancien bloc.
        return _valeur(None, validation.get('motif')
                       or validation.get('avertissement'), langue=langue,
                       code='syn_ecart')
    texte = '%s %%' % pourcentage_fr(ecart, langue)
    verdict = validation.get('verdict')
    if verdict:
        code = 'syn_verdict_%s' % verdict
        texte += '<span class="detail">%s</span>' % escape(
            libelle(code, langue) if code in LIBELLES
            else str(verdict).replace('_', ' '))
    return texte


def _taux(autoconsommation, cle, langue='fr'):
    bloc = autoconsommation if isinstance(autoconsommation, dict) else {}
    return _valeur(pourcentage(bloc.get(cle)), bloc.get('motif_absence'),
                   unite=' %', langue=langue,
                   code='syn_couverture' if cle == 'taux_couverture'
                   else 'syn_autoconso')


def _ligne_volume(volumes, motif, langue='fr'):
    """D-ACAL-320 (22/12/2026) — la synthèse dit la même chose que la section
    Pompage, jamais un autre chiffre : série physique (``m3_mois_pvgis``)
    servie ⇒ renvoi à la section, sans chiffre ; sinon « non calculé » avec
    la cause de la section (``pompage.cause_sans_volumes``). Le m³/jour du
    calcul PLAT (débit × heures, ``m3_jour_plat``) n'est jamais imprimé.
    """
    if not volumes.get('m3_mois_pvgis'):
        return _ligne('syn_volume_jour', _valeur(
            None, motif or cause_sans_volumes(volumes, langue) or None,
            langue=langue, code='syn_volume_jour'), langue)
    renvoi = libelle('syn_renvoi_volumes', langue)
    if volumes.get('plafond_atteint'):
        return _ligne('syn_volume_jour', non_calcule(
            'syn_volume_jour', langue) + ' — %s' % escape(
            libelle('syn_plafond_atteint', langue) + renvoi), langue)
    return _ligne('syn_volume', escape(renvoi), langue)


def _lignes_pompage(contexte, pose, pertes):
    """Décision fondateur 6 — la synthèse d'un calepinage de POMPAGE : ni
    production, ni autoconsommation, ni onduleur (une composition de pompage
    n'en a pas), ni écart PVGIS ; le débit, la HMT et le volume par jour du
    dernier dimensionnement enregistré (``pompage_dernier``), TELS QUE
    SERVIS. Le m³/jour n'est servi que pour une pompe à COURBE
    (``views/pompage.py``) : absent, il est « non calculé », jamais estimé."""
    langue = contexte.get('langue') or 'fr'
    bloc = (contexte.get('resultat_stocke') or {}).get('pompage_dernier') or {}
    pompe = bloc.get('pompe') if isinstance(bloc.get('pompe'), dict) else {}
    point = pompe.get('point_fonctionnement') or {}
    hmt = bloc.get('hmt') if isinstance(bloc.get('hmt'), dict) else {}
    volumes = (bloc.get('volumes') if isinstance(bloc.get('volumes'), dict)
               else {})
    motif = None if bloc else libelle('syn_sans_pompage', langue)
    return [
        _ligne('syn_kwc', _valeur(pose.get('kwc'), unite=' kWc',
                                  langue=langue), langue),
        _ligne('syn_modules', _valeur(pose.get('total_modules'),
                                      langue=langue, code='syn_modules'),
               langue),
        _ligne('syn_debit', _valeur(point.get('debit_m3h'), motif,
                                    unite=' m³/h', langue=langue,
                                    code='syn_debit'), langue),
        _ligne('syn_hmt', _valeur(hmt.get('hmt_m'), motif, unite=' m',
                                  langue=langue), langue),
        _ligne_volume(volumes, motif, langue),
        *([] if contexte.get('sans_simulation') else [
            _ligne('syn_pertes', _valeur(pertes, unite=' %', langue=langue,
                                         code='syn_pertes'), langue),
            _ligne('syn_controles',
                   _controles(contexte.get('resultat') or {}, langue,
                              contexte.get('controles_bloquants')),
                   langue)]),
    ]


def _modules_poses(resultat, pose, langue='fr'):
    """ACAL1912 — les modules posés, et sous eux la phrase SERVIE des panneaux
    raccordés à aucun onduleur (``non_raccordes_servis`` : la même phrase que
    l'écran et les avertissements, jamais une seconde) quand il y en a."""
    from ..agregation_electrique import non_raccordes_servis

    texte = _valeur(pose.get('total_modules'), langue=langue,
                    code='syn_modules')
    servis = non_raccordes_servis(resultat.get('production'))
    if not servis:
        return texte
    phrase = escape(servis['phrase'])
    return '%s<span class="detail">%s</span>' % (texte, phrase)


def _est_nombre(valeur):
    return isinstance(valeur, (int, float, Decimal)) and not isinstance(valeur, bool)


def phrase_production_comptee(resultat, pose, langue='fr'):
    """ACAL1912 (reprise) — la phrase de l'écran (``EtapeResultats.jsx::
    PanneauxNonRaccordes``, ``chiffresServis.js::productionComptee``) quand des
    panneaux sont raccordés à aucun onduleur ET que le kWc COMPTÉ
    (``production.total.kwc``) diffère du kWc posé : la production comptée sur
    N des M panneaux posés (kWc compté sur kWc posé) ; ``''`` sinon. Rien
    n'est calculé : ``posés − hors chaîne``, comme l'écran. Lue par la
    synthèse du rapport et par la présentation compacte (lot 50)."""
    from ..agregation_electrique import non_raccordes_servis

    production = (resultat or {}).get('production') or {}
    pose = pose or {}
    servis = non_raccordes_servis(production)
    kwc_pose = pose.get('kwc')
    kwc_compte = (production.get('total') or {}).get('kwc')
    poses = pose.get('total_modules')
    if (not servis or not _est_nombre(kwc_pose) or not _est_nombre(kwc_compte)
            or kwc_compte == kwc_pose or not isinstance(poses, int)
            or isinstance(poses, bool) or poses < servis['modules']):
        return ''
    return libelle('syn_production_comptee', langue) % (
        nombre_tel_que_servi(poses - servis['modules'], langue),
        nombre_tel_que_servi(poses, langue),
        puissance_kwc_fr(kwc_compte, langue),
        puissance_kwc_fr(kwc_pose, langue))


def _kwc_pose(resultat, pose, langue='fr'):
    """La puissance crête POSÉE, suivie de :func:`phrase_production_comptee`
    quand elle existe — jamais un productible calculé sur 9 panneaux à côté
    d'une puissance de 13 sans le dire (ACAL1912, reprise)."""
    texte = _valeur(pose.get('kwc'), unite=' kWc', langue=langue)
    phrase = phrase_production_comptee(resultat, pose, langue)
    return '%s<span class="detail">%s</span>' % (texte, escape(phrase)) if phrase else texte


def html_de_section(contexte):
    """Le corps de la section ``synthese`` : au plus 12 lignes, une page."""
    langue = contexte.get('langue') or 'fr'
    resultat = contexte.get('resultat') or {}
    pose = resultat.get('pose') or {}
    if contexte.get('pompage'):
        lignes = _lignes_pompage(
            contexte, pose, (resultat.get('cascade') or {}).get('total_pct'))
        return '<table class="synthese generique">%s</table>' % ''.join(lignes)
    total = (resultat.get('production') or {}).get('total') or {}
    autoconso = resultat.get('autoconsommation')
    pertes = (resultat.get('cascade') or {}).get('total_pct')
    couverture = _taux(autoconso, 'taux_couverture', langue)
    sans_celle_du_devis = phrase_batterie_du_devis(resultat)  # P94-02
    if sans_celle_du_devis:
        couverture += '<span class="detail">%s</span>' % sans_celle_du_devis
    lignes = [
        _ligne('syn_kwc', _kwc_pose(resultat, pose, langue), langue),
        _ligne('syn_modules', _modules_poses(resultat, pose, langue), langue),
        _ligne('syn_onduleurs', _onduleurs(resultat, langue), langue),
        _ligne('syn_p50', _p50(total, langue=langue), langue),
        _ligne('syn_p90', _quantile(total, 'p90_kwh', ' kWh', langue),
               langue),
        _ligne('syn_specifique', _p50(
            total, 'specific_yield_kwh_kwc', ' kWh/kWc', langue), langue),
        _ligne('syn_pr', _quantile(total, 'performance_ratio', '', langue),
               langue),
        _ligne('syn_pertes', _pertes_totales(pertes, total, langue), langue),
        _ligne('syn_controles', _controles(
            resultat, langue, contexte.get('controles_bloquants')), langue),
        _ligne('syn_ecart', _ecart(resultat, langue), langue),
        _ligne('syn_couverture', couverture, langue),
        _ligne('syn_autoconso',
               _taux(autoconso, 'taux_autoconsommation', langue), langue),
    ]
    return '<table class="synthese generique">%s</table>' % ''.join(lignes)
