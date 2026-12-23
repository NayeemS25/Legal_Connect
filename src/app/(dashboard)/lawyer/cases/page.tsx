import { Suspense } from 'react';
import { Consultations } from '@/components/dashboard/Consultations';

export default function LawyerCasesPage() {
  return <Suspense><Consultations viewer="lawyer" /></Suspense>;
}
