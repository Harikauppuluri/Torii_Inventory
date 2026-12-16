import { Link, Outlet, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import {
  ActivityIcon, ContactRoundIcon, BoxesIcon, BuildingIcon, ChevronsUpDownIcon, FileUpIcon, KeyRoundIcon, LayoutDashboardIcon, LinkIcon, ListChecksIcon,
  LogOutIcon, MonitorIcon, MoonIcon, SettingsIcon, ShapesIcon, ShieldIcon, SunIcon, TagsIcon, UsersIcon,
} from 'lucide-react'
import type { Permission } from '@shared/permissions'
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarMenuSkeleton, SidebarProvider, SidebarTrigger,
} from '@/components/ui/sidebar'
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu'
import { Alert, AlertAction, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/user-avatar'
import { Logo } from '@/components/brand/logo'
import { Skeleton } from '@/components/ui/skeleton'
import { PagePending } from '@/components/route-states'
import { Truncated } from '@/components/truncated'
import { configQuery } from '@/lib/config'
import { api } from '@/lib/api'
import { requireSession } from '@/lib/guard'
import { hasPermission, useAuth } from '@/stores/auth.store'
import { useUi } from '@/stores/ui.store'

export const Route = createFileRoute('/_authorized')({
  beforeLoad: ({ location }) => requireSession(location.href),
  loader: ({ context }) => context.queryClient.ensureQueryData(configQuery),
  pendingComponent: ShellPending,
  component: AppShell,
})

/**
 * Shown while the session and config load on a fresh page: the frame (sidebar, logo, header) is drawn right away and
 * only the parts that depend on data are skeletons, so the page never flashes as one big grey block.
 */
function ShellPending() {
  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu><SidebarMenuItem><SidebarMenuButton size="lg" render={<span />}><Logo /><Skeleton className="h-4 w-28" /></SidebarMenuButton></SidebarMenuItem></SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup><SidebarMenu>{Array.from({ length: 4 }, (_, i) => <SidebarMenuItem key={i}><SidebarMenuSkeleton showIcon /></SidebarMenuItem>)}</SidebarMenu></SidebarGroup>
        </SidebarContent>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
          <SidebarTrigger className="-ms-1" />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6"><PagePending /></main>
      </SidebarInset>
    </SidebarProvider>
  )
}

interface NavItem { to: string; label: string; icon: React.ComponentType; perm?: Permission }
const MAIN: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboardIcon, perm: 'stock.view' },
  { to: '/stock', label: 'Stock', icon: BoxesIcon, perm: 'stock.view' },
  { to: '/locations', label: 'Locations', icon: BuildingIcon, perm: 'stock.view' },
  { to: '/staff', label: 'Staff', icon: ContactRoundIcon, perm: 'staff.viewPrivate' },
  { to: '/activity', label: 'Activity', icon: ActivityIcon, perm: 'audit.view' },
  { to: '/import', label: 'Bulk import', icon: FileUpIcon, perm: 'stock.import' },
]
const ADMIN: NavItem[] = [
  { to: '/admin/locations', label: 'Locations', icon: BuildingIcon, perm: 'locations.manage' },
  { to: '/admin/categories', label: 'Categories', icon: TagsIcon, perm: 'categories.manage' },
  { to: '/admin/fields', label: 'Fields & labels', icon: ListChecksIcon, perm: 'fields.manage' },
  { to: '/admin/users', label: 'Users', icon: UsersIcon, perm: 'users.manage' },
  { to: '/admin/roles', label: 'Roles', icon: ShieldIcon, perm: 'roles.manage' },
  { to: '/admin/share-links', label: 'Share links', icon: LinkIcon, perm: 'share.manage' },
  { to: '/admin/settings', label: 'Settings', icon: SettingsIcon, perm: 'settings.manage' },
]

function NavGroup({ label, items }: { label?: string; items: NavItem[] }) {
  const user = useAuth((s) => s.user)
  const visible = items.filter((i) => !i.perm || hasPermission(user, i.perm))
  if (!visible.length) return null
  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <SidebarMenu>
          {visible.map((i) => (
            <SidebarMenuItem key={i.to}>
              <Link to={i.to} activeOptions={{ exact: i.to === '/' }}>
                {({ isActive }) => (
                  <SidebarMenuButton isActive={isActive} tooltip={i.label} render={<span />}>
                    <i.icon />
                    <span>{i.label}</span>
                  </SidebarMenuButton>
                )}
              </Link>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

function UserMenu() {
  const user = useAuth((s) => s.user)!
  const { theme, setTheme } = useUi()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const signOut = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    useAuth.getState().clear()
    qc.clear() // never leak one user's cached data to the next
    navigate({ to: '/login' })
  }
  return (
    <Menu>
      <MenuTrigger render={<SidebarMenuButton size="lg" />}>
        <UserAvatar seed={user.id} name={user.name} />
        <div className="grid min-w-0 flex-1 text-left leading-tight">
          <Truncated className="font-medium text-sm">{user.name}</Truncated>
          <Truncated className="text-muted-foreground text-xs">{user.role}</Truncated>
        </div>
        <ChevronsUpDownIcon className="ms-auto size-4" />
      </MenuTrigger>
      <MenuPopup side="top" align="start" className="min-w-56">
        <MenuGroup>
          <MenuGroupLabel>{user.email}</MenuGroupLabel>
          <MenuItem onClick={() => navigate({ to: '/account' })}><KeyRoundIcon /> Change password</MenuItem>
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>Theme</MenuGroupLabel>
          <MenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as typeof theme)}>
            <MenuRadioItem value="light"><span className="flex items-center gap-2"><SunIcon className="size-4 opacity-80" />Light</span></MenuRadioItem>
            <MenuRadioItem value="dark"><span className="flex items-center gap-2"><MoonIcon className="size-4 opacity-80" />Dark</span></MenuRadioItem>
            <MenuRadioItem value="system"><span className="flex items-center gap-2"><MonitorIcon className="size-4 opacity-80" />System</span></MenuRadioItem>
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuItem variant="destructive" onClick={signOut}><LogOutIcon /> Sign out</MenuItem>
      </MenuPopup>
    </Menu>
  )
}

function AppShell() {
  const { data: config } = useSuspenseQuery(configQuery)
  const mustChange = useAuth((s) => s.user?.mustChangePassword)
  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" render={<Link to="/" />}>
                <Logo />
                <div className="grid min-w-0 flex-1 leading-tight">
                  <Truncated className="font-semibold">{config.settings.orgName}</Truncated>
                  <span className="text-muted-foreground text-xs">Inventory</span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <NavGroup items={MAIN} />
          <NavGroup label="Admin" items={ADMIN} />
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu><SidebarMenuItem><UserMenu /></SidebarMenuItem></SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
          <SidebarTrigger className="-ms-1" />
          <ShapesIcon className="size-4 text-muted-foreground" aria-hidden />
          <span className="truncate text-muted-foreground text-sm">{config.settings.orgName}</span>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 md:p-6">
          {mustChange && (
            <Alert>
              <KeyRoundIcon className="text-primary" />
              <AlertDescription>You are using a temporary password. Please change it.</AlertDescription>
              <AlertAction><Button size="sm" variant="outline" render={<Link to="/account" />}>Change password</Button></AlertAction>
            </Alert>
          )}
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
