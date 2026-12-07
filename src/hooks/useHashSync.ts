import { useEffect, useRef } from 'react';
import { buildHash, readRoute, type RouteState } from '../lib/route';

type HashRoute = Omit<RouteState, 'hasQuery'>;

/**
 * 把当前状态写回地址栏，并在后退 / 前进或手动改地址时回调还原。
 * 页面切换与打开详情压一条历史，其余筛选变化只替换当前记录。
 */
export function useHashSync(route: HashRoute, onNavigate: (route: RouteState) => void): void {
  const lastHashRef = useRef(window.location.hash);
  const navigateRef = useRef(onNavigate);
  navigateRef.current = onNavigate;

  useEffect(() => {
    const next = buildHash(route);
    if (next === window.location.hash) {
      lastHashRef.current = next;
      return;
    }
    const previous = readRoute(lastHashRef.current);
    const pageChanged = previous.page !== route.page;
    const openingModel = !previous.model && Boolean(route.model);
    lastHashRef.current = next;
    if (pageChanged) {
      window.location.hash = next;
    } else if (openingModel) {
      window.history.pushState(null, '', next);
    } else {
      window.history.replaceState(null, '', next);
    }
  }, [route]);

  useEffect(() => {
    const onHash = () => {
      const next = readRoute(window.location.hash);
      lastHashRef.current = window.location.hash;
      navigateRef.current(next);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
}
