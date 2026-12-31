/**
 * ISBN helpers. Readers paste ISBNs with hyphens and spaces; we store the bare digits and check
 * the check digit so a typo is caught before it's saved.
 */
export function normalizeIsbn(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

export function isValidIsbn(isbn: string): boolean {
  if (/^[0-9]{9}[0-9X]$/.test(isbn)) {
    let sum = 0;
    for (let i = 0; i < 10; i += 1) {
      const c = isbn[i]!;
      sum += (c === 'X' ? 10 : Number(c)) * (10 - i);
    }
    return sum % 11 === 0;
  }
  if (/^[0-9]{13}$/.test(isbn)) {
    let sum = 0;
    for (let i = 0; i < 13; i += 1) sum += Number(isbn[i]) * (i % 2 === 0 ? 1 : 3);
    return sum % 10 === 0;
  }
  return false;
}
