import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePagination } from './usePagination';

const rows = Array.from({ length: 25 }, (_, index) => index);

describe('usePagination', () => {
  it('shows the last page with rows when the list becomes shorter than the requested page', () => {
    const { result, rerender } = renderHook(({ data }) => usePagination(data, 10), { initialProps: { data: rows } });

    act(() => result.current.goTo(3));
    expect(result.current.results).toEqual([20, 21, 22, 23, 24]);

    rerender({ data: rows.slice(0, 12) });
    expect(result.current.currentPage).toBe(2);
    expect(result.current.results).toEqual([10, 11]);
    expect(result.current.showNextButton).toBe(false);

    act(() => result.current.goToPrevious());
    expect(result.current.currentPage).toBe(1);
  });

  it('returns to the requested page after a list that was empty while it loaded', () => {
    const { result, rerender } = renderHook(({ data }) => usePagination(data, 10), { initialProps: { data: rows } });

    act(() => result.current.goTo(2));
    rerender({ data: [] });
    expect(result.current.currentPage).toBe(1);

    rerender({ data: rows });
    expect(result.current.currentPage).toBe(2);
  });
});
