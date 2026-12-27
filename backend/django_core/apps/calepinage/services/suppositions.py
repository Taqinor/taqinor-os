"""ACAL980 — « Ce qui est supposé » : chaque repli CACHÉ du moteur, nommé.

``parametres_cles.py::registre`` annonce « aucun forfait », mais deux replis
restent silencieux dans ``GET resultat/`` : la longueur de chaîne de dossier
(``core.calepinage.electrique.MODULES_PAR_CHAINE``, prise quand les fiches ne
permettent pas de calculer la fenêtre de tension) et l'allée technique par
défaut du moteur (``core.calepinage.types.Parametres.allee_m``, prise quand la
société n'a rien réglé). Chaque entrée de ``suppose[]`` dit le repli, sa valeur
(LUE des constantes du moteur, jamais recopiée ici) et le champ à renseigner.
Aucun repli ⇒ liste vide. ACAL1608 (décision du 15/12/2026) : la consommation
tirée de la facture du lead, faute de saisie dans l'atelier, y est dite avec le
champ de la fiche d'où elle vient (:func:`supposition_conso_du_lead`). Décision
du 15/12/2026 : l'onduleur CHOISI dans l'atelier, avec lequel la production est
calculée, y est nommé quand une option du devis en porte un autre
(:func:`_supposition_onduleur_de_l_atelier`). Ce que ce module rend à ``resultat_calepinage`` est HACHÉ par
l'empreinte des documents remis : une phrase ou un lien corrigé se pose à la LECTURE, par la vue
(:func:`avec_phrases_justes`). Lot 69 : l'onduleur seulement PROPOSÉ par le calcul
(rien n'est désigné à l'étape Électrique) y est nommé avec l'étape où le fixer
(:func:`_supposition_onduleur_propose`).
"""
from __future__ import annotations

import dataclasses

from core.calepinage.lieux_atelier import lieu_affiner_consommation
from core.calepinage.types import Parametres

from .degagements import SECTION, allee_technique

__all__ = ['avec_consommation_a_renseigner', 'avec_part_de_la_consommation', 'avec_phrases_justes',
           'liste_des_suppositions', 'reference_de_longueur', 'repli_longueur_dossier', 'supposition_conso_du_lead',
           'suppositions_de_l_onduleur']

CHAMP_FICHES = 'fiche technique du module et de l\'onduleur'
CHAMP_ALLEE = ("panneau Allées de l'atelier (largeur de l'allée technique)")
# ACAL1630 (revue) — OÙ renseigner chaque champ : la même forme que `a_renseigner.lignes[].cible` (lue par
# `lienManque`) ; les allées ont leur propre écran des réglages de la société.
CIBLE_FICHES = {'onglet': 'fiches'}
CIBLE_ALLEE = {'onglet': 'reglages', 'champ': 'allees'}
# Critique O (A3) — les constats de production portent aussi leur lien : l'onduleur se choisit à l'étape
# Électrique (la même cible que le contrôle « Matériel électrique » de « Prêt à envoyer ? ») ; la facture du
# lead se lit sur la fiche du lead (`lead` : son id, que `lienManque` mène à `/crm/leads/<id>`).
CIBLE_ONDULEUR_ATELIER = {'etape': 'electrique', 'onglet': 'materiel-electrique', 'champ': ''}


def _cible_fiche_du_lead(lead_id, champ='facture'):
    """La cible de la fiche du lead ``lead_id`` (``None`` sans lead : aucun lien inventé)."""
    return {'lead': lead_id, 'champ': champ} if lead_id else None


def reference_de_longueur(calepinage):
    """ACAL2014 — la longueur de chaîne de RÉFÉRENCE : pour un dossier d'appel
    d'offres, la longueur de son cahier des charges (``core.calepinage.electrique.
    MODULES_PAR_CHAINE``, lue sur ce chemin SEUL) ; sinon celle de la conception
    courante (``equipements.materiel_de_la_conception``), ou ``None``."""
    if getattr(calepinage, 'appel_offre_id', None):
        from core.calepinage.electrique import MODULES_PAR_CHAINE
        return MODULES_PAR_CHAINE
    from .equipements import materiel_de_la_conception
    return materiel_de_la_conception(calepinage).get('longueur')


def repli_longueur_dossier(dossier, origine):
    """La longueur de chaîne retenue quand les fiches ne permettent pas de
    calculer la fenêtre de tension (``longueur_chaine``, CAL170) : la longueur
    de référence (``reference_de_longueur``), ou ``None`` quand il n'y en a pas
    (ACAL2014 : jamais la constante d'appel d'offres pour un lead)."""
    # Lot 22 (ACAL1648) — en mots de métier : ce qui manque, la longueur par défaut « à confirmer ».
    detail = ("Longueur des chaînes par défaut : %d modules, à confirmer — la fiche du module et celle de "
              "l'onduleur ne permettent pas encore de la vérifier" % dossier if dossier else
              "Longueur des chaînes à confirmer : la fiche du module et celle de l'onduleur ne permettent "
              "pas encore de la vérifier — complétez-les")
    return {
        'longueur': dossier or None,
        'origine': origine,
        'detail': detail,
        'longueur_dossier': dossier or None,
        'ecart': None,
        'hors_tolerance': False,
        'par_pan': {},
    }


def _allee_du_moteur():
    """L'allée par défaut du moteur, lue sur le champ de ``Parametres``."""
    champs = {champ.name: champ for champ in dataclasses.fields(Parametres)}
    return champs['allee_m'].default


def _libelle_longueur(valeur, manquantes):
    """ACAL1648 — la ligne en mots de métier : ce qui manque (l'onduleur, ou la fiche
    du module), puis la longueur par défaut « à confirmer » ; ``manquantes`` =
    ``Conception.manquantes`` (préfixes « module : » / « onduleur : »)."""
    module = any(str(m).startswith('module') for m in manquantes or ())
    onduleur = any(str(m).startswith('onduleur') for m in manquantes or ())
    if not (module or onduleur):
        return None
    action = ("Complétez la fiche du module" if module else "Choisissez l'onduleur")
    defaut = " (%d modules par défaut, à confirmer)" % valeur if valeur else ''
    return "%s pour vérifier la longueur des chaînes%s" % (action, defaut)


def liste_des_suppositions(longueur, societe, origine_dossier, manquantes=()):
    """``[{code, libelle, valeur, champ, cible}]`` — un repli caché par entrée.

    ``manquantes`` : ce que la conception dit manquer (ACAL1648).
    ``longueur`` : le dictionnaire ``longueur_chaine`` ; ``societe`` : les
    réglages société ; ``origine_dossier`` : l'origine qui marque le repli.
    """
    suppose = []
    if (longueur or {}).get('origine') == origine_dossier:
        valeur = (longueur or {}).get('longueur')  # ACAL2014 — la longueur retenue, jamais la constante
        suppose.append({
            'code': 'longueur_chaine_dossier',
            'libelle': _libelle_longueur(valeur, manquantes) or (
                        "%d modules par chaîne (longueur retenue au dossier : fiche du module ou de "
                        "l'onduleur incomplète)" % valeur if valeur else
                        "longueur de chaîne non calculée (fiche du module ou de l'onduleur incomplète)"),
            'valeur': valeur, 'champ': CHAMP_FICHES,
            'cible': dict(CIBLE_FICHES)})
    if allee_technique((societe or {}).get(SECTION))[0] is None:
        allee = _allee_du_moteur()
        suppose.append({
            'code': 'allee_par_defaut',
            'libelle': "allée technique de %s m (valeur du moteur : rien "
                       "n'est réglé)" % ('%.2f' % allee).replace('.', ','),
            'valeur': allee, 'champ': CHAMP_ALLEE,
            'cible': dict(CIBLE_ALLEE)})
    return suppose


def supposition_conso_du_lead(consommation, calepinage):
    """ACAL1608 — ``[entrée]`` quand la simulation a pris la facture du lead (origine
    ``facture_lead`` : rien n'est saisi dans l'atelier), sinon ``[]``. ``valeur`` : les kWh de
    base par an que la simulation a RÉELLEMENT employés ; ``champ`` : le champ de la fiche du lead."""
    if (consommation or {}).get('courbe_origine') != 'facture_lead':
        return []
    from .consommation import CHAMP_KWH_DECLARE, _lire_lead, champ_facture_du_lead

    lead_id = getattr(calepinage, 'lead_id', None)
    lead = _lire_lead(calepinage.company, lead_id) if lead_id else None
    champ = champ_facture_du_lead(lead, calepinage.company) if lead is not None else 'fiche du lead'
    # Relecture « reprises-o », B3 — les kWh DÉCLARÉS sur la fiche servent : la phrase le dit.
    source = ('consommation déclarée sur la fiche du lead' if champ == CHAMP_KWH_DECLARE
              else 'consommation tirée de la facture du lead')
    return [{
        'code': 'consommation_facture_lead',
        'libelle': (source + " (rien n'est saisi dans l'atelier : "
                    "affinez-la dans %s)" % CHAMP_CONSO_ATELIER),
        'valeur': consommation.get('total_base_kwh'),
        'champ': champ,
        'cible': _cible_fiche_du_lead(lead_id)}]


#: R104-4 / R104-6 — pourquoi la part de la consommation manque (contrat ``consommation_a_renseigner``).
_NON_CALCULES = " : la part couverte, l'autoconsommation et le surplus ne sont pas calculés."
RAISON_SANS_LEAD = "Aucune consommation n'est connue pour ce calepinage" + _NON_CALCULES
RAISON_FICHE_VIDE = 'La fiche du lead ne donne ni facture ni consommation' + _NON_CALCULES
RAISON_FICHE_NON_LUE = "La simulation n'a tiré aucune consommation en kWh de la fiche du lead" + _NON_CALCULES
RAISON_NON_SERVIE = 'Part couverte, autoconsommation et surplus non servis par cette simulation.'
RAISON_HORS_RESEAU = ("Installation hors réseau : rien n'est échangé avec le réseau, il n'y a donc ni autoconsommation "
                      'ni surplus à calculer.')
RAISON_SANS_PRODUCTION = ("La simulation n'a pas de production heure par heure à comparer à la consommation"
                          + _NON_CALCULES)
#: Sans lead, l'endroit de l'atelier où la consommation se saisit (aucune cible servie ne l'ouvre).
CHAMP_CONSO_ATELIER = lieu_affiner_consommation()


def _champ_de_la_consommation(calepinage):
    """``(raison, champ, cible)`` d'une consommation inconnue. Une fiche qui porte déjà une facture n'en redemande
    pas une : le kWh déclaré, qui passe avant elle (:func:`consommation.champ_facture_du_lead`), la débloque."""
    from .consommation import CHAMP_KWH_DECLARE, _lire_lead, _sans_chiffre, champ_facture_du_lead

    lead_id = getattr(calepinage, 'lead_id', None)
    lead = _lire_lead(calepinage.company, lead_id) if lead_id else None
    if lead is None:
        return RAISON_SANS_LEAD, CHAMP_CONSO_ATELIER, None
    if _sans_chiffre(lead):
        return RAISON_FICHE_VIDE, champ_facture_du_lead(lead), _cible_fiche_du_lead(lead_id)
    if champ_facture_du_lead(lead, calepinage.company) == CHAMP_KWH_DECLARE:
        return RAISON_FICHE_NON_LUE, None, None
    # La cible vise le champ NOMMÉ : la facture est déjà saisie, on ouvre la fiche sur le kWh mensuel déclaré.
    return RAISON_FICHE_NON_LUE, CHAMP_KWH_DECLARE, _cible_fiche_du_lead(lead_id, 'conso_mensuelle_kwh')


def avec_consommation_a_renseigner(servi, calepinage):
    """R104-4 / R104-6 — ``servi`` (``GET resultat/``) avec ``consommation_a_renseigner`` ``{raison, champ, cible}``
    quand une simulation est servie sans la part de la consommation ; ``servi`` inchangé sinon. Posée à la LECTURE
    par la vue seule : ni résultat rangé, ni empreinte changée. ``autoconsommation.motif_absence`` n'est pas touché."""
    from .etapes.autoconsommation import MOTIF_HORS_RESEAU, MOTIF_SANS_PRODUCTION
    from .rapport.champs_lisibles import motif_lisible

    bloc = servi.get('autoconsommation')
    taux = (bloc or {}).get('taux_couverture')
    if not servi.get('simule') or (isinstance(taux, (int, float)) and not isinstance(taux, bool)):
        return servi
    motif = str((bloc or {}).get('motif_absence') or '').strip()
    champ = cible = None
    if not bloc:
        raison = RAISON_NON_SERVIE
    elif motif == MOTIF_HORS_RESEAU:
        raison = RAISON_HORS_RESEAU
    elif not servi.get('consommation'):
        raison, champ, cible = _champ_de_la_consommation(calepinage)
    elif motif == MOTIF_SANS_PRODUCTION:
        raison = RAISON_SANS_PRODUCTION
    else:
        raison = motif_lisible(motif) or RAISON_NON_SERVIE
    return dict(servi, consommation_a_renseigner={'raison': raison, 'champ': champ, 'cible': cible})


#: Lot 90 — « Pourquoi ce chiffre ? » de la part lue sur les énergies de la pose simulée.
DEFINITION_PART = ('Part de la consommation = énergie solaire consommée sur place (%s kWh par an) ÷ consommation '
                   '(%s kWh par an), les deux énergies de la simulation heure par heure de cette pose.')


def avec_part_de_la_consommation(servi):
    """Lot 90 — ``servi`` avec ``autoconsommation.part_consommation`` (0..1, et sa ``part_definition``) : les kWh
    autoconsommés ÷ les kWh consommés PUBLIÉS dans le même bloc. ``taux_couverture`` reste le taux de la conception du
    lead (ACAL2024 : batterie, marché professionnel), un autre calcul : écrit « de votre consommation » à côté des
    énergies de la simulation, il les contredisait (99 % pour 4 718 kWh sur 5 856). Clé absente quand le taux servi
    est déjà celui de ces énergies, ou quand l'une manque. Posée à la LECTURE par la vue : aucune empreinte ne bouge."""
    from .diagramme_pertes import kwh_entiers
    from .etapes.autoconsommation import TAUX_DE_LA_CONCEPTION, _taux_des_energies

    bloc = servi.get('autoconsommation')
    if not isinstance(bloc, dict) or bloc.get('taux_source') != TAUX_DE_LA_CONCEPTION:
        return servi
    energie = bloc.get('energie')
    taux = _taux_des_energies(energie)
    if taux is None or not energie['consommation_kwh'] > 0:
        return servi
    definition = DEFINITION_PART % tuple(kwh_entiers(energie[cle]) for cle in ('autoconsomme_kwh', 'consommation_kwh'))
    return dict(servi, autoconsommation=dict(bloc, part_consommation=taux[1], part_definition=definition))


#: Le champ où l'onduleur de la production se choisit (étape Électrique de l'atelier).
CHAMP_ONDULEUR_ATELIER = "étape Électrique de l'atelier (onduleur)"


def _onduleurs_des_options(conception):
    """``(option, produit, « (« désignation ») » ou vide)`` de chaque option qui porte un onduleur."""
    from .equipements import _designation_gardee

    for option, valeurs in (conception.get('valeurs') or {}).items():
        valeurs = valeurs if isinstance(valeurs, dict) else {}
        produit = (valeurs.get('onduleur_produit') or {}).get('valeur')
        if produit in (None, ''):
            continue
        nom = _designation_gardee(valeurs, 'onduleur', produit)
        yield option, produit, " (« %s »)" % nom if nom else ''


def _libelle_d_option(option):
    from .devis_apercu import LIBELLE_OPTION

    return str(LIBELLE_OPTION.get(option) or option).lower()


def _phrase_du_devis(option, nom):
    return "l'option %s du devis porte un autre onduleur%s" % (_libelle_d_option(option), nom)


def _onduleur_dit_juste(entree, calepinage):
    """N3 — « du devis » ne se dit que d'une option dont un devis du dossier porte cet onduleur ; pour les
    autres, la phrase nomme la conception calculée qui le propose."""
    from .devis_retenu import conception_du_calepinage
    from .ecart_devis import _devis_du_dossier

    lignes = _devis_du_dossier(calepinage)[1]
    libelle = entree['libelle']
    for option, produit, nom in _onduleurs_des_options(conception_du_calepinage(calepinage) or {}):
        porte = any(ligne['element'] == 'onduleur' and ligne['produit'] == produit
                    and ligne['variante'] in ('', option) for ligne in lignes)
        if not porte:
            libelle = libelle.replace(
                _phrase_du_devis(option, nom),
                "la conception calculée pour ce %s propose un autre onduleur pour l'option %s%s" % (
                    'lead' if calepinage.lead_id else 'calepinage', _libelle_d_option(option), nom))
    return dict(entree, libelle=libelle)


def _cible_dite_juste(entree, calepinage):
    """kWh déclarés nommés : le lien ouvre ce champ de la fiche du lead, pas la facture."""
    from .consommation import CHAMP_KWH_DECLARE

    if entree.get('champ') != CHAMP_KWH_DECLARE or not entree.get('cible'):
        return entree
    return dict(entree, cible=_cible_fiche_du_lead(calepinage.lead_id, 'conso_mensuelle_kwh'))


#: Ce qui se corrige à la lecture, par code d'entrée de ``suppose[]``.
_DITES_JUSTES = {'onduleur_de_l_atelier': _onduleur_dit_juste, 'consommation_facture_lead': _cible_dite_juste}


#: Lot 90, A21 — l'onglet de l'étape Toit où se saisit la puissance du module d'une surface (la façade n'en a pas).
CIBLES_PUISSANCE_SURFACE = {'sol': {'onglet': 'terrain', 'champ': 'cal-terrain-puissanceWc'},
                            'ombriere': {'onglet': 'ombriere', 'champ': 'cal-ombriere-puissanceWc'}}


def _suppositions_des_surfaces(servi, layout):
    """Lot 90, A21 — une entrée par surface de pose qui porte des modules sans « Module — puissance (Wc) » : son kWc
    (``pose.pans[]``) est compté au module désigné du calepinage, et le devis la refuse. Rien quand aucun kWc n'est
    compté : l'absence est déjà dite."""
    from apps.ventes.services import pans_du_document
    from core.calepinage.pans_poses import nom_ecran_de_surface

    comptes = {pan.get('cle'): pan for pan in (servi.get('pose') or {}).get('pans') or () if isinstance(pan, dict)}
    entrees = []
    for pan in pans_du_document(layout) if isinstance(layout, dict) else ():
        kwc = (comptes.get(pan['cle']) or {}).get('kwc')
        if pan['kind'] == 'toit' or not pan['modules'] or pan.get('module_wc') or not kwc:
            continue
        nom, onglet = nom_ecran_de_surface(pan['kind'])
        puissance = round(kwc * 1000.0 / pan['modules'], 1)
        entrees.append({
            'code': 'puissance_module_surface',
            'libelle': '%s « %s » : puissance du module non renseignée, %s Wc supposés (le module désigné) pour ses %d '
                       'modules' % (nom, pan['libelle'], ('%g' % puissance).replace('.', ','), pan['modules']),
            'valeur': puissance,
            'champ': 'Module — puissance (Wc)%s' % (',' + onglet if onglet else ''),
            'cible': dict(CIBLES_PUISSANCE_SURFACE[pan['kind']]) if pan['kind'] in CIBLES_PUISSANCE_SURFACE else None})
    return entrees


def avec_phrases_justes(servi, calepinage, layout=None):
    """``servi`` avec ``suppose[]`` tel qu'il se LIT, puissances de module supposées comprises (``layout`` : la pose
    servie quand ce n'est pas celle du calepinage, une variante). Posé par la vue seule, sur sa réponse : ni résultat
    rangé, ni empreinte changée (``empreinte_livrable`` hache ``suppose`` en entier)."""
    suppose = servi.get('suppose') or []
    justes = [_DITES_JUSTES[entree['code']](entree, calepinage) if entree.get('code') in _DITES_JUSTES else entree
              for entree in suppose]
    pose = getattr(calepinage, 'roof_layout', None) if layout is None else layout
    justes += _suppositions_des_surfaces(servi, pose)
    return servi if justes == suppose else dict(servi, suppose=justes)


def _supposition_onduleur_de_l_atelier(materiel, calepinage):
    """Décision du fondateur du 15/12/2026 — ``[entrée]`` quand l'onduleur de la production est
    CELUI CHOISI dans l'atelier (``electrique.resoudre_materiel`` : provenance ``explicite``, la
    désignation de l'étape Électrique passe avant l'option du moteur) ET qu'une option de la
    conception courante en porte un autre ; sinon ``[]`` (aucun choix dans l'atelier : la
    production suit l'option retenue, comme avant). ``valeur`` : la désignation de l'onduleur de
    l'atelier ; le libellé nomme, option par option, l'onduleur différent que le devis porte."""
    from .devis_retenu import conception_du_calepinage
    from .electrique import PROVENANCE_EXPLICITE

    materiel = materiel or {}
    if (materiel.get('provenances') or {}).get('onduleur') != PROVENANCE_EXPLICITE:
        return []
    choisi = (materiel.get('produits') or {}).get('onduleur')
    conception = conception_du_calepinage(calepinage) if calepinage is not None else None
    if choisi is None or not conception or conception.get('etat') != 'complet':
        return []
    autres = [_phrase_du_devis(option, nom)
              for option, produit, nom in _onduleurs_des_options(conception) if produit != choisi]
    if not autres:
        return []
    designation = str((materiel.get('designations') or {}).get('onduleur') or '').strip()
    return [{
        'code': 'onduleur_de_l_atelier',
        'libelle': "production calculée avec l'onduleur choisi dans l'atelier%s ; %s" % (
            " (« %s »)" % designation if designation else '', ' ; '.join(autres)),
        'valeur': designation or None,
        'champ': CHAMP_ONDULEUR_ATELIER,
        'cible': dict(CIBLE_ONDULEUR_ATELIER)}]


#: Lot 69 — la phrase de l'onduleur PROPOSÉ par le calcul (contrat ``lot69_onduleur_propose``).
LIBELLE_ONDULEUR_PROPOSE = ("Onduleur proposé par le calcul : %s — désignez-le à l'étape Électrique "
                            "pour le fixer")


def _supposition_onduleur_propose(materiel):
    """Lot 69 (règle du fondateur : ce qu'un calcul suppose est dit, avec le champ où le fixer) — ``[entrée]``
    quand la production est calculée avec un onduleur que personne n'a désigné : ``resoudre_materiel`` le
    sert avec une provenance ni nulle ni ``explicite`` (le même prédicat que le contrôle « Proposé par le
    calcul » de « Prêt à envoyer ? ») ; sinon ``[]`` (onduleur désigné, ou aucun onduleur : micro-onduleurs,
    pompage, rien de lu). ``valeur`` : sa désignation (marque et modèle)."""
    from .electrique import PROVENANCE_EXPLICITE

    materiel = materiel or {}
    provenance = (materiel.get('provenances') or {}).get('onduleur')
    if provenance in (None, PROVENANCE_EXPLICITE) or (materiel.get('produits') or {}).get('onduleur') is None:
        return []
    designation = str((materiel.get('designations') or {}).get('onduleur') or '').strip()
    if not designation:
        return []
    return [{
        'code': 'onduleur_propose',
        'libelle': LIBELLE_ONDULEUR_PROPOSE % designation,
        'valeur': designation,
        'champ': CHAMP_ONDULEUR_ATELIER,
        'cible': dict(CIBLE_ONDULEUR_ATELIER)}]


def suppositions_de_l_onduleur(materiel, calepinage):
    """Ce que le calcul suppose de l'onduleur : celui de l'atelier (décision du 15/12/2026) puis,
    lot 69, celui que le calcul a seulement proposé (:func:`_supposition_onduleur_propose`)."""
    return _supposition_onduleur_de_l_atelier(materiel, calepinage) + _supposition_onduleur_propose(materiel)
