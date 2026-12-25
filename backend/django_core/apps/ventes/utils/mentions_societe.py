"""La ligne « raison sociale, forme, capital » de la bande légale d'un document."""


def poser_mention_capital(context):
    """Pose ``entreprise_mention_capital`` (« <raison sociale> <forme> au capital
    de <capital> », phrase de ``quote_engine/identite.mentions_legales``) depuis
    l'identité du profil déjà dans ``context`` (``_company_context``) ; vide sans
    forme ni capital."""
    from html import unescape

    from apps.ventes.quote_engine.identite import mentions_legales
    forme = (context.get('entreprise_forme_juridique') or '').strip()
    capital = (context.get('entreprise_capital_social') or '').strip()
    lignes = (mentions_legales(
        {'nom': context.get('entreprise_nom') or '', 'forme_juridique': forme,
         'capital_social': capital}, gras=None) if forme or capital else None)
    context['entreprise_mention_capital'] = unescape(lignes[0]) if lignes else ''
    return context
