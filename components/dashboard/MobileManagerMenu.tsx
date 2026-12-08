import Link from 'next/link'
import {
  ChevronRightIcon,
  CreditCardIcon,
  HeartIcon,
  KeyRoundIcon,
  MessageSquareIcon,
  PackageIcon,
  SettingsIcon,
  type LucideIcon,
} from 'lucide-react'

import { MANAGER_NAV, type ManagerNavKey } from '@/lib/profiles'

const ICONS: Record<Exclude<ManagerNavKey, 'overview'>, LucideIcon> = {
  listings: PackageIcon,
  requests: MessageSquareIcon,
  rentals: KeyRoundIcon,
  favorites: HeartIcon,
  billing: CreditCardIcon,
  settings: SettingsIcon,
}

/** Longer labels than the rail's: here there is room to say what each one is. */
const LABELS: Partial<Record<ManagerNavKey, string>> = {
  listings: 'Moji oglasi',
  rentals: 'Moji najmovi',
  billing: 'Pretplata i krediti',
  settings: 'Podešavanja',
}

/**
 * On phones the manager rail is gone and the bottom nav only reaches Zahtevi
 * and Omiljeni, so Najmovi, Pretplata and Podešavanja had no way in at all.
 * This list is the phone's way into every section of the manager.
 */
export function MobileManagerMenu() {
  const items = MANAGER_NAV.filter(
    (item): item is typeof item & { key: Exclude<ManagerNavKey, 'overview'> } =>
      item.key !== 'overview'
  )

  return (
    <nav aria-label="Profil meni" data-testid="mobile-manager-menu" className="md:hidden">
      <ul className="m-0 list-none divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card p-0">
        {items.map((item) => {
          const Icon = ICONS[item.key]
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className="flex min-h-12 items-center gap-3 px-4 py-3 text-[15px] font-medium text-foreground no-underline active:bg-muted"
              >
                <Icon className="size-[18px] shrink-0 text-zinc-500" strokeWidth={1.8} aria-hidden />
                <span className="flex-1">{LABELS[item.key] ?? item.label}</span>
                <ChevronRightIcon className="size-4 shrink-0 text-zinc-400" aria-hidden />
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
