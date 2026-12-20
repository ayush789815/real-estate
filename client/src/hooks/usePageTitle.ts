import { useEffect } from 'react';

/** Names the browser tab while a page is open, and puts the old name back afterwards. */
export function usePageTitle(title: string): void {
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);
}
