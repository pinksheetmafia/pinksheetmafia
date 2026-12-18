import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { fullTitle, pathTitle } from './pageTitles';

// The browser tab's title. Every address has one (pageTitles.js), and a page that knows a
// better one from its data names it with usePageTitle for as long as it is open. The server
// sends the address's title too, to readers that run no script (netlify/edge-functions).
let named = null;

function show() {
  document.title = fullTitle(named ? named.title : pathTitle(window.location.pathname));
}

// Called once, by App. A page's own effects run before App's, so what it named is kept.
export function useRouteTitle() {
  const { pathname } = useLocation();
  useEffect(show, [pathname]);
}

export function usePageTitle(title) {
  useEffect(() => {
    if (!title) return undefined;
    const mine = { title };
    named = mine;
    show();
    return () => {
      if (named === mine) named = null;
      show();
    };
  }, [title]);
}
