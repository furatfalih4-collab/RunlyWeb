import type { ReactNode } from 'react';
import { reopenConsent } from './consent';

/** Recorded with every sign-up. Change it whenever the wording below changes. */
export const sitePolicyVersion = '2026-12-25';
const contact = import.meta.env.VITE_CONTACT_EMAIL as string | undefined;

function Contact() {
  if (contact) return <a href={'mailto:' + contact}>{contact}</a>;
  return (
    <>
      <a href="https://discord.gg/gzq6wqXT36" rel="noreferrer">
        our Discord
      </a>{' '}
      or{' '}
      <a href="https://x.com/RunlyOfficial" rel="noreferrer">
        @RunlyOfficial on X
      </a>
    </>
  );
}

type Section = [title: string, body: ReactNode];
export type Policy = { path: string; name: string; intro: string; sections: Section[] };
const terms: Policy = {
  path: '/terms',
  name: 'Terms of Service',
  intro: 'The agreement between you and Runly when you join the waitlist or use Runly.',
  sections: [
    [
      'The waitlist',
      'Joining is free and doesn’t start a subscription. Your place depends on how many friends joined through your link, then on when you joined. We usually let people in from the front, but we may change the order, pause the waitlist or end it. Invites from made-up or duplicate addresses don’t count, and we may remove people who create them. A spot is not a promise of access by a certain date.',
    ],
    [
      'Your account',
      'Use an email address you control and a name you’re happy for our team to see. Keep your codes and passwords private, and tell us if someone else gets into your account.',
    ],
    [
      'Your work',
      'What you make stays yours. You let us store and process it so Runly can do what you ask. Only add material you have the right to use. AI can be wrong, so check results before you rely on them or publish them.',
    ],
    [
      'Fair use',
      'Don’t use Runly to break the law, harm or impersonate people, spread malware, infringe someone’s rights, get around limits or disrupt the service. We may limit or close accounts that do.',
    ],
    [
      'Plans and credits',
      'Paid plans renew each month at the price shown at checkout until you cancel. Credits pay for AI work and have no cash value. Taxes may be added at checkout. See the Refund Policy for cancellations.',
    ],
    [
      'Changes and availability',
      'Runly is new and will change. We may add, change or remove features. If a change to these terms matters to you, we’ll tell you before it applies. Rights you have under the law where you live still apply.',
    ],
    [
      'Contact',
      <>
        Questions about these terms? Reach us through <Contact />.
      </>,
    ],
  ],
};
const privacy: Policy = {
  path: '/privacy',
  name: 'Privacy Policy',
  intro: 'What we collect, why we need it and what you can do about it.',
  sections: [
    [
      'When you join the waitlist',
      'We keep your name, email address, number, who invited you, how many friends you invited, the time you joined, whether you have access and which version of these policies you agreed to. We use them to hold your place and to email you when you get access or when Runly opens. Everyone can see how many people joined. Nobody outside our team can see your name or email, and friends you invite aren’t told anything about you.',
    ],
    [
      'When you use Runly',
      'We keep your account details, linked computers, plan, credit history and the AI chats you send through Runly. AI requests go to the company that runs the model you choose, so it can answer.',
    ],
    [
      'When our team can look',
      'Administrators can see account details, usage and chat titles. They can open a chat only after choosing a reason, such as a support request or a safety review. Runly records who opened it, when and why.',
    ],
    [
      'Companies that help us',
      'Supabase stores the waitlist and sends sign-in codes. Resend delivers waitlist emails. Stripe handles payments, so we never see your full card number. Hosting and AI companies process what is needed to run the service. We don’t sell your information.',
    ],
    [
      'How long we keep it',
      'Your waitlist record stays until you leave the waitlist, which you can do in Settings at any time. Leaving deletes that record. The sign-in tied to your email stays until you ask us to delete it. Account records stay while your account is open, and longer only where the law requires it.',
    ],
    [
      'Your choices',
      <>
        You can change your name, download your waitlist information and leave the list in Settings.
        You can also ask to see, correct or delete anything else we keep, or object to how we use
        it, through <Contact />. You can also complain to the data protection authority where you
        live.
      </>,
    ],
    [
      'Children',
      'Runly is not for children under 13, or under the age your country sets for agreeing to online services on your own.',
    ],
  ],
};
const cookies: Policy = {
  path: '/cookies',
  name: 'Cookie Policy',
  intro: 'The few things we keep in your browser. None of them are for ads or tracking.',
  sections: [
    [
      'Necessary',
      <ul key="list">
        <li>
          <b>runly_consent</b> remembers your cookie choice for 180 days.
        </li>
        <li>
          <b>__Host-runly-waitlist</b> keeps you signed in to the waitlist for up to one hour.
        </li>
        <li>
          <b>The Runly session cookie</b> keeps you signed in to your account.
        </li>
      </ul>,
    ],
    [
      'Preferences',
      <>
        <p>Only if you allow it. It stays until you clear it or change your choice.</p>
        <ul>
          <li>
            <b>runly-theme</b> remembers light or dark.
          </li>
        </ul>
      </>,
    ],
    [
      'Your choice',
      <>
        <p>
          Change your mind whenever you like. Turning preferences off also deletes what was stored.
        </p>
        <button type="button" className="btn btn-primary" onClick={reopenConsent}>
          Cookie settings
        </button>
      </>,
    ],
    [
      'Other sites',
      'Payment happens on Stripe’s own pages, which set their own cookies. Their policies apply there.',
    ],
  ],
};
const refunds: Policy = {
  path: '/refunds',
  name: 'Refund Policy',
  intro: 'How cancelling works, and when to ask for your money back.',
  sections: [
    ['The waitlist', 'Joining is free, so there is nothing to refund.'],
    [
      'Cancelling',
      'Cancel in Plans & billing before your next billing date. You keep your plan until the end of the time you paid for.',
    ],
    [
      'Asking for a refund',
      <>
        If you were charged twice, charged by mistake or Runly didn’t work, write to us through{' '}
        <Contact /> with the date of the charge and the receipt number. Never send card details.
        Approved refunds go back to the way you paid.
      </>,
    ],
    [
      'Your rights',
      'Cancelling doesn’t refund past payments by itself. If the law where you live gives you a right to cancel or get a refund, that right comes first.',
    ],
  ],
};
export const policies = [terms, privacy, cookies, refunds];
