import { useEffect, useState } from 'react';
import type { AiMeta, ModelView } from '../types';

/** 详情面板才需要的模型画像与备注 */
export interface ModelDetail {
  aiMeta: AiMeta | null;
  note: string;
}

interface DetailFile {
  generatedAt: string | null;
  entries: Record<string, ModelDetail>;
}

/**
 * 画像数据按平台拆包，由 scripts/split-data.mjs 生成。
 * 首屏不再下载这部分，点开某个模型的详情时才拉对应平台的小文件。
 */
const detailModules = import.meta.glob<{ default: DetailFile }>('../data/details/*.json');

const cache = new Map<string, Promise<Map<string, ModelDetail>>>();

/** 加载某平台的详情数据，失败时返回空表，不阻塞详情面板 */
export function loadVendorDetails(vendorId: string): Promise<Map<string, ModelDetail>> {
  const cached = cache.get(vendorId);
  if (cached) return cached;
  const loader = detailModules[`../data/details/${vendorId}.json`];
  const task = loader
    ? loader().then((module) => new Map(Object.entries(module.default.entries ?? {})))
    : Promise.resolve(new Map<string, ModelDetail>());
  cache.set(vendorId, task);
  return task;
}

/** 详情面板使用的画像数据，未加载完成时返回 null */
export function useModelDetail(model: ModelView | null): ModelDetail | null {
  const [detail, setDetail] = useState<ModelDetail | null>(null);
  const id = model?.id;
  const vendorId = model?.vendorId;

  useEffect(() => {
    if (!id || !vendorId) {
      setDetail(null);
      return;
    }
    let alive = true;
    setDetail(null);
    loadVendorDetails(vendorId)
      .then((entries) => {
        if (alive) setDetail(entries.get(id) ?? null);
      })
      .catch(() => {
        if (alive) setDetail(null);
      });
    return () => {
      alive = false;
    };
  }, [id, vendorId]);

  return detail;
}
