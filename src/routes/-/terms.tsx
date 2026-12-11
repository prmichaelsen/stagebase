import { createFileRoute } from '@tanstack/react-router'
import { TermsContent } from '~/components/TermsContent'
import { PageColumn } from '~/components/PageColumn'

export const Route = createFileRoute('/-/terms')({
  head: () => ({
    meta: [
      { title: 'Terms of Service · Stagebase' },
      { name: 'description', content: 'Stagebase Terms of Service, including the Stagebase Reminders SMS program disclosures.' },
    ],
  }),
  component: TermsPage,
})

function TermsPage() {
  return (
    <PageColumn className="policy-page">
      <TermsContent />
    </PageColumn>
  )
}
