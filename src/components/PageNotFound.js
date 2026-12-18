import React from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle } from './pageTitle';

// Any address App.js has no route for. The server answers these 404 (netlify/edge-functions and
// public/_redirects); this is what the reader sees.
function PageNotFound() {
  usePageTitle('Page not found');
  return (
    <div className="discuss-layout discuss-layout--plain">
      <article className="discuss-page">
        <header className="discuss-head">
          <h1>Page not found</h1>
          <p className="discuss-lede"><Link to="/">Go to the home page</Link></p>
        </header>
      </article>
    </div>
  );
}

export default PageNotFound;
