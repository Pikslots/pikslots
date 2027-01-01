/** Whether `value` has something in it besides spaces, tabs and line breaks. */
export function isNotBlank(value: string | null | undefined): boolean {
  return !!value && /\S/.test(value);
}
