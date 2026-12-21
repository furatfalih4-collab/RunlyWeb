export type Feature = [
  title: string,
  summary: string,
  example: string,
  instructions: string,
  check: string,
];
export const examples: Feature[] = [
  [
    'Websites',
    'A portfolio, shop or launch page',
    'Build a photography portfolio with a full-screen gallery and a booking form.',
    'Choose the page a visitor should see first. Include your subject, best image and the one action you want them to take.',
    'Check the booking link and the gallery at phone width. Ask for a smaller image or a shorter heading where space is tight.',
  ],
  [
    'Apps',
    'Interactive tools and dashboards',
    'Make a booking calendar for my studio with separate views for staff and customers.',
    'Describe who can view or change each record. Give the calendar one appointment with a time, customer and status.',
    'Try booking the same slot twice. Check that the second visitor sees an alternative time.',
  ],
  [
    'Automations',
    'Save time on repeat tasks',
    'Make a tool that turns my opening hours into a short post for customers.',
    'Try a simple rule. When you enter new shop hours, the tool should write a message with the days and times.',
    'Enter a shorter Saturday shift and check the message. To share it, copy the text into a draft in Connectors, choose an account, and review it before publishing.',
  ],
  [
    'Projects',
    'Keep related chats and files together',
    'Create a reusable brand guide for a ceramics studio. Include tone, colors and three sample headlines.',
    'Create a project and add the rules you want every chat to follow in Project settings.',
    'Open Knowledge to upload a text file. Start a second chat in the same project and ask which rules apply.',
  ],
  [
    'Previews',
    'Check the result as you build',
    'Build a class schedule with a date picker and a mobile layout.',
    'Start with one page and ask for a visible interaction, such as a date picker. Open the preview beside the chat.',
    'Switch to phone width and try the same action. Describe any clipped labels or buttons in the conversation.',
  ],
  [
    'Files',
    'Review what changed',
    'Build a single-page menu with separate files for markup and styles.',
    'Ask for a small first version. After it builds, open Files and locate the page and its styles.',
    'Request one edit and compare the changed files. Review the preview before exporting the source.',
  ],
];
export const solutions: Feature[] = [
  [
    'Small businesses',
    'Bookings, quotes and customer requests',
    'Build a request form for a repair shop that sorts appointments by urgency and location.',
    'List what a customer must provide for a quote. Use a sample repair request to show which fields matter.',
    'Submit a test request with a missing address. Check the error message and the ordering of urgent repairs.',
  ],
  [
    'Side projects',
    'Test an idea with a small first version',
    'Make a local walking guide with a filter for distance and a printable route.',
    'Pick one route you know well. Describe how someone should find it and which details they need offline.',
    'Test the distance filter with a short route and a longer one. Check the printed route without the navigation.',
  ],
  [
    'Creators',
    'Portfolio sites and client handoffs',
    'Build a portfolio for a ceramicist with a gallery, dimensions and commission requests.',
    'Choose three pieces to feature and give each a name, dimensions and availability.',
    'Open the work on a phone. Check the image crop and whether a client can ask about a specific piece.',
  ],
];
export type Guide =
  | 'Documentation'
  | 'What’s new'
  | 'About'
  | 'Careers'
  | 'Community'
  | 'Blog'
  | 'Security'
  | 'How it works'
  | 'Help'
  | 'Settings'
  | 'Cookies';

export const guidePaths = {
  Documentation: '/docs',
  Help: '/help',
  'What’s new': '/updates',
  Community: '/community',
  About: '/about',
  Careers: '/careers',
  Blog: '/blog',
  Security: '/security',
  'How it works': '/how-it-works',
  Cookies: '/cookies',
  Settings: '/preferences',
  Terms: '/terms',
  Privacy: '/privacy',
  Refund: '/refund',
} as const;
export type GuideName = keyof typeof guidePaths;
export function featurePath(title: string) {
  return (
    (solutions.some(([name]) => name === title) ? '/solutions/' : '/product/') +
    title.toLowerCase().replaceAll(' ', '-')
  );
}
export const features = [...examples, ...solutions];
export const guides = new Map(
  (Object.keys(guidePaths) as GuideName[]).map((name) => [guidePaths[name] as string, name]),
);
export const pageTitles = new Map<string, string>([
  ...guides,
  ...features.map(([name]): [string, string] => [featurePath(name), name]),
  ['/help', 'Help center'],
  ['/pricing', 'Pricing'],
  ['/announcement', 'Introducing Runly for Windows'],
  ['/product', 'Product'],
  ['/solutions', 'Solutions'],
  ['/resources', 'Resources'],
]);

export const workspacePaths = {
  home: '/workspace',
  chats: '/chats',
  chatSettings: '/chats/:chatId/settings',
  projects: '/projects',
  project: '/project/:id',
  chat: '/chat/:chatId',
  plugins: '/plugins',
  connect: '/connect',
  schedule: '/schedule',
  automations: '/automations',
  feedback: '/feedback',
  studio: '/studio',
  assets: '/assets',
  editor: '/editor',
  templates: '/templates',
  settings: '/settings',
  usage: '/usage',
  admin: '/admin',
} as const;
const workspacePatterns = Object.values(workspacePaths).map(
  (path) => new RegExp('^' + path.replace(/:[a-z]+/gi, '[^/]+') + '/*$', 'i'),
);
export function knownPage(path: string) {
  return (
    ['/', '/account', '/signup', '/login', '/discover'].includes(path) ||
    pageTitles.has(path) ||
    workspacePatterns.some((pattern) => pattern.test(path))
  );
}
