"""Qui a écrit chaque texte libre des chantiers (``core.texte_libre``) : la
dernière ligne du journal qui nomme le champ. Sans trace : auteur inconnu
(``None``) — une réserve et une ligne de consommation n'ont pas de journal
par champ, leur auteur n'est donc jamais connu."""
from core.texte_libre import declarer_auteur


def _par_le_journal(modele_journal, lien):
    def auteur(objet, champ):
        from django.apps import apps
        if objet.pk is None:
            return None
        journal = apps.get_model('installations', modele_journal)
        ligne = (journal.objects.filter(**{lien: objet.pk}, field=champ)
                 .order_by('-id').values_list('user_id', flat=True)[:1])
        return ligne[0] if ligne else None
    return auteur


def _de_la_ligne(activite, champ):
    """Une ligne du fil appartient à qui l'a écrite — sauf celle qui recopie
    un autre texte (``field`` posé par ``log_note(cite=…)``) : à personne."""
    return None if activite.field else activite.user_id


def declarer():
    declarer_auteur('installations.installation',
                    _par_le_journal('InstallationActivity', 'installation_id'))
    declarer_auteur('installations.intervention',
                    _par_le_journal('InterventionActivity', 'intervention_id'))
    declarer_auteur('installations.installationactivity', _de_la_ligne)
    declarer_auteur('installations.interventionactivity', _de_la_ligne)
