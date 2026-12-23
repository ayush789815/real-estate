import { DEVICES } from './chrome.ts';
import { testItems } from './items.ts';

testItems({ ...DEVICES.phone, dpr: 1 });
