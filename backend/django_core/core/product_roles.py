"""STKCAT21 — LE VOCABULAIRE DE RÔLES DE DEVIS, DÉCLARÉ UNE SEULE FOIS.

POURQUOI CE MODULE EXISTE (audit L3 stock ↔ CRM ↔ devis du 16/09/2026)
----------------------------------------------------------------------
Le rôle d'un produit dans un devis (« panneau », « batterie », « structure »…)
n'était NULLE PART une donnée : il était RE-DEVINÉ à chaque lecture, à partir
de mots-clés du NOM, par quatre classifieurs séparés. Un produit réel nommé
« Pergola alu » n'était donc reconnu par aucun d'eux — le défaut fondateur
« Pergola introuvable ».

STKCAT21 ajoute la donnée manquante (``stock.Produit.role_devis``) et, avec
elle, un ORDRE DE LECTURE explicite :

    1. le rôle DÉCLARÉ sur la fiche produit   → source ``'declare'``
    2. la famille de sa CATÉGORIE, quand elle est sans ambiguïté
                                              → source ``'categorie'``
    3. les MOTS-CLÉS du nom (le classifieur historique, injecté)
                                              → source ``'nom'``
    4. rien                                   → ``(None, None)``

Les mots-clés ne DISPARAISSENT jamais : ils deviennent un REPLI PERMANENT.
C'est exactement la discipline de ``stock.selectors.specs_solaire_produit``
(champ déclaré d'abord — ``fiche.type_fiche`` —, mots-clés du nom ensuite).

POURQUOI DANS ``core`` ET PAS DANS ``apps/ventes``
-------------------------------------------------
Le même tuple de rôles doit être lu par ``apps.ventes.models``
(``ROLES_AUTO_COMPOSITION``, qui AUTORISE un rôle dans ``ParametresGammes``)
ET par ``apps.stock.models`` (les ``choices`` du nouveau champ). Or
``apps.stock`` n'a pas le droit d'importer ``apps.ventes`` (frontière
inter-app, CLAUDE.md, verrouillée par ``.importlinter``). Une COPIE de plus
serait un cinquième miroir à tenir à la main — la cause exacte du défaut
``onduleur_offgrid`` que ``scripts/check_roles_mirror.py`` a attrapé. Le tuple
vit donc ici : ``core`` est la couche de FONDATION que toutes les apps peuvent
importer vers le bas.

``core`` N'IMPORTE RIEN DE ``apps.*`` — ni Django, ni modèle, ni réglage. Le
classifieur par mots-clés, qui vit côté ``ventes``, est donc INJECTÉ en
paramètre (``classer_nom``), jamais importé. Ce module reste du Python pur :
il se teste et s'exécute sans base ni settings.

STKCAT22 y a ajouté la TABLE DE RECONNAISSANCE « PANNEAU » (voir plus bas) :
même motif, même raison — trois lecteurs répondaient trois choses différentes
sur la même désignation.
"""
from __future__ import annotations

import re

#: LE vocabulaire de rôles de composition/devis. Copie DÉPLACÉE (et non
#: dupliquée) de l'ancien littéral ``apps.ventes.models.ROLES_AUTO_COMPOSITION``
#: — MÊMES valeurs, MÊME ordre, au caractère près : ``ordonner_par_role`` et
#: ``ParametresGammes.ordre_lignes`` s'appuient sur ce rang.
#:
#: ``structure`` est le rôle GÉNÉRIQUE (STKCAT2) ; ``structure_acier`` et
#: ``structure_alu`` sont des ALIAS DÉPRÉCIÉS CONSERVÉS POUR TOUJOURS (un
#: réglage ``ParametresGammes`` enregistré hier reste accepté tel quel).
ROLES_DEVIS = (
    'onduleur_reseau', 'onduleur_hybride', 'onduleur_offgrid', 'panneau',
    'batterie',
    # ``structure`` d'abord (rôle générique), puis ses deux alias dépréciés —
    # rang EXPLICITE et voisin, jamais le rang « inconnu = dernier » de
    # ``ordonner_par_role``.
    'structure',
    'structure_acier',  # déprécié (alias conservé) — voir STKCAT2
    'structure_alu',    # déprécié (alias conservé) — voir STKCAT2
    'socle', 'cable_dc', 'cable_terre',
    'smart_meter', 'wifi_dongle', 'accessoires', 'tableau', 'installation',
    'transport', 'suivi',
)

#: AMOT119 — rôles d'ONDULEUR du devis, DÉRIVÉS de ``ROLES_DEVIS`` (aucun
#: nouveau littéral) : réseau, hybride ET hors réseau, jamais un sous-ensemble
#: recopié à la main (C-AMOT-VER4-010/011 : ``onduleur_offgrid`` oublié).
ROLES_ONDULEUR_DEVIS = tuple(r for r in ROLES_DEVIS if r.startswith('onduleur_'))


def est_onduleur_devis(role) -> bool:
    """AMOT119 — vrai si ``role`` est un rôle d'onduleur du devis."""
    return role in ROLES_ONDULEUR_DEVIS


#: AGR100 (Groupe AGR) — vocabulaire de rôles POMPAGE, DISTINCT de
#: ``ROLES_DEVIS`` : l'arbitrage écrit ci-dessus (« pompe / variateur → PAS DE
#: RÔLE DE DEVIS ») est RESPECTÉ, pas révisé. Aucun rôle résidentiel n'est
#: ajouté, ``FAMILLE_VERS_ROLE`` reste inchangé. Les quatre derniers rôles
#: (``installation_pompage`` … ``cloture``) servent les SKU semés par AGR620.
ROLES_POMPAGE = (
    'pompe', 'variateur_pompage', 'afficheur_variateur', 'structure_sol',
    'cable_dc', 'cable_descente', 'protection_dc', 'sonde_niveau',
    'compteur_eau', 'colonne_refoulement', 'clapet', 'tuyauterie', 'bassin',
    'installation_pompage', 'entretien_pompage', 'antivol', 'cloture',
    # D-ACAL-118 (fondateur 25/11/2026) — disjoncteur AC et parafoudre AC entre
    # le variateur et la pompe, au kit minimum des nouveaux devis.
    'protection_ac',
)

#: Libellés FR des rôles pompage (voyagent par l'API : aucun miroir JS).
LIBELLES_ROLES_POMPAGE = {
    'pompe': 'Pompe',
    'variateur_pompage': 'Variateur de pompage',
    'afficheur_variateur': 'Afficheur du variateur',
    'structure_sol': 'Structure au sol',
    'cable_dc': 'Câble DC (panneaux → variateur)',
    'cable_descente': 'Câble de descente (variateur → pompe)',
    'protection_dc': 'Protection DC',
    'sonde_niveau': 'Sonde de niveau (protection marche à sec)',
    'compteur_eau': "Compteur d'eau",
    'colonne_refoulement': 'Colonne de refoulement',
    'clapet': 'Clapet anti-retour',
    'tuyauterie': 'Tuyauterie',
    'bassin': 'Bassin',
    'installation_pompage': 'Installation pompage',
    'entretien_pompage': 'Entretien pompage',
    'antivol': 'Antivol',
    'cloture': 'Clôture',
    'protection_ac': 'Protection AC (variateur → pompe)',
}

#: AGR100 — types de pompe et alimentations déclarables sur la fiche produit.
TYPES_POMPE = ('immergee', 'surface', 'dc')
ALIMENTATIONS_POMPAGE = ('mono', 'tri', 'dc')

#: CIQ101 (Groupe CIQ, contrat ``apps/stock/contract_samples/produit_ci.json``)
#: — vocabulaire de rôles COMMERCIAL & INDUSTRIEL, DISTINCT de ``ROLES_DEVIS``
#: (même arbitrage qu'AGR100 pour ``ROLES_POMPAGE``) : aucun rôle résidentiel
#: n'est ajouté, renommé ni réordonné ; ``FAMILLE_VERS_ROLE`` et
#: ``scripts/check_roles_mirror.py`` restent intacts.
ROLES_CI = (
    'onduleur_string_tri', 'compteur_injection', 'controleur_injection',
    'logger_supervision', 'structure_ci', 'cable_ac', 'protection_ac',
    'protection_dc', 'coffret_ac', 'coffret_dc', 'mise_a_la_terre',
    'cellule_mt', 'etudes_ingenierie', 'pose_structure', 'pose_modules',
    'raccordement_ac', 'mise_en_service', 'dossier_raccordement',
    'levage_acces', 'transport_ci', 'om_ci', 'batterie_ci',
    # ADEV86 (D-ACI-3=b) — le C&I s'ouvre au monophasé : rôle AJOUTÉ en fin de
    # tuple (ordre existant intact, contrat ``produit_ci.json`` réaligné).
    'onduleur_string_mono',
    # ADEV87 — câble solaire DC (H1Z2Z2-K) : quantifié par les chaînes.
    'cable_dc',
    # HT24 (fondateur 24/11/2026) — accessoires d'une GRAPPE de batterie haute
    # tension, un jeu par grappe de l'option « avec batterie » : le boîtier de
    # contrôle (Deye BOS-B-PDU-2-A) et le rack avec son câblage de puissance.
    'boitier_batterie_ht', 'rack_batterie_ht',
)

#: ADEV86 — les rôles C&I d'onduleur string et la phase PUBLIÉE (``ond_phases``)
#: que chacun exige sur sa fiche : un seul endroit pour l'éligibilité (stock)
#: et le catalogue de l'étude (ventes).
PHASES_ONDULEUR_CI = {'onduleur_string_tri': 3, 'onduleur_string_mono': 1}
ROLES_ONDULEUR_CI = tuple(PHASES_ONDULEUR_CI)

#: Coffrets C&I tarifés comme le tableau résidentiel (décision fondateur du
#: 26/10/2026) : ``Produit.prix_fixe_ht`` = prix PAR ONDULEUR,
#: ``Produit.prix_par_panneau_ht`` = prix par panneau. Un de ces deux champs
#: saisi vaut prix connu (stock) ; la composition C&I en fait le prix.
ROLES_CI_BAREME_COFFRET = ('coffret_dc', 'coffret_ac')

#: Tension maximale (V) du port batterie d'un onduleur hybride de l'option
#: « avec batterie » C&I (basse tension) : au-delà, hybride haute tension, hors
#: option. MIROIR de ``apps.ventes.moteur_ci.batterie.TENSION_PORT_BT_MAX_V``
#: (``core`` n'importe aucune app) — un test garde l'égalité des deux.
TENSION_PORT_BT_MAX_V = 60.0

#: Libellés FR des rôles C&I (voyagent par l'API : aucun miroir JS).
LIBELLES_ROLES_CI = {
    'onduleur_string_tri': 'Onduleur string triphasé',
    'compteur_injection': "Compteur d'injection",
    'controleur_injection': "Contrôleur / limiteur d'injection",
    'logger_supervision': 'Logger de supervision',
    'structure_ci': 'Structure C&I',
    'cable_ac': 'Câble AC',
    'protection_ac': 'Protection AC',
    'protection_dc': 'Protection DC',
    'coffret_ac': 'Coffret AC',
    'coffret_dc': 'Coffret DC',
    'mise_a_la_terre': 'Mise à la terre',
    'cellule_mt': 'Cellule MT',
    'etudes_ingenierie': 'Études et ingénierie',
    'pose_structure': 'Pose de la structure',
    'pose_modules': 'Pose des modules',
    'raccordement_ac': 'Raccordement AC',
    'mise_en_service': 'Mise en service',
    'dossier_raccordement': 'Dossier de raccordement',
    'levage_acces': 'Levage et accès',
    'transport_ci': 'Transport C&I',
    'om_ci': 'Exploitation et maintenance (O&M)',
    'batterie_ci': 'Batterie C&I',
    'onduleur_string_mono': 'Onduleur string monophasé',
    'cable_dc': 'Câble DC',
    'boitier_batterie_ht': 'Boîtier de contrôle batterie haute tension',
    'rack_batterie_ht': 'Rack et câblage de batterie haute tension',
}

#: CIQ101 — types de pose d'une STRUCTURE (et des prestations de pose) : les
#: valeurs de ``calepinage.SystemeFixation.ModePose`` (sans ``autre``) plus
#: ``bac_acier`` (posé dans ModePose par CIQ112, parité testée là-bas).
TYPES_POSE = (
    'toiture_inclinee', 'bac_acier', 'toit_plat_leste', 'toit_plat_fixe',
    'ombriere', 'sol',
)

#: CIQ104 — libellés FR des types de pose (servis par l'API : choix de
#: ``ProduitSerializer.type_pose``, lus par OPTIONS ; aucun miroir JS).
LIBELLES_TYPES_POSE = {
    'toiture_inclinee': 'Toiture inclinée',
    'bac_acier': 'Bac acier',
    'toit_plat_leste': 'Toit plat — lesté',
    'toit_plat_fixe': 'Toit plat — fixé',
    'ombriere': 'Ombrière',
    'sol': 'Au sol',
}

#: CIQ101 — vocabulaires des fiches C&I (vide = « non publié »).
#: R3.5 (fondateur, 28/10/2026) — ``compteur_tc_externe`` : compteur dont les
#: TC sont fournis à part, sans calibre borné (au-delà des calibres finis).
LIM_MODES = ('compteur_direct', 'compteur_tc', 'controleur',
             'compteur_tc_externe')
#: R3.6 (fondateur, 28/10/2026) — nature d'un article de supervision : clé
#: wifi (une par onduleur) ou logger central.
LOG_TYPES = ('dongle', 'logger')
OND_LIMITATIONS_EXPORT = ('integree', 'compteur_requis', 'controleur_requis',
                          'non_publiee')
OND_RELAIS_DECOUPLAGE = ('integre', 'externe', 'non_publie')
PROT_TYPES = ('disjoncteur', 'sectionneur', 'fusible', 'parafoudre', 'ddr',
              'interrupteur')
COTES_AC_DC = ('ac', 'dc')
CABLE_AMES = ('cu', 'al')

#: Les sources possibles de :func:`role_effectif`, par rang de priorité.
SOURCES_ROLE = ('declare', 'categorie', 'nom')


# ═══════════════════════════════════════════════════════════════════════════
# LA CARTE FAMILLE (``stock.Categorie.TypeEquipement``) → RÔLE DE DEVIS
# ═══════════════════════════════════════════════════════════════════════════
#
# ARBITRAGES, ÉCRITS UNE FOIS POUR TOUTES. La règle de tranchage est celle que
# tout ce dépôt applique déjà au classement produit : ON PRÉFÈRE L'OMISSION AU
# FAUX POSITIF. Une famille qui recouvre PLUSIEURS rôles ne répond donc PAS
# (``None``) — le rôle retombe alors sur les mots-clés du nom, exactement comme
# aujourd'hui, et le fondateur peut toujours TRANCHER en déclarant le rôle sur
# la fiche produit (rang 1, qui passe devant tout).
#
#   · ``panneau`` → ``'panneau'`` — une seule correspondance possible.
#   · ``batterie`` → ``'batterie'`` — idem.
#   · ``structure`` → ``'structure'`` — le rôle GÉNÉRIQUE de STKCAT2, celui
#     qui existe précisément pour une structure dont le nom ne dit ni
#     « acier » ni « alu » (« Pergola alu » côté catégorie, c'est tout le sujet
#     de l'audit). Jamais un des deux ALIAS dépréciés : la catégorie ne connaît
#     pas le matériau.
#   · ``accessoire`` → ``'accessoires'`` (le rôle est au PLURIEL dans le
#     vocabulaire ; la famille au singulier — ce n'est pas une faute de frappe).
#
# LES FAMILLES QUI NE RÉPONDENT PAS, ET POURQUOI :
#
#   · ``onduleur`` → AMBIGU. Le TYPE dit la fonction de l'équipement, pas sa
#     topologie : les trois rôles ``onduleur_reseau``/``onduleur_hybride``/
#     ``onduleur_offgrid`` partagent cette unique famille (arbitrage écrit de
#     STKCAT3). Choisir l'un des trois composerait un onduleur hors réseau sur
#     un client raccordé.
#   · ``cable`` → AMBIGU : ``cable_dc`` (solaire) et ``cable_terre`` (AC) sont
#     deux rôles distincts, deux métrés distincts.
#   · ``service`` → AMBIGU : trois rôles de prestation (``installation``,
#     ``transport``, ``suivi``) tombent dans cette seule famille.
#   · ``protection`` → AMBIGU **et** FOURRE-TOUT : c'est la catégorie où
#     ``seed_catalogue.classify_categorie`` fait tomber TOUT l'inconnu. Lui
#     donner un rôle en ferait un rôle par défaut pour l'inconnu — l'inverse
#     exact de ce que cette table doit faire.
#   · ``pompe`` / ``variateur`` → PAS DE RÔLE DE DEVIS. Le pompage se compose
#     hors du vocabulaire résidentiel (aucun de ces deux mots n'est un rôle) ;
#     répondre quoi que ce soit ici inventerait une appartenance.
#   · ``compteur`` → NON TRANCHÉ. Le seul rôle « compteur » du vocabulaire est
#     ``smart_meter``, qui désigne l'accessoire de COMMUNICATION d'un onduleur
#     (règle QF9 : il est retiré d'un panier dont l'onduleur n'est pas Huawei).
#     Un compteur d'énergie ordinaire n'est pas cet accessoire-là : le promouvoir
#     automatiquement ferait entrer/sortir des accessoires d'un panier d'option
#     sur une simple catégorie. Le fondateur déclare ``smart_meter`` sur la
#     fiche quand c'en est un.
#
# La table est EXHAUSTIVE (les onze valeurs de ``TypeEquipement`` y figurent, y
# compris celles qui valent ``None``) : un test d'``apps/stock`` vérifie qu'il
# n'en manque aucune, pour qu'une famille ajoutée demain soit un arbitrage
# ÉCRIT et pas un oubli silencieux.
FAMILLE_VERS_ROLE = {
    'panneau': 'panneau',
    'batterie': 'batterie',
    'structure': 'structure',
    'accessoire': 'accessoires',
    # Ambiguës ou hors vocabulaire — voir les arbitrages ci-dessus.
    'onduleur': None,
    'cable': None,
    'protection': None,
    'pompe': None,
    'variateur': None,
    'compteur': None,
    'service': None,
}


def role_declare(role_devis):
    """Le rôle DÉCLARÉ, normalisé, ou ``None``.

    Une valeur hors :data:`ROLES_DEVIS` est IGNORÉE (on retombe sur les rangs
    suivants) plutôt que servie : le vocabulaire est la seule vérité, et un
    rôle inconnu ne doit jamais se propager dans un devis.
    """
    valeur = (role_devis or '').strip()
    return valeur if valeur in ROLES_DEVIS else None


def role_de_famille(type_equipement):
    """Le rôle d'une famille de catégorie, ou ``None`` si elle n'en dit rien.

    ``None`` couvre les DEUX cas volontairement confondus : famille ambiguë
    (plusieurs rôles possibles) et famille inconnue de la table. Les deux
    doivent laisser la main au rang suivant.
    """
    return FAMILLE_VERS_ROLE.get((type_equipement or '').strip() or None)


def role_effectif(role_devis=None, type_equipement=None, nom='',
                  classer_nom=None):
    """``(role, source)`` — le rôle RETENU et D'OÙ il vient.

    ``source`` vaut ``'declare'``, ``'categorie'``, ``'nom'``, ou ``None``
    quand aucun rang ne répond (le couple est alors ``(None, None)``).

    ``classer_nom`` est le classifieur par MOTS-CLÉS, INJECTÉ (``core`` ne peut
    pas importer ``apps.ventes.domain.catalogue``). Absent, le rang 3 est
    simplement sauté — la fonction reste utilisable dans un contexte qui n'a
    pas le domaine ventes sous la main.

    Ne lève jamais, n'écrit rien, ne requête rien.
    """
    declare = role_declare(role_devis)
    if declare:
        return declare, 'declare'
    famille = role_de_famille(type_equipement)
    if famille:
        return famille, 'categorie'
    if classer_nom is not None:
        par_mot_cle = (classer_nom(nom or '') or '').strip()
        if par_mot_cle in ROLES_DEVIS:
            return par_mot_cle, 'nom'
    return None, None


def contradiction_role_nom(role, role_mot_cle):
    """Le message FR d'une contradiction rôle déclaré ↔ désignation, ou ``None``.

    Jamais une décision : la ligne garde son rôle déclaré et reste EXACTEMENT
    où elle est. C'est la discipline « ceinture-bretelles, sans perte de ligne »
    de ``quote_engine.builder._repartir_options`` et de ``LigneDevis.variante``
    — une contradiction se JOURNALISE, elle n'écrase rien et ne fait jamais
    disparaître un dirham d'un document.
    """
    if not role or not role_mot_cle or role == role_mot_cle:
        return None
    return ("rôle déclaré « %s » en contradiction avec la désignation, que les "
            "mots-clés classent « %s » — le rôle déclaré est conservé"
            % (role, role_mot_cle))


# ═══════════════════════════════════════════════════════════════════════════
# STKCAT22 — LA TABLE DE RECONNAISSANCE « PANNEAU », PARTAGÉE
# ═══════════════════════════════════════════════════════════════════════════
#
# LE DÉFAUT MESURÉ. « Est-ce un panneau ? » avait TROIS réponses différentes
# dans ce dépôt, sur la MÊME désignation :
#
#   · ``apps.ventes.solar_design.is_panel`` (le moteur PDF, élargi le
#     19/08/2026) : « Module PV 550 W » → OUI ;
#   · ``seed_catalogue.classify_categorie`` : NON — le produit tombait dans la
#     catégorie fourre-tout « Protection & accessoires » ;
#   · ``seed_catalogue.is_panneau`` (le prédicat FISCAL) : NON — donc TVA 20 %
#     sur un panneau photovoltaïque, qui est à 10 % depuis la réforme.
#
# Les trois PROMETTAIENT en prose d'être alignés. Une prose ne se vérifie pas.
# La table vit désormais ICI, une fois, et les trois lecteurs l'IMPORTENT.
#
# CE QUE LA TABLE SAIT RECONNAÎTRE, ET DANS QUEL ORDRE (:func:`est_panneau`) :
#   1. le mot « panneau »/« panneaux » à FRONTIÈRE DE MOT ;
#   2. (si l'appelant fournit ``exclut``) une AUTRE famille de produit → NON ;
#   3. « module » + un qualifiant photovoltaïque ;
#   4. une MARQUE de panneau ET un wattage lisible — jamais la marque seule :
#      Canadian Solar, Huawei et consorts vendent aussi des onduleurs.
#
# L'ORDRE DE L'EXCLUSION EST LE CHOIX DE L'APPELANT, et c'est délibéré : le
# moteur PDF veut « panneau » écrit en toutes lettres qui l'emporte (il classe
# la ligne telle qu'elle est facturée), tandis que le prédicat FISCAL du seeder
# veut l'inverse (« Nettoyage panneaux » est une PRESTATION à 20 %, quel que
# soit le mot « panneaux » dans son nom). Les deux appellent donc la même
# table, chacun avec son ordre — au lieu d'avoir chacun sa table.

#: Le mot « panneau »/« panneaux » à FRONTIÈRE DE MOT (jamais une sous-chaîne
#: nue — même garde-fou que ``seed_catalogue.is_offgrid``).
PANNEAU_RE = re.compile(r'\bpanneau(x)?\b')

#: Qualifiants qui font d'un « module » un module PHOTOVOLTAÏQUE. Sans eux,
#: « module » seul désignerait aussi un module de batterie ou de coffret.
PANNEAU_MODULE_QUALIFIERS = ('pv', 'photovolta', 'solaire', 'solar')

#: Marques de panneaux. Elles ne suffisent JAMAIS seules — il faut un wattage
#: lisible à côté. On préfère l'omission au faux positif.
PANNEAU_MARQUES = (
    'canadian solar', 'canadien solar', 'jinko', 'longi', 'trina',
    'ja solar', 'risen', 'sunpower', 'qcells', 'q cells', 'astronergy',
    'znshine',
)

#: Un wattage lisible : « 550 W », « 710Wc ». MÊME expression que celle dont
#: ``apps.ventes.solar_design`` se sert pour LIRE la puissance — ce module en
#: est la source, ``solar_design._WATT_RE`` en est l'alias (une seule regex).
WATT_RE = re.compile(r'(\d{3,4})\s*(?:wc|w)\b', re.IGNORECASE)


#: Lot 90, C8 — un nom de PRESTATION (« Nettoyage des panneaux ») n'est pas un panneau. Deux listes : le
#: travail d'entretien, puis les mots qu'un vrai panneau peut porter aussi (« Fourniture et pose panneaux 710 W »).
ENTRETIEN_RE = re.compile(r"nettoyage|lavage|entretien|maintenance|d[eé]pannage|visite|main[ -]d.\s?(?:oe|œ)uvre")
POSE_RE = re.compile(r"\bpose\b|installation|montage|d[eé]pose|transport|livraison|manutention|mise en service")


#: Un kit vendu par sa puissance : « Kit installation solaire 3 kWc : 6 panneaux ».
KIT_KWC_RE = re.compile(r'\bkit\b.*\d\s*kwc\b')
#: « sans maintenance », « sans pose » : le travail est nié, il n'est pas vendu.
TRAVAIL_NIE_RE = re.compile(r"\bsans\s+(?:aucune?\s+)?(?:%s|%s)" % (ENTRETIEN_RE.pattern, POSE_RE.pattern))


def est_prestation(nom):
    """Lot 90, C8 et A61 — le texte ``nom`` nomme-t-il un travail plutôt qu'un article ? Un mot d'entretien ou de pose,
    sauf écrit APRÈS le panneau vendu (« Panneau solaire Jinko, entretien offert », « Panneau solaire (pose
    comprise) »), après une fourniture (« Fourniture et pose de panneaux ») ou nié (« sans maintenance ») ; pour la
    pose, sauf aussi un wattage lisible ou un kit chiffré en kWc (« Kit installation solaire 3 kWc : 6 panneaux »).
    LA règle du PDF, du calcul et de la révision. Fonction PURE."""
    d = TRAVAIL_NIE_RE.sub(' ', (nom or '').lower())
    travail = ENTRETIEN_RE.search(d) or (
        None if WATT_RE.search(d) or KIT_KWC_RE.search(d) else POSE_RE.search(d))
    if travail is None:
        return False
    avant = d[:travail.start()]
    return 'fourniture' not in avant and not est_panneau(avant)


def est_panneau(nom, exclut=None, prestation_exclue=True):
    """Le texte ``nom`` désigne-t-il un PANNEAU photovoltaïque ?

    ``exclut`` — prédicat OPTIONNEL ``(texte minusculé) -> bool`` qui dit
    « ce texte appartient à une AUTRE famille de produit ». Il est consulté
    APRÈS le mot « panneau » et AVANT les deux reconnaissances élargies
    (module+qualifiant, marque+watt) : un onduleur ou une batterie portant une
    marque de panneau n'est jamais un panneau. Absent ⇒ aucune exclusion
    (l'appelant a déjà filtré lui-même, comme le fait le seeder).

    ``prestation_exclue`` — lot 90, C8 : une prestation (:func:`est_prestation`) n'est jamais un panneau ;
    faux pour relire un devis déjà envoyé comme il est parti.

    Fonction PURE : ni Django, ni base, ni I/O.
    """
    d = (nom or '').lower()
    if prestation_exclue and est_prestation(d):
        return False
    if PANNEAU_RE.search(d):
        return True
    if exclut is not None and exclut(d):
        return False
    if 'module' in d and any(q in d for q in PANNEAU_MODULE_QUALIFIERS):
        return True
    return bool(any(m in d for m in PANNEAU_MARQUES) and WATT_RE.search(d))


# ═══════════════════════════════════════════════════════════════════════════
# STKCAT23 — LE RÔLE DIT À QUELLE OPTION UNE LIGNE APPARTIENT
# ═══════════════════════════════════════════════════════════════════════════
#
# Un devis résidentiel « Les deux » propose DEUX kits : « sans batterie » et
# « avec batterie ». L'appartenance d'une ligne à l'un ou à l'autre était
# décidée par MOTS-CLÉS sur sa désignation
# (``apps.ventes.utils.options.blob_va_dans_sans`` / ``...avec``) — une
# désignation qu'un commercial peut éditer à la main après coup.
#
# Les deux tuples ci-dessous sont la MÊME règle exprimée sur le RÔLE, à
# l'identique : « sans batterie » exclut la batterie, l'onduleur hybride et
# l'onduleur AUTONOME (une option sans batterie sur un site isolé n'existe
# pas) ; « avec batterie » exclut l'onduleur RÉSEAU. Les panneaux, la
# structure et la pose restent dans les DEUX paniers — invariant du moteur.
#
# Les fonctions rendent ``None`` — « le rôle n'en dit rien » — quand la ligne
# n'en porte pas ou porte une valeur hors vocabulaire. L'appelant retombe alors
# sur ses mots-clés, ce qui rend toute ligne historique (rôle NULL) byte-
# identique à hier.

#: Rôles JAMAIS servis par l'option « sans batterie ».
ROLES_EXCLUS_DU_PANIER_SANS = ('batterie', 'onduleur_hybride',
                               'onduleur_offgrid')

#: Rôles JAMAIS servis par l'option « avec batterie ».
ROLES_EXCLUS_DU_PANIER_AVEC = ('onduleur_reseau',)


def role_va_dans_sans(role):
    """La ligne de rôle ``role`` entre-t-elle dans le panier « sans » ?

    ``None`` = le rôle n'en dit rien (absent ou hors vocabulaire) : l'appelant
    garde ses mots-clés, qui restent le REPLI PERMANENT.
    """
    role = role_declare(role)
    if role is None:
        return None
    return role not in ROLES_EXCLUS_DU_PANIER_SANS


def role_va_dans_avec(role):
    """Miroir de :func:`role_va_dans_sans` pour le panier « avec »."""
    role = role_declare(role)
    if role is None:
        return None
    return role not in ROLES_EXCLUS_DU_PANIER_AVEC
