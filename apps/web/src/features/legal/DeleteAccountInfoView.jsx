import { useLocation } from 'react-router-dom';
import { LegalPage, Section, List, ContactLink } from './LegalPage.jsx';
import { LEGAL_INFO } from './legalInfo.js';

// Public page for Google Play's account deletion link. It must work without the app installed.
export default function DeleteAccountInfoView() {
  const { search } = useLocation();
  const justDeleted = new URLSearchParams(search).get('done') === '1';
  const app = LEGAL_INFO.appName;

  return (
    <LegalPage title={`Delete your ${app} account`}>
      {justDeleted && (
        <p
          role="status"
          className="rounded-md border border-border bg-surface px-4 py-3 text-text-primary"
        >
          Your account has been deleted.
        </p>
      )}

      <Section title="How to delete your account">
        <List
          items={[
            'In the Android app: open Settings, scroll to Account and tap Delete account. Type your email address to confirm.',
            <>
              On the website: <a href="/login" className="text-accent underline underline-offset-4">sign in</a>,
              open your profile settings and choose Delete account. Type your email address to confirm.
            </>,
            <>
              Can&apos;t sign in? Email <ContactLink /> from the address on your account and ask us
              to delete it. We will confirm and delete it within 30 days.
            </>,
          ]}
        />
        <p>
          If you are the only owner of a workspace other people use, make another member an owner or
          delete that workspace first. {app} will tell you which workspaces need this.
        </p>
      </Section>

      <Section title="What is deleted">
        <List
          items={[
            'Your name, email address, profile picture and GitHub link',
            'Your sign-in and every signed-in session',
            'Your API keys, push notification tokens, saved views and notifications',
            'Workspaces where you are the only member, with everything in them',
            'Your membership of every other workspace and team, and pending invitations you sent or received',
          ]}
        />
        <p>This happens straight away and can&apos;t be undone.</p>
      </Section>

      <Section title="What is kept">
        <List
          items={[
            'Issues, comments and history you added to workspaces other people use. They stay for your teammates, shown as written by "Deleted user", with nothing that identifies you.',
            'Copies in database backups, until those backups expire within 30 days.',
          ]}
        />
      </Section>
    </LegalPage>
  );
}
