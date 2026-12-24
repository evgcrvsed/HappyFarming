// Имя игрока: до двадцати любых символов. Нельзя только то, чего не видно: по такому имени игрока не отличить от другого.
export const NICK = 20;
/** Метки, которыми никого не могут звать: в имени не бывает перевода строки. IVAN - помощник, AWAY - ферма соседа, которого придумала игра. */
export const IVAN = '\nivan', AWAY = '\n';

const cut = 'Segmenter' in Intl ? new Intl.Segmenter('ru', { granularity: 'grapheme' }) : null;
/** Символы такие, какими их видит человек: смайлик, собранный из нескольких, считается за один. */
export const letters = (s: string): string[] => cut ? Array.from(cut.segment(s), p => p.segment) : [...s];
/** Пробелы по краям не считаются, а несколько подряд это один. */
export const cleanNick = (v: unknown): string => typeof v === 'string' ? v.slice(0, 1000).normalize('NFC').replace(/\s+/gu, ' ').trim() : '';
/** Семья, профессия, флаг: внутри таких смайликов невидимые знаки на своём месте. */
const GLUED = /\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]*(?:\u200D\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]*)+|\u{1F3F4}[\u{E0020}-\u{E007F}]+/gu;
/** Что не так с именем. Пусто - всё хорошо. */
export function badNick(s: string): string {
  if (!s) return 'Впиши имя';
  if (letters(s).length > NICK) return `Имя: не длиннее ${NICK} символов`;
  if (s.length > 260 || !/[\p{L}\p{N}\p{P}\p{S}]/u.test(s) || /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\u2800\u3164\u115F\u1160\uFFA0]|\p{M}{4}/u.test(s.replace(GLUED, ''))) return 'В имени есть символы, которых не видно. Попробуй другое';
  return '';
}
