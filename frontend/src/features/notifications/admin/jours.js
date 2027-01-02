/* Aujourd'hui à Casablanca, au format des champs date. */
export const aujourdhui = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Casablanca',
}).format(new Date())
