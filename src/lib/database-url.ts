/**
 * Neon's addresses say `sslmode=require`. The database library already treats
 * that as `verify-full`, the strict mode that also checks who is answering, but
 * it warns that a later version will be less strict. Asking for the strict mode
 * by name keeps it that way.
 */
export function withStrictSsl(address: string) {
  if (/[?&]uselibpqcompat=true\b/.test(address)) return address;
  return address.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/, "$1verify-full");
}
