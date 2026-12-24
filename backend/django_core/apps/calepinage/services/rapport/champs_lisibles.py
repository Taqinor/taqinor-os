"""R3-19 — les chemins internes d'un motif, imprimés en intitulés de métier.

Les motifs d'omission de la cascade finissent par « Champ manquant : « chemin
». » (``etapes.etape_omise``) ou citent « Non renseigné(s) : « chemin » ».
Ce texte est une DONNÉE servie, relue ailleurs par expression régulière
(``a_renseigner.py``, contrat ``a_renseigner``) : il ne change PAS à la
source. Seuls le texte IMPRIMÉ (rapport, diagramme) et le texte SERVI à l'écran
(``avec_motifs_lisibles``, ACAL1323) passent par ``motif_lisible``.

Les intitulés viennent, dans cet ordre, du registre des réglages société
(``parametres_cles.registre``), des libellés de champ de fiche
(``rapport.systeme.LIBELLE_CHAMP_FICHE``) puis de la table ci-dessous, qui ne
porte que ce que ces deux sources ne savent pas dire. Un chemin sans
intitulé connu s'imprime « donnée manquante » — jamais brut.

R3-19 (suite) — la FAMILLE entière : un motif ne laisse sortir ni code de
tâche (``CALX146``, ``ACAL389``), ni chemin pointé, ni clé en soulignés, ni
index. Une référence de code disparaît ; un chemin devient l'intitulé du
calcul ; une clé de poste de pertes devient le libellé du poste
(``chaine_pertes.LIBELLES``) ; ce qui reste sans intitulé devient « une
donnée ». La garde ``test_cal223_contrats`` rejoue la liste des motifs.
"""
from __future__ import annotations

import re

DONNEE_MANQUANTE = 'donnée manquante'

#: Chemin de la donnée du document de calepinage → intitulé de métier. La
#: clé est le chemin SANS crochets (``cables[W1].section_mm2`` →
#: ``cables.section_mm2``).
INTITULES_CHEMINS = {
    'ombrage.solarAccess': "accès solaire de chaque module (ombrage)",
    'ombrage.solarAccess.values': "accès solaire de chaque module (ombrage)",
    'ombrage.shading12x24': "matrice d'ombrage 12 mois × 24 heures",
    'ombrage.skyViewFactor': 'facteur de vue du ciel',
    'ombrage.layout': 'implantation des modules (ombrage)',
    'solarAccess.bandes': "bandes d'accès solaire des modules",
    'serie.points': 'série météo horaire',
    'serie.points.heure': 'heure de chaque point de la série météo',
    'serie.points.t_cell_c': 'température de cellule de la série horaire',
    'serie.colonne_energie': "colonne d'énergie de la série horaire",
    'serie_horaire.mois': 'mois couverts par la série horaire',
    'serie_horaire.gi_w_m2 et serie_horaire.t2m_c': "irradiance et température de la série horaire",
    'fiche_module.techno_cellule': 'technologie de cellule du module',
    'meteo.heure.decalage_minutes': 'décalage horaire de la série météo',
    'horizon.points': "profil d'horizon du site",
    'site.lat': 'latitude du site',
    'site.lon': 'longitude du site',
    'plan.inclinaison_deg': 'inclinaison du pan',
    'plan.azimut_pvgis_deg': 'orientation du pan',
    'electrique.onduleurs': 'onduleurs retenus',
    'electrique.chainage.puissance_module_wc': 'puissance crête du module (Wc)',
    'cheminement.onduleur_vers_tgbt_m': 'longueur de câble onduleur → TGBT (m)',
    'cables': 'câbles du projet',
    'cables.section_mm2': 'section du câble (mm²)',
    'affectation': 'affectation des modules aux optimiseurs',
    'consumption.saisons': 'consommation par saison',
    'simulation.resolution_minutes': 'pas de temps de la simulation (minutes)',
    # Champs de fiche technique cités par leur nom de base de données.
    'degradation_annuelle_pct': 'dégradation annuelle du module (%/an)',
    'degradation_annee1_pct': 'dégradation du module la première année (%)',
    # Les autres champs de fiche que les motifs de la cascade citent en « FicheTechnique.xxx ».
    'garantie_pct_a_10_ans': 'garantie de production à 10 ans (%)',
    'garantie_pct_a_25_ans': 'garantie de production à 25 ans (%)',
    'opt_modules_max_par_chaine': "nombre maximal de modules par chaîne d'optimiseurs",
    'opt_v_out_nominal_v': "tension de sortie nominale de l'optimiseur (V)",
    'rendement_par_irradiance': 'rendement du module sous faible éclairement',
    'techno_cellule': 'technologie de cellule du module',
    'tolerance_pmax_min_pct': 'tolérance de puissance minimale du module (%)',
    'tolerance_pmax_max_pct': 'tolérance de puissance maximale du module (%)',
    'type_fiche': 'type de fiche technique',
    'ond_rendement_euro_pct': "rendement européen de l'onduleur (%)",
    'opt_rendement_pct': "rendement de l'optimiseur (%)",
    'rendement_par_charge': "courbe de rendement de l'onduleur selon la charge",
    'phases': "nombre de phases de l'onduleur",
    'sous_chaines_par_module': 'nombre de sous-chaînes de cellules du module',
    'bifacialite_pct': 'bifacialité du module (%)',
    'opt_modules_par_optimiseur': "nombre de modules par optimiseur",
    'opt_ac_unites_max_par_branche': "nombre maximal d'unités par branche AC",
    'opt_ac_i_max_a': 'courant AC maximal de la branche (A)',
    'electrical.cheminements': 'cheminements de câble',
    'cheminements': 'cheminements de câble',
    'section_mm2': 'section du câble (mm²)',
    'cote': 'côté du tronçon (continu ou alternatif)',
    'ib_a': "courant d'emploi (A)",
    'chute_pct': 'chute de tension (%)',
    'nb_conducteurs': 'nombre de conducteurs',
    'longueur_m': 'longueur du tronçon (m)',
    'zones.geometry.panelSlopeLenM': 'côté de table dans la pente',
    'zones.geometry.rowPitchM': 'pas entre rangées',
    'zones.geometry.tiltDeg': 'inclinaison des tables',
    'zones.geometry.kwc': 'puissance crête posée du pan',
    'zones.geometry.gcr': "taux d'occupation du sol",
    'zones.geometry.solarAccess': 'accès solaire de chaque module (ombrage)',
    'zones.geometry.solarAccess.bandes': "bandes d'accès solaire des modules",
    'zones.geometry.skyViewFactor': 'facteur de vue du ciel',
    'zones.geometry.panels.cy': 'position des panneaux',
    'plans.azimut_pvgis_deg': 'orientation du pan',
    # ACAL1655 (restes) — quatre chemins qui sortaient « Une donnée manque ».
    'plans': 'pans du toit (inclinaison et orientation)',
    'zones.geometry': 'géométrie des rangées posées',
    'fiche_module.rendement_par_irradiance': 'rendement du module sous faible éclairement',
    'fiche_module.tolerance_pmax_min_pct': 'tolérance de puissance du module (%)',
    'meteo.heure.base': 'base horaire de la série météo',
    'meteo.heure': 'heure de la série météo',
    'raccordement.cos_phi_impose': 'cos φ imposé',
    'raccordement.source_cos_phi': 'source du cos φ imposé',
    'batterie.coupures': 'coupures de courant déclarées',
    'batterie.coupures.duree_h': 'durée des coupures (h)',
    'batterie.appareils': 'appareils secourus',
    # T4-X5-013 — la batterie de la simulation est un PRODUIT : sans lui, la
    # stratégie déclarée seule ne suffit pas. Reprise lot 22 — les deux
    # endroits, dans l'ordre où ``chaines.batterie_du_calepinage`` les lit :
    # la batterie choisie sur le calepinage (``CarteBatterie.jsx``, étape
    # Électrique), sinon le produit de la ligne batterie du devis lié.
    # Consigne d'ÉCRAN seule (``avec_motifs_lisibles``) : le rapport imprime
    # le motif rangé, qui n'est que le constat.
    'batterie.groupes': ('batterie : choisissez-la sur le calepinage (liste '
                         'Batterie de l’étape Électrique) ou, à défaut, '
                         'ajoutez le produit batterie au devis lié, puis '
                         'relancez la simulation'),
    'hors_reseau': 'hors réseau',
    'electrique.chainage': 'câblage des chaînes',
    # ACAL1656 — les données exigées des sections du rapport (« Donnée
    # manquante : … » ne cite plus jamais leur chemin).
    'pose.kwc': 'puissance crête posée (kWc)',
    'pose.total_modules': 'nombre de modules posés',
    'pose.pans': 'pans posés',
    'production.total.p50_kwh': 'production annuelle P50 (kWh)',
    'production.base': "base d'irradiance de la production",
    'production.mensuel': 'production mois par mois',
    'consommation.total_kwh': 'consommation annuelle (kWh)',
    'hors_reseau.defaillance_kwh': 'énergie non servie hors réseau (kWh)',
    'hors_reseau.par_mois': 'bilan hors réseau mois par mois',
    'autoconsommation': 'autoconsommation',
    'ombrage.par_pan': 'ombrage pan par pan',
    'electrique.verdicts': 'verdicts électriques',
    'hash_entree': 'empreinte des entrées du calcul',
    'roof_layout.pin': 'point GPS du site',
    # ACAL1323 — chemins encore servis bruts à l'écran (Économie, Production).
    'remplacements': 'remplacements de matériel prévus',
    'Produit.garantie_production_mois': 'garantie de production du module (mois)',
    'solarAccess.values': "accès solaire de chaque module (ombrage)",
    # Noms de colonnes de la série météo.
    'gi_w_m2': "irradiance du plan des modules",
    'gh_w_m2': 'irradiance horizontale',
    'gr_i_w_m2': "composante réfléchie de l'irradiance",
    't_cell_c': 'température de cellule',
    # Les noyaux de calcul.
    'core.calepinage.soleil': 'position du soleil',
    'core.calepinage.soleil.position_solaire': 'position du soleil',
    'core.calepinage.ombre_rangees': 'ombre portée des rangées',
    'core.electrique': 'calcul électrique',
}

_FICHES = ('fiche_module', 'fiche_onduleur', 'fiche', 'FicheTechnique')
_CROCHETS = re.compile(r'\[[^\]]*\]')
_PARENTHESE_FINALE = re.compile(r'\s*(\(.*\))\s*$', re.S)
_CHAMP_MANQUANT = re.compile(r'(Champ manquant : )« (.*?) »(?=\.|$)', re.S)
_NON_RENSEIGNES = re.compile(r'(Non renseigné\(s\) : )((?:« [^»]+ »(?:, )?)+)')
_UN_CHAMP = re.compile(r'« ([^»]+) »')
#: Un identifiant interne cité entre guillemets dans une phrase (jamais un
#: mot de la langue) : un point, un souligné ou un crochet, sans espace.
_IDENTIFIANT = re.compile(r'^[A-Za-z][\w.\[\]]*[._\[][\w.\[\]]*$')
#: Un code de tâche (jamais un mot de la langue) : CAL153, CALX146, ACAL389,
#: D-CALX 7, CALX186-187.
_CODE = r'(?:D-)?(?:ACAL|CALX|CAL)[ -]?\d+(?:\s*[-–/]\s*\d+)*'
_CODE_ENTRE_PARENTHESES = re.compile(
    r'\s*\(\s*(?:(?:calculé par|tâche|voir)\s+)?%s(?:\s*[,/]\s*%s)*\s*\)'
    % (_CODE, _CODE))
_CODE_NU = re.compile(r'(?:\s*,)?\s*\b%s\b' % _CODE)
#: Une clé technique : au moins un souligné, ou un chemin pointé dont chaque
#: segment a deux caractères (« p.ex. » n'en est pas un).
_CLE_SNAKE = r'[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+'
_CHEMIN_POINTE = (r'[A-Za-z_]\w+(?:\[[^\]]*\])?'
                  r'(?:\.[A-Za-z_]\w+(?:\[[^\]]*\])?)+')
_TECHNIQUE = re.compile(r'(?<![\w/.])(?:%s|%s)(?![\w(])' % (
    _CHEMIN_POINTE, _CLE_SNAKE))
_FICHIER = re.compile(r'(?:[\w-]+/)+[\w-]+\.py|\b\w+\.py\b')
_ENTRE_GUILLEMETS_TECH = re.compile(
    r'« ([^\s»]*[_.\[][^\s»]*)(?:: \w+)? »')
_UN_ELEMENT_PARENTHESE = r'(?:« [^»]+ »|[\w./\[\]-]+)'
_PARENTHESE_TECHNIQUE = re.compile(
    r'\s*\(\s*(?:voir )?%s(?:,\s*%s)*\s*\)'
    % (_UN_ELEMENT_PARENTHESE, _UN_ELEMENT_PARENTHESE))
_LISTE_DE_POSTES = re.compile(r'\(((?:[a-z][a-z0-9_]*)(?:, [a-z][a-z0-9_]*)*)\)')
UNE_DONNEE = 'une donnée'
#: ACAL377 — un SYMBOLE de formule (« P_AC », « P_DC », « V_OC ») : une lettre,
#: un souligné, un indice en capitales. Ce n'est pas une clé de données : il
#: ressort tel quel (« P_AC = P_DC · η… » devenait « une donnée = une donnée… »).
_SYMBOLE_DE_FORMULE = re.compile(r'[A-Z]_[A-Z]{1,3}')


def _registre_ou_fiche(prefixe, cle):
    """L'intitulé d'un réglage société ou d'un champ de fiche, ou ``''``."""
    from ..parametres_cles import registre
    from .systeme import LIBELLE_CHAMP_FICHE

    if prefixe in ('simulation', 'reglages_simulation', ''):
        if cle in registre('simulation'):
            return registre('simulation')[cle][0]
    if prefixe in ('electrique_societe', ''):
        if cle in registre('electrique_societe'):
            return registre('electrique_societe')[cle][0]
    if prefixe in _FICHES or prefixe == '':
        return LIBELLE_CHAMP_FICHE.get(cle) or INTITULES_CHEMINS.get(cle, '')
    return ''


def _intitule_champ(chemin):
    """L'intitulé de métier d'UN chemin ; ``''`` quand il n'est pas connu.

    Plusieurs chemins séparés par « / » se traduisent un à un ; une mention
    entre parenthèses en queue (``(ligne « Mono-Si »)``) est conservée.
    """
    texte = str(chemin or '').strip()
    suite = ''
    trouve = _PARENTHESE_FINALE.search(texte)
    if trouve:
        suite = ' ' + trouve.group(1)
        texte = texte[:trouve.start()].strip()
    if ' / ' in texte:
        parts = [_intitule_champ(p) for p in texte.split(' / ')]
        return ' / '.join(parts) + suite if all(parts) else ''
    sans = _CROCHETS.sub('', texte)
    if sans in INTITULES_CHEMINS:
        libelle = INTITULES_CHEMINS[sans]
    else:
        prefixe, _, cle = sans.partition('.')
        if prefixe == 'parametres' and '.' in cle:
            prefixe, _, cle = cle.partition('.')
        if not cle:
            prefixe, cle = '', sans
        libelle = _registre_ou_fiche(prefixe, cle)
    if not libelle:
        return ''
    # La mention qui répète le libellé traduit n'est pas recollée.
    return libelle if suite.strip(' ()') == libelle else libelle + suite


def _traduire_liste(texte, *, remplacer_inconnu):
    def un_champ(correspondance):
        chemin = correspondance.group(1)
        libelle = _intitule_champ(chemin)
        if libelle:
            return '« %s »' % libelle
        return '« %s »' % DONNEE_MANQUANTE if remplacer_inconnu else (
            correspondance.group(0))

    return _UN_CHAMP.sub(un_champ, texte)


def libelle_de_poste(cle):
    """Le libellé français d'un poste de pertes (clé de la cascade) ou ``''``."""
    from ..chaine_pertes import LIBELLES

    return LIBELLES.get(cle, '')


def _intitule_technique(chemin):
    """L'intitulé d'un chemin ou d'une clé : postes, réglages, fiche, saisie."""
    sans = _CROCHETS.sub('', chemin)
    poste = libelle_de_poste(sans)
    if not poste and sans.endswith('_pct'):  # « indisponibilite_pct »
        poste = libelle_de_poste(sans[:-4])
        poste = poste + ' (%)' if poste else ''
    return _intitule_champ(chemin) or poste or _intitule_saisie(sans)


def _intitule_saisie(sans):
    """Le champ de raccordement / de fiche onduleur, sans son article."""
    from ..raccordement import INTITULES_SAISIE

    cle = sans.rpartition('.')[2]
    texte = INTITULES_SAISIE.get(cle, '')
    for article in ('le ', 'la ', "l'"):
        if texte.startswith(article):
            return texte[len(article):]
    return texte


def champ_en_clair(chemin):
    """L'intitulé d'un champ nommé par une omission, ou ``''`` s'il est inconnu."""
    return _intitule_technique(str(chemin or ''))


def _retirer_codes(texte):
    """Aucun code de tâche ne s'imprime : la référence disparaît."""
    texte = _CODE_ENTRE_PARENTHESES.sub('', texte)
    texte = _CODE_NU.sub('', texte)
    sans = re.sub(r'^\s*[—–-]\s*', '', texte)
    if sans != texte:  # « D-CALX 16 — le spectral… » → « Le spectral… »
        sans = sans[:1].upper() + sans[1:]
    return sans


def _minuscule(libelle):
    """Initiale en minuscule, sauf un sigle (« LID », « IAM »)."""
    if libelle[1:2].isupper():
        return libelle
    return libelle[:1].lower() + libelle[1:]


def _postes_en_liste(correspondance):
    """``(salissure, lid, ohmique_dc)`` → les libellés des postes."""
    cles = correspondance.group(1).split(', ')
    libelles = [libelle_de_poste(c) for c in cles]
    if not all(libelles):
        return correspondance.group(0)
    return '(%s)' % ', '.join(_minuscule(texte) for texte in libelles)


def _technique_en_prose(correspondance):
    """Un chemin ou une clé au milieu d'une phrase : son intitulé, sinon
    « une donnée » ; un nom de noyau de calcul inconnu devient « le calcul »."""
    chemin = correspondance.group(0)
    libelle = _intitule_technique(chemin)
    if libelle:
        return libelle
    if _SYMBOLE_DE_FORMULE.fullmatch(chemin):
        return chemin
    return 'le calcul interne' if chemin.startswith('core.') else UNE_DONNEE


def _guillemets_techniques(correspondance):
    libelle = _intitule_technique(correspondance.group(1))
    return '« %s »' % libelle if libelle else UNE_DONNEE


def _nettoyer(texte):
    texte = re.sub(r'\(\s*\)', '', texte)
    texte = re.sub(r'[ \t]{2,}', ' ', texte)
    return re.sub(r'\s+([,.])', r'\1', texte).strip()


#: Une adresse web dans un motif ou une référence, et son jeton de mise de côté.
_URL = re.compile(r'https?://\S+')
_URL_DE_COTE = re.compile('\ue000([0-9]+)\ue001')


def motif_lisible(motif):
    """Le motif servi, rendu lisible pour celui qui lit le document.

    Rien ne change dans ce qui est déjà de la langue : le reste de la phrase,
    ses chiffres et sa ponctuation sont rendus tels quels. Sortent de la
    phrase : les codes de tâche, les noms de fichiers, les chemins pointés,
    les clés en soulignés et les index (voir le docstring du module). Un
    chemin inconnu après « Champ manquant : » devient « Une donnée manque ».
    """
    brut = str(motif) if motif is not None else ''
    # Une adresse publiée (« https://… ») est mise de côté AVANT toute
    # substitution et remise telle quelle à la fin : une source reste exacte.
    urls = []

    def de_cote(correspondance):
        adresse = correspondance.group(0)
        fin = len(adresse.rstrip('.,;:!?)»'))
        urls.append(adresse[:fin])
        return '\ue000%d\ue001%s' % (len(urls) - 1, adresse[fin:])

    protege = _URL.sub(de_cote, brut)
    texte = _retirer_codes(protege)

    def champ_manquant(correspondance):
        libelle = _intitule_champ(correspondance.group(2))
        if not libelle:
            return 'Une donnée manque'
        return '%s« %s »' % (correspondance.group(1), libelle)

    if '«' in texte:
        texte = _CHAMP_MANQUANT.sub(champ_manquant, texte)
        texte = _NON_RENSEIGNES.sub(
            lambda c: c.group(1) + _traduire_liste(
                c.group(2), remplacer_inconnu=True), texte)

        def identifiant_en_phrase(correspondance):
            chemin = correspondance.group(1)
            libelle = (_intitule_champ(chemin)
                       if _IDENTIFIANT.match(chemin) else '')
            return '« %s »' % libelle if libelle else correspondance.group(0)

        texte = _UN_CHAMP.sub(identifiant_en_phrase, texte)
    texte = _LISTE_DE_POSTES.sub(_postes_en_liste, texte)
    texte = _PARENTHESE_TECHNIQUE.sub(
        lambda c: '' if (_TECHNIQUE.search(c.group(0))
                         or _FICHIER.search(c.group(0))) else c.group(0),
        texte)
    texte = _FICHIER.sub('', texte) if '.py' in texte else texte
    texte = _ENTRE_GUILLEMETS_TECH.sub(_guillemets_techniques, texte)
    texte = _TECHNIQUE.sub(_technique_en_prose, texte)
    texte = texte if texte == protege else _nettoyer(texte)
    return _URL_DE_COTE.sub(lambda c: urls[int(c.group(1))], _phrases_uniques(texte))


def _phrases_uniques(texte):
    """ACAL1654 — une phrase répétée (motifs concaténés) ne s'imprime qu'une
    fois ; un texte sans répétition est rendu tel quel."""
    phrases = re.split(r'(?<=[.!?])\s+', texte)
    uniques = list(dict.fromkeys(phrases))
    return texte if len(uniques) == len(phrases) else ' '.join(uniques)


#: ACAL1656 — la provenance IMPRIMÉE d'une étape (rapport d'étude), en mots,
#: pour les codes que le glossaire de la note ne nomme pas. À l'ÉCRAN, le code
#: ``source`` est servi TEL QUEL et l'écran le nomme par SA table
#: (``DiagrammePertes.jsx::SOURCE_LABELS``, revue lot 6 : une seule table par
#: support, jamais un mot traduit deux fois).
SOURCES_LISIBLES = {
    'texte': 'page publiée',
    'societe': 'réglage société',
    'document': 'document du calepinage',
    'materiel': 'matériel du calepinage',
}


def _etape_servie(etape):
    """ACAL1654 — l'étape SERVIE : motif lisible (étape omise) et référence
    sans code de tâche ni chemin ; le code ``source`` reste celui du moteur
    (l'écran le nomme). La MÊME étape si rien ne change."""
    servie = dict(etape)
    if etape.get('motif_omission'):
        servie['motif_lisible'] = motif_lisible(etape['motif_omission'])
    if isinstance(etape.get('reference'), str) and etape['reference']:
        servie['reference'] = motif_lisible(etape['reference'])
    return servie if servie != etape else etape


#: ACAL1323 — les motifs SERVIS à l'écran, où qu'ils soient dans le résultat.
_CLES_MOTIF_SERVI = frozenset(('motif_omission', 'motif_absence', 'motif_refus'))  # + refus d'incertitude (tour 3)
#: ACAL1741 — les avertissements (liste de phrases) recopient des motifs
#: (« Projection pluriannuelle non publiée. … Non renseigné(s) : « Fiche… »).
_CLES_PHRASES_SERVIES = frozenset(('avertissements',))


def _phrases_lisibles(phrases):
    """La liste de phrases, chacune lisible ; la MÊME liste si rien ne change."""
    lues = [motif_lisible(t) if isinstance(t, str) else t for t in phrases]
    return phrases if lues == phrases else lues


#: ACAL1928 — listes de CODES de poste servies (``production.total``) : à
#: l'écran, le libellé du poste ; le stocké garde le code (``balayage``,
#: ``selectors_devis`` et ``a_renseigner`` le relisent).
_CLES_POSTES_SERVIS = frozenset(('socle_manquant',))


def _postes_lisibles(postes):
    """Chaque code de poste en son libellé (inconnu : ``motif_lisible``) ; la
    MÊME liste si rien ne change."""
    lues = [(libelle_de_poste(p) or motif_lisible(p)) if isinstance(p, str) else p
            for p in postes]
    return postes if lues == postes else lues


def _cle_de_motif(cle, cles):
    """ACAL1928 — une clé de motif servie : celles de ``cles``, et (au parcours
    du résultat entier) toute clé ``*_motif`` (« p75_kwh_motif » porte
    « Pertes non renseignées (salissure, lid…) »)."""
    return cle in cles or (cles is _CLES_MOTIF_SERVI and str(cle).endswith('_motif'))


def _servis_lisibles(noeud, cles=_CLES_MOTIF_SERVI):
    """``noeud`` dont chaque motif servi est rendu lisible (même objet s'il
    n'en porte aucun : rien n'est recopié pour rien)."""
    if isinstance(noeud, list):
        lus = [_servis_lisibles(v, cles) for v in noeud]
        return lus if any(a is not b for a, b in zip(lus, noeud)) else noeud
    if not isinstance(noeud, dict):
        return noeud
    lus = {c: (motif_lisible(v) if _cle_de_motif(c, cles) and isinstance(v, str) and v
               else _postes_lisibles(v)
               if c in _CLES_POSTES_SERVIS and isinstance(v, list)
               and cles is _CLES_MOTIF_SERVI
               else _phrases_lisibles(v)
               if c in _CLES_PHRASES_SERVIES and isinstance(v, list)
               and cles is _CLES_MOTIF_SERVI
               else _servis_lisibles(v, cles)) for c, v in noeud.items()}
    return lus if any(lus[c] != noeud[c] if isinstance(noeud[c], str)
                      else lus[c] is not noeud[c] for c in noeud) else noeud


def _remplacer_textes(noeud, remplacements):
    """``noeud`` dont chaque texte porte les ``remplacements`` ``(ancien, nouveau)`` ; le MÊME objet si rien
    ne change."""
    if isinstance(noeud, str):
        for ancien, nouveau in remplacements:
            noeud = noeud.replace(ancien, nouveau)
        return noeud
    if isinstance(noeud, list):
        lus = [_remplacer_textes(v, remplacements) for v in noeud]
        return lus if any(a is not b and a != b for a, b in zip(lus, noeud)) else noeud
    if isinstance(noeud, dict):
        lus = {c: _remplacer_textes(v, remplacements) for c, v in noeud.items()}
        return lus if any(lus[c] != noeud[c] for c in noeud) else noeud
    return noeud


def sans_pvgis_pour_un_fichier(resultat):
    """Reprise lot 22 — un résultat rangé sur un FICHIER météo déposé (``meteo.service == 'fichier'``) ne dit jamais
    « PVGIS » : les anciens résultats portent encore les phrases PVGIS des étapes (composantes directe/diffuse absentes,
    composante réfléchie absente, lecture du repère bifacial), rangées comme texte fini avant la correction de la
    source.
    À l'AFFICHAGE, chacune est remplacée par sa phrase « fichier » (celle que le moteur range aujourd'hui). Une étude
    PVGIS, ou sans météo, garde exactement ses textes ; le résultat STOCKÉ n'est jamais modifié (une copie)."""
    meteo = resultat.get('meteo') if isinstance(resultat, dict) else None
    if not isinstance(meteo, dict) or meteo.get('service') != 'fichier':
        return resultat
    from ..etapes.bifacial import (
        LECTURE_REPERE_FICHIER, LECTURE_REPERE_PVGIS, MOTIF_REFLECHIE_ABSENTE, MOTIF_REFLECHIE_ABSENTE_FICHIER,
    )
    from ..meteo_fichier import MOTIF_COMPOSANTES_ABSENTES_FICHIER
    from ..pvgis_serie import MOTIF_COMPOSANTES_ABSENTES

    return _remplacer_textes(resultat, (
        (MOTIF_COMPOSANTES_ABSENTES, MOTIF_COMPOSANTES_ABSENTES_FICHIER),
        (MOTIF_REFLECHIE_ABSENTE, MOTIF_REFLECHIE_ABSENTE_FICHIER),
        (LECTURE_REPERE_PVGIS, LECTURE_REPERE_FICHIER)))


def _avec_consigne_batterie(resultat):
    """Reprise lot 22 — à l'ÉCRAN seul, le bloc ``batterie`` omis faute de
    batterie déclarée retrouve le champ à compléter (« Champ manquant :
    « batterie.groupes » », que ``motif_lisible`` nomme par
    ``INTITULES_CHEMINS``). Le motif RANGÉ n'est que le constat : le rapport
    d'étude n'en imprime que le constat (R92-08). Un autre motif
    (ou un ancien résultat qui porte déjà le champ) est rendu tel quel ; le
    résultat STOCKÉ n'est jamais modifié (une copie)."""
    batterie = resultat.get('batterie') if isinstance(resultat, dict) else None
    if not isinstance(batterie, dict):
        return resultat
    from ..etapes.batterie import CLE_CONTEXTE, MOTIF_SANS_DECLARATION

    if str(batterie.get('motif_absence') or '').strip() != MOTIF_SANS_DECLARATION.strip():
        return resultat
    motif = '%s Champ manquant : « %s.groupes ».' % (MOTIF_SANS_DECLARATION.strip(), CLE_CONTEXTE)
    return dict(resultat, batterie=dict(batterie, motif_absence=motif))


#: Ce que l'écran demande quand la fiche du panneau n'a ni NOCT ni Uc.
CONSIGNE_FICHE_PANNEAU = (" Fiche du panneau : renseignez la température nominale de fonctionnement (NOCT) ou le "
                          "coefficient d'échange (Uc).")


def _avec_consigne_panneau(noeud):
    """D-ACAL-316 (reprise) — à l'ÉCRAN seul, une chaleur omise faute de NOCT et de Uc dit quoi saisir en clair ; le
    code machine reste à côté du motif (``champ_manquant``), dans la cascade de la tête comme dans celle de chaque
    pan. Le STOCKÉ n'est jamais modifié : le MÊME objet si rien ne change."""
    from ..a_renseigner import FORMAT_CHAMP_MANQUANT
    from ..etapes.thermique import CHAMP_COEFFICIENTS_POSE

    technique = FORMAT_CHAMP_MANQUANT.format(champ=CHAMP_COEFFICIENTS_POSE)

    def marquer(valeur):
        if isinstance(valeur, list):
            lus = [marquer(v) for v in valeur]
            return lus if any(a is not b for a, b in zip(lus, valeur)) else valeur
        if not isinstance(valeur, dict):
            return valeur
        lus = {c: marquer(v) for c, v in valeur.items()}
        if technique in str(valeur.get('motif_omission') or ''):
            return dict(lus, champ_manquant=CHAMP_COEFFICIENTS_POSE)
        return lus if any(lus[c] is not valeur[c] for c in valeur) else valeur

    return _remplacer_textes(marquer(noeud), ((technique, CONSIGNE_FICHE_PANNEAU),))


#: Un nom de champ de fiche cité dans une phrase : « FicheTechnique.opt_rendement_pct ».
_NOM_DE_FICHE = re.compile(r'FicheTechnique\.(\w+)')
#: Les clés qui portent un champ comme CLÉ DE LIEN (jamais affichée) : rendues telles quelles.
_CLES_DE_LIEN = frozenset(('champ', 'cle'))


def _sans_nom_de_fiche(noeud):
    """``noeud`` dont chaque texte dit le champ de fiche en clair (dictionnaire unique, ``_intitule_champ``) ; le
    MÊME objet si rien ne change. Filet du point de sortie : une phrase de l'électrique (micro-onduleurs,
    optimiseurs) cite « FicheTechnique.xxx » sous une clé que ni les motifs ni les avertissements ne couvrent."""
    if isinstance(noeud, str):
        return _NOM_DE_FICHE.sub(
            lambda c: _intitule_champ(c.group(1)) or UNE_DONNEE, noeud) if 'FicheTechnique.' in noeud else noeud
    if isinstance(noeud, list):
        lus = [_sans_nom_de_fiche(v) for v in noeud]
        return lus if any(a is not b for a, b in zip(lus, noeud)) else noeud
    if isinstance(noeud, dict):
        lus = {c: (v if c in _CLES_DE_LIEN else _sans_nom_de_fiche(v)) for c, v in noeud.items()}
        return lus if any(lus[c] is not noeud[c] for c in noeud) else noeud
    return noeud


def avec_motifs_lisibles(resultat):
    """Le ``resultat`` servi à l'écran : chaque étape OMISE de la cascade porte
    ``motif_lisible`` (R3-19) et, ACAL1323, chaque ``motif_omission`` /
    ``motif_absence`` servi est lui-même en intitulés de métier (« matrice
    d'ombrage 12 mois × 24 heures », jamais « ombrage.shading12x24 »), comme
    le motif d'un champ hors registre de ``cascade.a_renseigner``.

    Une copie : le résultat STOCKÉ n'est jamais modifié — ``a_renseigner`` y
    a relu le chemin (sa ``cible.champ`` pointe toujours le champ à saisir) ;
    sans motif, rendu tel quel."""
    resultat = sans_pvgis_pour_un_fichier(resultat)  # reprise lot 22 — un fichier météo ne dit jamais « PVGIS »
    resultat = _avec_consigne_batterie(resultat)  # reprise lot 22 — la consigne batterie, à l'écran seul
    resultat = _avec_consigne_panneau(resultat)  # D-ACAL-316 — NOCT ou Uc à saisir, en clair
    cascade = resultat.get('cascade') if isinstance(resultat, dict) else None
    etapes = cascade.get('etapes') if isinstance(cascade, dict) else None
    if isinstance(etapes, list):
        lues = [_etape_servie(e) if isinstance(e, dict) else e for e in etapes]
        ailleurs = _servis_lisibles(cascade.get('a_renseigner'), {'motif'})
        cascade = dict(cascade, etapes=lues, **(
            {'a_renseigner': ailleurs} if 'a_renseigner' in cascade else {}))
        resultat = dict(resultat, cascade=cascade)
    return _sans_nom_de_fiche(_servis_lisibles(resultat))


# ── R92-08 — le rapport remis au client ─────────────────────────────────────
# Une consigne ou un réglage d'équipe reste sur l'écran interne.

_OMBRES_NON_CALCULEES = re.compile(
    r'(accès solaire de chaque panneau n.est pas calculé) : lancez[^.]*\.')
_CONSIGNE_EN_FIN = re.compile(
    r'\s*[:;,—]\s*(?:lancez|relancez|saisissez|renseignez|complétez|ouvrez)\b'
    r'[^.]*', re.IGNORECASE)
_POUR_L_EQUIPE = re.compile(
    r'à cocher|renseignez|saisissez|lancez|relancez|relancer|complétez|ouvrez'
    r'|réglé par la société|non saisie?\b|conception du lead|fiche du lead'
    r'|proposition faite au client|le devis n.est pas modifié'
    r'|à renseigner\s*:', re.IGNORECASE)
_FIN_DE_PHRASE = re.compile(r'(?<=[.!?])\s+(?=[A-ZÀ-Ý])')

_JARGON_IMPRIME = (
    # P99-07 — un résultat rangé AVANT porte encore ces tournures : la règle, sans son histoire.
    (re.compile(r'plancher DC ([\d,.]+) mm² \(décision fondateur [0-9/]+\)'),
     r'section minimale DC de \1 mm² retenue'),
    (re.compile(r'(?:décision fondateur [0-9/]+ — )?plancher commercial, jamais normatif'),
     'Règle de pose de l’installateur : jamais en dessous de cette section'),
    # Le nom de la société qui précède le verbe n'est pas cité : quel qu'il soit, il part.
    (re.compile(r'plancher ([\d,.]+) mm² \(décision fondateur [0-9/]+ — [^()]*?'
                r'n(?:&#x27;|.)installe pas moins\)'),
     r'jamais moins de \1 mm² en courant continu'),
    (re.compile(r'\s*\([Dd]écision fondateur [0-9/]+\)'), ''),
    (re.compile(r'[Dd]écision fondateur [0-9/]+ — '), ''),
    # D107-5 — un numéro de tâche ou de décision, une date au format machine (jamais dans une adresse web).
    (re.compile(r'\s*\(D-A?CALX?-\d+\)'), ''),
    (re.compile(r',? mesuré par A?CALX?\d+'), ''),
    (re.compile(r'(?<![\w/.=&?"-])(20\d\d)-(0[1-9]|1[0-2])-([0-3]\d)(?![\w/-])'), r'\3/\2/\1'),
    (re.compile(r'(cible|maximum|minimum) jeu du moteur'), r'\1 de calcul'),
    (re.compile(r'jeu du moteur \(calcul électrique\)'),
     'valeur du calcul électrique'),
    (re.compile(r'jeu du moteur'), 'valeur de calcul'),
    (re.compile(r' : ouvrez l.atelier et joignez l.image depuis le panneau '
                r'Documents'), ''),
)


def _ombres_en_clair(phrase):
    return _OMBRES_NON_CALCULEES.sub(
        r'\1 : aucune ombre n’est comptée.', str(phrase or ''))


def avertissement_pour_le_client(phrase):
    """L'avertissement tel qu'un client le lit, ou ``''`` quand il s'adresse
    à l'équipe."""
    texte = _ombres_en_clair(phrase)
    return '' if _POUR_L_EQUIPE.search(texte) else texte


def motif_pour_le_client(motif):
    """Un motif sans sa consigne d'atelier ; les faits restent."""
    texte = _CONSIGNE_EN_FIN.sub('', _ombres_en_clair(motif))
    texte = ' '.join(p for p in _FIN_DE_PHRASE.split(texte)
                     if not _POUR_L_EQUIPE.search(p))
    return texte.replace('Champ manquant', 'Donnée manquante').strip()


def sans_jargon_interne(html):
    """Le HTML d'une section, sans les mentions internes."""
    for motif, remplacement in _JARGON_IMPRIME:
        html = motif.sub(remplacement, html)
    return html
