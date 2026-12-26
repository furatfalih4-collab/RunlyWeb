/**
 * The documentation. Describe only what is in the app, with the names its
 * buttons have. In text, **bold** marks a control and [words](/path) a link.
 */
export type Block =
  | string
  | { steps: string[] }
  | { list: string[] }
  | { code: string }
  | { tip: string }
  | { shot: string; alt: string };
export type Doc = {
  slug: string;
  title: string;
  intro: string;
  sections: Array<{ title: string; body: Block[] }>;
};
export type DocGroup = { title: string; docs: Doc[] };

export const docGroups: DocGroup[] = [
  {
    title: 'Get started',
    docs: [
      {
        slug: 'welcome',
        title: 'Welcome to Runly',
        intro: 'What Runly is and how its parts fit together.',
        sections: [
          {
            title: 'One app, one project',
            body: [
              'Runly is a desktop studio for code, video and images. You describe what you want in a chat, watch it take shape beside it, and finish it in a real editor.',
              {
                shot: 'chat-image',
                alt: 'A Runly chat on the left and a preview of the picture on the right.',
              },
            ],
          },
          {
            title: 'The window',
            body: [
              {
                list: [
                  '**Sidebar:** new chats, search, your tools and your projects.',
                  '**Chat:** say what you want and see what changed.',
                  '**Preview:** your project, running beside the chat.',
                  '**Editor:** opens the same project in Runtime, Afterburn or Prism.',
                ],
              },
            ],
          },
          {
            title: 'Free and paid',
            body: [
              'All three editors are free and work without an account. Chatting with AI uses credits from a paid plan, or Chips with basic models. Read [Plans, credits and Chips](/docs/plans-and-credits) for the details.',
            ],
          },
        ],
      },
      {
        slug: 'install',
        title: 'Install Runly',
        intro: 'Get the app onto your computer.',
        sections: [
          {
            title: 'Download and open',
            body: [
              {
                steps: [
                  'Open [Download](/download). Your own system is marked **Your computer**.',
                  'Choose the installer that fits your processor.',
                  'Open the file you downloaded and follow the steps.',
                ],
              },
              'If your system shows no installer yet, there isn’t one available for it at the moment.',
            ],
          },
          {
            title: 'Check the file',
            body: [
              'Each installer can have a SHA-256 checksum. It lets you confirm that your file is exactly the one we published. On Windows, open PowerShell in the download folder and run this with your file’s name:',
              { code: 'Get-FileHash .\\your-file.exe' },
              'On macOS, use Terminal:',
              { code: 'shasum -a 256 your-file' },
              'Compare the result with **SHA-256 checksum** on the Download page. If they differ, delete the file and download it again.',
            ],
          },
        ],
      },
      {
        slug: 'first-project',
        title: 'Your first project',
        intro: 'From a sentence to something you can open.',
        sections: [
          {
            title: 'Start it',
            body: [
              {
                steps: [
                  'In the sidebar, choose the plus beside **Projects** and name your project.',
                  'Choose **New chat**.',
                  'Describe what you want to make, then send it.',
                ],
              },
              {
                shot: 'chat-code',
                alt: 'A first chat about a small game, with the code Runly wrote.',
              },
              'Not sure how to begin? Pick **Code**, **Image** or **Video** under the message box.',
            ],
          },
          {
            title: 'Shape it',
            body: [
              'Open **Preview** to see the result next to your chat. Ask for one change at a time, such as “Make the title larger” or “Open with the second picture”. Small steps are easier to check and to undo.',
            ],
          },
          {
            title: 'Finish it',
            body: [
              'Choose **Editor** at the top. The project opens in the editor that fits it, with the same files. Choose **Chat** there to come back.',
            ],
          },
        ],
      },
      {
        slug: 'link-account',
        title: 'Link your account',
        intro: 'Connect the app to use AI on your computer.',
        sections: [
          {
            title: 'With a one-time code',
            body: [
              {
                steps: [
                  'On this site, open [Devices](/account/devices) and choose **Generate code**.',
                  'In the desktop app, open **Account** and choose **Link account**.',
                  'Enter the code before it expires.',
                ],
              },
              {
                tip: 'Treat the code like a password. We never ask you for it in a chat, a message or an email.',
              },
            ],
          },
          {
            title: 'Unlink a computer',
            body: [
              'In [Devices](/account/devices), choose **Revoke** beside it. That computer needs a new code to link again. Your projects stay on it.',
            ],
          },
        ],
      },
    ],
  },
  {
    title: 'Create with AI',
    docs: [
      {
        slug: 'prompts',
        title: 'Write a good prompt',
        intro: 'Say what matters, and leave the rest to Runly.',
        sections: [
          {
            title: 'Three things to include',
            body: [
              {
                list: [
                  '**What it is:** “A booking page for a portrait studio.”',
                  '**Who it’s for and what they do:** “Visitors pick a date and send a request.”',
                  '**What to avoid:** “No payments yet.”',
                ],
              },
              'Together:',
              {
                code: 'Build a booking page for a portrait studio.\nVisitors choose a 30 or 60 minute session, pick a date\nand leave their email. Show a clear message if the date\nis in the past. Leave payments out for now.',
              },
            ],
          },
          {
            title: 'Add what you have',
            body: [
              'Choose the plus in the message box to attach a file, such as a picture or a document. You can also paste code straight in, or use the sound button to talk.',
            ],
          },
          {
            title: 'When it goes the wrong way',
            body: [
              {
                list: [
                  'Say what is wrong and what you want instead. “Too dark” is less useful than “Use a white background”.',
                  'Ask for one change at a time.',
                  'Start a new chat when you move to a different job.',
                ],
              },
              {
                tip: 'AI can sound sure and still be wrong. Check facts, code and rights before you publish.',
              },
            ],
          },
        ],
      },
      {
        slug: 'models',
        title: 'Models and effort',
        intro: 'Pick the right mind for each message.',
        sections: [
          {
            title: 'Change the model',
            body: [
              'Choose **Models** in the message box. You can switch between Claude and ChatGPT models in the same chat. The list shows how the models compare in cost, and each one’s details show how much it can read at once.',
            ],
          },
          {
            title: 'Set the effort',
            body: [
              'Effort is how much a model thinks before it answers. More effort helps with hard problems, and usually takes longer and uses more credits. For small edits, less is often enough.',
            ],
          },
          {
            title: 'Spend credits well',
            body: [
              {
                list: [
                  'Use a smaller model for quick questions and small changes.',
                  'Save the largest models for planning, tricky bugs and long work.',
                  'Start a new chat for a new job. Long chats cost more, because the model reads them again.',
                ],
              },
            ],
          },
        ],
      },
      {
        slug: 'preview',
        title: 'Live preview',
        intro: 'See the real thing while you work.',
        sections: [
          {
            title: 'Open and resize it',
            body: [
              'Choose **Preview** at the top. It updates as the work changes. Use **Fit**, **Phone** and **Desktop** to check different screen sizes.',
              {
                shot: 'chat-video',
                alt: 'A trailer playing in the preview beside a chat about its order.',
              },
            ],
          },
          {
            title: 'Local apps ask first',
            body: [
              'Some projects need a program to run before you can see them. Runly shows the start command and what it needs, and waits for your approval.',
              { code: 'npm run dev' },
              {
                tip: 'Only approve projects you trust. A start command can do anything on your computer that you can.',
              },
            ],
          },
        ],
      },
      {
        slug: 'projects',
        title: 'Projects and chats',
        intro: 'Keep everything for one idea in one place.',
        sections: [
          {
            title: 'How they work together',
            body: [
              'A project holds files and any number of chats. Use one chat for each job, such as the website, the trailer and the cover picture. They share the same project.',
              {
                shot: 'home',
                alt: 'The sidebar with four projects and the chats inside them, beside a new chat.',
              },
            ],
          },
          {
            title: 'Find things again',
            body: [
              'Choose **Search chats** in the sidebar, or press Ctrl K, to find an earlier conversation. Ctrl J starts a new one and Ctrl B hides the sidebar.',
              'Your project is a folder on your computer. Copy it somewhere safe now and then, as you would with any work you care about.',
            ],
          },
        ],
      },
      {
        slug: 'agents-skills-integrations',
        title: 'Agents, skills and integrations',
        intro: 'Teach Runly how you work.',
        sections: [
          {
            title: 'Agents',
            body: [
              'An agent is a specialist you hand a job to. Open **Agents** in the sidebar to choose one. Give it a clear goal and check what it did before you move on.',
            ],
          },
          {
            title: 'Skills',
            body: [
              'A skill is a set of instructions you write once and use in every project, such as your writing style or how you like your code. Open **Skills** and choose **New skill** to add one. Runly comes with a library to start from.',
              {
                shot: 'skills',
                alt: 'The Skills library, with ready-made instructions sorted by code, image, video and writing.',
              },
              'To use one, type / in an empty message and pick it with the arrow keys.',
              {
                code: 'Write in short sentences.\nUse sentence case for every title.\nNever use more than two typefaces.',
              },
            ],
          },
          {
            title: 'Make it yours',
            body: [
              'Open settings beside your name in the sidebar. **Appearance** has the light and dark themes, the size of everything and the moving sky.',
              { shot: 'settings', alt: 'Appearance settings with theme, size and motion.' },
            ],
          },
          {
            title: 'Integrations',
            body: [
              'Open **Integrations** to connect tools you already use. Connect only accounts you need, and disconnect them when you’re done.',
            ],
          },
        ],
      },
    ],
  },
  {
    title: 'Editors',
    docs: [
      {
        slug: 'runtime',
        title: 'Runtime for code',
        intro: 'Read, edit and compare every file.',
        sections: [
          {
            title: 'Edit a file',
            body: [
              'Pick a file in the list on the left. Change it, then choose **Save**. The files are in a folder on your computer, so other programs can open them too.',
              {
                shot: 'runtime',
                alt: 'Runtime with a list of files and the code of one open.',
              },
            ],
          },
          {
            title: 'Check what AI changed',
            body: [
              'Choose **Compare changes** at the top to see what is different before you keep it.',
            ],
          },
          {
            title: 'Search, terminal and Git',
            body: [
              {
                list: [
                  'Ctrl P opens a file by name.',
                  'Ctrl Shift F searches the text in every saved file.',
                  'Ctrl G jumps to a line.',
                  'Ctrl Shift G shows Git.',
                  'Ctrl with the backtick key opens a terminal.',
                ],
              },
            ],
          },
        ],
      },
      {
        slug: 'afterburn',
        title: 'Afterburn for video',
        intro: 'Cut clips on a real timeline.',
        sections: [
          {
            title: 'Build a cut',
            body: [
              {
                steps: [
                  'Add your clips to the **Media pool** with the plus.',
                  'Choose the plus beside a clip to put it on the timeline.',
                  'Select a clip, open **Trim** and set where it starts and ends.',
                  'Choose **Add background audio** on the track below to add sound.',
                ],
              },
              { shot: 'afterburn', alt: 'Afterburn with four clips on the timeline.' },
            ],
          },
          {
            title: 'More tools',
            body: [
              'The **Inspector** on the right holds the tools for the selected clip. The buttons above the timeline split, copy and delete it.',
              {
                shot: 'afterburn-color',
                alt: 'The Inspector open at Color and detail, beside a daytime roller coaster clip.',
              },
              'Afterburn uses a free program called FFmpeg to read and export video. If it’s missing, Afterburn tells you.',
            ],
          },
          { title: 'Export', body: ['Choose **Export** when you’re happy with the cut.'] },
        ],
      },
      {
        slug: 'prism',
        title: 'Prism for images',
        intro: 'Layers, color and the final crop.',
        sections: [
          {
            title: 'Work in layers',
            body: [
              'Choose **Import** to bring in a picture, or **Add layer** for an empty one. **Raise** and **Lower** change the order. Pick one of twelve blend modes to decide how a layer mixes with those below.',
              { shot: 'prism', alt: 'Prism with one layer selected and its blend modes.' },
            ],
          },
          {
            title: 'Crop, turn and color',
            body: [
              'The tools on the left crop the picture and adjust its color. **Rotate 90°** is below the picture.',
              {
                shot: 'prism-adjust',
                alt: 'Brightness, contrast and saturation beside the picture, with ready-made looks below it.',
              },
              'The strip under the picture holds ready-made looks for the selected layer. A look only sets its adjustments, so you can fine-tune it or take it back.',
            ],
          },
          {
            title: 'Save or export',
            body: [
              '**Save project** keeps the layers, so you can come back to them. **Export image** makes a finished picture to share.',
            ],
          },
        ],
      },
    ],
  },
  {
    title: 'Your account',
    docs: [
      {
        slug: 'plans-and-credits',
        title: 'Plans, credits and Chips',
        intro: 'What you pay for and how it’s counted.',
        sections: [
          {
            title: 'Credits',
            body: [
              'Paid plans come with credits each month. Every AI message uses some. How many depends on the model, the effort, and how much it reads and writes. Runly may set some aside while a job runs, and gives back what it didn’t use.',
              'Unused plan credits expire when your next month starts. Compare the plans on [Pricing](/pricing).',
            ],
          },
          {
            title: 'Chips',
            body: [
              'Chips work with basic models. They don’t expire with the month. The browser extension for earning them is coming soon.',
            ],
          },
          {
            title: 'See what you used',
            body: [
              'Open [Usage](/account/usage) for a chart and a list of every change to your balance.',
            ],
          },
          {
            title: 'Change or cancel',
            body: [
              'Go to [Plans & billing](/account/billing). Choose another plan there, or open the **Billing portal** to cancel, change your card or find invoices. After canceling, you keep your plan until the end of the month you paid for. The [Refund Policy](/refunds) explains when you get money back.',
            ],
          },
        ],
      },
      {
        slug: 'account-security',
        title: 'Keep your account safe',
        intro: 'A few minutes that save a lot of trouble.',
        sections: [
          {
            title: 'Your password',
            body: [
              'Use at least 12 characters and don’t reuse a password from another site. To change it, open [Settings](/account/settings) and choose **Change password**. This signs you out everywhere.',
            ],
          },
          {
            title: 'If something looks wrong',
            body: [
              {
                steps: [
                  'Change your password.',
                  'Open [Devices](/account/devices) and revoke every computer you don’t recognize.',
                  'Check [Usage](/account/usage) for work you didn’t do.',
                  'Tell us through the [Help center](/support#contact).',
                ],
              },
            ],
          },
          {
            title: 'What stays on your computer',
            body: [
              'Files you only edit stay on your computer. When you use AI, your message and the files it needs go to Runly and to the company that makes the model. The [Privacy Policy](/privacy) has the full list.',
            ],
          },
        ],
      },
    ],
  },
  {
    title: 'Fix a problem',
    docs: [
      {
        slug: 'troubleshooting',
        title: 'Troubleshooting',
        intro: 'Try these before you write to us.',
        sections: [
          {
            title: 'The code doesn’t link my computer',
            body: [
              'Codes work once and expire quickly. Generate a new one in [Devices](/account/devices) and enter it right away. Check that you’re signed in to the right account.',
            ],
          },
          {
            title: 'AI doesn’t answer',
            body: [
              {
                list: [
                  'Check your internet connection. Editing works offline, AI doesn’t.',
                  'Check that the app is linked to your account.',
                  'Open [Usage](/account/usage) to see if you have credits left.',
                  'Try another model. One of them may be having trouble.',
                ],
              },
            ],
          },
          {
            title: 'The preview stays empty',
            body: [
              'See if Runly is waiting for you to approve a start command. If you approved it, look for an error in the terminal in Runtime, and paste it into the chat to ask for a fix.',
            ],
          },
          {
            title: 'My payment didn’t go through',
            body: [
              'Open the **Billing portal** from [Plans & billing](/account/billing) and check your card. If it was charged but your plan didn’t change, wait a few minutes and reload the page. Then contact us with the date and receipt number. Never send your card number.',
            ],
          },
          {
            title: 'Report a bug',
            body: [
              'Tell us these four things, and we can usually find it much faster:',
              {
                list: [
                  'What you did, step by step',
                  'What you expected, and what happened instead',
                  'Your system, such as Windows 11, and your Runly version',
                  'A screenshot, without private information',
                ],
              },
              'Send it through the [Help center](/support#contact). Never include passwords or codes.',
            ],
          },
        ],
      },
    ],
  },
];
export const docs = docGroups.flatMap((group) => group.docs);

export const anchorOf = (title: string) =>
  title
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const plain = (text: string) => text.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
const textOf = (block: Block) =>
  typeof block === 'string'
    ? block
    : 'steps' in block
      ? block.steps.join(' ')
      : 'list' in block
        ? block.list.join(' ')
        : 'tip' in block
          ? block.tip
          : 'code' in block
            ? block.code
            : block.alt;

const index = docs.flatMap((doc) =>
  doc.sections.map((section) => ({
    path: `/docs/${doc.slug}#${anchorOf(section.title)}`,
    doc: doc.title,
    title: section.title,
    text: plain(section.body.map(textOf).join(' ')),
  })),
);
/** Sections with every word, the ones that say it in a title first. */
export function searchDocs(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return index
    .map((entry) => {
      const title = (entry.doc + ' ' + entry.title).toLowerCase();
      const all = title + ' ' + entry.text.toLowerCase();
      const score = words.every((word) => all.includes(word))
        ? 1 + words.filter((word) => title.includes(word)).length
        : 0;
      return { ...entry, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}
