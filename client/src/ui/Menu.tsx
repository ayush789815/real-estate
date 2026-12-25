import { AnimatePresence, motion } from 'framer-motion';
import { useId } from 'react';
import { Link, NavLink } from 'react-router';
import { MENU } from '@/data/page';
import type { MenuEntry } from '@/data/sections';
import { useDisclosure } from '@/hooks/useDisclosure';

/** A page is marked as the current one. A section of the homepage is a place on it, so it isn't. */
export function MenuLink({ entry, ...rest }: { entry: MenuEntry; className: string; onClick?: () => void }) {
  return entry.to.includes('#') ? (
    <Link to={entry.to} {...rest}>
      {entry.name}
    </Link>
  ) : (
    <NavLink to={entry.to} {...rest}>
      {entry.name}
    </NavLink>
  );
}

/** The same entries behind a button, where they don't fit in a row. */
export function Menu({ className }: { className: string }) {
  const { box, button, open, toggle, close } = useDisclosure<HTMLDivElement>();
  const id = useId();
  return (
    <div ref={box} className={`flex ${className}`}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={toggle} className="cursor-pointer px-3.5 text-body leading-none hover:bg-water">
        {open ? 'Close' : 'Menu'}
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            id={id}
            className="absolute top-full left-0 mt-2 max-h-[calc(100svh-5rem)] w-[min(18rem,calc(100vw-2.5rem))] overflow-y-auto bg-water py-2"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            {MENU.map((entry) => (
              <li key={entry.to}>
                <MenuLink entry={entry} onClick={close} className="block px-5 py-3 text-[1.5rem] leading-none underline-offset-[6px] outline-offset-[-4px]! hover:bg-white/10 aria-[current=page]:underline short:py-2.5 short:text-body" />
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
