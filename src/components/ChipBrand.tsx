import { BrandIcon } from './BrandIcon';

interface ChipBrandProps {
  slot?: string;
  icon?: string;
  name?: string;
  vendorIcon?: string;
  vendorName?: string;
  fallbackColor?: string;
  fallbackLabel?: string;
}

/** 筛选芯片里的品牌图标，分布在 chip 的 icon 插槽 */
export function ChipBrand({
  slot,
  icon,
  name,
  vendorIcon,
  vendorName,
  fallbackColor,
  fallbackLabel,
}: ChipBrandProps) {
  return (
    <span slot={slot} className="chip-brand">
      <BrandIcon
        icon={icon}
        name={name}
        vendorIcon={vendorIcon}
        vendorName={vendorName}
        size={18}
        fallbackColor={fallbackColor}
        fallbackLabel={fallbackLabel}
      />
    </span>
  );
}
