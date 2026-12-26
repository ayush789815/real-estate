import { MotionConfig } from 'framer-motion';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Home } from '@/pages/Home';
import { Homes } from '@/pages/Homes';
import { HomePage } from '@/pages/HomePage';
import { NotFound } from '@/pages/NotFound';

/** Tools for us, not visitors: the condition removes them from the public build. */
const RoomBench = import.meta.env.MODE === 'production' ? null : lazy(() => import('@/dev/RoomBench'));

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/homes/:id/details" element={<HomePage />} />
          {/* One route for all of them, so the 3D view stays alive from floor to floor and into a home. */}
          <Route path="/homes/:place?/:mode?/:room?" element={<Homes />} />
          {RoomBench && (
            <Route
              path="/dev/rooms"
              element={
                <Suspense fallback={null}>
                  <RoomBench />
                </Suspense>
              }
            />
          )}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
