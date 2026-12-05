import { createComponent } from '@lit/react';
import React from 'react';

import { MdFilledButton } from '@material/web/button/filled-button.js';
import { MdFilledTonalButton } from '@material/web/button/filled-tonal-button.js';
import { MdTextButton } from '@material/web/button/text-button.js';
import { MdFilterChip } from '@material/web/chips/filter-chip.js';
import { MdIconButton } from '@material/web/iconbutton/icon-button.js';
import { MdNavigationBar } from '@material/web/labs/navigationbar/navigation-bar.js';
import { MdNavigationTab } from '@material/web/labs/navigationtab/navigation-tab.js';
import { MdOutlinedTextField } from '@material/web/textfield/outlined-text-field.js';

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

export const FilterChip = createComponent({
  tagName: 'md-filter-chip',
  elementClass: MdFilterChip,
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

export const OutlinedTextField = createComponent({
  tagName: 'md-outlined-text-field',
  elementClass: MdOutlinedTextField,
  react: React,
  events: { onInput: 'input', onChange: 'change' },
});
