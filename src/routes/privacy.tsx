import { createFileRoute } from '@tanstack/react-router'
import { PrivacyContent } from '../components/PrivacyContent'

export const Route = createFileRoute('/privacy')({
  head: () => ({
    meta: [
      { title: 'Privacy Policy · Stagebase' },
      { name: 'description', content: 'Stagebase Privacy Policy — what we collect, how we use it, and how to unsubscribe or delete your data.' },
    ],
  }),
  component: PrivacyPage,
})

function PrivacyPage() {
  return (
    <div className="wrap policy-page">
      <PrivacyContent />
    </div>
  )
}
