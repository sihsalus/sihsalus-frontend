import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';
import { renderWithSwr } from 'test-utils';
import { type ResourceFilterCriteria } from '../../api/api';
import { ListFilter } from './list-filter.component';
import { ListPage } from './list-page.component';
import { matchesSearch, useLocalPages, useServerList } from './list-page.resource';

interface Person {
  name: string;
  uuid: string;
}

interface PersonFilter extends ResourceFilterCriteria {
  group: string;
}

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const makePeople = (count: number): Array<Person> =>
  Array.from({ length: count }, (_, index) => ({ name: `Person ${index + 1}`, uuid: `person-${index + 1}` }));

/** Answers like the inventory module, where `startIndex` is the number of the page. */
const answerWith = (people: Array<Person>, url: string) => {
  const query = new URL(url, globalThis.location.origin).searchParams;
  const limit = Number(query.get('limit'));
  const start = Number(query.get('startIndex')) * limit;
  const found = people.filter(({ name }) => name.toLowerCase().includes((query.get('q') ?? '').toLowerCase()));
  return { data: { results: found.slice(start, start + limit), totalCount: found.length } } as FetchResponse;
};

const PeoplePage: React.FC = () => {
  const [group, setGroup] = useState('');
  const [search, setSearch] = useState('');
  const list = useServerList<Person, PersonFilter>('people', { group, q: search });

  return (
    <ListPage
      {...list}
      columns={[{ header: 'Name', key: 'name', render: ({ name }) => name }]}
      details={{ getName: ({ name }) => name, render: ({ name }) => <p>About {name}</p> }}
      emptyText="Nobody yet"
      filters={
        <ListFilter label="Group" onChange={setGroup} options={[{ label: 'Staff', value: 'staff' }]} value={group} />
      }
      isFiltered={Boolean(group || search)}
      onClear={() => {
        setGroup('');
        setSearch('');
      }}
      search={{ label: 'Search people', onChange: setSearch, value: search }}
      title="People"
    />
  );
};

const findPerson = (name: string) => screen.findByRole('cell', { name });
const queryPerson = (name: string) => screen.queryByRole('cell', { name });

describe('ListPage', () => {
  beforeEach(() => {
    mockOpenmrsFetch.mockImplementation(async (url: string) => answerWith(makePeople(25), url));
  });

  it('asks the server for the number of the page and stays on it', async () => {
    const user = userEvent.setup();
    renderWithSwr(<PeoplePage />);
    await findPerson('Person 1');

    await user.click(screen.getByRole('button', { name: /next page/i }));

    expect(await findPerson('Person 11')).toBeInTheDocument();
    expect(queryPerson('Person 1')).not.toBeInTheDocument();
    expect(mockOpenmrsFetch.mock.lastCall[0]).toMatch(
      /\/stockmanagement\/people\?limit=10&startIndex=1&totalCount=true$/,
    );

    await user.click(screen.getByRole('button', { name: /next page/i }));
    expect(await findPerson('Person 21')).toBeInTheDocument();
  });

  it('starts again at the first page with another search', async () => {
    const user = userEvent.setup();
    renderWithSwr(<PeoplePage />);
    await findPerson('Person 1');
    await user.click(screen.getByRole('button', { name: /next page/i }));
    await findPerson('Person 11');

    await user.type(screen.getByRole('searchbox', { name: 'Search people' }), '2');

    expect(await findPerson('Person 2')).toBeInTheDocument();
    expect(mockOpenmrsFetch.mock.lastCall[0]).toMatch(/\?q=2&limit=10&totalCount=true$/);
  });

  it('starts again at the first page when the search is emptied', async () => {
    const user = userEvent.setup();
    renderWithSwr(<PeoplePage />);
    await findPerson('Person 1');
    await user.click(screen.getByRole('button', { name: /next page/i }));
    await findPerson('Person 11');
    const search = screen.getByRole('searchbox', { name: 'Search people' });
    await user.type(search, '2');
    await findPerson('Person 2');

    await user.clear(search);

    expect(await findPerson('Person 1')).toBeInTheDocument();
    expect(queryPerson('Person 11')).not.toBeInTheDocument();
  });

  it('keeps the search and the previous rows in sight while the answer arrives', async () => {
    const user = userEvent.setup();
    renderWithSwr(<PeoplePage />);
    await findPerson('Person 1');
    let answer = () => {};
    mockOpenmrsFetch.mockImplementation(
      (url: string) => new Promise((resolve) => (answer = () => resolve(answerWith(makePeople(25), url)))),
    );

    const search = screen.getByRole('searchbox', { name: 'Search people' });
    await user.type(search, '2');

    expect(search).toHaveFocus();
    expect(queryPerson('Person 1')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'People' }).closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true');

    act(() => answer());
    await waitFor(() => expect(queryPerson('Person 1')).not.toBeInTheDocument());
    expect(queryPerson('Person 2')).toBeInTheDocument();
  });

  it('empties the search and the filters when nothing matches them', async () => {
    const user = userEvent.setup();
    renderWithSwr(<PeoplePage />);
    await findPerson('Person 1');
    const search = screen.getByRole('searchbox', { name: 'Search people' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Group' }), 'Staff');
    await user.type(search, 'zz');

    expect(await screen.findByText('Nothing matches the search or the filters.')).toBeInTheDocument();
    expect(screen.queryByText('Nobody yet')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(await findPerson('Person 1')).toBeInTheDocument();
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
    expect(screen.getByRole('combobox', { name: 'Group' })).toHaveValue('');
  });

  it('tells an error from an empty list and leaves the search at hand', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('Synthetic failure'));
    renderWithSwr(<PeoplePage />);

    expect(await screen.findByText('Error State')).toBeInTheDocument();
    expect(screen.queryByText('Nobody yet')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search people' })).toBeInTheDocument();
  });

  it('says that there is nothing without offering to clear what nobody chose', async () => {
    mockOpenmrsFetch.mockImplementation(async (url: string) => answerWith([], url));
    renderWithSwr(<PeoplePage />);

    expect(await screen.findByText('Nobody yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('goes back to the first page when the one in sight no longer exists', async () => {
    const user = userEvent.setup();
    mockOpenmrsFetch.mockImplementation(async (url: string) => answerWith(makePeople(11), url));
    renderWithSwr(<PeoplePage />);
    await findPerson('Person 1');
    await user.click(screen.getByRole('button', { name: /next page/i }));
    await findPerson('Person 11');

    mockOpenmrsFetch.mockImplementation(async (url: string) => answerWith(makePeople(10), url));
    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await findPerson('Person 1')).toBeInTheDocument();
  });

  it('opens and closes what is known about a row', async () => {
    const user = userEvent.setup();
    renderWithSwr(<PeoplePage />);
    await findPerson('Person 1');

    await user.click(screen.getByRole('button', { name: 'Details of Person 1' }));
    expect(screen.getByText('About Person 1')).toBeInTheDocument();
    expect(screen.queryByText('About Person 2')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Details of Person 1' }));
    expect(screen.queryByText('About Person 1')).not.toBeInTheDocument();
  });
});

describe('useLocalPages', () => {
  const LocalPage: React.FC = () => {
    const [search, setSearch] = useState('');
    const rows = makePeople(25).filter(({ name }) => matchesSearch([name], search));
    const pages = useLocalPages<Person>(rows, search);

    return (
      <ListPage
        {...pages}
        columns={[{ header: 'Name', key: 'name', render: ({ name }) => name }]}
        emptyText="Nobody yet"
        isLoading={false}
        onRefresh={vi.fn()}
        search={{ label: 'Search people', onChange: setSearch, value: search }}
        title="People"
      />
    );
  };

  it('looks in every page and not only in the one in sight', async () => {
    const user = userEvent.setup();
    renderWithSwr(<LocalPage />);
    expect(queryPerson('Person 10')).toBeInTheDocument();
    expect(queryPerson('Person 24')).not.toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search people' }), '24');

    expect(queryPerson('Person 24')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /next page/i })).not.toBeInTheDocument();
  });
});

describe('matchesSearch', () => {
  it('ignores accents, capitals and the order of the words', () => {
    expect(matchesSearch(['Almacén Central', null, 'DIRIS'], 'diris almacen')).toBe(true);
    expect(matchesSearch(['Almacén Central'], 'almacen norte')).toBe(false);
    expect(matchesSearch([undefined], '  ')).toBe(true);
  });
});
