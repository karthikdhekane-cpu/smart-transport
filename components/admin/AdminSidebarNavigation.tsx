'use client';
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { adminNavigation, type AdminNavItem } from './navigation';

const desktop = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;
type OpenGroup = { item: AdminNavItem; anchor: HTMLElement; left: number; top: number; mobile: boolean };
const itemStyle = 'flex min-w-0 flex-1 items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] focus-visible:ring-offset-1';

export default function AdminSidebarNavigation({ pathname, sidebarOpen, closeSidebar, color }: {
  pathname: string; sidebarOpen: boolean; closeSidebar: () => void; color: string;
}) {
  const [group, setGroup] = useState<OpenGroup | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressFocus = useRef(false);
  const focusFirst = useRef(false);
  function cancelClose() { if (timer.current) { clearTimeout(timer.current); timer.current = null; } }
  function close(restoreFocus = false) {
    cancelClose();
    const restore = restoreFocus && group?.anchor.isConnected ? group.anchor.querySelector<HTMLButtonElement>('button') : null;
    setGroup(null);
    if (restore) window.requestAnimationFrame(() => {
      suppressFocus.current = true;
      restore.focus();
      suppressFocus.current = false;
    });
  }
  function position(item: AdminNavItem, anchor: HTMLElement): OpenGroup {
    const rect = anchor.getBoundingClientRect();
    const mobile = !desktop();
    const height = 68 + (item.children?.length ?? 0) * 48;
    return { item, anchor, mobile, left: rect.right - 1, top: Math.max(8, Math.min(rect.top, window.innerHeight - height - 8)) };
  }
  function open(item: AdminNavItem, anchor: HTMLElement, focusChild = false) {
    if (suppressFocus.current || !item.children?.length) return;
    cancelClose();
    focusFirst.current = focusChild;
    setGroup(position(item, anchor));
  }
  function leave() {
    cancelClose();
    timer.current = setTimeout(() => {
      setGroup(current => {
        if (current?.anchor.contains(document.activeElement) || panel.current?.contains(document.activeElement)) return current;
        return null;
      });
    }, 160);
  }
  useEffect(() => {
    if (group && focusFirst.current) {
      focusFirst.current = false;
      panel.current?.querySelector<HTMLAnchorElement>('a')?.focus();
    }
  }, [group]);
  useEffect(() => {
    setGroup(null);
    cancelClose();
    // The sidebar selection is reset for every page navigation.
    return cancelClose;
  }, [pathname]);
  useEffect(() => {
    if (!sidebarOpen && !desktop()) { setGroup(null); cancelClose(); }
  }, [sidebarOpen]);
  useEffect(() => {
    if (!group) return;
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (!group!.anchor.contains(target) && !panel.current?.contains(target)) close();
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); close(true); }
    }
    function onResize() {
      setGroup(current => current?.anchor.isConnected ? position(current.item, current.anchor) : null);
    }
    function onScroll(event: Event) {
      // A menu stays aligned to its parent if the sidebar itself scrolls.
      if (event.target instanceof HTMLElement && event.target.contains(group!.anchor)) onResize();
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', key);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [group]);
  function navigate() { close(); closeSidebar(); }
  function blur(event: React.FocusEvent<HTMLElement>) {
    const target = event.relatedTarget as Node | null;
    if (target && (group?.anchor.contains(target) || panel.current?.contains(target))) return;
    leave();
  }
  return <>
    <nav aria-label="admin navigation" inert={group?.mobile||undefined} className="flex-1 p-3 lg:p-4 space-y-1 overflow-y-auto">
      {adminNavigation.map(item => {
        const active = pathname === item.href;
        const descendant = !!item.children?.some(child => child.href === pathname);
        const isOpen = group?.item.href === item.href;
        const panelId = 'admin-menu-' + item.href.split('/').at(-1);
        return <div key={item.href} className={`flex items-center gap-1 rounded-xl ${active || descendant ? 'sidebar-active' : 'hover:bg-[#f1f5f9]'}`}
          onPointerEnter={event => {
            if (event.pointerType === 'mouse' && desktop()) {
              if (item.children) open(item, event.currentTarget);
              else close();
            }
          }} onPointerLeave={leave} onBlur={blur}>
          <Link href={item.href} prefetch={false} aria-current={active ? 'page' : undefined}
            className={`${itemStyle} ${active || descendant ? 'text-[#0f172a]' : 'text-[#64748b] hover:text-[#0f172a]'}`}
            onClick={navigate} onFocus={event => {
              if (desktop() && item.children && event.currentTarget.matches(':focus-visible')) open(item, event.currentTarget.parentElement!);
            }}
            onKeyDown={event => {
              if (item.children && event.key === 'ArrowRight') { event.preventDefault(); open(item, event.currentTarget.parentElement!, true); }
            }}>
            <span aria-hidden="true" className="text-base">{item.icon}</span>
            <span className="truncate">{item.label}</span>
            {active && !item.children && <span className="ml-auto w-1.5 h-1.5 rounded-full" style={{ background: color }} />}
          </Link>
          {!!item.children?.length && <button type="button" aria-label={`Show ${item.label} options`}
            aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined}
            className="shrink-0 w-11 min-h-11 flex items-center justify-center rounded-xl text-[#64748b] hover:text-[#0f172a] hover:bg-[#e2e8f0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]"
            onClick={event => {
              // An explicit click opens the flyout (including on touch), even if mouse hover opened it first.
              const row = event.currentTarget.parentElement!;
              if (isOpen && group?.mobile) close(true); else open(item, row, true);
            }}
            onKeyDown={event => {
              if (event.key === 'ArrowRight') { event.preventDefault(); open(item, event.currentTarget.parentElement!, true); }
            }}>
            {active && <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full mr-1" style={{ background: color }} />}
            <span aria-hidden="true" className="text-xl font-normal leading-none">›</span>
          </button>}
        </div>;
      })}
    </nav>
    {group && createPortal(
      <div ref={panel} id={'admin-menu-' + group.item.href.split('/').at(-1)} role="region" aria-label={group.item.label + ' options'}
        className="admin-sidebar-flyout fixed z-[60] bg-white border border-[#e2e8f0] shadow-xl overflow-y-auto"
        style={group.mobile
          ? { left: 0, top: 0, width: 'min(18rem, calc(100vw - 3rem))', height: '100dvh', borderRadius: 0 }
          : { left: group.left, top: group.top, width: 250, maxHeight: 'calc(100dvh - 16px)', borderRadius: 16 }}
        onPointerEnter={cancelClose} onPointerLeave={event => { if (event.pointerType === 'mouse' && !group.mobile) leave(); }}
        onFocus={cancelClose} onBlur={blur}>
        <div className="px-4 py-3 flex items-center gap-2 border-b border-[#e2e8f0] bg-[#f8fafc]">
          {group.mobile && <button type="button" aria-label="Back to main navigation" className="w-11 h-11 rounded-xl hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]" onClick={() => close(true)}>‹</button>}
          <span className="font-semibold text-sm text-[#0f172a]">{group.item.label}</span>
          {!group.mobile && <button type="button" aria-label="Close submenu" className="ml-auto min-w-8 min-h-8 rounded-lg text-[#64748b] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]" onClick={() => close(true)}>×</button>}
        </div>
        <div className="p-2 space-y-1">
          {group.item.children?.map(child => <Link key={child.href} href={child.href} prefetch={false} onClick={navigate} aria-current={pathname === child.href ? 'page' : undefined}
            className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] ${pathname === child.href ? 'sidebar-active text-[#0f172a]' : 'text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a]'}`}>
            <span aria-hidden="true">{child.icon}</span>{child.label}
          </Link>)}
        </div>
      </div>, document.body)}
  </>;
}
