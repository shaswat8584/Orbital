import { LegalPage, Section, List, ContactLink } from './LegalPage.jsx';
import { LEGAL_INFO } from './legalInfo.js';

export default function PrivacyPolicyView() {
  const app = LEGAL_INFO.appName;
  return (
    <LegalPage title="Privacy policy">
      <p>
        {app} is an issue tracker for software teams. This policy explains what information the
        {` ${app}`} website and the {app} Android app collect, why, who it is shared with, and how
        you can delete it. It applies to both, because they use the same account.
      </p>

      <Section title="Information you give us">
        <List
          items={[
            'Account details: your name and email address. If you sign in with Google or GitHub, we receive your name, email address and profile picture from that service.',
            'Your password, if you use one. It is sent over an encrypted connection to our sign-in provider, Supabase, which stores only a one-way hash. We never store your password.',
            'Profile settings: your profile picture link and your theme choice.',
            'Work you add: workspaces, teams, projects, issues, comments, labels, saved views and the history of changes to issues.',
            'Invitations: email addresses of people you invite to a workspace.',
            'GitHub, only if you connect it: your GitHub user ID, username and profile picture, and, for workspaces that install the GitHub app, the issues and comments of the repositories you choose to sync.',
            'API keys you create. We store only a hash of each key.',
          ]}
        />
      </Section>

      <Section title="Information collected automatically">
        <List
          items={[
            'Push notification token: if you turn on notifications in the Android app, we store a token for your device and its platform (Android) so we can send you notifications.',
            'Sign-in session: the website keeps a session cookie and the sign-in token in your browser. The app keeps the sign-in token in the encrypted storage on your phone.',
            'Server logs: like most online services, our servers record IP addresses, the pages and addresses requested and error details. We use them to keep the service running and to block abuse, such as too many sign-in attempts.',
          ]}
        />
        <p>
          We don&apos;t use advertising, analytics or tracking tools, and we don&apos;t collect your
          location, contacts, photos, files or other information from your device.
        </p>
      </Section>

      <Section title="How we use information">
        <List
          items={[
            'To create your account, sign you in and keep you signed in.',
            'To run the service: show your workspaces and issues, and let you work with your team.',
            'To send notifications about issues you are involved in, in the app and on your phone.',
            'To sync issues and comments with GitHub, when a workspace asks for it.',
            'To keep the service secure and fix problems.',
          ]}
        />
        <p>We don&apos;t sell your information or use it for advertising.</p>
      </Section>

      <Section title="Who can see your information">
        <List
          items={[
            'People in your workspaces see your name, email address, profile picture and the work you add there.',
            'Service providers that run parts of Orbital for us, and only for that purpose: Supabase (database and sign-in), Render (our server), Vercel (the website), Expo and Google Firebase Cloud Messaging (delivering push notifications), and Google Fonts (fonts on the website, which receives your IP address when the page loads).',
            'GitHub, when you or your workspace connect it.',
            'Authorities, if the law requires us to share information, or to protect the safety of our users.',
          ]}
        />
      </Section>

      <Section title="Security">
        <p>
          All connections to {app} are encrypted with HTTPS. Passwords and API keys are stored only
          as hashes, and each request is checked so people only see workspaces they belong to. No
          online service is perfectly secure, so please use a strong password.
        </p>
      </Section>

      <Section title="How long we keep information">
        <p>
          We keep your information while you have an account. When you delete your account, we
          delete it as described below. Copies in our database provider&apos;s backups are removed
          when those backups expire, within 30 days. Server logs are kept for a short time and then
          deleted.
        </p>
      </Section>

      <Section title="Deleting your account">
        <p>You can delete your account at any time:</p>
        <List
          items={[
            'In the Android app: Settings, then Account, then Delete account.',
            'On the website: your profile settings, then Delete account.',
            <>
              Or email <ContactLink /> from the address on your account, and we will delete it within
              30 days.
            </>,
          ]}
        />
        <p>
          Deleting your account removes your name, email address, profile picture, GitHub link,
          sign-in, API keys, push tokens, saved views and notifications, and workspaces where you
          are the only member. Issues, comments and history you added to workspaces other people use
          stay there, shown as written by &quot;Deleted user&quot;, because your teammates still need
          them. See{' '}
          <a href="/delete-account" className="text-accent underline underline-offset-4">
            Delete your account
          </a>{' '}
          for details.
        </p>
      </Section>

      <Section title="Your choices and rights">
        <p>
          You can change your name, picture and theme in your profile settings, disconnect GitHub,
          turn off push notifications, and delete API keys. You can also ask us for a copy of your
          information, to correct it or to delete it by emailing <ContactLink />. Depending on where
          you live, you may have further rights under laws such as the GDPR; we will respect them.
        </p>
      </Section>

      <Section title="Children">
        <p>
          {app} is a tool for work and is not meant for children under 13. We don&apos;t knowingly
          collect information from children. If you think a child has created an account, email us
          and we will delete it.
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p>
          If we change this policy, we will update the date at the top of this page. For important
          changes, we will also tell you in the app or by email.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions about privacy or your information: <ContactLink />.
        </p>
      </Section>
    </LegalPage>
  );
}
