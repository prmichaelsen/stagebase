import { createFileRoute } from '@tanstack/react-router'
import { TermsContent } from '../components/TermsContent'

export const Route = createFileRoute('/terms')({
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
    <div className="wrap policy-page">
      <TermsContent />
    </div>
  )
}
