import type { Metadata } from 'next';
import { LegalPage } from '@/components/layout/LegalPage';

export const metadata: Metadata = { title: 'Privacy Policy - Legal Connect' };

// DRAFT: have a lawyer review this against the DPDP Act, 2023 before launch.
export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      sections={[
        ['What we collect', [
          'Account details: your name, email address, role and, if you add them, your phone number and photo.',
          'What you put in: documents, questions, consultation requests, messages and ratings. Lawyers also give their professional details.',
        ]],
        ['How we use it', [
          'We use your information only to run Legal Connect: to sign you in, store your documents, answer your questions and connect clients with lawyers. We do not sell it or use it for advertising.',
        ]],
        ['Who can see it', [
          'Your documents, questions and analysis are visible only to you. Your email address and phone number are not shown to other users.',
          'When you request a consultation, that lawyer sees your name, your request and your messages.',
          'A verified lawyer’s name, photo, professional details, case history, bar registration number and ratings are shown to signed-in users. Your reviews appear there without your name, but the lawyer may be able to tell who wrote them.',
          'Files added to the research library can be read by every researcher.',
        ]],
        ['AI services', [
          'When you use the assistant, your question, recent questions in the same chat and any document you attach are sent to an outside AI provider to create the answer. When you analyse a document, its text may be sent to create a summary.',
          'Please leave out names, ID numbers and other private details you do not need to share.',
        ]],
        ['Service providers', [
          'Our database, sign-in and file storage are run by Supabase. Our website host and AI provider also process data for us. They may store data outside India.',
        ]],
        ['Cookies', ['We use only the cookies needed to keep you signed in.']],
        ['Your choices', [
          'You can correct your details, delete documents, or permanently delete your account and its data under Profile → Security. Deleting your account also removes your consultations and messages for the other person. Backups may take a little longer to clear.',
          'To ask about your data or make a complaint, use the contact address at the bottom of this site.',
        ]],
      ]}
    />
  );
}
