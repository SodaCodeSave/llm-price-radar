import { createComponent } from '@lit/react';
import React from 'react';

import { MdFilledButton } from '@material/web/button/filled-button.js';
import { MdFilledTonalButton } from '@material/web/button/filled-tonal-button.js';
import { MdOutlinedButton } from '@material/web/button/outlined-button.js';
import { MdTextButton } from '@material/web/button/text-button.js';
import { MdFilterChip } from '@material/web/chips/filter-chip.js';
import { MdAssistChip } from '@material/web/chips/assist-chip.js';
import { MdDialog } from '@material/web/dialog/dialog.js';
import { MdDivider } from '@material/web/divider/divider.js';
import { MdFilledIconButton } from '@material/web/iconbutton/filled-icon-button.js';
import { MdIconButton } from '@material/web/iconbutton/icon-button.js';
import { MdOutlinedIconButton } from '@material/web/iconbutton/outlined-icon-button.js';
import { MdElevatedCard } from '@material/web/labs/card/elevated-card.js';
import { MdOutlinedCard } from '@material/web/labs/card/outlined-card.js';
import { MdNavigationBar } from '@material/web/labs/navigationbar/navigation-bar.js';
import { MdNavigationTab } from '@material/web/labs/navigationtab/navigation-tab.js';
import { MdCircularProgress } from '@material/web/progress/circular-progress.js';
import { MdOutlinedSegmentedButton } from '@material/web/labs/segmentedbutton/outlined-segmented-button.js';
import { MdOutlinedSegmentedButtonSet } from '@material/web/labs/segmentedbuttonset/outlined-segmented-button-set.js';
import { MdOutlinedSelect } from '@material/web/select/outlined-select.js';
import { MdSelectOption } from '@material/web/select/select-option.js';
import { MdSwitch } from '@material/web/switch/switch.js';
import { MdOutlinedTextField } from '@material/web/textfield/outlined-text-field.js';
import { MdFilledTextField } from '@material/web/textfield/filled-text-field.js';

/** @material/web 组件的 React 包装，负责属性同步与自定义事件绑定 */

export const FilledButton = createComponent({
  tagName: 'md-filled-button',
  elementClass: MdFilledButton,
  react: React,
  events: { onClick: 'click' },
});

export const TonalButton = createComponent({
  tagName: 'md-filled-tonal-button',
  elementClass: MdFilledTonalButton,
  react: React,
  events: { onClick: 'click' },
});

export const OutlinedButton = createComponent({
  tagName: 'md-outlined-button',
  elementClass: MdOutlinedButton,
  react: React,
  events: { onClick: 'click' },
});

export const TextButton = createComponent({
  tagName: 'md-text-button',
  elementClass: MdTextButton,
  react: React,
  events: { onClick: 'click' },
});

export const IconButton = createComponent({
  tagName: 'md-icon-button',
  elementClass: MdIconButton,
  react: React,
  events: { onClick: 'click' },
});

export const FilledIconButton = createComponent({
  tagName: 'md-filled-icon-button',
  elementClass: MdFilledIconButton,
  react: React,
  events: { onClick: 'click' },
});

export const OutlinedIconButton = createComponent({
  tagName: 'md-outlined-icon-button',
  elementClass: MdOutlinedIconButton,
  react: React,
  events: { onClick: 'click' },
});

export const FilterChip = createComponent({
  tagName: 'md-filter-chip',
  elementClass: MdFilterChip,
  react: React,
  events: { onClick: 'click' },
});

export const AssistChip = createComponent({
  tagName: 'md-assist-chip',
  elementClass: MdAssistChip,
  react: React,
  events: { onClick: 'click' },
});

export const Dialog = createComponent({
  tagName: 'md-dialog',
  elementClass: MdDialog,
  react: React,
  events: { onCancel: 'cancel', onClosed: 'closed' },
});

export const Divider = createComponent({
  tagName: 'md-divider',
  elementClass: MdDivider,
  react: React,
  events: {},
});

export const ElevatedCard = createComponent({
  tagName: 'md-elevated-card',
  elementClass: MdElevatedCard,
  react: React,
  events: { onClick: 'click' },
});

export const OutlinedCard = createComponent({
  tagName: 'md-outlined-card',
  elementClass: MdOutlinedCard,
  react: React,
  events: { onClick: 'click' },
});

export const NavigationBar = createComponent({
  tagName: 'md-navigation-bar',
  elementClass: MdNavigationBar,
  react: React,
  events: { onNavigationBarActivated: 'navigation-bar-activated' },
});

export const NavigationTab = createComponent({
  tagName: 'md-navigation-tab',
  elementClass: MdNavigationTab,
  react: React,
  events: { onClick: 'click' },
});

export const CircularProgress = createComponent({
  tagName: 'md-circular-progress',
  elementClass: MdCircularProgress,
  react: React,
  events: {},
});

export const SegmentedButton = createComponent({
  tagName: 'md-outlined-segmented-button',
  elementClass: MdOutlinedSegmentedButton,
  react: React,
  events: { onClick: 'click' },
});

export const SegmentedButtonSet = createComponent({
  tagName: 'md-outlined-segmented-button-set',
  elementClass: MdOutlinedSegmentedButtonSet,
  react: React,
  events: {},
});

export const Select = createComponent({
  tagName: 'md-outlined-select',
  elementClass: MdOutlinedSelect,
  react: React,
  events: { onChange: 'change' },
});

export const SelectOption = createComponent({
  tagName: 'md-select-option',
  elementClass: MdSelectOption,
  react: React,
  events: {},
});

export const Switch = createComponent({
  tagName: 'md-switch',
  elementClass: MdSwitch,
  react: React,
  events: { onChange: 'change' },
});

export const OutlinedTextField = createComponent({
  tagName: 'md-outlined-text-field',
  elementClass: MdOutlinedTextField,
  react: React,
  events: { onInput: 'input', onChange: 'change' },
});

export const FilledTextField = createComponent({
  tagName: 'md-filled-text-field',
  elementClass: MdFilledTextField,
  react: React,
  events: { onInput: 'input', onChange: 'change' },
});
