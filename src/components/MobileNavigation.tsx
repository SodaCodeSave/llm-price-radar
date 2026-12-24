import { useEffect, useRef } from 'react';
import { PAGE_META, TAB_PAGES, MORE_PAGES, type Page } from '../lib/pages';
import { Icon } from './Icons';

export function MobileNavigation({ page, onNavigate }: { page: Page; onNavigate: (page: Page) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const moreActive = MORE_PAGES.includes(page);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1000px)');
    const closeOnDesktop = () => { if (desktop.matches) dialog.current?.close(); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);
  const navigate = (id: Page) => {
    dialog.current?.close();
    onNavigate(id);
  };
  return (
    <div className="mnav">
      <nav className="nav-bar" aria-label="移动端主导航">
        {TAB_PAGES.map(id => (
          <button key={id} type="button" className={'nav-bar__tab' + (page === id ? ' is-active' : '')}
            aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <span className="nav-bar__icon"><Icon name={PAGE_META[id].icon} size={22}/></span>
            <span className="nav-bar__label">{PAGE_META[id].tabLabel}</span>
          </button>
        ))}
        <button type="button" className={'nav-bar__tab' + (moreActive ? ' is-active' : '')}
          aria-haspopup="dialog" aria-label="更多" onClick={() => dialog.current?.showModal()}>
          <span className="nav-bar__icon"><Icon name="more" size={22}/></span>
          <span className="nav-bar__label">更多</span>
        </button>
      </nav>
      <dialog ref={dialog} className="mnav-sheet" aria-labelledby="mnav-heading"
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <section className="mnav-sheet__body">
          <div className="mnav-sheet__handle" aria-hidden="true"/>
          <div className="mnav-sheet__head">
            <h2 id="mnav-heading">更多功能</h2>
            <button type="button" className="icon-btn" aria-label="关闭更多功能" onClick={() => dialog.current?.close()}><Icon name="close" size={22}/></button>
          </div>
          {MORE_PAGES.map(id => <button key={id} type="button" className="mnav-sheet__item"
            aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <Icon name={PAGE_META[id].icon} size={22}/><span>{PAGE_META[id].railLabel}</span>
            <Icon name={page === id ? 'check' : 'chevron-right'} size={18}/>
          </button>)}
        </section>
      </dialog>
    </div>
  );
}
