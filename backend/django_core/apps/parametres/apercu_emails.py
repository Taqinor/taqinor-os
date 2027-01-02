"""Aperçu d'un e-mail client avec des valeurs d'exemple, AVANT l'enregistrement.

Le texte vient de l'écran ; il est rendu par ``EmailTemplate.textes_de`` puis
``EmailTemplate.rendre``, les deux étapes de l'envoi : rien n'est réécrit ici.
"""
from .models_email import (
    CLES_EMAIL_SANS_LIEN, CLES_EMAIL_SUJET_SEUL, EmailTemplate,
)

LANGUES = ('fr', 'en', 'ar')

#: Clés dont l'envoi passe la civilité du client ; les autres la laissent vide
#: (ticket, livraison, rappel de rendez-vous), et l'aperçu fait de même.
_CLES_AVEC_CIVILITE = (
    'devis', 'facture', 'relance', 'notification', 'pre_echeance', 'envoi_devis')


def valeurs_exemple(cle):
    """Valeurs d'EXEMPLE de chaque mot entre accolades. ``entreprise`` n'y est
    pas : c'est le vrai nom de la société, résolu par le rendu."""
    avec_civilite = cle in _CLES_AVEC_CIVILITE
    nom = 'Alami Karim' if avec_civilite else 'Karim Alami'
    if cle == 'envoi_devis':
        nom = f'Bonjour {nom},'  # l'envoi du devis met tout le salut dans {nom}
    return {
        'civilite': 'M.' if avec_civilite else '', 'nom': nom,
        'reference': 'EXEMPLE-001', 'n': '3', 'validite': '31/12/2030',
        'lien': 'https://exemple.com/suivi',
        'lien_rdv': 'https://exemple.com/rendez-vous',
    }


def apercu_email(company, cle, textes, langue):
    """L'e-mail tel qu'il partirait si ``textes`` était enregistré.

    ``remplaces`` : champs que l'envoi remplace par le texte standard de
    l'application (laissés vides ici). Devis, facture et relance partent avec
    un document joint et sans lien, donc un texte qui contient {lien} n'y est
    jamais utilisé.
    """
    brouillon = EmailTemplate(company=company, cle=cle, **{
        champ: valeur or '' for champ, valeur in textes.items()})
    choisis = EmailTemplate.textes_de(brouillon, cle, langue)
    rendu = EmailTemplate.rendre(company, cle, choisis, **valeurs_exemple(cle))
    remplaces = [
        champ for champ in ('sujet', 'corps')
        if cle in CLES_EMAIL_SANS_LIEN and (
            '{lien}' in choisis[champ] or not getattr(brouillon, champ).strip())]
    if cle in CLES_EMAIL_SUJET_SEUL:
        rendu['corps'] = ''
    rendu.update({champ: '' for champ in remplaces})
    champs = ['sujet'] if cle in CLES_EMAIL_SUJET_SEUL else ['sujet', 'corps']
    return {
        'cle': cle, 'langue': langue, **rendu, 'remplaces': remplaces,
        'repli_francais': langue != 'fr' and not all(
            getattr(brouillon, f'{champ}_{langue}').strip() for champ in champs),
    }
