// Which of a series' upcoming dates its page leads with.

type DateException = { date: string; status: string; note: string | null }

/**
 * Split upcoming events (soonest first) into the headline date and the rest.
 * `next` is the first date the series has not skipped, or undefined when every
 * loaded date is skipped. `others` is the "Next dates" list: each skipped date
 * that comes before `next`, then up to `after` dates that follow it.
 */
export function splitNextDates<E extends { date: string }>(
  upcoming: E[],
  exceptions: DateException[] | undefined,
  after = 3,
): { next: E | undefined; others: E[] } {
  const i = upcoming.findIndex(e => !skipFor(exceptions, e.date))
  if (i === -1) return { next: undefined, others: upcoming }
  return {
    next: upcoming[i],
    others: [...upcoming.slice(0, i), ...upcoming.slice(i + 1, i + 1 + after)],
  }
}

/** The exception that skips this date, or undefined when the date is on. */
export function skipFor(
  exceptions: DateException[] | undefined,
  date: string,
): DateException | undefined {
  return exceptions?.find(x => x.date === date && x.status === 'skipped')
}
