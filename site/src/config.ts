// Things you are likely to change.
export const SITE = {
  name: 'Simply Шри-Ланка',
  author: 'by simplyshamal',
  // Address of the AI assistant. While it is empty, the site does not mention the assistant.
  assistantUrl: '',
  // Links to your blog, for example { label: 'Telegram', url: 'https://t.me/...' }.
  social: [] as { label: string; url: string }[],
};

// Emergency contacts, checked on 30 December 2026.
export const SOS = [
  { key: 'ambulance', show: '1990', tel: '1990', main: true },
  { key: 'police', show: '119', tel: '119', main: true },
  { key: 'fire', show: '110', tel: '110', main: true },
  { key: 'tourist', show: '1912', tel: '1912', main: true },
  { key: 'touristPolice', show: '+94 11 242 1052', tel: '+94112421052', main: false },
  { key: 'embassy', show: '+94 77 728 79 88', tel: '+94777287988', main: false },
  { key: 'consul', show: '+94 11 269 70 42', tel: '+94112697042', main: false },
] as const;
