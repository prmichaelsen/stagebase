/**
 * PrivacyContent — rendered by the /privacy route.
 *
 * Plain, short prose written as Stagebase. Covers data collection,
 * processors, SMS/phone data handling, retention, and contact.
 *
 * Carrier requirement: a sentence stating phone numbers and SMS
 * consent are never sold or shared with third parties for marketing.
 */

export function PrivacyContent() {
  return (
    <div className="policy-body">
      <h1 className="policy-title">Privacy Policy</h1>
      <p className="policy-meta">Effective December 11, 2026</p>

      <section className="policy-section">
        <p>
          Stagebase (<strong>stagebase.app</strong>) is a free list of open mics
          and jams around the Phoenix metro. This policy describes what
          information we collect and how we use it.
        </p>
      </section>

      <section className="policy-section">
        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Email address</strong> — when you sign up for event reminders
            or when a host signs in by emailed link.
          </li>
          <li>
            <strong>Phone number and SMS consent</strong> — when you opt in to
            text reminders. We collect the phone number, the date and time of
            your consent, and the exact disclosure text you agreed to.
          </li>
          <li>
            <strong>Host name and contact information</strong> — when a host
            creates or claims a listing.
          </li>
          <li>
            <strong>Feedback and suggestion submissions</strong> — text you
            write in the correction, suggestion, or feedback forms.
          </li>
          <li>
            <strong>Chat messages</strong> — messages you send to the Ask
            Stagebase assistant.
          </li>
          <li>
            <strong>Basic server logs</strong> — standard request logs including
            IP address, timestamp, and URL.
          </li>
          <li>
            <strong>Turnstile verification</strong> — Cloudflare Turnstile runs
            on forms to block automated submissions. It does not set tracking
            cookies.
          </li>
        </ul>
      </section>

      <section className="policy-section">
        <h2>How we use it</h2>
        <ul>
          <li>
            Email and phone numbers are used only to send the reminders you
            requested.
          </li>
          <li>
            Host contact information is used to operate the listing and to
            contact hosts about their events.
          </li>
          <li>
            Feedback and chat messages are used to improve the listings and the
            assistant.
          </li>
          <li>
            Logs are used for debugging and abuse prevention.
          </li>
        </ul>
      </section>

      <section className="policy-section">
        <h2>Phone numbers and SMS consent</h2>
        <p>
          Your phone number and SMS consent are used only to send you the
          reminders you signed up for. We do not sell, rent, or share phone
          numbers or SMS consent data with third parties or affiliates for
          marketing purposes.
        </p>
      </section>

      <section className="policy-section">
        <h2>Who processes your data</h2>
        <ul>
          <li>
            <strong>Cloudflare</strong> — hosts stagebase.app, runs the
            database (D1), and operates Turnstile. Privacy policy at{' '}
            <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener">
              cloudflare.com/privacypolicy
            </a>.
          </li>
          <li>
            <strong>Mailchimp Transactional (Mandrill)</strong> — delivers
            email and SMS reminders. Privacy policy at{' '}
            <a href="https://mailchimp.com/legal/privacy/" target="_blank" rel="noopener">
              mailchimp.com/legal/privacy
            </a>.
          </li>
          <li>
            <strong>Cloudflare AI Gateway / Anthropic</strong> — routes and
            processes chat messages sent to Ask Stagebase. Anthropic privacy
            policy at{' '}
            <a href="https://www.anthropic.com/privacy" target="_blank" rel="noopener">
              anthropic.com/privacy
            </a>.
          </li>
        </ul>
      </section>

      <section className="policy-section">
        <h2>Retention</h2>
        <p>
          Reminder subscriptions and associated contact information are kept
          until you unsubscribe. Server logs are kept for up to 30 days.
          Feedback and chat messages may be retained indefinitely to improve
          the service.
        </p>
      </section>

      <section className="policy-section">
        <h2>Unsubscribe and deletion</h2>
        <ul>
          <li>
            <strong>Email reminders</strong> — click the unsubscribe link in
            any reminder email.
          </li>
          <li>
            <strong>Text reminders</strong> — reply STOP to any reminder text.
          </li>
          <li>
            <strong>Data deletion</strong> — email{' '}
            <a href="mailto:hi@stagebase.app">hi@stagebase.app</a>{' '}
            to request deletion of your contact information.
          </li>
        </ul>
      </section>

      <section className="policy-section">
        <h2>Contact</h2>
        <p>
          Questions about this policy:{' '}
          <a href="mailto:hi@stagebase.app">hi@stagebase.app</a>.
        </p>
      </section>
    </div>
  )
}
