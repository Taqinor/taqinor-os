# -*- coding: utf-8 -*-
"""La GARDE de mise en page du rapport d'étude : quel code l'imprime.

Une version remise est resservie tant que son empreinte tient
(:mod:`services.empreinte_livrable`). Un rapport imprimé AUTREMENT doit donc
monter ``VERSION_RENDU`` ; pour que l'oubli se voie, la valeur
:func:`_empreinte_du_rendu` est figée à côté de la version et un test les
compare.

Ce qui est gardé : le code et les données qui font le TEXTE ou le DESSIN du
rapport. Ce qui ne l'est pas : les calculs (``electrique``, ``devis_retenu``,
``tensions_chaines``…), dont le résultat entre déjà dans l'empreinte. D'un
module de calcul dont le rapport n'emprunte qu'une phrase ou un libellé, seule
CETTE définition est gardée.

Refiger la valeur, depuis n'importe quel dossier et sans Django :

    python backend/django_core/apps/calepinage/tests/garde_rendu.py

Outil de développement : seuls les tests l'appellent, il vit donc avec eux.
"""
from __future__ import annotations

import ast
import hashlib
import re
from pathlib import Path

__all__ = ['COMMANDE', 'figer']

#: La commande citée par le test quand la valeur ne tient plus.
COMMANDE = ('python backend/django_core/apps/calepinage/tests/'
            'garde_rendu.py')

_SERVICES = Path(__file__).resolve().parents[1] / 'services'
#: ``backend/django_core`` : les chemins gardés en partent.
_RACINE = _SERVICES.parents[2]
_APP = 'apps/calepinage/'
_S = _APP + 'services/'

#: Les fichiers gardés EN ENTIER, en plus de ``services/rapport/*.py``.
FICHIERS = (
    _S + 'documents/gabarit_document.py',
    _S + 'documents/libelles_document.py',
    _S + 'diagramme_energie.py',
    _S + 'diagramme_pertes.py',
    _S + 'export_tableur.py',
    _S + 'feuille_surface_terrain.py',
    _S + 'libelle_materiel.py',
    _S + 'note_calcul.py',
    _S + 'periode_meteo.py',
    _S + 'planche.py',
    _S + 'planche_mentions.py',
    _S + 'provenance_document.py',
    _S + 'rapport_ombrage.py',
    _S + 'sld.py',
    _APP + 'contract_samples/rapport_etude.json',
    _APP + 'donnees/banc_validation.json',
    'core/electrique/schema.py',
    'core/electrique/schema_electrique.py',
    'core/pdf.py',
)

#: Les modules dont le rapport n'emprunte que ces définitions.
DEFINITIONS = {
    _S + 'agregation_electrique.py': (
        'non_raccordes_servis', 'phrase_non_raccordes'),
    _S + 'chaine_pertes.py': ('LIBELLES', 'POSTE_PAR_ETAPE'),
    _S + 'courbe_charge.py': (
        'CONSO_DECLAREE_SUR_LA_FICHE', 'kwh_declares_servis'),
    _S + 'documents/document_asbuilt.py': (
        'COTE_LONG_PHOTO_PX', 'QUALITE_JPEG_PHOTO', '_photo_pour_impression',
        '_photos_du_calepinage'),
    _S + 'ecart_devis.py': ('MOTIFS_ECART_DEVIS', '_PREFIXE'),
    _S + 'equipements.py': ('FAMILLES', 'MENTION_EN_RECALCUL'),
    _S + 'etapes/__init__.py': ('ORIGINE_POSTE_CALEPINAGE',),
    _S + 'etapes/acces_module.py': ('_repere_du_pan',),
    _S + 'etapes/batterie.py': ('CLE_CONTEXTE', 'MOTIF_SANS_DECLARATION'),
    _S + 'etapes/bifacial.py': (
        'LECTURE_REPERE_FICHIER', 'LECTURE_REPERE_PVGIS',
        'MOTIF_REFLECHIE_ABSENTE', 'MOTIF_REFLECHIE_ABSENTE_FICHIER'),
    _S + 'etapes/ombrage_diffus.py': ('facteur_du_pan',),
    _S + 'etapes/ombrage_table.py': ('_forme_valide', 'table_du_pan'),
    _S + 'etapes/vieillissement.py': (
        'PHRASE_SANS_DEGRADATION', 'PHRASE_SANS_DEGRADATION_DANS_N_ANS',
        '_SIGNE_SANS_DEGRADATION', '_phrase_sans_degradation',
        'phrase_du_motif_duree'),
    _S + 'images_document.py': (
        '_octets_et_mime', 'derniere_image_encodee', 'image_est_fraiche',
        'image_recente'),
    _S + 'meteo_fichier.py': ('MOTIF_COMPOSANTES_ABSENTES_FICHIER',),
    _S + 'norme.py': ('NORME_FRANCAISE',),
    _S + 'parametres_cles.py': (
        'CLES_ELECTRIQUE_SOCIETE', 'CLES_SIMULATION', 'REGISTRES',
        'registre'),
    _S + 'photos.py': ('photo_en_ligne',),
    _S + 'pvgis_serie.py': ('MOTIF_COMPOSANTES_ABSENTES',),
    _S + 'raccordement.py': ('INTITULES_SAISIE',),
    _S + 'site.py': (
        'MENTION_FUSEAU_INCONNU', 'MENTION_FUSEAU_PROFIL', 'SOURCE_PVGIS',
        '_fuseau_du_profil', 'fuseau_du_site'),
    _S + 'valeurs.py': ('nombre',),
    'core/dates.py': ('TZ_METIER',),
    'core/electrique/types.py': ('COTE_DC', 'fr', 'libelle_entree_mppt'),
}


def _contenu(chemin):
    """Les octets du fichier, fins de ligne normalisées (Windows = CI)."""
    return (_RACINE / chemin).read_bytes().replace(b'\r\n', b'\n')


def _definitions(chemin, noms):
    """Le texte source des définitions ``noms`` (niveau module) de ``chemin``.

    Raises:
        LookupError: une définition renommée ou déplacée — la table
            :data:`DEFINITIONS` doit la suivre, jamais l'ignorer.
    """
    source = _contenu(chemin).decode('utf-8')
    noeuds = {}
    for noeud in ast.parse(source).body:
        if isinstance(noeud, (ast.FunctionDef, ast.ClassDef)):
            portes = [noeud.name]
        elif isinstance(noeud, ast.Assign):
            portes = [c.id for cible in noeud.targets
                      for c in ast.walk(cible) if isinstance(c, ast.Name)]
        elif isinstance(noeud, ast.AnnAssign):
            portes = [getattr(noeud.target, 'id', '')]
        else:
            continue
        for nom in portes:
            noeuds[nom] = noeud
    absents = [nom for nom in noms if nom not in noeuds]
    if absents:
        raise LookupError(
            '%s ne définit plus %s : corrigez DEFINITIONS dans '
            'tests/garde_rendu.py.' % (chemin, ', '.join(absents)))
    return '\n'.join(ast.get_source_segment(source, noeuds[nom])
                     for nom in noms).encode('utf-8')


def _empreinte_du_rendu():
    """Le SHA-256 de tout ce qui met le rapport d'étude en page."""
    pieces = {chemin: _contenu(chemin) for chemin in FICHIERS}
    for fichier in (_SERVICES / 'rapport').glob('*.py'):
        chemin = _S + 'rapport/' + fichier.name
        pieces[chemin] = _contenu(chemin)
    for chemin, noms in DEFINITIONS.items():
        pieces[chemin] = _definitions(chemin, noms)
    total = hashlib.sha256()
    for chemin in sorted(pieces):
        total.update(chemin.encode('utf-8') + b'\0')
        total.update(hashlib.sha256(pieces[chemin]).digest())
    return total.hexdigest()


def figer():
    """Range la valeur du jour dans ``EMPREINTE_DU_RENDU``, sous la
    ``VERSION_RENDU`` écrite dans ``empreinte_livrable.py`` (à monter à la
    main AVANT, si le document imprimé change). Rend ``(version, valeur)``."""
    module = _SERVICES / 'empreinte_livrable.py'
    texte = module.read_bytes().decode('utf-8')
    fin = '\r\n' if '\r\n' in texte else '\n'
    version = int(re.search(r'^VERSION_RENDU = (\d+)', texte, re.M).group(1))
    valeur = _empreinte_du_rendu()
    ligne = "    %d: '%s'," % (version, valeur)
    texte, remplacees = re.subn(r"^    %d: '[0-9a-f]*'," % version, ligne,
                                texte, flags=re.M)
    if not remplacees:
        entete = 'EMPREINTE_DU_RENDU = {' + fin
        if texte.count(entete) != 1:
            raise LookupError('EMPREINTE_DU_RENDU introuvable.')
        texte = texte.replace(entete, entete + ligne + fin)
    module.write_bytes(texte.encode('utf-8'))
    return version, valeur


if __name__ == '__main__':
    print('VERSION_RENDU %d : %s' % figer())
