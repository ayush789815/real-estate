/** All that is left over the view while the mouse looks around: the point you look at, and the way back. */
export function HeldHint() {
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-white shadow-[0_0_0_1px_rgb(12_32_40/0.6)]" />
      <p role="status" className="pointer-events-none absolute inset-x-0 bottom-10 mx-auto w-fit bg-water px-5 py-3 text-small">
        W A S D to walk, Shift to go faster, click to open what the dot is on, Esc to free the pointer
      </p>
    </>
  );
}
