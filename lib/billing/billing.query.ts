export const billingKeys = {
  all: ['billing'] as const,
  catalog: () => [...billingKeys.all, 'catalog'] as const,
  summary: () => [...billingKeys.all, 'summary'] as const,
  historyAll: () => [...billingKeys.all, 'history'] as const,
  history: (page: number) => [...billingKeys.all, 'history', page] as const,
  order: (token: string) => [...billingKeys.all, 'order', token] as const,
}
