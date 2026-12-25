import React from 'react';
import { pages } from './page-heading.jsx';

export function Navigation({ active, onLink }) {
  return (
    <>
      <a className="logo" href="/" aria-label="SKYRACE 观赛大厅" onClick={onLink}>
        <svg viewBox="0 0 46 34" width="40">
          <path fill="currentColor" d="M0 5h16l7 10L39 0h7L23 33z" />
          <path fill="#ffbc68" d="M5 18h8l10 15H16zM25 33L43 12h-7z" />
        </svg>
        <b>
          SKY<span>RACE</span>
        </b>
      </a>
      <nav>
        {Object.entries(pages).map(([id, label]) => (
          <a href={'/' + id} key={id} aria-current={active === id ? 'page' : undefined} onClick={onLink}>
            {label}
          </a>
        ))}
      </nav>
    </>
  );
}
