import { type SearchProps as CarbonSearchProps, Layer, Search } from '@carbon/react';
import classNames from 'classnames';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import styles from './autosuggest.scss';

/** Waits for a pause in the typing, so that a name does not become one search per letter. */
const searchDelay = 300;
const minimumQueryLength = 2;

interface AutosuggestProps<TSuggestion = unknown> extends Omit<CarbonSearchProps, 'id' | 'onChange' | 'onClear'> {
  id: string;
  getDisplayValue: (item: TSuggestion) => string;
  /** Second line of a suggestion, to tell apart those with the same name. */
  getDescription?: (item: TSuggestion) => string;
  getFieldValue: (item: TSuggestion) => string;
  getSearchResults: (query: string) => Promise<Array<TSuggestion>>;
  onSuggestionSelected: (field: string, value?: string, selectedItem?: TSuggestion) => void;
  invalid?: boolean | undefined;
  invalidText?: string | undefined;
  noResultsText?: string;
  /** What can be done when nothing matches the search. */
  renderNoResultsAction?: (query: string) => React.ReactNode;
  searchingText?: string;
  searchFailedText?: string;
}

interface SearchOutcome<TSuggestion> {
  status: 'idle' | 'searching' | 'done' | 'failed';
  query: string;
  suggestions: Array<TSuggestion>;
}

export function Autosuggest<TSuggestion = unknown>({
  getDisplayValue,
  getDescription,
  getFieldValue,
  getSearchResults,
  onSuggestionSelected,
  invalid,
  invalidText,
  noResultsText,
  renderNoResultsAction,
  searchingText,
  searchFailedText,
  ...searchProps
}: AutosuggestProps<TSuggestion>) {
  const [outcome, setOutcome] = useState<SearchOutcome<TSuggestion>>({ status: 'idle', query: '', suggestions: [] });
  const searchBox = useRef<HTMLInputElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  // Search responses can arrive out of order; only the latest request may set suggestions
  const searchRequestIdRef = useRef(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>();
  const { id: name, labelText } = searchProps;
  const invalidTextId = `${name}-invalid-text`;
  const { query, status, suggestions } = outcome;
  const hasNoResults = status === 'done' && suggestions.length === 0;
  const statusText = status === 'failed' ? searchFailedText : hasNoResults ? noResultsText : undefined;

  const cancelSearch = useCallback(() => {
    clearTimeout(searchTimer.current);
    searchRequestIdRef.current += 1;
  }, []);

  const closeSuggestions = useCallback(() => {
    setOutcome({ status: 'idle', query: '', suggestions: [] });
  }, []);

  useEffect(() => cancelSearch, [cancelSearch]);

  useEffect(() => {
    const handleClickOutsideComponent = (event: MouseEvent) => {
      if (wrapper.current && !wrapper.current.contains(event.target as Node)) {
        closeSuggestions();
      }
    };

    document.addEventListener('mousedown', handleClickOutsideComponent);

    return () => {
      document.removeEventListener('mousedown', handleClickOutsideComponent);
    };
  }, [closeSuggestions]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextQuery = e.target.value.trim();
    onSuggestionSelected(name, undefined);
    cancelSearch();

    if (nextQuery.length < minimumQueryLength) {
      closeSuggestions();
      return;
    }

    const requestId = searchRequestIdRef.current;
    searchTimer.current = setTimeout(async () => {
      // The previous suggestions stay until the new ones arrive.
      setOutcome((previous) => ({ ...previous, status: 'searching' }));
      const nextOutcome = await getSearchResults(nextQuery).then(
        (results): SearchOutcome<TSuggestion> => ({ status: 'done', query: nextQuery, suggestions: results }),
        (): SearchOutcome<TSuggestion> => ({ status: 'failed', query: nextQuery, suggestions: [] }),
      );
      if (requestId === searchRequestIdRef.current) {
        setOutcome(nextOutcome);
      }
    }, searchDelay);
  };

  const handleClear = () => {
    onSuggestionSelected(name, undefined);
  };

  const handleClick = (suggestion: TSuggestion) => {
    if (searchBox.current) {
      searchBox.current.value = getDisplayValue(suggestion);
    }
    cancelSearch();
    closeSuggestions();
    onSuggestionSelected(name, getFieldValue(suggestion), suggestion);
  };

  return (
    <div className={styles.autocomplete} ref={wrapper}>
      <label className="cds--label" htmlFor={name}>
        {labelText}
      </label>
      <Layer className={classNames({ [styles.invalid]: invalid })}>
        <Search
          {...searchProps}
          // The label above is the one that can be seen and clicked. Two of them would be read twice.
          labelText=""
          aria-describedby={invalid ? invalidTextId : undefined}
          aria-invalid={invalid || undefined}
          onChange={handleChange}
          onClear={handleClear}
          ref={searchBox}
          className={styles.autocompleteSearch}
        />
      </Layer>
      {suggestions.length > 0 && (
        <ul className={styles.suggestions}>
          {suggestions.map((suggestion) => (
            <li key={`${getFieldValue(suggestion)}-${getDisplayValue(suggestion)}`}>
              <button type="button" className={styles.suggestionButton} onClick={() => handleClick(suggestion)}>
                {getDisplayValue(suggestion)}
                {getDescription ? (
                  <span className={styles.suggestionDescription}>{getDescription(suggestion)}</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}
      {status === 'searching' && !suggestions.length ? <p className={styles.searchStatus}>{searchingText}</p> : null}
      <p className={styles.searchStatus} role="status">
        {statusText}
      </p>
      {hasNoResults ? renderNoResultsAction?.(query) : null}
      {invalid ? (
        <p id={invalidTextId} className={styles.invalidMsg}>
          {invalidText}
        </p>
      ) : null}
    </div>
  );
}
