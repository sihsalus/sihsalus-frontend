import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';

import { Autosuggest } from './autosuggest.component';

const mockPersons = [
  {
    uuid: 'randomuuid1',
    display: 'John Doe',
  },
  {
    uuid: 'randomuuid2',
    display: 'John Smith',
  },
  {
    uuid: 'randomuuid3',
    display: 'James Smith',
  },
  {
    uuid: 'randomuuid4',
    display: 'Spider Man',
  },
];

const mockGetSearchResults = async (query: string) => {
  return mockPersons.filter((person) => {
    return person.display.toUpperCase().includes(query.toUpperCase());
  });
};

const mockHandleSuggestionSelected = vi.fn((field, value) => [field, value]);

function renderAutosuggest(props: Partial<ComponentProps<typeof Autosuggest<(typeof mockPersons)[number]>>>) {
  render(
    <Autosuggest
      getSearchResults={mockGetSearchResults}
      getDisplayValue={(item) => item.display}
      getFieldValue={(item) => item.uuid}
      id="person"
      labelText="Full name"
      onSuggestionSelected={mockHandleSuggestionSelected}
      {...props}
    />,
  );
}

describe('Autosuggest', () => {
  it('renders a search box', () => {
    render(
      <Autosuggest
        getSearchResults={mockGetSearchResults}
        getDisplayValue={(item) => item.display}
        getFieldValue={(item) => item.uuid}
        id="person"
        labelText=""
        onSuggestionSelected={mockHandleSuggestionSelected}
        placeholder="Find Person"
      />,
    );

    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('renders matching search results in a list when the user types a query', async () => {
    const user = userEvent.setup();

    render(
      <Autosuggest
        getSearchResults={mockGetSearchResults}
        getDisplayValue={(item) => item.display}
        getFieldValue={(item) => item.uuid}
        id="person"
        labelText=""
        onSuggestionSelected={mockHandleSuggestionSelected}
        placeholder="Find Person"
      />,
    );

    const searchbox = screen.getByRole('searchbox');
    await user.type(searchbox, 'john');

    expect(await screen.findByRole('list')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toEqual(2);
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('John Doe');
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('John Smith');
  });

  it('clears the list of suggestions when a suggestion is selected', async () => {
    const user = userEvent.setup();

    render(
      <Autosuggest
        getSearchResults={mockGetSearchResults}
        getDisplayValue={(item) => item.display}
        getFieldValue={(item) => item.uuid}
        id="person"
        labelText=""
        onSuggestionSelected={mockHandleSuggestionSelected}
        placeholder="Find Person"
      />,
    );

    let list = screen.queryByRole('list');
    expect(list).not.toBeInTheDocument();

    const searchbox = screen.getByRole('searchbox');
    await user.type(searchbox, 'john');

    expect(await screen.findByRole('list')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'John Doe' }));

    expect(mockHandleSuggestionSelected).toHaveBeenLastCalledWith('person', 'randomuuid1', mockPersons[0]);

    list = screen.queryByRole('list');
    expect(list).not.toBeInTheDocument();
  });

  it('changes suggestions when a search input is changed', async () => {
    const user = userEvent.setup();

    render(
      <Autosuggest
        getSearchResults={mockGetSearchResults}
        getDisplayValue={(item) => item.display}
        getFieldValue={(item) => item.uuid}
        id="person"
        labelText=""
        onSuggestionSelected={mockHandleSuggestionSelected}
        placeholder="Find Person"
      />,
    );

    let list = screen.queryByRole('list');
    expect(list).not.toBeInTheDocument();

    const searchbox = screen.getByRole('searchbox');
    await user.type(searchbox, 'john');

    const suggestion = await screen.findByText('John Doe');
    expect(suggestion).toBeInTheDocument();

    await user.clear(searchbox);

    list = screen.queryByRole('list');
    expect(list).not.toBeInTheDocument();
  });

  it('hides the list of suggestions when the user clicks outside of the component', async () => {
    const user = userEvent.setup();

    render(
      <Autosuggest
        getSearchResults={mockGetSearchResults}
        getDisplayValue={(item) => item.display}
        getFieldValue={(item) => item.uuid}
        id="person"
        labelText=""
        onSuggestionSelected={mockHandleSuggestionSelected}
        placeholder="Find Person"
      />,
    );

    const input = screen.getByRole('searchbox');

    await user.type(input, 'john');
    await screen.findByText('John Doe');
    await user.click(document.body);

    expect(screen.queryByText('John Doe')).not.toBeInTheDocument();
  });

  it('waits for a pause and for two letters before searching', async () => {
    const user = userEvent.setup();
    const getSearchResults = vi.fn(mockGetSearchResults);
    renderAutosuggest({ getSearchResults });

    await user.type(screen.getByRole('searchbox', { name: 'Full name' }), 'j');
    await user.type(screen.getByRole('searchbox', { name: 'Full name' }), 'ohn');

    expect(await screen.findByRole('button', { name: 'John Doe' })).toBeInTheDocument();
    expect(getSearchResults).toHaveBeenCalledTimes(1);
    expect(getSearchResults).toHaveBeenCalledWith('john');
  });

  it('says when nobody matches and offers what to do next', async () => {
    const user = userEvent.setup();
    renderAutosuggest({
      noResultsText: 'Nobody matches',
      renderNoResultsAction: (query) => <button type="button">Register {query}</button>,
    });

    await user.type(screen.getByRole('searchbox'), 'Rosa');

    expect(await screen.findByRole('button', { name: 'Register Rosa' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Nobody matches');
  });

  it('does not take a failed search for an empty one', async () => {
    const user = userEvent.setup();
    renderAutosuggest({
      getSearchResults: vi.fn().mockRejectedValue(new Error('network')),
      noResultsText: 'Nobody matches',
      renderNoResultsAction: () => <button type="button">Register</button>,
      searchFailedText: 'The search failed',
    });

    await user.type(screen.getByRole('searchbox'), 'Rosa');

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('The search failed'));
    expect(screen.queryByRole('button', { name: 'Register' })).not.toBeInTheDocument();
  });

  it('tells apart the people with the same name', async () => {
    const user = userEvent.setup();
    renderAutosuggest({ getDescription: ({ uuid }) => `Document ${uuid}` });

    await user.type(screen.getByRole('searchbox'), 'Spider');

    expect(await screen.findByRole('button', { name: /Spider Man\s*Document randomuuid4/ })).toBeInTheDocument();
  });

  it('reads the error together with the search box', () => {
    renderAutosuggest({ invalid: true, invalidText: 'Select a person' });

    expect(screen.getByRole('searchbox')).toBeInvalid();
    expect(screen.getByRole('searchbox')).toHaveAccessibleDescription('Select a person');
  });
});
