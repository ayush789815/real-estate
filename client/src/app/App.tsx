import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Home } from '@/pages/Home';
import { Homes } from '@/pages/Homes';
import { NotFound } from '@/pages/NotFound';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          {/* One route for all of them, so the 3D view stays alive from floor to floor. */}
          <Route path="/homes/:place?" element={<Homes />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
