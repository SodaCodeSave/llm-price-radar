import { BRAND_GLYPHS, BRAND_TINT, inferBrandKey, resolveBrandKey } from './BrandAvatars';

interface BrandIconProps {
  /** 显式指定的图标名（LobeHub Icons） */
  icon?: string | null;
  /** 用于推断品牌的文本，通常是模型名或厂商名 */
  name?: string | null;
  /** 渠道图标与名称，作为最后的兜底 */
  vendorIcon?: string | null;
  vendorName?: string | null;
  size?: number;
  /** 无图标时的字母颜色 */
  fallbackColor?: string;
  fallbackLabel?: string;
  className?: string;
}

/** 无底色品牌图形：优先按名称推断，其次显式图标，最后渠道图标 */
export function BrandIcon({
  icon,
  name,
  vendorIcon,
  vendorName,
  size = 40,
  fallbackColor = '#6750A4',
  fallbackLabel,
  className,
}: BrandIconProps) {
  const key =
    inferBrandKey(name) ??
    resolveBrandKey(icon) ??
    resolveBrandKey(vendorName) ??
    resolveBrandKey(vendorIcon) ??
    inferBrandKey(vendorName);

  const Glyph = key ? BRAND_GLYPHS[key] : null;
  if (Glyph) {
    return (
      <Glyph
        size={size}
        color={key ? BRAND_TINT[key] : undefined}
        className={className ? `brand-glyph ${className}` : 'brand-glyph'}
      />
    );
  }

  const label = (fallbackLabel ?? name ?? vendorName ?? '?').slice(0, 2).toUpperCase();
  return (
    <span
      className={className ? `brand-letter ${className}` : 'brand-letter'}
      style={{ color: fallbackColor, fontSize: Math.max(11, Number(size) * 0.34) }}
      aria-hidden="true"
    >
      {label}
    </span>
  );
}
