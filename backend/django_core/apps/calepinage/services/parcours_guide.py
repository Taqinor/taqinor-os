"""ACAL392 — l'ÉTAT du parcours guidé de l'atelier, calculé à chaque lecture.

Contrat ``contract_samples/calepinage_parcours_guide.json`` (ACAL386) : cinq
étapes (toit, panneaux, electrique, resultats, documents) et « ce qui manque »
regroupé par (``code``, ``cible``, message) avec ``nombre`` = lignes fusionnées.

LECTURE PURE : ni statut, ni version, ni écriture. Les ``avertissements`` de
``selectors.resultat_servi`` restent bruts pour leurs autres lecteurs ; ce
module ne fait que les REGROUPER d'après une table de motifs connus. Un motif
inconnu est gardé tel quel (code ``divers``, étape ``resultats``, gravité
``info``) — jamais perdu, jamais inventé.
"""
from __future__ import annotations

import functools
import re

__all__ = ['ETAPES', 'MOTIFS', 'etat_du_parcours', 'regrouper_manque']

ETAPES = ('toit', 'panneaux', 'electrique', 'resultats', 'documents')

#: Table des motifs connus : (code, regex insensible à la casse, étape,
#: onglet, champ, gravité). Premier motif qui correspond gagne. ``reglages`` =
#: écran /calepinage/reglages (réglage société).
MOTIFS = (
    ('norme_absente', r'aucune norme (?:électrique|electrique)',
     'electrique', 'reglages', 'norme', 'a_regler'),
    ('simulation_perimee', r'simulation périmée',
     'resultats', 'production', '', 'a_regler'),
    # ACAL1338 — les textes servis réécrits en phrases simples, l'ancienne forme gardée.
    ('production_non_simulee', r"production non simulée|production n'est pas encore calculée",
     'resultats', 'production', '', 'a_regler'),
    ('coefficients_non_sources', r'non sourcées?|températures habituelles supposées',
     'resultats', 'reglages', '', 'info'),
    ('ratio_dc_ac', r'ratio DC/AC',
     'electrique', 'verdict-electrique', 'ratio_dc_ac', 'a_regler'),
    # Lot 69 — une table d'ombre d'une autre pose (non lue) et des panneaux câblés absents de la simulation : à
    # régler, jamais une simple information (la production servie ne porte pas sur ce qui est posé et câblé).
    ('acces_solaire_perime', r'ombrage à recalculer',
     'panneaux', '', '', 'a_regler'),
    ('panneaux_absents_simulation', r'absents? de la simulation',
     'resultats', 'production', '', 'a_regler'),
    ('acces_solaire_absent', r"accès solaire|ombre sur chaque panneau n'est pas encore calculée",
     'resultats', 'production', '', 'info'),
    # ACAL1623 — la phrase du rendement hors plage a SON code : l'étape Résultats la lit, jamais noyée dans « divers ».
    ('rendement_invraisemblable', r'hors de la plage vraisemblable',
     'resultats', 'reglages', '', 'info'),
    # R42-11 — « Longueur des chaînes à confirmer : … complétez-les » (repli_longueur_dossier) redemandait
    # les deux fiches sans nommer une valeur : la même étape que sa forme au singulier (les contrôles la remplacent).
    ('longueur_chaine', r'longueur de chaîne|longueur des chaînes à confirmer',
     'electrique', 'verdict-electrique', 'longueur_chaine', 'a_regler'),
)
_COMPILES = tuple((code, re.compile(motif, re.IGNORECASE), etape, onglet,
                   champ, gravite)
                  for code, motif, etape, onglet, champ, gravite in MOTIFS)


#: R41-24 (rejeu 4) — une valeur absente ou supposée d'une FICHE TECHNIQUE : une ligne par valeur, NOMMÉE par sa
#: valeur et son matériel (jamais « divers » vers l'onglet Production, jamais « module : » ni une clé de fiche). La
#: cible est celle des contrôles électriques pour la même correction (``pret_a_envoyer.CIBLE_MATERIEL``).
_FICHE = {'module': ('fiche_panneau', 'du panneau'), 'onduleur': ('fiche_onduleur', 'de l’onduleur')}
_DE = dict(_FICHE.values())
_CIBLE_FICHE = ('resultats', 'materiel-electrique', '', 'info')
#: « module : tension à vide (Voc) », « module « X » : … », « onduleur : … » (``chaines.concevoir_par_pan``).
_VALEUR_ABSENTE = re.compile(r'^(module|onduleur)(?: « ([^»]*) »)? : (?!aucun )(.+)$', re.IGNORECASE)
#: ``chaines._avertissement_coefficients_non_sources`` : « … sur la fiche de <nom> (« clé » — libellé : valeur, …). »
_COEFFICIENTS = re.compile(r'^Coefficients de température non sourcés sur la fiche de (.+?) \((« .+?)\)\. ')
_COEFFICIENT = re.compile(r'« ([^»]+) » — (.+?) : (.+?)(?=, « |$)')
#: ``ventes.electrical_service.motifs_fiche_incomplete`` (lu par le contrôle du ratio) : un geste et un chemin
#: RÉPÉTÉS par valeur ; la ligne les dit une fois, valeurs nommées, matériel par matériel.
_FICHE_VENTES = re.compile(r"« ([^»]+) » non renseigné\(e\) sur la fiche technique (du panneau|de l'onduleur)")
_CODE_VENTES = {'du panneau': 'fiche_panneau', "de l'onduleur": 'fiche_onduleur'}

#: R42-11 — UN nom par valeur de fiche : celui du formulaire du catalogue (fiche du produit, ``/stock``), là où elle se
#: saisit et le nom que sert déjà le contrôle du ratio. ``chaines`` la nommait autrement (« tension à vide (Voc) ») :
#: la même valeur se lisait deux fois. Clé de fiche → nom ; un nom inconnu est gardé tel quel, jamais deviné.
_NOM_AU_CATALOGUE = {
    'pmax_wc': 'puissance crête (Wc)', 'voc_v': 'tension circuit ouvert — Voc (V)',
    'vmp_v': 'tension au point de puissance max — Vmp (V)', 'isc_a': 'courant court-circuit — Isc (A)',
    'imp_a': 'courant au point de puissance max — Imp (A)',
    'temp_coeff_voc_pct_c': 'coefficient de température Voc (%/°C)',
    'temp_coeff_pmax_pct_c': 'coefficient de température Pmax (%/°C)',
    'ac_kw': 'puissance AC (kW)', 'n_mppt': "nombre d'entrées MPPT", 'mppt_v_min': 'plage MPPT — tension mini (V)',
    'mppt_v_max': 'plage MPPT — tension maxi (V)', 'v_max_abs': 'tension DC maximale (V)',
    'i_max_mppt_a': 'courant maxi par MPPT (A)'}


#: ACAL700 — les valeurs de la fiche PANNEAU qu'une ligne peut nommer, dans l'ordre du formulaire du catalogue
#: (là où « Renseigner » pose le focus, ``cible.champ``).
_ORDRE_FICHE_PANNEAU = ('pmax_wc', 'voc_v', 'isc_a', 'vmp_v', 'imp_a', 'temp_coeff_voc_pct_c',
                        'temp_coeff_pmax_pct_c')


def _cle_du_panneau(noms):
    """ACAL700 — la clé de fiche de la PREMIÈRE valeur de ``noms`` (noms du catalogue) dans l'ordre de la fiche ;
    ``''`` quand aucun n'est connu (jamais devinée)."""
    noms = {nom.lower() for nom in noms}
    return next((cle for cle in _ORDRE_FICHE_PANNEAU if _au_catalogue(_NOM_AU_CATALOGUE[cle]).lower() in noms), '')


def _capitale(texte):
    return texte[:1].upper() + texte[1:]


@functools.lru_cache(maxsize=None)
def _noms_de_chaines():
    """Libellé de ``chaines`` (en minuscules) → nom du catalogue."""
    from .chaines import CHAMPS_MODULE, CHAMPS_ONDULEUR, LIBELLES_COEFFICIENTS

    return {libelle.lower(): _NOM_AU_CATALOGUE[cle]
            for cle, libelle in (*CHAMPS_MODULE, *CHAMPS_ONDULEUR, *LIBELLES_COEFFICIENTS.items())
            if cle in _NOM_AU_CATALOGUE}


def _au_catalogue(nom, cle=None):
    """R42-11 — le nom d'une valeur de fiche au catalogue, sans majuscule initiale."""
    nom = nom.strip()
    nom = _NOM_AU_CATALOGUE.get(cle) or _noms_de_chaines().get(nom.lower()) or nom
    return nom[:1].lower() + nom[1:]


def _lignes_de_fiche(message):
    """``[(code, nom, message)]`` des valeurs de fiche que nomme ``message`` ; ``[]`` s'il n'en nomme aucune."""
    trouve = _VALEUR_ABSENTE.match(message)
    if trouve:
        code, de = _FICHE[trouve.group(1).lower()]
        nom = _au_catalogue(trouve.group(3))
        modele = ' « %s »' % trouve.group(2) if trouve.group(2) else ''
        return [(code, nom, '%s %s%s' % (_capitale(nom), de, modele))]
    trouve = _COEFFICIENTS.match(message)
    if not trouve:
        return []
    modele = '' if trouve.group(1) == 'ce module' else ' « %s »' % trouve.group(1)
    return [('fiche_panneau', nom, '%s du panneau%s : valeur supposée %s' % (_capitale(nom), modele, valeur))
            for nom, valeur in ((_au_catalogue(libelle, cle), valeur)
                                for cle, libelle, valeur in _COEFFICIENT.findall(trouve.group(2)))]


def _ligne_de_fiche(code, message, nom):
    etape, onglet, champ, gravite = _CIBLE_FICHE
    # ACAL700 — ``cle_de_fiche`` est interne : ``_vers_la_fiche`` la retire, et ne la sert qu'avec le produit.
    return {'cle_de_fiche': _cle_du_panneau([nom]) if code == 'fiche_panneau' else '',
            'code': code, 'message': message, 'etape': etape, 'cible': {'onglet': onglet, 'champ': champ},
            'gravite': gravite, 'nombre': 1}


def _classer(message):
    for code, motif, etape, onglet, champ, gravite in _COMPILES:
        if motif.search(message):
            return code, etape, onglet, champ, gravite
    return 'divers', 'resultats', 'production', '', 'info'


def _ratio_sans_fiche(texte):
    """« Non calculé : fiche du panneau incomplète (a, b) » — chaque valeur une fois, sans le chemin répété."""
    parties = {}
    for valeur, de in _FICHE_VENTES.findall(texte):
        parties.setdefault(de.replace("'", '’'), []).append(valeur[:1].lower() + valeur[1:])
    return 'Non calculé : %s' % ' ; '.join(
        'fiche %s incomplète (%s)' % (de, ', '.join(valeurs)) for de, valeurs in parties.items())


def _message_du_controle(c):
    """Le texte d'une ligne : un message qui COMMENCE par un chiffre nu
    (« 2,27 pour 1,35 au plus ») est précédé du libellé du contrôle — jamais une
    valeur sans dire de quelle grandeur. Le ratio : LA phrase de ``ratio_devis``
    (rejeu L11 C5), la même que celle de « Prêt à envoyer ? »."""
    from .ratio_devis import phrase_du_ratio

    texte = c.get('cause') or c['valeur_texte']
    libelle = c.get('libelle')
    if c['code'] == 'ratio_dc_ac' and isinstance(texte, str) and _FICHE_VENTES.search(texte):
        return _ratio_sans_fiche(texte)  # R41-24 — le chemin et le geste ne se répètent plus par valeur
    if c['code'] == 'ratio_dc_ac' and not c.get('cause'):
        return phrase_du_ratio(texte)
    if libelle and isinstance(texte, str) and texte[:1].isdigit():
        return '%s : %s' % (libelle, texte)
    return texte


def _valeurs_du_controle(c):
    """``[(code_fiche, nom)]`` quand le contrôle ne demande QUE des valeurs de fiche ; ``[]`` sinon.

    R41-24 — « Fiche incomplète » (``materiel_designe``) se règle sur la fiche, pas en choisissant le matériel.
    R42-11 — le ratio « Non calculé » faute de fiche (``ventes.electrical_service.motifs_fiche_incomplete``) aussi :
    il demandait la même fiche sous un autre code, par un autre chemin."""
    texte = str(c.get('cause') or c.get('valeur_texte') or '')
    if c['code'] == 'materiel_designe' and str(c.get('valeur_texte') or '').startswith('Fiche incomplète'):
        trouves = [_VALEUR_ABSENTE.match(p.strip()) for p in str(c.get('cause') or '').split(' ; ')]
        if all(trouves):
            return [(_FICHE[t.group(1).lower()][0], _au_catalogue(t.group(3))) for t in trouves]
    if c['code'] == 'ratio_dc_ac':
        trouves = [_FICHE_VENTES.search(p) for p in re.sub(r'^Non calculé : ', '', texte).split(' ; ')]
        if all(trouves):
            return [(_CODE_VENTES[t.group(2)], _au_catalogue(t.group(1))) for t in trouves]
    return []


def _pire(gravite, etat):
    return 'bloquant' if 'bloquant' in (gravite, etat) else gravite


def _absorber(c, message, valeurs, sans_fiche):
    """R42-11 (rejeu 7) — le rôle SANS fiche dont la ligne absorbe le contrôle ``c`` (``None`` : il garde la sienne),
    et ce qui lui reste à dire : ``(role, message, valeurs)``. « Non désigné » qui ne dit QUE l'absence de fiche, ou
    les valeurs d'un matériel sans fiche (le ratio : toujours celui de la conception), rejoignent sa ligne."""
    if c['code'] == 'materiel_designe' and not valeurs:
        from .electrique import GESTE_DESIGNATION, LIBELLES_ROLES  # import tardif : electrique.py est lourd
        phrases = {d['avertissement']: role for role, d in sans_fiche.items()}
        # R44-8 (rejeu 9) — le repli du matériel ajoute « module PV non désigné — désignez-le… » à la phrase sans
        # fiche : cette partie dit la MÊME absence et rejoint la ligne de la fiche (sinon 2e ligne « À compléter »).
        absences = {'%s non désigné — %s' % (LIBELLES_ROLES[role], GESTE_DESIGNATION): role
                    for role in sans_fiche if role in LIBELLES_ROLES}
        parties = str(message).split(' ; ')
        restes = [p for p in parties if p not in phrases and p not in absences]
        if restes:
            return None, ' ; '.join(restes), valeurs
        dites = [p for p in parties if p in phrases]
        if not dites:
            return absences[parties[0]], message, valeurs
        return phrases[dites[0]], ' ; '.join(dites), valeurs
    role, gardees = None, []
    for fiche, nom in valeurs:
        d = sans_fiche.get(_ROLE_DE_LA_FICHE[fiche])
        if d and (c['code'] == 'ratio_dc_ac' or d['pose_meme']):
            d['valeurs'][nom] = None
            role = role or _ROLE_DE_LA_FICHE[fiche]
        else:
            gardees.append((fiche, nom))
    return (role, message, gardees) if role else (None, message, valeurs)


def _lignes_des_controles(controles, sans_fiche=None):
    """ACAL1539 — une ligne ``manque`` par PHRASE des contrôles électriques à régler, ``nombre`` = contrôles qui la
    servent : le MÊME compte que la pastille de « Prêt à envoyer ? ». Avec les ``[(code_fiche, nom)]`` qu'ils demandent.

    Un contrôle qui ne demande que des valeurs de fiche prend le code de la (première) fiche et les nomme, fiche
    par fiche, chacune une fois (même étape, même gravité, même compte).

    R42-11 (reste a) — deux contrôles qui disent la même phrase font UNE ligne : la cible du premier, la pire gravité.
    La phrase sans norme (``norme.MOTIF_SANS_NORME``, servie par le dossier, les câbles et la terre) se règle là
    qu'elle nomme, le choix de la norme des réglages de la société (``MOTIFS``) : aucun onglet de l'atelier ne la
    porte (``VerdictElectrique.jsx``).

    R42-11 (rejeu 7) — un contrôle absorbé par la ligne d'un matériel SANS fiche (``_absorber``) y compte."""
    from .rapport.champs_lisibles import motif_lisible

    lignes, demandees = {}, []
    for c in controles:
        if c['etat'] not in ('bloquant', 'a_regler'):
            continue
        code, message = c['code'], _message_du_controle(c)
        valeurs = _valeurs_du_controle(c)
        role, message, valeurs = _absorber(c, message, valeurs, sans_fiche or {})
        if role:
            demandees += valeurs
            sans_fiche[role]['nombre'] += 1
            sans_fiche[role]['gravite'] = _pire(sans_fiche[role]['gravite'], c['etat'])
            continue
        if valeurs:
            par_fiche = {}
            for fiche, nom in valeurs:
                par_fiche.setdefault(fiche, {})[nom] = None
            code = valeurs[0][0]
            message = _capitale(' ; '.join('fiche %s incomplète : %s' % (_DE[fiche], ', '.join(noms))
                                           for fiche, noms in par_fiche.items()))
            demandees += valeurs
        deja = lignes.get(message)
        if deja:
            deja['nombre'] += 1
            deja['gravite'] = 'bloquant' if 'bloquant' in (deja['gravite'], c['etat']) else deja['gravite']
            continue
        cible = {'onglet': c['cible']['onglet'], 'champ': c['cible']['champ']}
        motif, _etape, onglet, champ, _gravite = _classer(str(message))
        if motif == 'norme_absente':
            code, cible = motif, {'onglet': onglet, 'champ': champ}
        # Aucun nom de champ à l'écran : la phrase d'un contrôle passe par le dictionnaire unique (``motif_lisible``).
        lignes[message] = {'code': code, 'message': motif_lisible(message), 'etape': 'electrique', 'cible': cible,
                           'gravite': c['etat'], 'nombre': 1}
    return list(lignes.values()), demandees


def regrouper_manque(avertissements, controles_electriques=None, layout=None, materiel=None):
    """Les avertissements bruts → ``manque[]`` sans deux lignes de même
    (``code``, ``cible``, message) ; ``nombre`` = lignes IDENTIQUES fusionnées. Ordre de
    première apparition ; deux messages différents ne sont jamais fusionnés.

    ACAL1539 — ``controles_electriques`` (ceux de « Prêt à envoyer ? »)
    donnés : ils REMPLACENT les avertissements de l'étape Électrique.

    T4-U1-023 — ``layout`` donné et porteur d'obstacles ou de voisins hauts :
    « accès solaire absent » devient ``ombres_non_mesurees`` (à régler), avec
    la phrase qui les nomme — jamais « aucune ombre signalée » sur un toit
    dont on SAIT qu'il porte de l'ombre.

    R42-11 (reste c) — ``materiel`` donné (``resoudre_materiel``) : les lignes d'une fiche mènent à LA fiche du
    produit désigné (``_vers_la_fiche``)."""
    from .ombrage_chaines import motif_ombres_non_mesurees
    from .rapport.champs_lisibles import motif_lisible

    ombres = motif_ombres_non_mesurees(layout) if layout is not None else None
    materiel = materiel or {}
    sans_fiche = _materiel_sans_fiche(materiel)
    phrases = {d['avertissement'] for d in sans_fiche.values()}
    groupes, nommees = {}, set()
    for brut in avertissements or ():
        message = str(brut or '').strip()
        if not message or message in phrases:  # R42-11 (rejeu 7) — dite par la ligne du matériel sans fiche
            continue
        de_fiche = _lignes_de_fiche(message)
        if de_fiche:  # R41-24 — une ligne par valeur de fiche, nommée
            for code, nom, texte in de_fiche:
                d = sans_fiche.get(_ROLE_DE_LA_FICHE[code])
                nomme = _MODELE_NOMME.search(texte)
                if d and d['pose_meme'] and (not nomme or nomme.group(1) == d['designation']):
                    d['valeurs'][nom] = None
                    continue
                nommees.add((code, nom.lower()))
                cle = (code, _CIBLE_FICHE[1], _CIBLE_FICHE[2], texte)
                if cle in groupes:
                    groupes[cle]['nombre'] += 1
                    continue
                groupes[cle] = _ligne_de_fiche(code, texte, nom)
            continue
        code, etape, onglet, champ, gravite = _classer(message)
        if code == 'acces_solaire_absent' and ombres:
            code, message, gravite = 'ombres_non_mesurees', ombres, 'a_regler'
        if controles_electriques is not None and etape == 'electrique':
            continue
        # ACAL1623 — deux textes DIFFÉRENTS ne se fondent jamais en une ligne « × n » (la phrase du rendement
        # invraisemblable se perdait sous la première des « divers ») ; seuls des textes identiques se comptent.
        cle = (code, onglet, champ, message)
        if cle in groupes:
            groupes[cle]['nombre'] += 1
            continue
        groupes[cle] = {
            # Aucun nom de champ à l'écran : « FicheTechnique.xxx_pct » devient son libellé (dictionnaire unique).
            'code': code, 'message': motif_lisible(message), 'etape': etape,
            'cible': {'onglet': onglet, 'champ': champ},
            'gravite': gravite, 'nombre': 1,
        }
    # N6 (lot 11) - une simulation périmée sert aussi « la production n'est pas encore calculée » : une seule cause,
    # un seul point à régler (le rail d'avant la visite de Résultats disait 2, l'écran et le Verdict 1).
    if any(cle[0] == 'simulation_perimee' for cle in groupes):
        for cle in [cle for cle in groupes if cle[0] == 'production_non_simulee']:
            del groupes[cle]
    lignes, demandees = _lignes_des_controles(controles_electriques or (), sans_fiche)
    # ACAL2151 — une phrase qu'un contrôle électrique sert déjà ne se redit pas sous « divers » vers un autre onglet :
    # l'omission de la terre (« aucune chaîne calculée : la check-list de terre n'a pas d'objet ») est aussi la cause
    # du contrôle de la terre ; elle s'affichait deux fois, en minuscule puis en majuscule.
    dites = {_meme_phrase(ligne['message']) for ligne in lignes}
    for cle in [cle for cle, g in groupes.items() if _meme_phrase(g['message']) in dites]:
        del groupes[cle]
    # Un seul motif par SUJET : le contrôle bloquant « terre et protections » demande déjà de cocher la justification
    # de la terre existante ; l'avertissement d'information qui porte la même demande (« prise de terre non fournie
    # au marché … reste à cocher avant publication », code ``divers``) ne se répète pas, quelle que soit sa tournure.
    if any(ligne['code'] == 'terre_protections' and ligne['gravite'] == 'bloquant' for ligne in lignes):
        for cle in [cle for cle, g in groupes.items()
                    if g['code'] == 'divers' and _meme_phrase(g['message']).startswith(_SUJET_TERRE_A_COCHER)]:
            del groupes[cle]
    # R42-11 — chaque valeur qu'un contrôle demande et qu'aucun avertissement ne nomme : SA ligne de fiche, une fois
    # (la ligne « Fiche … à compléter » de l'écran les liste toutes, sous le nom du catalogue).
    for code, nom in demandees:
        if (code, nom.lower()) not in nommees:
            nommees.add((code, nom.lower()))
            groupes[(code, nom)] = _ligne_de_fiche(code, '%s %s' % (_capitale(nom), _DE[code]), nom)
    lignes += [_ligne_sans_fiche(role, d) for role, d in sans_fiche.items()] + list(groupes.values())
    _vers_la_fiche(lignes, materiel)
    return _sans_doublon(lignes)


#: Le sujet « justification de la terre existante » : début de la phrase d'avertissement (``electrique.py``).
_SUJET_TERRE_A_COCHER = "aucune prise de terre n'est vendue sur ce dossier"


def _meme_phrase(texte):
    """ACAL2151 — deux phrases qui ne diffèrent que par la casse ou les espaces disent la même chose."""
    return ' '.join(str(texte or '').split()).casefold()


def _sans_doublon(lignes):
    """Lot 69 — « Ce qui manque encore » ne sert jamais deux lignes identiques (même code, même étape, même cible, même
    phrase, une fois la phrase rendue lisible) : la première garde sa place, ``nombre`` additionne les
    lignes fondues."""
    vues, uniques = {}, []
    for ligne in lignes:
        cle = (ligne.get('code'), ligne.get('etape'), ligne.get('message'),
               tuple(sorted((k, str(v)) for k, v in (ligne.get('cible') or {}).items())))
        if cle in vues:
            vues[cle]['nombre'] = (vues[cle].get('nombre') or 0) + (ligne.get('nombre') or 0)
            continue
        vues[cle] = ligne
        uniques.append(ligne)
    return uniques


#: R42-11 (reste c) — le rôle du matériel dont une ligne de fiche nomme une valeur.
_ROLE_DE_LA_FICHE = {'fiche_panneau': 'module', 'fiche_onduleur': 'onduleur'}
_MODELE_NOMME = re.compile(r' « ([^»]+) »')
_SUJET_SANS_FICHE = {'module': 'Le panneau', 'onduleur': 'L’onduleur'}


def _materiel_sans_fiche(materiel):
    """R42-11 (rejeu 7) — le produit de la conception refusé faute de fiche technique, par rôle
    (``equipements.materiel_de_la_conception`` : ``sans_fiche``, un produit de la société du calepinage). Ses valeurs
    viennent du calcul quand le produit posé est le même, ou aucun (``pose_meme``)."""
    produits = materiel.get('produits') or {}
    return {role: {'produit_id': d['produit_id'], 'designation': d.get('designation') or '',
                   'avertissement': d.get('avertissement'), 'pose_meme': produits.get(role) in (None, d['produit_id']),
                   'valeurs': {}, 'nombre': 0, 'gravite': 'a_regler'}
            for role, d in (materiel.get('sans_fiche') or {}).items() if role in _FICHE and d.get('produit_id')}


def _ligne_sans_fiche(role, d):
    """R42-11 (rejeu 7) — UNE ligne pour un matériel sans fiche : il la dit, nomme chaque valeur une fois et mène à LA
    fiche du produit au catalogue (là où la fiche se crée, typée d'après son rôle de devis). Elle compte les
    contrôles qu'elle absorbe (le compte de la pastille) ; aucun : une ligne à titre d'information."""
    modele = ' « %s »' % d['designation'] if d['designation'] else ''
    valeurs = ' : %s' % ', '.join(d['valeurs']) if d['valeurs'] else ''
    champ = _cle_du_panneau(d['valeurs']) if role == 'module' else ''  # ACAL700 — la première de la fiche
    cible = {'onglet': 'materiel-electrique', 'champ': champ, 'produit_id': d['produit_id']}
    if d['designation']:
        cible['produit_nom'] = d['designation']
    etape, gravite, nombre = ('electrique', d['gravite'], d['nombre']) if d['nombre'] else ('resultats', 'info', 1)
    return {'code': _FICHE[role][0], 'message': "%s%s n'a pas encore de fiche technique — à compléter dans le "
                                                "catalogue%s" % (_SUJET_SANS_FICHE[role], modele, valeurs),
            'etape': etape, 'cible': cible, 'gravite': gravite, 'nombre': nombre}


def _vers_la_fiche(lignes, materiel):
    """R42-11 (reste c) — « Compléter la fiche … dans le catalogue » ouvrait la liste du catalogue, pas LA fiche. Le
    produit DÉSIGNÉ du rôle (``materiel['produits']`` de ``electrique.resoudre_materiel``, lu par
    ``get_produit_scoped`` : un produit de la société du calepinage, jamais d'une autre) entre dans la cible des
    lignes de sa fiche : ``produit_id`` et ``produit_nom`` (« Marque Nom », jamais un prix). Clés ABSENTES quand le
    serveur ne le connaît pas, ou quand la ligne nomme un AUTRE modèle (un pan d'un autre panneau) : le lien reste
    le catalogue."""
    produits, noms = materiel.get('produits') or {}, materiel.get('designations') or {}
    for ligne in lignes:
        cle = ligne.pop('cle_de_fiche', '')
        role = _ROLE_DE_LA_FICHE.get(ligne['code'])
        if 'produit_id' in ligne['cible']:  # R42-11 (rejeu 7) — le produit sans fiche, déjà le sien
            continue
        produit = produits.get(role) if role else None
        nomme = _MODELE_NOMME.search(str(ligne['message']))
        if not produit or (nomme and nomme.group(1) != noms.get(role)):
            continue
        ligne['cible']['produit_id'] = produit
        if cle:  # ACAL700 — la valeur sur laquelle la fiche du produit s'ouvre
            ligne['cible']['champ'] = cle
        if noms.get(role):
            ligne['cible']['produit_nom'] = noms[role]


def _etapes_du_parcours(*, toit_fait, modules, verdict, simule, perime,
                        devis_lie, electrique_a_regler=0, pompage=False):
    """Les cinq états, d'après des faits déjà lus (fonction PURE)."""
    panneaux_faits = bool(modules) and modules > 0
    panneaux = 'fait' if (toit_fait and panneaux_faits) else 'a_faire'
    if not panneaux_faits:
        electrique = 'a_faire'
    elif pompage:
        # Lot 11 - un pompage n'a ni onduleur ni chaines MPPT : le verdict d'onduleur n'existe pas (« indetermine »
        # n'est pas « en cours »). Seuls des points a regler (``controles_electriques`` rend ``[]``) la gardent ouverte.
        # P99-06 - ni onduleur ni batterie : sans devis, rien n'est « fait » ici (il se regle au devis).
        electrique = 'en_cours' if electrique_a_regler else ('fait' if devis_lie else 'a_faire')
    elif verdict in ('conforme', 'alerte') and not electrique_a_regler:
        # Lot 11 - des points a regler : jamais « fait ».
        electrique = 'fait'
    elif verdict == 'bloquant':
        electrique = 'bloque'
    else:
        electrique = 'en_cours'
    if perime:
        resultats = 'en_cours'
    elif simule:
        resultats = 'fait'
    else:
        resultats = 'a_faire'
    if devis_lie:
        documents = 'fait'
    else:
        documents = 'en_cours' if resultats == 'fait' else 'a_faire'
    etats = {'toit': 'fait' if toit_fait else 'a_faire', 'panneaux': panneaux,
             'electrique': electrique, 'resultats': resultats,
             'documents': documents}
    return [{'cle': cle, 'etat': etats[cle]} for cle in ETAPES]


def _porte_un_champ_au_sol(layout):
    surfaces = layout.get('poseSurfaces') if isinstance(layout, dict) else None
    return any(isinstance(s, dict) and s.get('kind', 'sol') == 'sol'
               for s in surfaces or ())


def etat_du_parcours(calepinage):
    """``{etapes, manque}`` — la forme exacte du contrat ACAL386."""
    from ..selectors import resultat_servi
    from .electrique import TemperaturesInvalides, evaluation_electrique
    from .layout import layout_decrit_une_geometrie

    servi = resultat_servi(calepinage)
    pose = servi.get('pose') if isinstance(servi.get('pose'), dict) else {}
    modules = pose.get('total_modules')
    modules = modules if isinstance(modules, (int, float)) else 0
    from .pret_a_envoyer import _pompage

    pompage = _pompage(calepinage)
    verdict = 'indetermine'
    if modules > 0 and not pompage:  # Lot 11 - pas d'onduleur a evaluer pour un pompage
        try:
            verdict = evaluation_electrique(calepinage).get(
                'verdict', 'indetermine')
        except TemperaturesInvalides:
            verdict = 'indetermine'
    from .pret_a_envoyer import (
        _rapport, agreger, controle_compatibilite, controles_electriques,
    )

    materiel = {}

    def _materiel_des_controles(lu):
        # R42-11 (reste c) — le matériel du rapport que les contrôles viennent de lire (mémoire d'``agreger``) :
        # aucun calcul de plus ; un pompage n'en lit aucun.
        if not pompage:
            materiel.update(_rapport(lu)[2] or {})
        absents = materiel.get('absents') or ()
        if absents:
            # R42-11 (rejeu 7) — le produit que la conception retient SANS fiche n'est pas servi par le rapport (le
            # module posé sert en attendant) : sa ligne mène à SA fiche. Lu seulement quand son absence est dite.
            from .equipements import materiel_de_la_conception

            materiel['sans_fiche'] = {
                role: d for role, d in (materiel_de_la_conception(lu).get('sans_fiche') or {}).items()
                if d.get('avertissement') in absents}
        return []

    controles = agreger(calepinage, (controles_electriques, controle_compatibilite,
                                     _materiel_des_controles))['controles']

    etapes = _etapes_du_parcours(
        # P99-06 - un champ au sol (surface de pose) vaut un toit dessine.
        toit_fait=layout_decrit_une_geometrie(
            getattr(calepinage, 'roof_layout', None))
        or _porte_un_champ_au_sol(getattr(calepinage, 'roof_layout', None)),
        modules=modules, verdict=verdict, simule=bool(servi.get('simule')),
        perime=bool(servi.get('simulation_perimee')),
        devis_lie=getattr(calepinage, 'devis_id', None) is not None,
        pompage=pompage,
        electrique_a_regler=sum(
            1 for c in controles if c['etat'] in ('bloquant', 'a_regler')))
    # ACAL1539 — l'étape Électrique compte les lignes de la pastille (mêmes
    # producteurs que ``?etape=electrique`` de « Prêt à envoyer ? »).
    from .ombrage_chaines import motif_ombres_non_mesurees

    layout = getattr(calepinage, 'roof_layout', None) or {}
    return {'etapes': etapes,
            # OMB-PROCHES — des objets hauts sont posés : leur ombre reste à compter tant qu'aucun taux simulé
            # n'est servi, même avant toute simulation (aucun avertissement n'en parle encore).
            'ombres_a_compter': motif_ombres_non_mesurees(layout) is not None,
            'manque': regrouper_manque(
                servi.get('avertissements'), controles_electriques=controles,
                layout=layout, materiel=materiel)}
