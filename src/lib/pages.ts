import type { IconName } from '../components/Icons';
import { HAS_CHANGES } from './changes';

export type Page = 'pricing' | 'media' | 'leaderboard' | 'sandbox' | 'changes' | 'plans' | 'api' | 'settings';

export interface PageMeta {
  /** 顶栏标题 */
  title: string;
  /** 桌面侧边导航文案 */
  railLabel: string;
  /** 移动端底部导航文案 */
  tabLabel: string;
  icon: IconName;
}

/** 页面元信息：导航文案、图标与标题都从这里取，避免多处各写一份 */
export const PAGE_META: Record<Page, PageMeta> = {
  pricing: { title: '国内大模型价格速查', railLabel: '价格速查', tabLabel: '价格', icon: 'grid' },
  media: { title: '多模态价格', railLabel: '多模态价格', tabLabel: '多模态', icon: 'media' },
  leaderboard: { title: 'AA 排行榜', railLabel: '排行榜', tabLabel: '排行榜', icon: 'pricing' },
  sandbox: { title: '成本沙盘', railLabel: '成本沙盘', tabLabel: '算账', icon: 'table' },
  changes: { title: '调价动态', railLabel: '调价动态', tabLabel: '调价', icon: 'refresh' },
  plans: { title: '订阅套餐价格对比', railLabel: '套餐价格', tabLabel: '套餐', icon: 'tag' },
  api: { title: 'API 文档', railLabel: 'API 文档', tabLabel: 'API', icon: 'database' },
  settings: { title: '设置', railLabel: '设置', tabLabel: '设置', icon: 'settings' },
};

export const PAGE_NAMES = Object.keys(PAGE_META) as Page[];

/** 桌面侧边导航顺序 */
export const RAIL_PAGES: Page[] = ['pricing', 'media', 'leaderboard', 'changes', 'sandbox', 'plans', 'api', 'settings'];

 /** 移动端保留四个常用目的地，低频功能放到更多面板。 */
export const TAB_PAGES: Page[] = ['pricing', 'media', 'leaderboard', 'sandbox'];
export const MORE_PAGES: Page[] = [...(HAS_CHANGES ? ['changes' as const] : []), 'plans', 'api', 'settings'];
