import { useExperience } from '@/store/experience';

/** Shown in place of the 3D view. Says what happened and what to do about it. */
export function SceneFallback() {
  const unsupported = useExperience((s) => s.sceneError === 'unsupported');
  return (
    <div className="flex h-full items-start bg-water px-5 pt-28 text-white md:px-12" role="status">
      <div className="max-w-[44ch]">
        <p className="text-[1.5rem] leading-snug">
          {unsupported ? 'This browser can’t show the 3D building' : 'The 3D building didn’t load'}
        </p>
        <p className="mt-3 text-body">
          {unsupported
            ? 'Use a current version of Chrome, Safari, Edge or Firefox with hardware acceleration switched on.'
            : 'Check your connection, then try again.'}
        </p>
        {!unsupported && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="relative z-10 mt-5 cursor-pointer bg-white px-5 py-3 text-body leading-none text-water hover:bg-lamp"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
