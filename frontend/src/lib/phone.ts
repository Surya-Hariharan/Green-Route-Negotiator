import type { SelectOption } from '@/components/SelectDropdown';

export const PHONE_CODES: SelectOption<string>[] = [
  { value: '+91', label: 'IN +91' },
  { value: '+1', label: 'US +1' },
  { value: '+44', label: 'UK +44' },
  { value: '+61', label: 'AU +61' },
  { value: '+65', label: 'SG +65' },
  { value: '+971', label: 'AE +971' },
  { value: '+49', label: 'DE +49' },
  { value: '+33', label: 'FR +33' },
  { value: '+81', label: 'JP +81' },
];

/** Extracts the local digits if the stored phone starts with the given country code. */
export function stripPhoneCode(phone: string | null | undefined, code: string): string {
  if (!phone) return '';
  const trimmed = phone.trim();
  if (trimmed.startsWith(code)) return trimmed.slice(code.length).trim();
  return trimmed;
}

/** Formats a stored phone + code into a clean readable string. */
export function formatPhone(phone: string | null | undefined, code: string): string {
  if (!phone) return '';
  const trimmed = phone.trim();
  if (trimmed.startsWith('+')) return trimmed;
  return `${code} ${trimmed}`.trim();
}
