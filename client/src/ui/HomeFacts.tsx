import type { ReactNode } from 'react';
import { eyeLevel, type Home } from '@/data/homes';

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

export function HomeFacts({ home }: { home: Home }) {
  const [main, ...rest] = home.faces;
  return (
    <dl className="mt-5 border-t border-water/25">
      <Fact name="Size">{home.area} m²</Fact>
      <Fact name="Rooms">{home.bedrooms} bedrooms, {home.bathrooms} bathrooms</Fact>
      <Fact name="Outside">{home.balcony} m² balcony{home.terrace > 0 && `, ${home.terrace} m² terrace`}</Fact>
      <Fact name="Faces">{rest.length ? `${capital(main)} and ${rest.join(' and ')}, glazed corner` : `${capital(main)} over the harbour`}</Fact>
      <Fact name="Eye level">{eyeLevel(home.floor)} m above the water</Fact>
    </dl>
  );
}

export function Status({ home }: { home: Home }) {
  return home.status === 'available' ? <span className="font-semibold text-bronze">Available</span> : <span>Sold</span>;
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-x-3 border-b border-water/25 py-2">
      <dt className="text-small">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
