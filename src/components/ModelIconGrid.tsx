import { BrandIcon } from './BrandIcon';
import { formatPrice, fromPerMillion } from '../lib/pricing';
import type { DisplayUnit, ModelGroup } from '../types';

interface ModelIconGridProps {
  groups: ModelGroup[];
  unit: DisplayUnit;
  onOpen: (group: ModelGroup) => void;
}

/** 图标视图：只保留品牌图标和名称，用于快速扫一屏模型 */
export function ModelIconGrid({ groups, unit, onOpen }: ModelIconGridProps) {
  const unitShort = unit === 'per_1k_tokens' ? '元/K' : '元/M';

  return (
    <div className="icon-grid">
      {groups.map((group) => {
        const model = group.display;
        const input = fromPerMillion(model.inputPerM, unit);
        const priceLabel = model.free
          ? '免费'
          : input === null
            ? '暂无报价'
            : `输入 ${formatPrice(input)} ${unitShort}`;

        return (
          <button
            key={group.key}
            type="button"
            className="icon-tile"
            title={`${group.label} · ${model.vendor.name} · ${priceLabel}`}
            aria-label={`查看 ${group.label} 详情`}
            onClick={() => onOpen(group)}
          >
            <BrandIcon
              name={group.label}
              icon={model.iconBrand}
              vendorIcon={model.vendor.icon}
              vendorName={model.vendor.name}
              size={36}
              fallbackColor={model.vendor.color}
              fallbackLabel={model.vendor.shortName}
            />
            <span className="icon-tile__label">{group.label}</span>
          </button>
        );
      })}
    </div>
  );
}
