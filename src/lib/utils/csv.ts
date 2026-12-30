/**
 * Rows as text a spreadsheet can open. The first character tells Excel to read
 * accents correctly, and a leading quote stops a value from running as a formula.
 */
export function toCsv(rows: string[][]): string {
  const cell = (value: string) => {
    const isPhoneOrNumber = /^[+-]?[\d\s().-]+$/.test(value);
    const safe = /^[=+\-@\t\r]/.test(value) && !isPhoneOrNumber ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\n');
}
