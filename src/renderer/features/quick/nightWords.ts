/** The question about a purchase in the quiet hours (an hour typed in them – D167 P1): the quick entry and the editor say the same words. */
export const NIGHT_REFUSAL = 'Cisza nocna: potwierdź zakup i wpisz krótko, dlaczego teraz.'
export const NIGHT_WHY = 'Zakup w ciszy nocnej – dlaczego teraz?'
/** The editor's: the word written is the confirmation. */
export const nightAsk = (q: { from: string; to: string }): string => `Cisza nocna (${q.from}–${q.to}): potwierdź zakup – wpisz wyżej krótko, dlaczego teraz.`
export const nightConfirm = (q: { from: string; to: string }): string => `Potwierdzam zakup w ciszy nocnej (${q.from}–${q.to})`
