import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { reopenConsent } from './consent';
import { operator } from './legal';

/** Recorded with every sign-up. Change it whenever the wording below changes. */
export const sitePolicyVersion = '2026-12-26';

function Contact() {
  if (operator.email) return <a href={'mailto:' + operator.email}>{operator.email}</a>;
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
function Operator() {
  return (
    <p>
      Runly is run by {operator.name ?? 'the Runly team'}
      {operator.address && `, ${operator.address}`}
      {operator.country && !operator.address && `, based in ${operator.country}`}. You can reach us
      through <Contact />.
    </p>
  );
}

type Section = { title: string; body: ReactNode };
export type Policy = {
  path: string;
  name: string;
  intro: string;
  /** The short version. It helps people read, and does not replace the text. */
  summary: string[];
  sections: Section[];
};

const terms: Policy = {
  path: '/terms',
  name: 'Terms of Service',
  intro: 'The agreement between you and Runly.',
  summary: [
    'What you make with Runly is yours.',
    'AI makes mistakes. Check its work before you rely on it.',
    'Paid plans renew every month until you cancel.',
    'Plan credits last one month. Chips don’t expire with the month.',
    'Don’t use Runly to harm people or break the law.',
  ],
  sections: [
    {
      title: 'About these terms',
      body: (
        <>
          <Operator />
          <p>
            These terms cover the Runly website, the waitlist, your account, the Runly desktop app
            with its Runtime, Afterburn and Prism editors, and the AI features you use through them.
            In these terms, “we” and “us” mean Runly, and “you” means the person using it. By
            joining the waitlist, creating an account or using Runly, you agree to them. If you
            don’t agree, please don’t use Runly.
          </p>
          <p>
            The <Link to="/privacy">Privacy Policy</Link>, <Link to="/cookies">Cookie Policy</Link>{' '}
            and <Link to="/refunds">Refund Policy</Link> go with these terms.
          </p>
        </>
      ),
    },
    {
      title: 'Who can use Runly',
      body: (
        <>
          <p>
            You must be at least 13, or older if your country sets a higher age for agreeing to
            online services. If you are under the age of majority where you live, a parent or
            guardian must agree to these terms for you and make any purchase.
          </p>
          <p>
            If you use Runly for a company or another organization, you confirm that you may accept
            these terms for it. “You” then also means that organization. You may not use Runly if
            the law, including sanctions law, forbids us from serving you.
          </p>
        </>
      ),
    },
    {
      title: 'The waitlist and invites',
      body: (
        <>
          <p>
            Joining the waitlist is free and doesn’t start a subscription. Your place depends first
            on how many friends joined through your invite link, then on when you joined. We usually
            let people in from the front.
          </p>
          <p>
            A friend counts once, after confirming an email address of their own. Made-up, duplicate
            or bought sign-ups don’t count, and we may remove them and the people who create them.
            Share your link with people who want it, and don’t send spam.
          </p>
          <p>
            A place in line is not a promise of access by a certain date. We may change the order,
            pause the waitlist or end it.
          </p>
        </>
      ),
    },
    {
      title: 'Your account',
      body: (
        <>
          <p>
            Give us correct details and keep them up to date. Your account is for you. Don’t share
            it, sell it or let someone else use your password, sign-in codes or device codes.
          </p>
          <p>
            You are responsible for what happens in your account, unless it happened because of our
            mistake. If you think someone else got in, change your password, remove computers you
            don’t recognize in Devices, and tell us right away.
          </p>
        </>
      ),
    },
    {
      title: 'The desktop app',
      body: (
        <>
          <p>
            We give you a personal, limited license to install and use the Runly app while you
            follow these terms. You can take it back at any time by uninstalling the app. The
            license can’t be sold or passed on.
          </p>
          <p>
            You may not copy, resell or rent the app, remove its notices, or take it apart to find
            its source code, except where the law or an open source license gives you that right.
            Open source parts of the app keep their own licenses.
          </p>
          <p>
            Runly can start programs and change files on your computer when you ask it to or approve
            it. Review commands before you approve them, only run projects you trust, and keep
            backups of work you can’t replace.
          </p>
        </>
      ),
    },
    {
      title: 'Your work',
      body: (
        <>
          <p>
            Your projects, files, prompts and the results you make stay yours. We don’t claim
            ownership of them. Editing works on your own computer, and those files stay there unless
            you use a feature that sends them.
          </p>
          <p>
            When you do send something to Runly, you give us permission to store, copy and process
            it, and to pass it to the companies that help us, only as needed to run Runly, keep it
            secure and do what you asked. This permission ends when the content is deleted from our
            systems.
          </p>
          <p>
            Only use material you have the right to use. That includes photos, videos, music, fonts,
            code and other people’s personal information.
          </p>
        </>
      ),
    },
    {
      title: 'What AI makes',
      body: (
        <>
          <p>
            AI models can be wrong, out of date or biased, and they can produce code that doesn’t
            work or isn’t safe. Other people may get similar results. Check what you get before you
            use it, publish it or run it.
          </p>
          <p>
            Don’t rely on it alone for medical, legal, financial or safety decisions, or for
            decisions with a serious effect on someone. As between you and us, results belong to you
            as far as the law allows. We can’t promise that they are protected by copyright or free
            of someone else’s rights.
          </p>
          <p>
            The models come from other companies, such as Anthropic and OpenAI. Their usage rules
            also apply when you use their models. Models can change or be withdrawn.
          </p>
        </>
      ),
    },
    {
      title: 'What you may not do',
      body: (
        <>
          <p>Don’t use Runly to, or to help someone else:</p>
          <ul>
            <li>break the law or violate someone’s rights, including copyright and privacy</li>
            <li>sexually exploit or endanger children in any way</li>
            <li>harass, threaten or defraud people, or pretend to be a person or company</li>
            <li>make sexual or degrading content of real people without their consent</li>
            <li>create malware, steal passwords or break into systems without permission</li>
            <li>plan violence or make weapons that could cause serious harm</li>
            <li>send spam, or run fake accounts, clicks or reviews</li>
          </ul>
          <p>And don’t:</p>
          <ul>
            <li>get around limits, security, payment or the waitlist</li>
            <li>overload or scrape the service, or test its security without our permission</li>
            <li>resell access, credits or Chips</li>
            <li>use Runly’s results to imitate the models or build a competing one</li>
          </ul>
        </>
      ),
    },
    {
      title: 'Plans and payment',
      body: (
        <>
          <p>
            Free costs nothing. Pro, Max and Ultra are monthly subscriptions. Some plans come in
            bigger sizes, such as Pro x2, which have the same features with more credits. The{' '}
            <Link to="/pricing">Pricing</Link> page shows what each one includes. The price,
            currency and any tax you see at checkout are what you agree to pay.
          </p>
          <p>
            <b>Your plan renews every month at the then current price until you cancel.</b> You
            allow us and our payment company, Stripe, to charge your payment method at the start of
            each month. If a payment fails, we may try again and pause paid features until it goes
            through.
          </p>
          <p>
            If we raise the price of your plan, we’ll tell you by email at least 30 days before it
            applies to you. You can cancel before then. Changing plans takes effect as shown at
            checkout or in the billing portal.
          </p>
        </>
      ),
    },
    {
      title: 'Credits and Chips',
      body: (
        <>
          <p>
            Credits pay for AI work. Longer work and larger models use more. We may set some aside
            while a task runs, and give back what it doesn’t use. Your{' '}
            <b>plan’s credits last for one month</b>. What’s left expires when the next month starts
            or your plan ends.
          </p>
          <p>
            Chips can be earned and work with basic models only. They don’t expire with the month.
            We may limit how many you can earn, and take back Chips earned through cheating or by
            mistake.
          </p>
          <p>
            Credits and Chips are a way to use Runly. They are not money, can’t be exchanged for
            money, and can’t be sold or moved to another account. How many credits a model uses can
            change when its cost changes.
          </p>
        </>
      ),
    },
    {
      title: 'Canceling',
      body: (
        <p>
          You can cancel at any time in Plans & billing through the billing portal. Your plan stays
          active until the end of the month you paid for, and then your account moves to Free. The{' '}
          <Link to="/refunds">Refund Policy</Link> explains when you get money back.
        </p>
      ),
    },
    {
      title: 'Changes to Runly',
      body: (
        <p>
          Runly is new and keeps changing. We may add, change or remove features, and some may be
          marked as early versions that can break. We may also need to interrupt the service for
          maintenance or for reasons we don’t control. If we stop a paid feature you depend on, or
          close Runly, we’ll give you reasonable notice where we can and refund the part of your
          paid month you can’t use.
        </p>
      ),
    },
    {
      title: 'If we limit or close your account',
      body: (
        <>
          <p>
            You can stop using Runly whenever you like and ask us to delete your account. We may
            limit or close an account that breaks these terms, puts people or the service at risk,
            isn’t paid for, or where the law requires it. We’ll tell you why and give you a chance
            to respond, unless that would cause harm or isn’t allowed.
          </p>
          <p>
            If you think we got it wrong, contact us and a person will look at it again. If we close
            your account although you did nothing wrong, we refund the unused part of your paid
            month.
          </p>
        </>
      ),
    },
    {
      title: 'No guarantees',
      body: (
        <p>
          We work to keep Runly useful and safe, but we provide it “as is” and “as available”. As
          far as the law allows, we don’t promise that it will always work, be free of errors, fit a
          particular purpose or keep every file safe. If you are a consumer, you keep every
          guarantee the law gives you for digital services, and nothing here takes those away.
        </p>
      ),
    },
    {
      title: 'Our responsibility to each other',
      body: (
        <>
          <p>
            As far as the law allows, we are not responsible for lost profits, lost data or damage
            that we could not reasonably have expected. Our total responsibility for everything
            connected with Runly is limited to what you paid us in the 12 months before the problem,
            or 100 US dollars if that is more.
          </p>
          <p>
            These limits don’t apply to death or injury caused by negligence, to fraud, to
            deliberate or grossly negligent harm, or to anything else the law doesn’t let us limit.
          </p>
          <p>
            If you use Runly for a business and someone makes a claim against us because you broke
            these terms or the law, you will cover the reasonable costs of that claim. This doesn’t
            apply to consumers.
          </p>
        </>
      ),
    },
    {
      title: 'Law and disputes',
      body: (
        <>
          <p>
            Please contact us first. Most problems can be solved with a message, and we’ll try to
            settle yours within 30 days.
          </p>
          {operator.country && (
            <p>
              The law of {operator.country} applies to these terms, and its courts decide disputes.
            </p>
          )}
          <p>
            If you are a consumer, you also keep the protection of the law in the country where you
            live, and you can bring a case there.
          </p>
        </>
      ),
    },
    {
      title: 'Changes to these terms',
      body: (
        <p>
          We may update these terms, for example when Runly or the law changes. The date at the end
          shows the latest version. If a change matters for your rights, we’ll tell you by email or
          in Runly at least 30 days before it applies, unless the law or safety needs it sooner. If
          you don’t agree, you can stop using Runly and cancel before then.
        </p>
      ),
    },
    {
      title: 'The small print',
      body: (
        <p>
          If part of these terms turns out not to be valid, the rest still applies. If we don’t use
          a right straight away, we can still use it later. You can’t pass these terms on to someone
          else without our permission. We can pass them on if Runly moves to another company, as
          long as your rights don’t get weaker. Runly’s name, logo and design belong to us.
        </p>
      ),
    },
  ],
};

const privacy: Policy = {
  path: '/privacy',
  name: 'Privacy Policy',
  intro: 'What we collect, why, and what you can do about it.',
  summary: [
    'We collect what Runly needs to work, and don’t sell it.',
    'Files you edit on your computer stay there unless you send them.',
    'What you send to AI goes to the company that makes the model.',
    'Admins need a reason to open a chat, and each time is logged.',
    'You can see, correct, download or delete your information.',
  ],
  sections: [
    {
      title: 'Who is responsible',
      body: (
        <>
          <Operator />
          <p>
            We decide how and why your personal information is used, which makes us the “controller”
            under laws such as the GDPR. This policy covers the website, the waitlist, your account
            and the online features of the desktop app.
          </p>
        </>
      ),
    },
    {
      title: 'What we collect',
      body: (
        <>
          <p>
            <b>Waitlist.</b> Your name, email address, number, when you joined, whether you have
            access, your invite code, who invited you, how many friends you invited, and which
            version of these policies you agreed to.
          </p>
          <p>
            <b>Account.</b> Your name, email address, sign-in details, plan and settings.
          </p>
          <p>
            <b>Linked computers.</b> A name for each computer and when it was last active.
          </p>
          <p>
            <b>AI use.</b> The messages, files and pictures you send to AI through Runly, the
            answers, the model you chose, and the credits it used. Work you do only in the editors
            on your computer isn’t part of this.
          </p>
          <p>
            <b>Payments.</b> Your plan, payments and invoices. Stripe collects your card details. We
            never receive your full card number.
          </p>
          <p>
            <b>Messages to us.</b> What you write when you ask for help, and our reply.
          </p>
          <p>
            <b>Technical information.</b> Like every online service, ours receives your IP address,
            browser type and the time of each request. We use it to deliver pages, stop abuse and
            fix problems.
          </p>
          <p>
            Please don’t send sensitive information, such as health details or passwords, unless
            your work truly needs it.
          </p>
        </>
      ),
    },
    {
      title: 'Why we use it',
      body: (
        <>
          <p>Laws such as the GDPR ask us to name a reason for each use. These are ours:</p>
          <ul>
            <li>
              <b>To provide what you asked for</b> (our contract with you): your place in line, your
              account, AI requests, credits, payments and support.
            </li>
            <li>
              <b>To keep Runly safe and working</b> (our legitimate interest): stopping abuse and
              fake sign-ups, finding faults and understanding how much the service is used.
            </li>
            <li>
              <b>Because the law requires it</b>: for example, keeping invoices for tax.
            </li>
            <li>
              <b>Because you agreed</b>: remembering preferences in your browser. You can change
              your mind at any time.
            </li>
          </ul>
          <p>
            We email you codes, important changes to your account, and news about your place in
            line. We don’t make decisions with a serious effect on you by computer alone.
          </p>
        </>
      ),
    },
    {
      title: 'AI and your content',
      body: (
        <>
          <p>
            To answer you, we send your request, and the files or earlier messages it needs, to the
            company that makes the model you chose, such as Anthropic or OpenAI. They handle it
            under their own terms for business customers, which can include keeping it for a limited
            time to check for abuse.
          </p>
          <p>
            Don’t include other people’s personal information unless you have a good reason and the
            right to share it.
          </p>
        </>
      ),
    },
    {
      title: 'When our team can look',
      body: (
        <>
          <p>
            Administrators can see account details, usage and the titles of chats. To read a chat,
            they first have to give a reason: a support request, a safety review, a billing question
            or a bug. Runly records who opened it, when and why.
          </p>
          <p>
            On the waitlist, administrators can see your name, email address, number and invites.
            Everyone else only sees how many people joined. Friends you invite aren’t told anything
            about you.
          </p>
        </>
      ),
    },
    {
      title: 'Who we share it with',
      body: (
        <>
          <p>
            <b>We don’t sell your personal information</b>, and we don’t share it for advertising
            that follows you between sites. We share what is needed with:
          </p>
          <ul>
            <li>
              <b>Supabase</b>, which stores the waitlist and handles its sign-in codes
            </li>
            <li>
              <b>Resend</b>, which delivers our emails
            </li>
            <li>
              <b>Stripe</b>, which handles payments
            </li>
            <li>
              <b>AI companies</b>, such as Anthropic and OpenAI, when you use their models
            </li>
            <li>
              <b>Hosting and network companies</b> that keep Runly online and protect it from
              attacks
            </li>
          </ul>
          <p>
            If you choose to earn Chips by viewing a sponsor in the desktop app, that sponsor
            receives ordinary technical information, such as your IP address, but not your name,
            email or account.
          </p>
          <p>
            We may also share information when the law requires it, to protect someone from harm, or
            with a new owner if Runly is sold or merged. We’d tell you before a new owner could use
            it differently.
          </p>
        </>
      ),
    },
    {
      title: 'Where it goes',
      body: (
        <p>
          We and the companies that help us work in several countries, so your information may be
          handled outside the one you live in, including in Australia and the United States. Where
          the law asks for extra protection, such as the European Commission’s standard contract
          clauses, we rely on it. Ask us if you want to know more.
        </p>
      ),
    },
    {
      title: 'How long we keep it',
      body: (
        <ul>
          <li>
            <b>Waitlist record:</b> until you leave the waitlist in Settings, or ask us to delete
            it.
          </li>
          <li>
            <b>Waitlist sign-in:</b> you stay signed in for up to one hour. The email address used
            to sign in stays until you ask us to delete it.
          </li>
          <li>
            <b>Account, chats and usage:</b> while your account is open, and then until deletion is
            finished.
          </li>
          <li>
            <b>Payment records:</b> as long as tax and accounting law requires.
          </li>
          <li>
            <b>Security records and the admin log:</b> as long as we need them to investigate
            problems and show who did what.
          </li>
        </ul>
      ),
    },
    {
      title: 'How we protect it',
      body: (
        <p>
          Connections to Runly are encrypted. Your sign-in is kept in a cookie that page scripts
          can’t read, access is limited to people who need it, and admin actions are logged. No
          service can promise perfect security. If something happens that puts you at risk, we’ll
          tell you and the authorities as the law requires. If you find a weakness, please tell us
          through <Contact />.
        </p>
      ),
    },
    {
      title: 'Your rights',
      body: (
        <>
          <p>
            In Settings you can change your name, download your waitlist information and leave the
            waitlist. Depending on where you live, you can also ask us to:
          </p>
          <ul>
            <li>tell you what we have about you, and give you a copy</li>
            <li>correct it or delete it</li>
            <li>move it to another service</li>
            <li>limit how we use it, or stop using it for our own interests</li>
          </ul>
          <p>
            Write to us through <Contact />. We may ask you to confirm it’s you. We answer within
            one month, or sooner if your law says so, and we don’t charge for it or treat you
            differently for asking. Someone you choose can ask for you.
          </p>
          <p>
            You can also complain to the data protection authority where you live. In California,
            you have the right to know, delete and correct, and to say no to the sale or sharing of
            your information, which we don’t do.
          </p>
        </>
      ),
    },
    {
      title: 'Children',
      body: (
        <p>
          Runly is not for children under 13, or under the age your country sets for agreeing to
          online services alone. We don’t knowingly collect their information. If you think a child
          has given us some, tell us and we’ll delete it.
        </p>
      ),
    },
    {
      title: 'Changes to this policy',
      body: (
        <p>
          When we change this policy, we change the date at the end. If the change matters, we’ll
          tell you by email or in Runly before it applies, and ask you again where the law requires
          it.
        </p>
      ),
    },
  ],
};

type Kept = [name: string, purpose: string, time: string];
function Table({ rows }: { rows: Kept[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">What it does</th>
          <th scope="col">How long</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, purpose, time]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>{purpose}</td>
            <td>{time}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
const cookies: Policy = {
  path: '/cookies',
  name: 'Cookie Policy',
  intro: 'Everything this website keeps in your browser.',
  summary: [
    'No ads and no tracking on this website.',
    'The necessary ones keep you signed in and remember your choice.',
    'The optional one remembers light or dark, only if you allow it.',
  ],
  sections: [
    {
      title: 'What cookies are',
      body: (
        <p>
          A cookie is a small note a website keeps in your browser. Browsers also offer other
          storage that works in a similar way. We use both, and this policy covers both.
        </p>
      ),
    },
    {
      title: 'Necessary',
      body: (
        <>
          <p>
            The site can’t do what you ask without these, so the law lets us use them without
            asking.
          </p>
          <Table
            rows={[
              [
                'runly_consent',
                'Remembers what you chose about cookies. Kept in browser storage if your browser refuses the cookie.',
                '180 days',
              ],
              [
                '__Host-runly-waitlist',
                'Keeps you signed in to the waitlist. Scripts can’t read it.',
                'Up to 1 hour',
              ],
              [
                'Runly session',
                'Keeps you signed in to your account. Scripts can’t read it.',
                'Until you sign out or it expires',
              ],
            ]}
          />
        </>
      ),
    },
    {
      title: 'Preferences',
      body: (
        <>
          <p>Only stored if you allow it.</p>
          <Table
            rows={[
              [
                'runly-theme',
                'Remembers whether you chose light or dark.',
                'Until you clear it or say no',
              ],
            ]}
          />
        </>
      ),
    },
    {
      title: 'What we don’t use',
      body: (
        <p>
          This website has no advertising cookies, no analytics cookies and no buttons that let
          other companies follow you. If we ever want to add something optional, we’ll list it here
          and ask you first.
        </p>
      ),
    },
    {
      title: 'Changing your mind',
      body: (
        <>
          <p>
            Open the settings below, or from the bottom of any page. Turning preferences off also
            deletes what was stored. You can also clear cookies in your browser. Clearing the
            necessary ones signs you out.
          </p>
          <button type="button" className="btn btn-primary" onClick={reopenConsent}>
            Cookie settings
          </button>
        </>
      ),
    },
    {
      title: 'Other websites',
      body: (
        <p>
          You pay on Stripe’s own pages, and links can take you to sites such as Discord. They set
          their own cookies under their own policies.
        </p>
      ),
    },
  ],
};

const refunds: Policy = {
  path: '/refunds',
  name: 'Refund Policy',
  intro: 'When you get your money back, and how to ask.',
  summary: [
    'Charged by mistake or twice? You get all of it back.',
    'Paid but couldn’t use Runly because of us? You get that part back.',
    'Canceling stops the next payment. It doesn’t refund the last one.',
    'Rights you have by law always come first.',
  ],
  sections: [
    {
      title: 'Canceling your plan',
      body: (
        <p>
          Cancel in Plans & billing, through the billing portal, before your next payment date. You
          won’t be charged again. You keep your plan and its credits until the end of the month you
          paid for, and then your account moves to Free. Deleting the app doesn’t cancel your plan.
        </p>
      ),
    },
    {
      title: 'When we refund you',
      body: (
        <ul>
          <li>
            <b>A wrong charge.</b> You were charged twice, charged after you canceled, or charged
            the wrong amount. We refund the full mistake.
          </li>
          <li>
            <b>Runly didn’t work.</b> A problem on our side kept you from using what you paid for,
            and we couldn’t fix it in reasonable time. We refund the part you couldn’t use, or give
            the credits back if you prefer that.
          </li>
          <li>
            <b>A payment you didn’t make.</b> Someone used your card or account without permission.
            Tell us and your bank right away. We’ll look into it and refund confirmed cases.
          </li>
          <li>
            <b>We closed your account or a paid feature</b> although you did nothing wrong. We
            refund the unused part of your month.
          </li>
        </ul>
      ),
    },
    {
      title: 'When we usually don’t',
      body: (
        <ul>
          <li>You forgot to cancel, or changed your mind after the month started</li>
          <li>You didn’t use all your credits</li>
          <li>You didn’t like what an AI model made, although the feature worked</li>
          <li>We closed your account because it seriously broke the Terms</li>
        </ul>
      ),
    },
    {
      title: 'Your 14 days in the EU, EEA and UK',
      body: (
        <>
          <p>
            If you are a consumer there, you can withdraw from a new subscription within 14 days of
            buying it, without giving a reason. Tell us clearly that you want to withdraw. A message
            such as “I withdraw from my Runly subscription”, with your account email and the
            purchase date, is enough.
          </p>
          <p>
            If you asked us to start straight away and used the plan before withdrawing, we may keep
            a fair amount for what you already used. We refund the rest within 14 days of hearing
            from you.
          </p>
        </>
      ),
    },
    {
      title: 'How to ask',
      body: (
        <>
          <p>
            Write to us through <Contact />. Include:
          </p>
          <ul>
            <li>the email address of your Runly account</li>
            <li>the date and amount of the charge, and the receipt number if you have it</li>
            <li>what happened</li>
          </ul>
          <p>
            Never send your card number. Ask as soon as you notice, because older problems are
            harder to check.
          </p>
        </>
      ),
    },
    {
      title: 'How the money comes back',
      body: (
        <p>
          We refund the way you paid, through Stripe, in the same currency. After we approve it,
          banks usually take 5 to 10 business days to show it. We take back credits that came with a
          refunded payment. If you think we got it wrong, reply and someone else will look at it
          where possible.
        </p>
      ),
    },
    {
      title: 'Free things',
      body: (
        <p>
          The waitlist, the Free plan and Chips cost nothing, so there is nothing to refund. Chips
          can’t be exchanged for money.
        </p>
      ),
    },
    {
      title: 'Your legal rights',
      body: (
        <p>
          Consumer law where you live may give you more than this policy, for example when a digital
          service is faulty. Those rights always apply, whatever is written here.
        </p>
      ),
    },
  ],
};
export const policies = [terms, privacy, cookies, refunds];
