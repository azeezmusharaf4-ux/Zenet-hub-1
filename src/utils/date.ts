export const parseTxTimestamp = (dateInput: any): number => {
  if (!dateInput) return 0;
  if (typeof dateInput === 'number') return dateInput;
  if (dateInput instanceof Date) return dateInput.getTime();
  const str = String(dateInput).trim();
  if (!str) return 0;
  // Standardize SQL/Firestore timestamps with space separators (e.g. "YYYY-MM-DD HH:mm:ss" -> "YYYY-MM-DDTHH:mm:ss")
  const normalized = str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') : str;
  const parsed = new Date(normalized).getTime();
  if (!isNaN(parsed)) return parsed;
  const num = Number(str);
  if (!isNaN(num) && num > 100000000) return num;
  return 0;
};
