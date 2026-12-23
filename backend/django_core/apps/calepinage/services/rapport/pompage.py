"""ACAL834 — la section « Pompage » du rapport d'étude.

Imprime, TELS QUE SERVIS, les champs du dernier dimensionnement enregistré
(``resultat_stocke['pompage_dernier']``, écrit par ``views/pompage.py``,
ACAL831) : les entrées, la HMT et ses composantes avec sa source, la pompe et
le variateur retenus, les douze volumes mensuels et leur source d'irradiation,
la couverture du besoin, l'autonomie, les avertissements et la date du calcul.

LU, jamais calculé : aucun arrondi, aucune somme. ``volumes`` à ``null`` imprime
« volumes mensuels : non calculés » et aucun m³. Section OMISE sans
dimensionnement enregistré (``SOURCE_STOCKEE``). Aucun montant.
"""
from __future__ import annotations

import datetime as _dt
import logging
import re
from html import escape

from core.dates import TZ_METIER

from . import nombre_tel_que_servi
from ..documents.libelles_document import libelle

_journal = logging.getLogger(__name__)

__all__ = ['CSS_SECTION', 'cause_sans_volumes', 'html_de_section']

CSS_SECTION = '.pompage td.valeur{text-align:right;}'

# (clé servie, code de libellé) — le libellé suit la langue du document.
_ENTREES = (
    ('hmt_saisie', 'pmp_hmt_saisie'),
    ('debit_souhaite_m3h', 'pmp_debit_souhaite'),
    ('heures_pompage', 'pmp_heures'),
    ('volume_reservoir_m3', 'pmp_reservoir'),
    ('besoin_m3_jour', 'pmp_besoin'),
)

_COMPOSANTES = (
    ('niveau_dynamique_m', 'pmp_niveau_dynamique'),
    ('denivele_m', 'pmp_denivele'),
    ('pertes_lineaires_m', 'pmp_pertes_lineaires'),
    ('pertes_singulieres_m', 'pmp_pertes_singulieres'),
    ('pression_service_m', 'pmp_pression'),
)


def _n(valeur, langue='fr'):
    return nombre_tel_que_servi(valeur, langue)


def _instant_lisible(brut):
    """``jj/mm/aaaa hh:mm`` à l'heure du Maroc d'un horodatage ISO servi ; une
    valeur illisible est imprimée telle quelle (jamais inventée)."""
    try:
        instant = _dt.datetime.fromisoformat(str(brut).replace('Z', '+00:00'))
    except (TypeError, ValueError):
        return str(brut)
    if instant.tzinfo is None:
        instant = instant.replace(tzinfo=_dt.timezone.utc)
    return instant.astimezone(TZ_METIER).strftime('%d/%m/%Y %H:%M')


# Réserves techniques des volumes -> phrase client (repère, français, anglais).
_RESERVES = (
    # Lot 22 (R70) — note INTERNE du catalogue (pompes qui conviennent mais sans
    # prix, avec leurs noms de fiches) : elle reste à l'écran de l'équipe
    # (onglet Pompage) et n'entre jamais dans la pièce remise au client. Texte
    # vide = réserve omise. En tête de table : un nom de fiche ne doit pas
    # pouvoir déclencher le repère d'une autre phrase.
    ('n’ont pas de prix renseigné', '', ''),
    ('agricole_pump_hours',
     "Irradiation du site indisponible : le volume journalier est estimé à "
     "partir du débit et des heures de pompage habituelles de la société.",
     'Site irradiation unavailable: the daily volume is estimated from the '
     "flow and the company's usual pumping hours."),
    ('vitesse relative n',
     "Volumes estimés : la puissance absorbée par la pompe est supposée "
     "proportionnelle au cube de sa vitesse (lois de similitude), faute de "
     "courbe de puissance publiée.",
     'Volumes are estimates: pump power is assumed proportional to the cube '
     'of its speed (affinity laws), as no power curve is published.'),
    ('rendement non publié',
     "Rendement du variateur non publié : production donnée en borne haute "
     "(aucune perte du variateur comptée).",
     'Drive efficiency not published: output is an upper bound (no drive '
     'loss counted).'),
    ('estimation sur débit déclaré',
     "Estimation sur le débit déclaré de la pompe, proportionnelle à la "
     "puissance solaire disponible.",
     'Estimate based on the declared pump flow, proportional to the solar '
     'power available.'),
    ('débit à la HMT inconnu',
     "Débit à cette hauteur manométrique inconnu : volume d'eau non calculé "
     "(pompe sans courbe constructeur).",
     'Flow at this head unknown: water volume not calculated (pump without '
     'manufacturer curve).'),
    # Lot 22 — les autres réserves que le calcul émet (``volumes_mensuels``,
    # ``production_mensuelle``, avertissements de la vue). Français ``None`` :
    # le texte français servi reste imprimé tel quel ; ``en`` peut être une
    # fonction du texte (parties dynamiques : noms, nombres).
    ("profil d'irradiation horaire nul", None,
     'Hourly irradiation profile is zero: daily volume is zero.'),
    ('ni durée de pompage ni irradiation', None,
     'Neither pumping duration nor daily irradiation is available: daily '
     'volume is zero.'),
    ('irradiation PVGIS indisponible pour ce site', None,
     'PVGIS irradiation unavailable for this site: the daily volume remains '
     'the flat calculation (flow × hours), without hour-by-hour production.'),
    ('production heure par heure non calculée', None,
     'Hour-by-hour production not calculated.'),
    ('pompe sans courbe constructeur ni débit relevé', None,
     'Pump without manufacturer curve or recorded flow: its flow at this head '
     'is unknown.'),
    ('HMT inconnue', None, 'Head (TDH) unknown: production not calculated.'),
    ('profil PVGIS indisponible et heures de pompage', None,
     'PVGIS profile unavailable and pumping hours (company setting) not '
     'provided.'),
    # Lot 22 (CI groupe 0) — « aucun variateur du catalogue… » est une note
    # INTERNE du catalogue, comme « pas de prix renseigné » : elle reste à
    # l'écran de l'équipe (onglet Pompage, liste des avertissements) et
    # n'entre jamais dans la pièce remise au client, ni en français ni en
    # anglais. Texte vide = réserve omise.
    ('aucun variateur du catalogue', '', ''),
    # Lot 22 (restes-b 4) — note INTERNE du catalogue (pompes de l'autre
    # tension), même mécanisme que « pas de prix renseigné » : à l'écran de
    # l'équipe, jamais dans le PDF.
    ('pompes compatibles existent dans l’autre tension', '', ''),
    # Lot 66 (41-D) — les mois à 0 m³ nommés avec leur cause (le français servi reste tel quel).
    ('point d’arrêt de la pompe', None,
     'Some months show 0 m³: at the solar power available in those months, the head to lift exceeds the pump\'s '
     'cut-off point (it no longer lifts water).'),
    # Lot 66 — le geste de l'équipe (« retenez une variante ») ne va pas au client : la phrase dit le fait.
    ('aucune variante du champ n’est retenue',
     'la puissance du champ solaire n’est pas encore arrêtée',
     'the solar array size is not yet set'),
    # ACAL2178 — la pompe gardée du devis : le français servi parle à l'équipe, la pièce dit le fait.
    ('la pompe gardée débite moins',
     'Cette pompe débite moins que le débit souhaité à cette hauteur manométrique.',
     'This pump delivers less than the desired flow at this head.'),
    ('la pompe gardée n’a pas de courbe',
     "Courbe constructeur de la pompe non publiée : aucun volume d'eau n'est calculé.",
     'Pump manufacturer curve not published: no water volume is calculated.'),
    ('la pompe du devis n’est plus dans', '', ''),
    ('la pompe gardée n’est pas à la tension', '', ''),  # note de l'équipe, comme « l’autre tension »
    ('aucune pompe à courbe',
     "Aucune pompe n'est retenue pour ce débit à cette hauteur "
     "manométrique : aucun volume d'eau n'est publié.",
     'No pump is selected for this flow at this head: no water volume is '
     'published.'),
    ('chaîne(s) de', None,
     lambda texte: re.sub(
         r'(\d+) chaîne\(s\) de (\d+) modules ne font pas les (\d+) modules '
         r'posés de la variante retenue',
         r'\1 string(s) of \2 modules do not make up the \3 modules placed in '
         r'the selected variant', texte)),
    ('Matériau de conduite', None,
     lambda texte: re.sub(
         r'Matériau de conduite « (.*?) » hors table \(PVC/PEHD\).*',
         r'Pipe material "\1" is not in the PVC/PEHD table: enter its '
         r'Hazen-Williams C coefficient; head losses not calculated.', texte)),
)
_CLE_TECHNIQUE = re.compile(r'\b[a-zA-Z]+(?:_[a-zA-Z0-9]+)+\b|\^\(|P/P')
# Réserve inconnue du tableau : jamais imprimée en français dans un PDF anglais.
_RESERVE_INCONNUE_EN = ('A calculation caveat applies to this study '
                        '(see the French version of the report).')


def _avertissement_lisible(texte, langue='fr'):
    """Une réserve lisible par le client ; un texte portant encore une clé
    technique ou une formule sans phrase connue est omis (jamais imprimé brut).
    En anglais, une réserve sans traduction connue est journalisée et remplacée
    par une phrase anglaise générique : jamais du français dans un PDF anglais."""
    texte = texte.strip()
    if not texte:
        return ''
    for repere, fr, en in _RESERVES:
        if repere in texte:
            if langue != 'en':
                return fr if fr is not None else texte
            return en(texte) if callable(en) else en
    if _CLE_TECHNIQUE.search(texte):
        return ''
    if langue == 'en':
        _journal.warning('pompage PDF en : réserve sans traduction : %r', texte)
        return _RESERVE_INCONNUE_EN
    return texte


_SOURCES_HMT = {'calculee': ('calculée', 'calculated'),
                'saisie': ('saisie', 'entered')}


def _source_hmt(brut, langue='fr'):
    fr_en = _SOURCES_HMT.get(str(brut))
    if fr_en is None:
        return escape(str(brut or '—'))
    return fr_en[1] if langue == 'en' else fr_en[0]


_KM_VILLE_PROCHE = re.compile(r'~(\d+)\s*km')


def _source_irradiation(brut, langue='fr'):
    """La source d'irradiation servie, EN MOTS (libellés du document) ; jamais
    le code du serveur (``pvgis_live``, ``pvgis_ville:<ville>``,
    ``pvgis_ville_proche:<ville>~<n>km``). La distance de la ville de référence
    est la seule valeur reprise du code. Un code inconnu rend ``''`` : la ligne
    est omise plutôt qu'imprimée brute."""
    code = str(brut or '')
    if code == 'pvgis':
        return libelle('pmp_src_pvgis', langue)
    if code == 'pvgis_live':
        return libelle('pmp_src_pvgis_live', langue)
    if code.startswith('pvgis_ville_proche:'):
        km = _KM_VILLE_PROCHE.search(code)
        if km:
            return libelle('pmp_src_pvgis_ville_proche_km', langue) % km.group(1)
        return libelle('pmp_src_pvgis_ville_proche', langue)
    if code.startswith('pvgis_ville:'):
        return libelle('pmp_src_pvgis_ville', langue)
    if code:
        _journal.warning('pompage PDF : source d’irradiation inconnue : %r', code)
    return ''


def _table(paires):
    return '<table class="pompage generique">%s</table>' % ''.join(
        '<tr><th>%s</th><td class="valeur">%s</td></tr>' % (escape(nom), val)
        for nom, val in paires)


def _bloc_hmt(hmt, langue='fr'):
    paires = [(libelle('pmp_hmt_retenue', langue), _n(hmt.get('hmt_m'), langue)),
              (libelle('pmp_hmt_source', langue),
               _source_hmt(hmt.get('source'), langue))]
    composantes = hmt.get('composantes') or {}
    paires += [(libelle(code, langue), _n(composantes.get(cle), langue))
               for cle, code in _COMPOSANTES if cle in composantes]
    return _table(paires)


def _nombre_ou_none(brut):
    try:
        return float(brut)
    except (TypeError, ValueError):
        return None


def _note_point_au_dessus(pompe, debit_souhaite, langue='fr'):
    """Lot 69 — un point de fonctionnement au-dessus du débit souhaité se lit
    comme une erreur : la phrase dit la règle de choix (``selection_pompe`` :
    la plus petite pompe dont la courbe délivre AU MOINS le débit souhaité à
    cette HMT). Compare deux nombres servis, n'en imprime aucun nouveau."""
    point = _nombre_ou_none(((pompe or {}).get('point_fonctionnement') or {})
                            .get('debit_m3h'))
    souhaite = _nombre_ou_none(debit_souhaite)
    if point is None or souhaite is None or point <= souhaite:
        return ''
    return '<p class="note">%s</p>' % libelle('pmp_point_au_dessus', langue)


def _bloc_materiel(pompe, variateur, langue='fr', debit_souhaite=None):
    paires = []
    if pompe:
        point = pompe.get('point_fonctionnement') or {}
        paires += [(libelle('pmp_pompe', langue),
                    escape(str(pompe.get('nom') or '—'))),
                   (libelle('pmp_pompe_kw', langue),
                    _n(pompe.get('pompe_kw'), langue)),
                   (libelle('pmp_point_debit', langue),
                    _n(point.get('debit_m3h'), langue)),
                   (libelle('pmp_point_hmt', langue),
                    _n(point.get('hmt_m'), langue))]
    if variateur:
        paires += [(libelle('pmp_variateur', langue),
                    escape(str(variateur.get('nom') or '—')))]
        # La réserve « variateur insuffisant » reste sur l'écran du vendeur :
        # le document du client n'en parle jamais (décision du fondateur).
    return (_table(paires) + _note_point_au_dessus(pompe, debit_souhaite, langue)
            if paires else '')


def cause_sans_volumes(volumes, langue='fr'):
    """Pourquoi les volumes mensuels ne sont pas calculés, en mots du client
    (``''`` quand la série physique est servie, ou sans cause connue). Lue par
    la section ET par la synthèse : une seule phrase (D-ACAL-320)."""
    volumes = volumes if isinstance(volumes, dict) else {}
    if volumes.get('m3_mois_pvgis'):
        return ''
    return _avertissement_lisible(str(volumes.get('motif_mensuel') or ''), langue)


def _bloc_volumes(volumes, besoin, langue='fr'):
    if not volumes:
        return '<p class="motif">%s</p>' % libelle(
            'pmp_volumes_absents', langue)
    serie = volumes.get('m3_mois_pvgis') or []
    if not serie:
        # Lot 66 — sans série physique, jamais douze volumes plats (débit × heures) ni leur couverture : phrase + cause.
        cause = cause_sans_volumes(volumes, langue)
        return '<p class="motif">%s</p>' % (
            libelle('pmp_volumes_non_calcules', langue) % escape(cause) if cause
            else libelle('pmp_volumes_absents', langue))
    couverture = (besoin or {}).get('couverture_pct_mois') or []
    entete = '<tr><th>%s</th><th>%s</th>%s</tr>' % (
        libelle('gen_mois', langue), libelle('pmp_volume', langue),
        '<th>%s</th>' % libelle('pmp_couverture', langue)
        if couverture else '')
    lignes = ''.join(
        '<tr><th>%s</th><td class="valeur">%s</td>%s</tr>' % (
            libelle('mois_court_%d' % (i + 1), langue) if i < 12 else i + 1,
            _n(valeur, langue),
            '<td class="valeur">%s</td>' % _n(couverture[i], langue)
            if i < len(couverture) else '')
        for i, valeur in enumerate(serie))
    source = _source_irradiation(volumes.get('source_irradiation'), langue)
    note = ('<p class="note">%s</p>' % (
        libelle('pmp_source_irradiation', langue) % escape(source))
        if source else '')
    # Lot 69 — une couverture au-dessus de 100 % dit ce qu'elle veut dire (aucun chiffre ajouté).
    if any((_nombre_ou_none(c) or 0) > 100 for c in couverture[:len(serie)]):
        note += '<p class="note">%s</p>' % libelle('pmp_couverture_au_dessus', langue)
    return '<table class="pompage generique">%s%s</table>%s' % (
        entete, lignes, note)


def _pompe_du_devis_gardee(contexte):
    """ACAL2178 — la pompe imprimée est-elle celle du devis, gardée par l'utilisateur (choix rangé) ?"""
    stocke = contexte.get('resultat_stocke') or {}
    choix = (stocke.get('pompage_saisie') or {}).get('choix_pompe') or {}
    pompe = (stocke.get('pompage_dernier') or {}).get('pompe') or {}
    return choix.get('cote') == 'devis' and str(choix.get('devis')) == str(pompe.get('produit'))


def html_de_section(contexte):
    """Le corps de la section ``pompage`` — servi, jamais recalculé."""
    bloc = (contexte.get('resultat_stocke') or {}).get('pompage_dernier') or {}
    langue = contexte.get('langue') or 'fr'
    entrees = bloc.get('entrees') or {}
    corps = [_table([(libelle(code, langue), _n(entrees.get(cle), langue))
                     for cle, code in _ENTREES if cle in entrees]),
             _bloc_hmt(bloc.get('hmt') or {}, langue),
             _bloc_materiel(bloc.get('pompe'), bloc.get('variateur'), langue,
                            # La note dit la règle de choix du calcul : fausse pour la pompe gardée du devis.
                            debit_souhaite=None if _pompe_du_devis_gardee(contexte)
                            else entrees.get('debit_souhaite_m3h')),
             '<p class="note">%s</p>' % libelle('pmp_autre_pompe_au_devis', langue)
             if contexte.get('autre_pompe_au_devis') else '',
             _bloc_volumes(bloc.get('volumes'), bloc.get('besoin'), langue)]
    autonomie = (bloc.get('besoin') or {}).get('autonomie_jours')
    if autonomie is not None:
        corps.append(_table([(libelle('pmp_autonomie', langue),
                              _n(autonomie, langue))]))
    # Les réserves des volumes (``volumes.warnings``) ne sont PAS montrées à
    # l'écran : le PDF ne montre pourtant pas des volumes sans leur réserve. Elles
    # sont imprimées en langage lisible (sans clé technique ni formule), sans doublon.
    avertissements = []
    volumes = bloc.get('volumes') or {}
    # Lot 66 — la cause déjà dite avec « Volumes mensuels : non calculés » ne se répète pas dans les réserves.
    deja_dite = cause_sans_volumes(volumes, langue)
    for brut in (list(bloc.get('avertissements') or ())
                 + list(volumes.get('warnings') or ())):
        texte = _avertissement_lisible(str(brut), langue)
        if texte and texte != deja_dite and texte not in avertissements:
            avertissements.append(texte)
    if avertissements:
        corps.append('<ul>%s</ul>' % ''.join(
            '<li>%s</li>' % escape(a) for a in avertissements))
    if bloc.get('enregistre_le'):
        corps.append('<p class="note">%s</p>' % (
            libelle('pmp_dimensionnement', langue)
            % escape(_instant_lisible(bloc['enregistre_le']))))
    return ''.join(corps)
