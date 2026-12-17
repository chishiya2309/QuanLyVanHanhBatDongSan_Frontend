export interface SearchCustomer {
  id: string;
  fullName: string;
  phone?: string;
  identityNo?: string;
}

export const fold = (s: string) => s.toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/đ/g, 'd');

export const phoneDigits = (s: string) => s.replace(/[^\d+]/g, '').replace(/^\+84/, '0');

export function searchTerm(query: string) {
  const clean = query.trim().replace(/\s+/g, ' ');
  return /^[+\d\s().-]+$/.test(clean) && /\d/.test(clean) ? phoneDigits(clean) : fold(clean);
}

export function searchCustomers(customers: SearchCustomer[], query: string) {
  const q = searchTerm(query);
  const parts = q.split(' ');
  const numeric = /^\d+$/.test(q);
  const ranked = [];
  for (const customer of customers) {
    const value = numeric ? phoneDigits(customer.phone ?? '') : fold(customer.fullName).trim().replace(/\s+/g, ' ');
    const suffix = numeric && q.length === 4 && customer.identityNo?.endsWith(q);
    const rank = !q || value === q || suffix ? 0 : value.startsWith(q) ? 1 : 2;
    if (rank < 2 || parts.every(part => value.includes(part))) ranked.push({ customer, rank });
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.customer.fullName.localeCompare(b.customer.fullName, 'vi'))
    .map(item => item.customer);
}
