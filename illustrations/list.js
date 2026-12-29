// Every illustration in the gallery. To add one: create its file next to this one, then add a line here.
import { createKeyIllustration } from './key.js';
import { createCheckIllustration } from './check.js';
import { createClockIllustration } from './clock.js';

export const illustrations = [
  { id: 'key', title: 'کلید', usage: 'خوش‌آمدگویی به کاربر تازه', create: createKeyIllustration },
  { id: 'check', title: 'تیک', usage: 'احراز هویت موفق', create: createCheckIllustration },
  { id: 'clock', title: 'ساعت', usage: 'در انتظار بررسی', create: createClockIllustration },
];
