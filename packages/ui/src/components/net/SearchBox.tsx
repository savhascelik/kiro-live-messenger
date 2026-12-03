import { useState } from 'react';
import { HANDLE_PATTERN } from '@kiro-live-messenger/protocol';
import { useApp } from '../../app/context';
import { PlusIcon, SearchIcon } from '../../svg/icons';

export function SearchBox() {
  const { state, post } = useApp();
  const [query, setQuery] = useState('');
  const q = query.trim().replace(/^@/, '').toLowerCase();
  const { results } = state.net.search;
  return (
    <div className="klm-search">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (q.length >= 2 && q.length <= 20) post({ type: 'net/search', query: q });
        }}
      >
        <input type="text" aria-label="Search handles" placeholder="Search @handle" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="submit" className="klm-icon-btn" aria-label="Search" disabled={q.length < 2}>
          <SearchIcon />
        </button>
        <button
          type="button"
          className="klm-icon-btn"
          aria-label="Add contact"
          disabled={!HANDLE_PATTERN.test(q)}
          onClick={() => post({ type: 'net/contactAdd', handle: q })}
        >
          <PlusIcon />
        </button>
      </form>
      <ul className="klm-results">
        {results.map((r) => (
          <li key={r.handle}>
            <span>@{r.handle}</span>
            <button type="button" className="klm-icon-btn" aria-label={`Add ${r.handle}`} onClick={() => post({ type: 'net/contactAdd', handle: r.handle })}>
              <PlusIcon />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
