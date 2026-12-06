import {
  Children,
  cloneElement,
  forwardRef,
  isValidElement,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';

/**
 * 原生控件层：替代 @material/web 的按钮、芯片、输入框与底部导航。
 * 保持与原先一致的 props 形状（含 slot 图标写法），把插槽内容重新排布到 DOM 结构里，
 * 因此调用方只需替换导入路径。
 */

type SlotProps = { slot?: string; children?: ReactNode };

function slotOf(node: ReactNode): string | undefined {
  if (!isValidElement(node)) return undefined;
  return (node.props as SlotProps).slot;
}

/** 取出指定 slot 的节点，并从 children 中剔除 */
function extractSlot(children: ReactNode, slot: string): { matched: ReactNode; rest: ReactNode[] } {
  let matched: ReactNode = null;
  const rest: ReactNode[] = [];
  Children.forEach(children, (child) => {
    if (matched === null && slotOf(child) === slot) {
      matched = child;
      return;
    }
    rest.push(child);
  });
  return { matched, rest };
}

/** 渲染前去掉 slot 标记，避免它作为无意义的 DOM 属性残留 */
function stripSlot(node: ReactNode): ReactNode {
  if (!isValidElement(node)) return node;
  const props = node.props as Record<string, unknown>;
  if (!('slot' in props)) return node;
  const next = { ...props };
  delete next.slot;
  return cloneElement(node as ReactElement<Record<string, unknown>>, next);
}

function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(' ');
}

/* ============================================================
   按钮
   ============================================================ */

type ButtonVariant = 'filled' | 'tonal' | 'text';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  leading?: ReactNode;
}

function createButton(variant: ButtonVariant) {
  return forwardRef<HTMLButtonElement, ButtonProps>(function Button(
    { children, className, leading, ...rest },
    ref,
  ) {
    const { matched, rest: body } = extractSlot(children, 'icon');
    const icon = leading ?? matched;
    return (
      <button ref={ref} type="button" className={cx('btn', `btn--${variant}`, className)} {...rest}>
        {icon ? <span className="btn__icon">{stripSlot(icon)}</span> : null}
        {body.length ? <span className="btn__label">{body}</span> : null}
      </button>
    );
  });
}

export const FilledButton = createButton('filled');
export const TonalButton = createButton('tonal');
export const TextButton = createButton('text');

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  /** 作为父级插槽传递时使用，本身不渲染到 DOM */
  slot?: string;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { children, className, selected, slot: _slot, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={cx('icon-btn', selected && 'is-selected', className)}
      aria-pressed={selected === undefined ? undefined : selected}
      {...rest}
    >
      {children}
    </button>
  );
});

/* ============================================================
   筛选芯片
   ============================================================ */

interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value'> {
  label: ReactNode;
  selected?: boolean;
  slot?: string;
}

export const FilterChip = forwardRef<HTMLButtonElement, FilterChipProps>(function FilterChip(
  { label, selected, children, className, slot: _slot, ...rest },
  ref,
) {
  const { matched: icon } = extractSlot(children, 'icon');
  return (
    <button
      ref={ref}
      type="button"
      className={cx('chip', selected && 'is-selected', className)}
      aria-pressed={Boolean(selected)}
      {...rest}
    >
      {icon ? (
        <span className="chip__icon">{stripSlot(icon)}</span>
      ) : selected ? (
        <span className="chip__check" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
      ) : null}
      <span className="chip__label">{label}</span>
    </button>
  );
});

/* ============================================================
   输入框
   ============================================================ */

interface TextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onInput' | 'size'> {
  value?: string | number;
  label?: string;
  supportingText?: string;
  onInput?: (event: Event) => void;
  slot?: string;
}

export const OutlinedTextField = forwardRef<HTMLInputElement, TextFieldProps>(
  function OutlinedTextField(
    { value, label, supportingText, onInput, placeholder, className, style, slot: _slot, children, ...rest },
    ref,
  ) {
    const { matched: leading } = extractSlot(children, 'leading-icon');
    const { matched: trailing } = extractSlot(children, 'trailing-icon');
    return (
      <div className={cx('field', className)} style={style}>
        <div className="field__box">
          {leading ? <span className="field__leading">{stripSlot(leading)}</span> : null}
          <input
            ref={ref}
            className="field__input"
            value={value}
            placeholder={placeholder ?? label}
            onInput={onInput ? (event) => onInput(event.nativeEvent) : undefined}
            {...rest}
          />
          {trailing ? <span className="field__trailing">{stripSlot(trailing)}</span> : null}
        </div>
        {supportingText ? <span className="field__support">{supportingText}</span> : null}
      </div>
    );
  },
);

/* ============================================================
   底部导航
   ============================================================ */

interface NavigationBarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onSelect'> {
  activeIndex?: number;
  onNavigationBarActivated?: (event: Event) => void;
}

interface NavigationTabProps {
  label: ReactNode;
  children?: ReactNode;
}

export function NavigationTab(_props: NavigationTabProps) {
  return null;
}

export function NavigationBar({
  activeIndex = 0,
  onNavigationBarActivated,
  children,
  className,
  slot: _slot,
  ...rest
}: NavigationBarProps) {
  const tabs = Children.toArray(children);
  return (
    <div className={cx('nav-bar', className)} role="tablist" {...rest}>
      {tabs.map((tab, index) => {
        if (!isValidElement(tab)) return null;
        const props = tab.props as NavigationTabProps;
        const active = index === activeIndex;
        const { matched: activeIcon } = extractSlot(props.children, 'active-icon');
        const { matched: inactiveIcon } = extractSlot(props.children, 'inactive-icon');
        return (
          <button
            key={index}
            type="button"
            role="tab"
            className={cx('nav-bar__tab', active && 'is-active')}
            aria-selected={active}
            onClick={() => {
              onNavigationBarActivated?.(
                new CustomEvent('navigation-bar-activated', { detail: { activeIndex: index } }),
              );
            }}
          >
            <span className="nav-bar__icon">{stripSlot(active ? activeIcon ?? inactiveIcon : inactiveIcon)}</span>
            <span className="nav-bar__label">{props.label}</span>
          </button>
        );
      })}
    </div>
  );
}
