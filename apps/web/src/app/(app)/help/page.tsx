'use client';
import { PageHeader } from '@/components/app/page-header';
import { HelpCenter } from '@/components/help/help-center';

/** Guida in-app: come creare, modificare, rigenerare e pubblicare, passo per passo. */
export default function HelpPage() {
  return (
    <>
      <PageHeader title="Guida" description="Come creare, modificare e pubblicare corsi, video e podcast, passo per passo." />
      <HelpCenter />
    </>
  );
}
