import { Suspense } from 'react';
import { Consultations } from '@/components/dashboard/Consultations';

export default function ConsultationsPage() {
  return <Suspense><Consultations viewer="client" /></Suspense>;
}
