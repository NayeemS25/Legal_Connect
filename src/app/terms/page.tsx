import type { Metadata } from 'next';
import { LegalPage } from '@/components/layout/LegalPage';

export const metadata: Metadata = { title: 'Terms - Legal Connect' };

// DRAFT: have a lawyer review this, including Bar Council rules, before launch.
export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Use"
      sections={[
        ['Not legal advice', [
          'Legal Connect gives general information and helps people contact lawyers. It is not a law firm. Using it does not create a lawyer-client relationship with us.',
          'AI answers, summaries and extracted facts can be wrong or incomplete. Check them against the original document and speak to a qualified lawyer before acting, especially when there is a deadline.',
        ]],
        ['Lawyers on Legal Connect', [
          'We check the bar registration details lawyers give us before listing them, but we do not guarantee the quality or result of their work. Any agreement about advice or fees is between you and the lawyer.',
          'Lawyers must give accurate details and follow the Bar Council of India rules. They write their own case history and must not reveal confidential information. We do not check it, and past results do not guarantee future ones.',
        ]],
        ['Your account', [
          'Give accurate information, keep your password private and use only your own account. You must be at least 18.',
        ]],
        ['Acceptable use', [
          'Only upload documents you have the right to use. Do not upload harmful files, harass others, post false reviews or try to access another person’s data. We may suspend accounts that do.',
        ]],
        ['Your content', [
          'You keep ownership of what you upload. You allow us to store and process it only to provide the service.',
        ]],
        ['Availability and liability', [
          'The service is provided as it is and may sometimes be unavailable. Keep your own copies of important documents. As far as the law allows, we are not liable for losses from relying on information provided here.',
        ]],
        ['Governing law', ['These terms are governed by the laws of India.']],
      ]}
    />
  );
}
