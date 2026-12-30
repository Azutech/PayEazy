/** Returns the number in E.164 form (Nigeria by default), or null if invalid. */
export function normalizePhoneNumber(phone: string): string | null {
  const cleaned = phone.trim().replace(/[\s\-().]/g, '');
  let normalized = cleaned;
  if (cleaned.startsWith('0')) normalized = '+234' + cleaned.slice(1);
  else if (cleaned.startsWith('234')) normalized = '+' + cleaned;
  else if (!cleaned.startsWith('+')) normalized = '+234' + cleaned;
  return /^\+[1-9]\d{9,14}$/.test(normalized) ? normalized : null;
}
