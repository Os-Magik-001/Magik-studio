// A phone number the way the network takes it: "+", the country code, the number. Sellers type
// them every way: "514 555-0199", "(514) 555-0199 poste 12", "1-514-555-0199", "+33 6 12 34 56
// 78". Ten digits are a number in Canada or the United States; any other country needs its code.
// Null when it can't be dialled as it is written.

const NORTH_AMERICA = /^[2-9]\d{2}[2-9]\d{6}$/;

// The area codes of Canada. "+437 238 0199" is a Toronto number whose 1 was forgotten; read as it
// is written, it would ring somewhere in Austria.
const CANADA = new Set(
  "204 226 236 249 250 257 263 289 306 343 354 365 367 368 382 387 403 416 418 428 431 437 438 450 460 468 474 506 514 519 537 548 568 579 581 584 587 604 613 639 647 672 683 705 709 742 753 778 780 782 807 819 825 851 867 873 879 902 905 942".split(" "),
);
// A country code written apart ("+64 7 927 0199") says which country it is.
const COUNTRY_APART = /^\+\s*\(?\d{1,2}[^\d]/;

export function e164(phone: string | null | undefined): string | null {
  // An extension isn't dialled: the seller types it on the keypad once someone answers.
  const main = (phone ?? "").trim().replace(/[\s,;]*(?:extension|ext\.?|poste|x|#)\s*\d{1,6}\s*$/i, "");
  // Letters left: it isn't a number, or there are two of them.
  if (/[a-z]/i.test(main)) return null;
  // "+44 (0)20 …": the zero in brackets is for calls inside the country.
  let digits = main.replace(/^(\s*(?:\+|00|011).*?)\(0\)/, "$1").replace(/\D/g, "");
  let international = main.startsWith("+");
  if (!international && digits.startsWith("011")) [digits, international] = [digits.slice(3), true];
  else if (!international && digits.startsWith("00")) [digits, international] = [digits.slice(2), true];
  if (main.startsWith("+") && NORTH_AMERICA.test(digits) && CANADA.has(digits.slice(0, 3)) && !COUNTRY_APART.test(main)) digits = `1${digits}`;
  if (!international && NORTH_AMERICA.test(digits)) digits = `1${digits}`;
  else if (!international && !(digits.length === 11 && digits.startsWith("1"))) return null;
  if (digits.startsWith("1") && !NORTH_AMERICA.test(digits.slice(1))) return null;
  return /^[1-9]\d{6,14}$/.test(digits) ? `+${digits}` : null;
}

// How a number reads: (514) 555-0199 for Canada and the United States, as it is elsewhere.
export function readable(number: string) {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(number);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : number;
}
