"""D107-9 — à QUI s'adresse chaque pièce de l'écran Documents.

La SEULE table : ``documents/`` la sert (clé ``publics``), l'écran la lit et ne
la recopie pas. Publics confirmés par le fondateur le 24/12/2026 (distributeur,
client, interne) ; « équipe de pose » reçoit les plans de chantier. Les codes
sont ceux des inventaires ``documents/`` et ``sorties/`` ; s'y ajoutent
``schema_unifilaire`` (livré par la carte « Schéma électrique ») et ``kml``.
"""

_PUBLICS = (
    ('client', 'Pour le client', (
        'rapport_etude', 'manuel_proprietaire', 'pertes_en_postes',
        'dossier_fin_chantier', 'image_3d')),
    ('distributeur', 'Pour le distributeur d’électricité', (
        'schema_unifilaire', 'note_calcul_pdf', 'plan_masse_pdf')),
    ('pose', 'Pour l’équipe de pose', (
        'plan_cablage', 'planche_pdf', 'plan_pose_pdf', 'plan_toiture_pdf',
        'pack_technique', 'plan_lestage_pdf')),
    ('interne', 'Usage interne', (
        'document_asbuilt', 'dxf', 'tableur_xlsx', 'tableur_csv',
        'rapport_ombrage', 'export_projet_json', 'diagramme_pertes',
        'presentation_compacte', 'planche_svg', 'planche_png', 'kml')),
)


def publics_servis():
    """``[{cle, libelle, codes}]``, dans l'ordre d'affichage."""
    return [{'cle': cle, 'libelle': libelle, 'codes': list(codes)}
            for cle, libelle, codes in _PUBLICS]
