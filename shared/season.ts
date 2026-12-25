// Время года: одно для всех и всегда по настоящему календарю. Первого марта начинается весна, первого июня - лето.
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
/** when - когда, from - с какого дня, till - до какого, name - как называются семена этого сезона. */
export const SAY: Record<Season, { now: string; when: string; from: string; till: string; name: string }> = {
  spring: { now: 'Весна', when: 'весной', from: 'с 1 марта', till: 'до конца мая', name: 'Весенние' },
  summer: { now: 'Лето', when: 'летом', from: 'с 1 июня', till: 'до конца августа', name: 'Летние' },
  autumn: { now: 'Осень', when: 'осенью', from: 'с 1 сентября', till: 'до конца ноября', name: 'Осенние' },
  winter: { now: 'Зима', when: 'зимой', from: 'с 1 декабря', till: 'до конца февраля', name: 'Зимние' },
};
/** Место дня в году от 0 до 16, по четыре на сезон. 0 - первое марта. */
export function yearPos(d: Date): number {
  const m = d.getMonth(), days = new Date(d.getFullYear(), m + 1, 0).getDate();
  return ((m + 10) % 12 + (d.getDate() - 1) / days) / 12 * 16;
}
export const seasonOf = (d: Date): Season => SEASONS[Math.floor(yearPos(d) / 4)];
/** Сколько дней осталось до конца сезона вместе с сегодняшним. */
export function daysLeft(d: Date): number {
  const y = d.getFullYear(), m = d.getMonth();
  return Math.round((+new Date(y, Math.floor((m + 1) / 3) * 3 + 2, 1) - +new Date(y, m, d.getDate())) / 864e5);
}
