// "It speaks first": notifications Quincy sends without being asked, through one day.
// sky: [top, middle, horizon] colours for that time of day. dark: night styling.

export const proactive = [
  {
    id: 'laptop',
    time: '08:40',
    title: 'It notices what you missed.',
    body: 'Left the house with your laptop on? Quincy can see it, and it can turn it off for you.',
    note: 'Your laptop’s still on at home. Want me to shut it down?',
    sky: ['#9fbde8', '#d6e3f2', '#f3efe9'],
  },
  {
    id: 'calls',
    time: '10:55',
    title: 'It screens the noise.',
    body: 'Calls, messages and notifications get sorted while you’re busy. You only hear about what can’t wait.',
    note: 'Two missed calls from Mum while you were in your lesson. Want me to tell her you’ll ring at 12?',
    sky: ['#84ade3', '#c8dcf1', '#f1eee8'],
  },
  {
    id: 'lunch',
    time: '12:50',
    title: 'It tracks what you’re waiting on.',
    body: 'Orders, parcels and replies. Quincy keeps checking, so you don’t have to.',
    note: 'Your Jollibee’s 5 minutes away.',
    sky: ['#5d9de2', '#b6d5f2', '#eef2f4'],
  },
  {
    id: 'homework',
    time: '16:10',
    title: 'It remembers what you’d forget.',
    body: 'Deadlines, promises, the thing you said you’d do. Quincy brings it up while there’s still time.',
    note: 'Further Maths homework is due tomorrow and you haven’t opened it. Want me to block an hour after dinner?',
    sky: ['#4d5d95', '#e79b76', '#f8d19b'],
  },
  {
    id: 'gate',
    time: '21:40',
    title: 'It watches your plans.',
    body: 'Flights, trains and bookings. If something changes, Quincy rings you.',
    note: 'Your gate’s up: 558. It’s a 12-minute walk, and boarding starts at 23:15. I’ll ring you if anything changes.',
    sky: ['#0e1030', '#251f4b', '#47345f'],
    dark: true,
  },
];
