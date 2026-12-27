"""PEM7 — les droits des deux rôles sans geste, et pourquoi.

La liste ne peut que RÉTRÉCIR : dès qu'un geste couvre un droit, ou que le
rôle le perd, sa ligne part et ``PLAFOND`` baisse d'autant. Un droit NEUF ne
vient pas ici : on ajoute un geste dans ``apps/<app>/prise_en_main.py``.

``{rôle: {raison: 'droits séparés par des espaces'}}``
"""

_CONSULTER = 'consultation seule : rien à faire, donc rien à cocher'
_AFFICHAGE = "droit d'affichage d'une donnée, pas une action"
_PORTEE = 'portée des données visibles, pas une action'
_CONFORT = "réglage d'affichage des listes, pas un geste du métier"
_EXPORT = 'export de listes : hors des gestes du premier parcours'
_HORS_PARCOURS = (
    "hors du parcours d'accueil (suivi, devis, visites, chantier, SAV, stock)")
_CATALOGUE = 'aucun geste pour ce droit au catalogue de départ'

EXEMPTIONS = {
    'Commercial': {
        _CONSULTER: (
            'visites_voir ventes_voir calepinage_voir stock_voir '
            'equipement_voir sav_voir parametres_voir reporting_voir '
            'veille_ao_voir'),
        _AFFICHAGE: 'client_pii_voir prix_vente_voir',
        _PORTEE: 'records_scope_soi',
        _CONFORT: 'ux_vue_partager_equipe ux_vue_definir_defaut_role',
        _EXPORT: 'crm_export ventes_export',
        _CATALOGUE: 'crm_creer calepinage_gerer',
        _HORS_PARCOURS: (
            'qhse_voir qhse_gerer projet_voir projet_gerer contrat_voir '
            'contrat_gerer litige_voir litige_gerer kb_voir kb_gerer '
            'ged_voir ged_gerer adsengine_view adsengine_manage'),
    },
    'Technicien': {
        _CONSULTER: (
            'installation_voir equipement_voir sav_voir stock_voir '
            'parametres_voir reporting_voir visites_voir calepinage_voir '
            'btp_voir'),
        _AFFICHAGE: 'client_pii_voir',
        _PORTEE: 'records_scope_equipe',
        _CONFORT: 'ux_vue_partager_equipe ux_vue_definir_defaut_role',
        _CATALOGUE: (
            'installation_gerer sav_repondre_client_externe visites_modifier '
            'calepinage_releve'),
        _HORS_PARCOURS: (
            'qhse_voir qhse_gerer projet_voir projet_gerer contrat_voir '
            'contrat_gerer litige_voir litige_gerer kb_voir kb_gerer '
            'ged_voir ged_gerer adsengine_view adsengine_manage'),
    },
}

# Nombre exact de droits exemptés par rôle : il ne fait que baisser.
PLAFOND = {'Commercial': 32, 'Technicien': 31}
