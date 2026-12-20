import { useEffect } from 'react';
import { Link } from 'react-router';

export function NotFound() {
  useEffect(() => {
    const title = document.title;
    document.title = 'Page not found, Oriel';
    return () => {
      document.title = title;
    };
  }, []);

  return (
    <main className="flex min-h-svh flex-col justify-end px-5 pb-12 md:px-12">
      {/* Static hosting answers every address with 200, so ask search engines to skip this one. */}
      <meta name="robots" content="noindex" />
      <h1 className="max-w-[16ch] text-chapter font-light tracking-[-0.02em]">There’s no page at this address</h1>
      <Link to="/" className="mt-6 underline underline-offset-4">
        Go to the homepage
      </Link>
    </main>
  );
}
