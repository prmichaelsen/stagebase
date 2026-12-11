/**
 * TermsContent — rendered by the /terms route.
 *
 * Plain, short prose written as Stagebase. Includes the SMS program
 * disclosures required by carriers and Mailchimp's SMS program review.
 *
 * SMS section must carry the carrier-required language:
 *   - "Message and data rates may apply."
 *   - "Reply STOP to cancel, HELP for help."
 *   - Carriers are not liable for delayed or undelivered messages.
 *   - Consent is not a condition of anything.
 */

export function TermsContent() {
  return (
    <div className="policy-body">
      <h1 className="policy-title">Terms of Service</h1>
      <p className="policy-meta">Effective December 11, 2026</p>

      <section className="policy-section">
        <p>
          Stagebase (<strong>stagebase.app</strong>) is a free list of open
          mics and jams around the Phoenix metro. By using the site you agree
          to these terms.
        </p>
      </section>

      <section className="policy-section">
        <h2>Listings are best-effort</h2>
        <p>
          We do our best to keep listings accurate, but events change, cancel,
          or move on short notice. Always confirm with the venue before you go.
          Stagebase is not responsible for incorrect times, locations, or
          cancellations.
        </p>
      </section>

      <section className="policy-section">
        <h2>SMS messages</h2>
        <p>
          <strong>Program name:</strong> Stagebase Reminders.
        </p>
        <p>
          <strong>What we send:</strong> reminders for the mics you chose,
          change notices (skipped, paused, ended, or time changes), and — for
          hosts — check-ins before scheduled dates.
        </p>
        <p>
          <strong>Frequency:</strong> varies. Roughly one message per reminded
          event, plus change notices. For hosts, up to two check-ins per
          scheduled date.
        </p>
        <ul>
          <li>Message and data rates may apply.</li>
          <li>Reply STOP to cancel. Reply HELP for help.</li>
          <li>
            For help, contact us at{' '}
            <a href="mailto:hi@stagebase.app">hi@stagebase.app</a>.
          </li>
          <li>
            Carriers are not liable for delayed or undelivered messages.
          </li>
          <li>
            Consent to receive text messages is not a condition of using
            Stagebase or receiving event reminders by email.
          </li>
        </ul>
        <p>
          For more on how we handle your phone number, see our{' '}
          <a href="/-/privacy">Privacy Policy</a>.
        </p>
      </section>

      <section className="policy-section">
        <h2>User-submitted content</h2>
        <p>
          Feedback, corrections, and suggestions you submit are used to improve
          the listings. By submitting them you grant us a license to use them
          for that purpose. Don't submit anything you don't have the right to
          share.
        </p>
      </section>

      <section className="policy-section">
        <h2>Host responsibilities</h2>
        <p>
          Hosts who claim or submit listings are responsible for keeping their
          event information accurate. Hosts agree to use the platform only for
          real events and to promptly update or remove listings that are no
          longer running.
        </p>
      </section>

      <section className="policy-section">
        <h2>Acceptable use</h2>
        <p>
          You may not use Stagebase to submit false listings, harass other
          users or hosts, attempt to gain unauthorized access to the system, or
          violate any applicable law.
        </p>
      </section>

      <section className="policy-section">
        <h2>Limitation of liability</h2>
        <p>
          Stagebase is provided as-is, without warranty of any kind. To the
          fullest extent permitted by law, we are not liable for any damages
          arising from your use of the site, including missed or changed events.
        </p>
      </section>

      <section className="policy-section">
        <h2>Governing law</h2>
        <p>
          These terms are governed by the laws of the State of Arizona, without
          regard to conflict-of-law provisions.
        </p>
      </section>

      <section className="policy-section">
        <h2>Contact</h2>
        <p>
          Questions about these terms:{' '}
          <a href="mailto:hi@stagebase.app">hi@stagebase.app</a>.
        </p>
      </section>
    </div>
  )
}
