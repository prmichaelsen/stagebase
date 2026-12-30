export function seasonalRules(json: string | null | undefined): { months: number[]; start_time: string }[]
export function startTimeOn(date: string, startTime: string | null | undefined, seasonalJson: string | null | undefined): string | null
export function parseSeasonalStart(spec: string): { json: string | null; error?: undefined } | { error: string; json?: undefined }
export function seasonalStartSql(dateCol: string, s: string): string
