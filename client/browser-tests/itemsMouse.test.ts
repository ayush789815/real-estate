import { DEVICES } from './chrome.ts';
import { testItems } from './items.ts';

testItems({ ...DEVICES.desktop, dpr: 1 });
