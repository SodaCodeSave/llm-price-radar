import type { MouseEvent } from 'react';

/** 在宿主元素内生成一轮水波纹，模拟 MD3 触摸反馈 */
export function spawnRipple(event: MouseEvent<HTMLElement>): void {
  const host = event.currentTarget;
  const rect = host.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 1.1;
  const span = document.createElement('span');
  span.className = 'ripple';
  span.style.width = `${size}px`;
  span.style.height = `${size}px`;
  span.style.left = `${event.clientX - rect.left - size / 2}px`;
  span.style.top = `${event.clientY - rect.top - size / 2}px`;
  host.appendChild(span);
  window.setTimeout(() => span.remove(), 620);
}
