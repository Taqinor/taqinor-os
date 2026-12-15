# -*- coding: utf-8 -*-
"""ACAL163 — la pièce « schéma unifilaire » du dossier réglementaire et le
bloc du rapport sont produits par le schéma NATIF du calepinage.

LE CONSTAT (C-ACAL-061)
-----------------------
``reglementaire._rendus_du_module._schema`` et
``rapport/electrique.py::bloc_schema_unifilaire`` lisaient
``schema_unifilaire_svg(devis=…)`` : sans devis lié, la pièce refusait (« il
se produit depuis le devis lié ») ; avec un devis, l'édition du schéma faite
dans l'atelier (``sld_edition``) n'était jamais imprimée. Désormais UNE
fonction (``bloc_schema_unifilaire``) lit ``sld.schema_du_calepinage`` —
conception réelle, édition appliquée — et le dossier l'appelle.

Aucune doublure : Produit et FicheTechnique créés en base, entrée posée par
``enregistrer_entree`` (patron ``BaseConceptionReelle``, ACAL55). Les essais
qui rendent un PDF (WeasyPrint + PyMuPDF réels) portent ``@tag('pdf')``.
"""
from __future__ import annotations

from django.test import tag

from apps.calepinage.models import Calepinage
from apps.calepinage.services.rapport.electrique import (
    MOTIF_SCHEMA_INDISPONIBLE, bloc_schema_unifilaire,
)
from apps.calepinage.services.reglementaire import (
    DossierRefuse, _rendus_du_module,
)
from apps.calepinage.services.sld import (
    enregistrer_edition_sld, schema_du_calepinage,
)
from apps.ventes.models import Devis

from .acal_livrables_helpers import exiger_bibliotheques_pdf
from .test_acal_sld_conception_reelle import BaseConceptionReelle

#: ≤ 22 caractères : le titre d'un bloc du schéma est tronqué au-delà
#: (``core.electrique.schema._CARACTERES_TITRE``, PV39) — le libellé édité
#: doit s'y lire EN ENTIER.
LIBELLE_EDITE = 'PV toiture sud ACAL163'


def _textes_pdf(octets):
    import fitz

    document = fitz.open(stream=octets, filetype='pdf')
    try:
        return ''.join(page.get_text() for page in document)
    finally:
        document.close()


def _piece_schema(calepinage):
    return _rendus_du_module(calepinage, calepinage.company)[
        'schema_unifilaire']()


class SchemaIndisponible(BaseConceptionReelle):
    """``svg`` None : le signalement reprend bloquants/manquantes."""

    def test_svg_none_signale_bloquants(self):
        # Aucun matériel désigné ; sans épingle, aucun appel météo.
        sans_epingle = {cle: valeur for cle, valeur
                        in self.calepinage.roof_layout.items() if cle != 'pin'}
        muet = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Sans matériel',
            roof_layout=sans_epingle)
        schema = schema_du_calepinage(muet)
        self.assertIsNone(schema['svg'])
        raisons = list(schema['bloquants']) + list(schema['manquantes'])
        self.assertTrue(raisons)
        with self.assertRaises(DossierRefuse) as refus:
            _piece_schema(muet)
        self.assertEqual(refus.exception.piece, 'schema_unifilaire')
        message = str(refus.exception)
        self.assertTrue(message.startswith(MOTIF_SCHEMA_INDISPONIBLE[:-1]))
        for raison in raisons:
            self.assertIn(str(raison), message)
        # Le rapport lit la MÊME phrase (une seule fonction la compose).
        octets, motif = bloc_schema_unifilaire(muet)
        self.assertIsNone(octets)
        self.assertEqual(motif, message)
        self.assertNotIn('devis lié', message)

    def test_aucun_panneau_pose_le_schema_le_dit_sans_500(self):
        """R64 D3 — matériel complet (ici désigné ; sur la pile, celui de la
        conception du lead, servi à la fin de son calcul) mais AUCUN panneau
        posé : la conception n'a ni résultat ni manquante. Le GET répondait
        500 (``None.chaines`` dans ``blocs_du_schema``) ; il rend 200, ``svg``
        nul et le motif qui nomme le geste. Le POST d'édition, le DXF, le PDF
        et l'annexe technique lisent la même porte."""
        from apps.calepinage.services.electrique import enregistrer_entree
        from apps.calepinage.services.sld import (
            MOTIF_SCHEMA_SANS_PANNEAU, document_electrique_du_calepinage,
        )

        sans_pose = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Sans pose',
            roof_layout={'version': 2, 'zones': []})
        enregistrer_entree(sans_pose, {
            'module_produit': self.module.pk,
            'onduleur_produit': self.onduleur.pk,
            'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
            'phases': 3,
        })
        url = '/api/django/calepinage/calepinages/%d/schema-unifilaire/' % sans_pose.pk
        reponse = self.api.get(url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIsNone(reponse.data['svg'])
        self.assertEqual(reponse.data['manquantes'], [])
        self.assertEqual(reponse.data['bloquants'], [MOTIF_SCHEMA_SANS_PANNEAU])
        # Lot 22 (reprise) — la phrase de l'écran, mot pour mot (l'écran la
        # titre « Schéma pas encore disponible », jamais « non conforme »).
        self.assertEqual(
            MOTIF_SCHEMA_SANS_PANNEAU,
            "Aucun panneau n'est posé : posez les panneaux à l'étape "
            "Panneaux, le schéma se dessinera ensuite.")
        self.assertIsNone(document_electrique_du_calepinage(sans_pose))
        for suffixe in ('schema-unifilaire.dxf/', 'schema-unifilaire.pdf/'):
            refus = self.api.get(url.replace('schema-unifilaire/', suffixe))
            self.assertEqual(refus.status_code, 409, suffixe)
            # Lot 22 (reprise) — la phrase seule, sans « caractéristique devinée ».
            self.assertEqual(refus.data['schema'], MOTIF_SCHEMA_SANS_PANNEAU)
        octets, motif = bloc_schema_unifilaire(sans_pose)
        self.assertIsNone(octets)
        # Lot 22 (reprise) — un document ne parle pas des étapes de l'écran.
        self.assertEqual(
            motif, "Schéma unifilaire non établi : aucun panneau n'est posé.")
        self.assertNotIn('étape', motif)


@tag('pdf')
class SchemaDuDossier(BaseConceptionReelle):

    def setUp(self):
        exiger_bibliotheques_pdf()
        super().setUp()
        self._norme_francaise()

    def test_sans_devis_la_piece_est_rendue(self):
        self.assertIsNone(self.calepinage.devis_id)
        premier = _piece_schema(self.calepinage)
        self.assertTrue(premier.startswith(b'%PDF'))
        # Aucune écriture : deux générations ⇒ même schéma imprimé.
        second = _piece_schema(self.calepinage)
        self.assertEqual(_textes_pdf(premier), _textes_pdf(second))

    def test_libelle_edite_present(self):
        devis = Devis.objects.create(
            company=self.company, client=self.client_a,
            reference='DEV-ACAL163-1')
        self.calepinage.devis = devis
        self.calepinage.save()
        enregistrer_edition_sld(self.calepinage,
                                {'libelles': {'champ': LIBELLE_EDITE}})
        self.calepinage.refresh_from_db()
        # Le schéma coupe un libellé long à la ligne (« PV toiture\nsud ACAL163 ») : on compare le texte aux
        # espacements normalisés, le libellé entier et dans l'ordre (nuits release-verify du 09 au 14/12).
        texte = ' '.join(_textes_pdf(_piece_schema(self.calepinage)).split())
        self.assertIn(' '.join(LIBELLE_EDITE.split()), texte)

    def test_rapport_bloc_schema_natif(self):
        octets, motif = bloc_schema_unifilaire(self.calepinage)
        self.assertIsNone(motif)
        self.assertEqual(_textes_pdf(octets),
                         _textes_pdf(_piece_schema(self.calepinage)))
