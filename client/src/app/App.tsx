import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Home } from '@/pages/Home';
import { NotFound } from '@/pages/NotFound';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
