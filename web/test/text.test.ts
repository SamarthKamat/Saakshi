import { describe, expect, it } from 'vitest';
import { extractNumbers, spellAlnum } from '../src/engine/text';

const values = (s: string) => extractNumbers(s).map((n) => n.value);

describe('Hinglish number normaliser', () => {
  it.each<[string, number]>([
    ['aath saat chhe do', 8762],
    ['chaar hazaar paanch sau ikkees', 4521],
    ['char panch do saat', 4527],
    ['zero point two', 0.2],
    ['shunya dashamlav do', 0.2],
    ['seven seven eight two zero one', 778201],
    ['two hundred thirty one', 231],
    ['two thirty one', 231],
    ['forty five twenty seven', 4527],
    ['do sau tees', 230],
    ['teen sau baawan', 352],
    ['teen sau bawan', 352],
    ['chaar sau baees', 422],
    ['unnees sau', 1900],
    ['ninety nine thousand', 99000],
    ['nau nau', 99],
    ['double seven', 77],
    ['triple five', 555],
    ['dhai', 2.5],
    ['dedh', 1.5],
    ['saade teen', 3.5],
    ['saade paanch meter', 5.5],
    ['sava do', 2.25],
    ['paune teen', 2.75],
    ['twenty three point five', 23.5],
    ['teen kilowatt', 3],
    ['4,527', 4527],
    ['0000.2', 0.2],
    ['४५२७', 4527],
    ['चार हज़ार पांच सौ सत्ताईस', 4527],
    ['एक दो तीन चार', 1234],
    ['बाईस', 22],
    ['डेढ़', 1.5],
  ])('"%s" is %d', (text, value) => {
    expect(values(text)).toEqual([value]);
  });

  it('keeps leading zeros of digit-by-digit sequences for identifiers', () => {
    expect(extractNumbers('zero one nine two three three')[0].digits).toBe('019233');
  });

  it('finds no numbers in ordinary speech', () => {
    for (const s of ['earth wire laga hai', 'koi tampering ke nishaan nahi hain', 'tin sheet', 'tanki ki chhaya subah thodi padti hai', 'pakki chhat hai lenter wali']) {
      expect(values(s), s).toEqual([]);
    }
  });

  it('marks everyday words that are also numbers as ambiguous', () => {
    const [n] = extractNumbers('ek patli si daraar hai');
    expect(n.ambiguousOnly).toBe(true);
  });
});

describe('spelled identifiers', () => {
  it.each<[string, string]>([
    ['SM 24 A 019233', 'SM24A019233'],
    ['S M two four A zero one nine two three three', 'SM24A019233'],
    ['seal S L seven seven eight two zero one', 'SL778201'],
    ['E M four one eight seven six two', 'EM418762'],
    ['ई एम 418762', 'EM418762'],
  ])('"%s" contains %s', (text, id) => {
    expect(spellAlnum(text)).toContain(id);
  });
});
