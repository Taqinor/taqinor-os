# -*- coding: utf-8 -*-
"""ACAL221 — L'EMPREINTE DES ENTRÉES d'un livrable du calepinage.

LE CONSTAT (C-ACAL-121, C-ACAL-134)
-----------------------------------
Les octets d'un PDF diffèrent d'un rendu à l'autre (182 840 puis 182 838
octets sur le même calepinage) : ni le sha256 d'un PDF rendu, ni
``layout_hash`` seul ne disent si deux remises décrivent la MÊME étude. Les
ancres de ``pack_technique.py`` / ``reglementaire.py`` (``layout_hash[:12]``)
ignoraient la simulation, les saisies électriques, la pose réelle, les
gabarits, les photos, la langue, l'identité et la marque imprimées.

LA RÈGLE
--------
UNE fonction, :func:`empreinte_des_entrees` : le SHA-256 hex d'un JSON trié qui
réunit TOUT ce qu'un livrable lit —

* la conception : l'empreinte « document » D-ACAL-4
  (:func:`services.layout.empreinte_document`, champs volatils exclus) ;
* la simulation SERVIE (``selectors.resultat_servi`` — fraîcheur comprise) :
  son ``hash_entree``, ``simule``, ``simulation_perimee`` et ses blocs, privés
  de leurs dates de calcul ;
* le reste du résultat SERVI (pose, électrique, câbles, nomenclature, norme,
  chiffres du devis…) : la fiche d'un module ou d'un onduleur corrigée au
  CATALOGUE y change les tableaux imprimés sans nouvelle simulation ;
* les équipements du devis lié avec leur fiche (désignation, puissance,
  garanties), le site imprimé et l'état « en recalcul » ;
* les saisies stockées du registre :data:`services.resultat.CLES_SAISIES`
  (entrée électrique, schéma unifilaire édité, raccordement, dérogations) ;
* le dernier dimensionnement de POMPAGE enregistré (``pompage_dernier``) et le
  marché (pompage ou non), qui décide des sections imprimées ;
* les fiches du fabricant annexées au rapport (clé du fichier déposé, ou
  « non déposée ») ;
* la dernière image jointe de chaque genre (la carte de chaleur d'ombrage),
  avec sa date de dépôt, imprimée sous l'image ;
* la pose réelle (``PoseReelle``), les photos de site (``PhotoSite``) et —
  ACON48 — les saisies et pièces jointes du SEUL dossier réglementaire passé
  (``dossier``) : aucun pour le pack et les documents ;
* les gabarits ACTIFS de la société (id, code, genre, version, fichier) —
  dossiers ET manuel du propriétaire ;
* l'identité imprimée (titre, client et adresses LUS par ``crm.selectors``) et
  la marque de la société (``styles_de_societe``) ;
* la langue et la sélection de sections demandées ;
* le facteur CO₂ du réseau réglé par la société (ACAL765), quand il l'est ;
* ACON45 — les lignes matériel du devis lié, l'état d'approbation et de
  verrou (``etat_de_conception``) et :data:`VERSION_RENDU`.

Lecture STRICTEMENT PURE : rien n'est écrit, aucun statut touché (règle #4).
L'empreinte n'est stockée que par ses consommateurs (nom d'une version
remise, ancre GED). Aucune date de rendu n'y entre : deux lectures sans geste
rendent la même valeur.
"""
from __future__ import annotations

import hashlib
import json

__all__ = ['CHAMPS_VOLATILS', 'EMPREINTE_DU_RENDU', 'VERSION_RENDU',
           'empreinte_des_entrees']

#: Les clés ignorées PARTOUT dans la simulation servie et les saisies : des
#: horodatages de calcul / de saisie, jamais une donnée imprimée.
CHAMPS_VOLATILS = frozenset({'calcule_le', 'saisi_le'})

#: Les clés du résultat servi qu'aucun document n'imprime : l'avancement de la
#: simulation lancée seule (il bouge sans geste).
CLES_NON_IMPRIMEES = frozenset({'simulation_automatique'})

#: Ce que dit la phrase « simulation périmée » (``electrique._motif_perimee``)
#: avant la date du calcul : l'empreinte garde la phrase, jamais cette date.
DEPUIS_LE_CALCUL = 'depuis le calcul'

#: ACON45 — version de MISE EN PAGE des livrables : à monter à chaque
#: changement de gabarit de rendu (un document rendu autrement est neuf).
#: 2 (24/11/2026) : les documents impriment le logo du devis de la société.
#: 3 (22/12/2026) : les changements de rendu de décembre (angles arrondis,
#: nombres et textes lisibles) et le pied du rapport d'étude, sans numéro
#: interne.
#: 4 (23/12/2026) : la table des pertes du rapport à largeurs de colonnes
#: fixes (rapport trop lent pour être servi) ; la liste plate ne sort plus de
#: la page, la table IAM garde sa largeur naturelle.
#: 4 aussi : un métré de terre sans longueur connue s'imprime « à mesurer à
#: la visite », plus « 0 m » ; de même la terre forfaitaire quand une longueur
#: manque, et un métré partiel dit les tronçons à mesurer.
#: 5 (24/12/2026) : le plan de pose n'imprime plus de cote fausse pour un
#: obstacle au bord du pan (``planche_pan._cotes_des_obstacles``).
#: 6 (24/12/2026) : les notes internes ne sortent que des pièces internes ; les
#: documents et leurs noms disent l'heure d'enregistrement de la pose dessinée.
#: 6 aussi : le schéma porte la référence du devis lié et la date d'édition ;
#: le « Document as-built » s'appelle « Plan de recollement (as-built) ».
#: 7 (24/12/2026) : le plan de pose dessine les obstacles à leur taille et à
#: leur place (lot 69, obstacles).
#: 8 (24/12/2026) : le dessin du schéma porte les sections des câbles de la
#: nomenclature, avec ou sans cheminement tracé.
#: 10 (24/12/2026 ; 8 et 9 sont prises par d'autres branches du lot) :
#: un écart devis de 0,0 % ne s'imprime plus au rapport
#: (ACAL2150) ; le plan de pose sort en marge la valeur d'une cote sans place
#: (ACAL2162) ; les taux de la conception servis à l'écran de l'atelier ne
#: s'impriment pas au rapport (ACAL2024, garde de ``taux_du_rapport``).
#: 11 (25/12/2026) : réunion des rendus 8 (lot 83) et 10 (cloud 7) après fusion.
#: 12 (25/12/2026 ; 9 à 11 sont prises par d'autres branches du lot) : le
#: rapport d'étude nomme la pompe que le devis vend quand le dimensionnement
#: est calculé avec une autre (D-ACAL-322).
#: 13 (25/12/2026) : réunion des rendus 11 (cloud 7) et 12 (cloud 11) après fusion.
#: 15 (27/12/2026, lot 90) : le rapport nomme la production du devis reçu et sa source même quand elle égale
#: celle de l'étude, ou sans conception rangée (ACAL2035).
#: 16 (28/12/2026) : la planche dessine les panneaux d'un calepinage qui n'enregistrait pas leur pose (ACAL1834).
#: 17 (28/12/2026) : la synthèse du rapport anglais traduit les phrases fixes du moteur (ACAL1834).
#: 18 (01/01/2027) : le tableau des contrôles électriques dit la température de chaque contrôle (D-ACAL-421).
#: 19 (02/01/2027) : le rapport anglais traduit le sixième contrôle, « tension de démarrage » (D-ACAL-422).
VERSION_RENDU = 19

#: Le code de rendu du rapport FIGÉ à cette version (:func:`.garde_rendu._empreinte_du_rendu`).
#: Le code change ⇒ le test ``test_le_code_de_rendu_ne_change_pas_sans_la_version``
#: échoue : monter ``VERSION_RENDU`` d'un cran si le document imprimé change
#: (sinon une version remise périmée serait resservie), puis refiger la valeur
#: avec ``python backend/django_core/apps/calepinage/tests/garde_rendu.py``.
EMPREINTE_DU_RENDU = {
    19: 'fa0abe45ed70f7e8ed52121250aef1badb8ff127f5c9a395e2be42bfbd0b64db',
    18: '948feaa8823734caa0e8ebcc37bb9fe5663dec679af1203a77a79a4d4eb01da3',
    17: '442a52b78e094fbf0b3ac4f7a8355ad6a2542f6c3f3bd0e939448c8207f1fa43',
    16: '5752aac5accf05e82c3056b6d08df669c0c8ad8f1d09917e457e53ab86cd6a9d',
    15: 'b50aab88bdd0b75e504ada537ac0bdf8a61ed2b9746a95e9a9b59b4656c18241',
    14: 'b6a3e944234688dbdac8a66f516b4a43bfaac84cea4de8f410c5a9be7ede81a7',
    13: 'f3e91785f6cb87cc3f784c560c01bb56670dcf9b64b4c005292f91f75fcc6eba',
    12: '99cd0e0fb0c1d184c263fdd1bfbaaa93972ee713067e81a998be82044ca46265',
    11: '8596a6c5ccc4862ca602ecb222fcb2d66faa43dd7d235d5900c140be3af6817c',
    10: 'd2d47849598f5e0d9de77caec8fceb408085bb515853a12cf208a7b305e2f97e',
    8: 'e249585cb09b511a0cb07616b497d5e8b48d1bd81ece7487ec8857bef843ef5b',
    7: '060cbac416bc726f9ec07c493db0b7c1bb15142d9cd7fc893b7111b74ca0af7b',
    6: '9a67901a48ef58ac68b288fc37206df71adcbfa72cf6a5834196e116afdf5ad7',
    5: 'f0271ed683853628ee679dc7cf169137ae8ca15e30538069128e8350e40ccb40',
    4: '4765d4c7207c5cf3cedfb31d0123120774d9d7777fad84d99b2cdb0905d38335',
    3: '78fb1bb80754aa9c0311f14596ac58a1663457d27b88da3a1e3dedfc9a3f91b5',
}


def _sans_volatils(valeur):
    """Une copie de ``valeur`` privée, à toute profondeur, des :data:`CHAMPS_VOLATILS`."""
    if isinstance(valeur, dict):
        return {str(cle): _sans_volatils(v) for cle, v in valeur.items()
                if cle not in CHAMPS_VOLATILS}
    if isinstance(valeur, (list, tuple)):
        return [_sans_volatils(v) for v in valeur]
    return valeur


def _sans_date_du_calcul(valeur, date):
    """``valeur`` dont les phrases ne datent plus le calcul : la date de
    ``calcule_le``, exclue comme clé (:data:`CHAMPS_VOLATILS`), revient sinon
    par le texte « a changé depuis le calcul du JJ/MM/AAAA »."""
    if not date:
        return valeur
    if isinstance(valeur, dict):
        return {cle: _sans_date_du_calcul(v, date)
                for cle, v in valeur.items()}
    if isinstance(valeur, list):
        return [_sans_date_du_calcul(v, date) for v in valeur]
    if isinstance(valeur, str):
        return valeur.replace('%s du %s' % (DEPUIS_LE_CALCUL, date),
                              DEPUIS_LE_CALCUL)
    return valeur


def _resultat_servi(calepinage):
    """Le résultat SERVI, textes de chaleur tels que rangés (voir
    :func:`_simulation_servie`)."""
    from .. import selectors
    from .etapes.thermique import textes_tels_que_ranges

    with textes_tels_que_ranges():
        return selectors.resultat_servi(calepinage) or {}


def _resultat_imprime(servi, calepinage):
    """TOUT le résultat servi, sauf ses dates de calcul (en clé comme dans la
    phrase d'une simulation périmée), la durée du calcul et
    :data:`CLES_NON_IMPRIMEES` : ce que les sections du rapport lisent hors
    des blocs de simulation (matériel, câbles, nomenclature, devis)."""
    from .electrique import CLE_SIMULATION, _date_de_calcul

    imprime = {cle: v for cle, v in servi.items()
               if cle not in CLES_NON_IMPRIMEES}
    entete = imprime.get('simulation')
    if isinstance(entete, dict):
        imprime['simulation'] = {cle: v for cle, v in entete.items()
                                 if cle != 'duree_s'}
    resultat = getattr(calepinage, 'resultat', None)
    rangee = resultat.get(CLE_SIMULATION) if isinstance(resultat, dict) else None
    date = _date_de_calcul(rangee if isinstance(rangee, dict) else None)
    return _sans_date_du_calcul(_sans_volatils(imprime), date)


def _simulation_servie(calepinage, servi=None):
    """Ce que les livrables lisent de la simulation : le résultat SERVI.

    Lot 22 (reprise chaleur 3, point E) — ses textes RANGÉS : la mise en
    clair des mentions de chaleur (``etapes.thermique``) se fait sur la copie
    servie à l'écran et aux documents, jamais dans l'empreinte — une phrase
    redite autrement ne change aucune empreinte déjà remise."""
    from .electrique import BLOCS_SIMULATION

    if servi is None:
        servi = _resultat_servi(calepinage)
    return _sans_volatils({
        'hash_entree': servi.get('hash_entree') or '',
        'simule': bool(servi.get('simule')),
        'simulation_perimee': bool(servi.get('simulation_perimee')),
        'blocs': {cle: servi.get(cle) for cle in BLOCS_SIMULATION},
    })


def _saisies_stockees(calepinage):
    """Les clés de SAISIE du registre ACAL57, telles qu'enregistrées."""
    from .resultat import CLES_SAISIES

    resultat = getattr(calepinage, 'resultat', None)
    resultat = resultat if isinstance(resultat, dict) else {}
    return _sans_volatils({cle: resultat.get(cle) for cle in CLES_SAISIES})


def _pompage(calepinage):
    """Ce que le rapport d'étude imprime d'un POMPAGE : le dernier
    dimensionnement enregistré (``resultat['pompage_dernier']``, sa date
    comprise : elle est imprimée) et le marché, qui choisit les sections ;
    D-ACAL-322 — la pompe du devis, seulement quand elle est une AUTRE (elle
    s'imprime alors : une empreinte sans écart garde sa valeur)."""
    from .ecart_devis import autre_pompe_au_devis
    from .rapport import est_pompage

    resultat = getattr(calepinage, 'resultat', None)
    resultat = resultat if isinstance(resultat, dict) else {}
    autre = autre_pompe_au_devis(calepinage, resultat)
    return {'marche_pompage': bool(est_pompage(calepinage)),
            'dernier': resultat.get('pompage_dernier'),
            **({'pompe_du_devis': autre} if autre else {})}


def _annexes(calepinage):
    """Les fiches du fabricant que le rapport annexe : la clé de chaque PDF
    déposé, ou la mention « non déposée » (``rapport.systeme.annexes_pdf``)."""
    from .rapport import _annexes_du_calepinage

    return _annexes_du_calepinage(calepinage)


def _images(calepinage):
    """La dernière image JOINTE de chaque genre (``rapport_ombrage.
    html_carte_de_chaleur`` imprime l'image et sa date de dépôt) : jointe,
    remplacée ou retirée, elle change le document."""
    from .images_document import GENRES_IMAGE, image_recente

    if getattr(calepinage, 'company', None) is None:
        return {}
    images = {}
    for genre in GENRES_IMAGE:
        piece = image_recente(calepinage, genre=genre)
        images[genre] = None if piece is None else {
            'pk': piece.pk, 'depose_le': piece.created_at}
    return images


def _equipements(calepinage):
    """Les équipements du devis lié et leur FICHE (section « système »)."""
    from .equipements import equipements_du_calepinage

    if not getattr(calepinage, 'pk', None) \
            or getattr(calepinage, 'company', None) is None:
        return None
    return equipements_du_calepinage(calepinage)


def _lignes_liees(calepinage, dossier=None):
    """Pose réelle, photos de site et le SEUL dossier réglementaire passé."""
    from ..models import DossierReglementaire, PhotoSite, PoseReelle

    if not getattr(calepinage, 'pk', None):
        return {'pose_reelle': [], 'photos': [], 'dossiers': []}
    pose = list(PoseReelle.objects
                .filter(calepinage_id=calepinage.pk)
                .order_by('pan', 'pk')
                .values('pk', 'pan', 'modules_poses', 'ecarts_position',
                        'releve_le'))
    photos = list(PhotoSite.objects
                  .filter(calepinage_id=calepinage.pk)
                  .order_by('pk')
                  .values('pk', 'attachment_id', 'genre', 'prise_le',
                          'legende', 'calage', 'slot_code'))
    # ACON48 — ``pk=None`` ne retient AUCUN dossier (pack, documents).
    dossiers = list(DossierReglementaire.objects
                    .filter(calepinage_id=calepinage.pk,
                            pk=getattr(dossier, 'pk', None))
                    .order_by('pk')
                    .values('pk', 'gabarit_id', 'champs_saisis',
                            'pieces_jointes'))
    return {'pose_reelle': pose, 'photos': photos, 'dossiers': dossiers}


def _gabarits(company):
    """Les gabarits ACTIFS de la société (dossiers réglementaires et manuel)."""
    from ..models import GabaritDossierReglementaire

    if company is None:
        return []
    return list(GabaritDossierReglementaire.objects
                .filter(company=company, actif=True)
                .order_by('pk')
                .values('pk', 'pays', 'code', 'genre', 'intitule',
                        'pieces_attendues', 'champs', 'version',
                        'fichier_id'))


def _identite(calepinage):
    """Titre, client et adresses imprimés — LUS par les sélecteurs du CRM."""
    company = getattr(calepinage, 'company', None)
    identite = {'titre': getattr(calepinage, 'titre', '') or '',
                'client': None, 'client_adresse': None,
                'lead': None, 'lead_adresse': None}
    if company is None:
        return identite
    from apps.crm.selectors import get_company_client, get_company_lead

    client = get_company_client(company, getattr(calepinage, 'client_id', None))
    if client is not None:
        identite['client'] = ' '.join(filter(None, (
            getattr(client, 'prenom', '') or '',
            getattr(client, 'nom', '') or '')))
        identite['client_adresse'] = getattr(client, 'adresse', None)
    lead = get_company_lead(company, getattr(calepinage, 'lead_id', None))
    if lead is not None:
        identite['lead'] = ' '.join(filter(None, (
            getattr(lead, 'prenom', '') or '',
            getattr(lead, 'nom', '') or '')))
        identite['lead_adresse'] = getattr(lead, 'adresse', None)
    return identite


def _marque(company):
    """La marque imprimée (``styles_de_societe``), vide sans société.

    Le logo du devis y entre par la CLÉ de son fichier (``logo_cle``), jamais
    par ses balises : l'empreinte reste une lecture légère — aucun fichier
    téléchargé, aucune image traitée pour dire si un livrable est à jour. Un
    logo remplacé au profil change la clé, donc l'empreinte."""
    from .documents.gabarit_document import cle_du_logo, styles_de_societe

    if company is None:
        return dict(styles_de_societe({}), logo_cle='')
    return dict(styles_de_societe(company, logos=False),
                logo_cle=cle_du_logo(company))


def _materiel(calepinage):
    """ACON45 — les lignes matériel du devis lié (D-ACAL-10), LUES par
    ``apps.ventes.selectors`` (devis borné à la société du calepinage)."""
    from apps.ventes.selectors import lignes_produits_calepinage

    from .equipements import _devis_lie

    return [dict(ligne, produit=getattr(ligne['produit'], 'pk', None))
            for ligne in lignes_produits_calepinage(_devis_lie(calepinage))]


def _entrees_du_livrable(calepinage, langue='fr', sections=None,
                         dossier=None):
    """Le dictionnaire CANONIQUE des entrées d'un livrable (avant hachage).

    Exposé pour les diagnostics et les tests ; :func:`empreinte_des_entrees`
    en est le SHA-256. ``sections`` garde l'ORDRE demandé (il change le
    document) ; ``None`` vaut « aucune sélection » (toutes les sections).
    """
    from .documents.gabarit_document import etat_de_conception
    from ..selectors import contexte_geographique
    from .equipements import conception_en_recalcul, reference_du_devis_lie
    from .layout import empreinte_document
    from .versions import instant_de_la_pose

    from apps.parametres.selectors import facteur_co2_reseau

    servi = _resultat_servi(calepinage)
    company = getattr(calepinage, 'company', None)
    entrees = {
        'document': empreinte_document(getattr(calepinage, 'roof_layout', None)),
        'simulation': _simulation_servie(calepinage, servi),
        'resultat': _resultat_imprime(servi, calepinage),
        'equipements': _equipements(calepinage),
        'site': contexte_geographique(calepinage),
        'en_recalcul': conception_en_recalcul(calepinage),
        'saisies': _saisies_stockees(calepinage),
        'pompage': _pompage(calepinage),
        'annexes': _annexes(calepinage),
        'images': _images(calepinage),
        'lignes': _lignes_liees(calepinage, dossier),
        'gabarits': _gabarits(company),
        'identite': _identite(calepinage),
        'devis': reference_du_devis_lie(calepinage),
        # D107-14 — l'heure imprimée : revenir à une pose d'avant la change,
        # la version rangée n'est alors plus à jour.
        'pose_enregistree': instant_de_la_pose(calepinage),
        'marque': _marque(company),
        'langue': str(langue or '').strip().lower(),
        'sections': None if sections is None else [str(s) for s in sections],
        # ACON45 — lignes du devis lié, approbation/verrou (mentions du
        # pied : ``etat_de_conception``) et version de mise en page.
        'materiel': _materiel(calepinage),
        'etat': etat_de_conception(calepinage),
        'rendu': VERSION_RENDU,
    }
    # ACAL765 — la clé n'existe qu'avec un facteur réglé et sourcé : sans
    # lui, les empreintes déjà remises ne bougent pas.
    co2 = facteur_co2_reseau(company)
    if co2:
        entrees['co2'] = co2
    return entrees


def empreinte_des_entrees(calepinage, langue='fr', sections=None,
                          dossier=None):
    """ACAL221 — l'empreinte (SHA-256 hex) de TOUT ce qu'un livrable lit.

    Stable entre deux lectures sans geste ; change dès qu'UNE entrée change
    (conception, simulation servie, saisie électrique, pose réelle, gabarit,
    photo, langue, sections, titre / client / adresse, marque de la société).
    Lecture PURE : aucune écriture.
    """
    canonique = json.dumps(_entrees_du_livrable(calepinage, langue, sections,
                                                dossier),
                           sort_keys=True, separators=(',', ':'),
                           ensure_ascii=False, default=str)
    return hashlib.sha256(canonique.encode('utf-8')).hexdigest()
