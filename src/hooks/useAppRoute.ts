import { useState, useEffect, useCallback } from 'react';

export type AppRouteKey =
  | 'dashboard'
  | 'workflow'
  | 'team-overview'
  | 'pending-approvals'
  | 'editor'
  | 'approvals'
  | 'tasks'
  | 'planner'
  | 'monthly'
  | 'admin'
  | 'settings'
  | 'guide';

const PATH_TO_ROUTE: Record<string, AppRouteKey> = {
  '/': 'dashboard',
  '/dashboard': 'dashboard',
  '/workflow': 'workflow',
  '/team-overview': 'team-overview',
  '/pending-approvals': 'pending-approvals',
  '/editor': 'editor',
  '/reports/weekly': 'editor',
  '/approvals': 'approvals',
  '/tasks': 'tasks',
  '/planner': 'planner',
  '/monthly': 'monthly',
  '/reports/monthly': 'monthly',
  '/admin': 'admin',
  '/settings': 'settings',
  '/guide': 'guide'
};

const ROUTE_TO_PATH: Record<AppRouteKey, string> = {
  dashboard: '/',
  workflow: '/workflow',
  'team-overview': '/team-overview',
  'pending-approvals': '/pending-approvals',
  editor: '/editor',
  approvals: '/approvals',
  tasks: '/tasks',
  planner: '/planner',
  monthly: '/monthly',
  admin: '/admin',
  settings: '/settings',
  guide: '/guide'
};

function parseRouteFromLocation(): AppRouteKey {
  if (typeof window === 'undefined') return 'dashboard';
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_ROUTE[pathname] || 'dashboard';
}

export function useAppRoute() {
  const [route, setRoute] = useState<AppRouteKey>(() => parseRouteFromLocation());

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextRoute: AppRouteKey, query?: Record<string, string | number>) => {
    setRoute(nextRoute);
    if (typeof window !== 'undefined') {
      let path = ROUTE_TO_PATH[nextRoute] || '/';
      if (query && Object.keys(query).length > 0) {
        const sp = new URLSearchParams();
        for (const [k, v] of Object.entries(query)) {
          sp.set(k, String(v));
        }
        path += `?${sp.toString()}`;
      }
      if (window.location.pathname + window.location.search !== path) {
        window.history.pushState({ route: nextRoute }, '', path);
      }
    }
  }, []);

  return { route, navigate };
}
