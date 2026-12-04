/** 让溢出容器支持鼠标滚轮横向滚动，并在边缘把滚动交还页面 */
export function attachHorizontalWheel(element: HTMLElement): () => void {
  const onWheel = (event: WheelEvent) => {
    // 触控板已经给出横向位移时按原生行为处理
    if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const max = element.scrollWidth - element.clientWidth;
    if (max <= 1) return;

    const delta = event.deltaY;
    const next = element.scrollLeft + delta;
    // 已经到头或到尾，保留页面的竖向滚动
    if (next <= 0 && delta < 0) return;
    if (next >= max && delta > 0) return;

    event.preventDefault();
    element.scrollLeft = Math.max(0, Math.min(max, next));
  };

  element.addEventListener('wheel', onWheel, { passive: false });
  return () => element.removeEventListener('wheel', onWheel);
}

/** 给 ref 回调用的挂载器，同一个节点只绑定一次 */
export function createWheelWirer(): (element: HTMLElement | null) => void {
  const wired = new WeakSet<HTMLElement>();
  return (element) => {
    if (!element || wired.has(element)) return;
    wired.add(element);
    attachHorizontalWheel(element);
  };
}
