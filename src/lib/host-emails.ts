/**
 * Host-related email templates for Stagebase.
 *
 * Six email types:
 *   1. Sign-in link — sent when a host requests to sign in
 *   2. Review email — sent to hi@stagebase.app when a claim arrives
 *   3. Approval notification — sent to host when claim is approved
 *   4. Rejection notification — sent to host when claim is rejected
 *   5. Check-in email confirm — sent when a host sets a new check-in email
 *   6. Validator blocked-social — sent to admin when social links are blocked
 *
 * From address: host@stagebase.app
 * Validator from: validator@stagebase.app
 * Admin inbox:  hi@stagebase.app
 */

import { sendEmail } from './mandrill'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SendSigninEmailOpts {
  to: string        // host email
  hostName: string
  signinUrl: string // one-time link
  apiKey: string
}

export interface SendReviewEmailOpts {
  claimId: string
  hostName: string
  hostEmail: string
  hostPhone: string | null
  seriesName: string
  role: string
  method: string
  code: string | null
  approveUrl: string
  rejectUrl: string
  apiKey: string
}

export interface SendDecisionEmailOpts {
  to: string        // host email
  hostName: string
  seriesName: string
  decision: 'approved' | 'rejected'
  hostPendingUrl: string
  apiKey: string
}

export interface SendCheckinEmailConfirmOpts {
  to: string        // the new check-in email to confirm
  hostName: string
  confirmUrl: string // one-time link
  reachUrl: string   // how-we-reach-you settings link
  apiKey: string
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function roleLabel(role: string): string {
  switch (role) {
    case 'host':        return 'Host'
    case 'venue_staff': return 'Venue staff'
    case 'booker':      return 'Booker'
    default:            return role
  }
}

function methodLabel(method: string): string {
  switch (method) {
    case 'code':        return 'Public code'
    case 'venue_email': return 'Venue email'
    default:            return method
  }
}

// ── Sign-in link email ────────────────────────────────────────────────────────

export async function sendSigninEmail(
  opts: SendSigninEmailOpts,
): Promise<{ ok: boolean; error?: string }> {
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Sign in to Stagebase</title></head>
<body style="font-family:system-ui,sans-serif;background:#0f0f11;color:#e8e8ea;
  padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p style="color:#8080ff;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase</p>
    <h1 style="font-size:22px;margin:0 0 12px;color:#e8e8ea;">
      Sign in, ${opts.hostName}
    </h1>
    <p style="margin:0 0 24px;color:#a0a0b8;font-size:16px;">
      Click below to sign in. This link expires in 1 hour and can only
      be used once.
    </p>
    <a href="${opts.signinUrl}"
       style="display:inline-block;background:#6b6bf5;color:#fff;
         padding:12px 24px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;">
      Sign in to Stagebase
    </a>
    <p style="margin:32px 0 0;font-size:12px;color:#555570;">
      If you didn't request this, ignore this email.
    </p>
  </div>
</body>
</html>`

  const text = [
    `Sign in to Stagebase, ${opts.hostName}`,
    '',
    'Use this link to sign in (expires in 1 hour, single use):',
    opts.signinUrl,
    '',
    "If you didn't request this, ignore this email.",
  ].join('\n')

  return sendEmail(opts.apiKey, {
    to: opts.to,
    toName: opts.hostName,
    subject: 'Sign in to Stagebase',
    html,
    text,
    fromEmail: 'host@stagebase.app',
    fromName: 'Stagebase',
    tags: ['host-signin'],
  })
}

// ── Review email (to admin) ───────────────────────────────────────────────────

export async function sendReviewEmail(
  opts: SendReviewEmailOpts,
): Promise<{ ok: boolean; error?: string }> {
  const phoneLine = opts.hostPhone ? `<br>Phone: ${opts.hostPhone}` : ''
  const codeLine = opts.code
    ? `<br>Code: <strong>${opts.code}</strong>`
    : ''

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Claim review: ${opts.seriesName}</title></head>
<body style="font-family:system-ui,sans-serif;background:#0f0f11;color:#e8e8ea;
  padding:24px;margin:0;">
  <div style="max-width:540px;margin:0 auto;">
    <p style="color:#8080ff;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase · host claim</p>
    <h1 style="font-size:20px;margin:0 0 16px;color:#e8e8ea;">
      ${opts.seriesName}
    </h1>
    <table style="border-collapse:collapse;width:100%;margin:0 0 24px;">
      <tr>
        <td style="padding:6px 12px 6px 0;color:#a0a0b8;width:120px;">Name</td>
        <td style="padding:6px 0;color:#e8e8ea;">${opts.hostName}</td>
      </tr>
      <tr>
        <td style="padding:6px 12px 6px 0;color:#a0a0b8;">Email</td>
        <td style="padding:6px 0;color:#e8e8ea;">${opts.hostEmail}</td>
      </tr>
      <tr>
        <td style="padding:6px 12px 6px 0;color:#a0a0b8;">Role</td>
        <td style="padding:6px 0;color:#e8e8ea;">${roleLabel(opts.role)}</td>
      </tr>
      <tr>
        <td style="padding:6px 12px 6px 0;color:#a0a0b8;">Method</td>
        <td style="padding:6px 0;color:#e8e8ea;">${methodLabel(opts.method)}${codeLine}${phoneLine}</td>
      </tr>
    </table>
    <div style="display:flex;gap:12px;">
      <a href="${opts.approveUrl}"
         style="display:inline-block;background:#6b6bf5;color:#fff;
           padding:10px 20px;border-radius:6px;text-decoration:none;
           font-weight:600;font-size:15px;margin-right:12px;">
        Approve
      </a>
      <a href="${opts.rejectUrl}"
         style="display:inline-block;background:#333345;color:#e8e8ea;
           padding:10px 20px;border-radius:6px;text-decoration:none;
           font-weight:600;font-size:15px;">
        Reject
      </a>
    </div>
    <p style="margin:24px 0 0;font-size:12px;color:#555570;">
      These links are single-use and expire in 72 hours.
    </p>
  </div>
</body>
</html>`

  const text = [
    `New host claim: ${opts.seriesName}`,
    '',
    `Name:   ${opts.hostName}`,
    `Email:  ${opts.hostEmail}`,
    `Role:   ${roleLabel(opts.role)}`,
    `Method: ${methodLabel(opts.method)}`,
    opts.code ? `Code:   ${opts.code}` : '',
    opts.hostPhone ? `Phone:  ${opts.hostPhone}` : '',
    '',
    `Approve: ${opts.approveUrl}`,
    `Reject:  ${opts.rejectUrl}`,
    '',
    'These links are single-use and expire in 72 hours.',
  ].filter(line => line !== null).join('\n')

  return sendEmail(opts.apiKey, {
    to: 'hi@stagebase.app',
    toName: 'Stagebase Admin',
    subject: `Host claim: ${opts.seriesName}`,
    html,
    text,
    fromEmail: 'host@stagebase.app',
    fromName: 'Stagebase',
    tags: ['host-review'],
  })
}

// ── Decision email (to host) ──────────────────────────────────────────────────

export async function sendDecisionEmail(
  opts: SendDecisionEmailOpts,
): Promise<{ ok: boolean; error?: string }> {
  const approved = opts.decision === 'approved'

  const headline = approved
    ? `You're approved to manage ${opts.seriesName}`
    : `Your claim for ${opts.seriesName} wasn't approved`

  const bodyText = approved
    ? `Your claim for ${opts.seriesName} has been approved. You can now sign in to manage your listing.`
    : `Your claim for ${opts.seriesName} wasn't approved at this time. If you think this is an error, reply to this email.`

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${headline}</title></head>
<body style="font-family:system-ui,sans-serif;background:#0f0f11;color:#e8e8ea;
  padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p style="color:#8080ff;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase</p>
    <h1 style="font-size:22px;margin:0 0 12px;color:#e8e8ea;">
      ${headline}
    </h1>
    <p style="margin:0 0 24px;color:#a0a0b8;font-size:16px;">
      ${bodyText}
    </p>
    ${approved ? `<a href="${opts.hostPendingUrl}"
       style="display:inline-block;background:#6b6bf5;color:#fff;
         padding:12px 24px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;">
      Go to your listing
    </a>` : ''}
  </div>
</body>
</html>`

  const text = [
    headline,
    '',
    bodyText,
    approved ? '' : '',
    approved ? `Manage your listing: ${opts.hostPendingUrl}` : '',
  ].filter(line => line !== '').join('\n')

  return sendEmail(opts.apiKey, {
    to: opts.to,
    toName: opts.hostName,
    subject: headline,
    html,
    text,
    fromEmail: 'host@stagebase.app',
    fromName: 'Stagebase',
    tags: ['host-decision'],
  })
}

// ── Check-in email confirmation ───────────────────────────────────────────────

export async function sendCheckinEmailConfirm(
  opts: SendCheckinEmailConfirmOpts,
): Promise<{ ok: boolean; error?: string }> {
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Confirm your check-in email</title></head>
<body style="font-family:system-ui,sans-serif;background:#0f0f11;color:#e8e8ea;
  padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p style="color:#8080ff;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase</p>
    <h1 style="font-size:22px;margin:0 0 12px;color:#e8e8ea;">
      Confirm your check-in email
    </h1>
    <p style="margin:0 0 24px;color:#a0a0b8;font-size:16px;">
      Hi ${opts.hostName}, click below to confirm this address for
      Stagebase check-in messages. This link expires in 24 hours.
    </p>
    <a href="${opts.confirmUrl}"
       style="display:inline-block;background:#6b6bf5;color:#fff;
         padding:12px 24px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;">
      Confirm email
    </a>
    <p style="margin:32px 0 8px;font-size:13px;color:#a0a0b8;">
      Not you? <a href="${opts.reachUrl}"
        style="color:#8080ff;text-decoration:none;">Change how we reach you</a>.
    </p>
    <p style="margin:0;font-size:12px;color:#555570;">
      If you didn&rsquo;t request this, ignore this email.
    </p>
  </div>
</body>
</html>`

  const text = [
    `Confirm your check-in email, ${opts.hostName}`,
    '',
    'Click below to confirm this address for Stagebase check-in messages',
    '(expires in 24 hours):',
    opts.confirmUrl,
    '',
    `Change how we reach you: ${opts.reachUrl}`,
    '',
    "If you didn't request this, ignore this email.",
  ].join('\n')

  return sendEmail(opts.apiKey, {
    to: opts.to,
    toName: opts.hostName,
    subject: 'Confirm your Stagebase check-in email',
    html,
    text,
    fromEmail: 'host@stagebase.app',
    fromName: 'Stagebase',
    tags: ['host-checkin-confirm'],
  })
}

// ── Validator: blocked-social email ──────────────────────────────────────────

export interface BlockedLink {
  url: string     // the social/site URL that was tried
  reason: string  // "login wall" | "403" | "Cloudflare block" | "dead domain" etc.
}

export interface BlockedListingEmail {
  id: string          // series ID, e.g. s_socialhall_mo
  name: string        // venue/listing name, e.g. Social Hall Tempe
  day: string         // recurrence day, e.g. Monday
  urgentDate?: string // e.g. "Mon Dec 14" — shown prominently if present
  blockedLinks: BlockedLink[]
}

export interface SendValidatorBlockedEmailOpts {
  to: string
  listings: BlockedListingEmail[]
  apiKey: string
  replyTo?: string  // defaults to reflect@reflecttech.ai
}

export async function sendValidatorBlockedEmail(
  opts: SendValidatorBlockedEmailOpts,
): Promise<{ ok: boolean; error?: string }> {
  const count = opts.listings.length
  const replyTo = opts.replyTo ?? 'reflect@reflecttech.ai'

  const listingRows = opts.listings.map(listing => {
    const urgentLine = listing.urgentDate
      ? `<p style="margin:0 0 8px;color:#ff6b6b;font-weight:600;font-size:14px;">` +
        `URGENT — event this ${listing.urgentDate}</p>`
      : ''
    const links = listing.blockedLinks.map(bl =>
      `<li style="margin:0 0 4px;">` +
      `<a href="${bl.url}" style="color:#8080ff;text-decoration:none;">${bl.url}</a>` +
      ` <span style="color:#a0a0b8;">(${bl.reason})</span>` +
      `</li>`,
    ).join('')
    return `<div style="margin:0 0 24px;padding:16px;background:#1a1a2e;border-radius:6px;">` +
      `<p style="margin:0 0 4px;font-size:16px;font-weight:600;color:#e8e8ea;">` +
      `${listing.name}</p>` +
      `<p style="margin:0 0 8px;font-size:13px;color:#a0a0b8;">${listing.day} · ${listing.id}</p>` +
      urgentLine +
      `<ul style="margin:0 0 8px;padding-left:18px;">${links}</ul>` +
      `<p style="margin:0;font-size:12px;color:#a0a0b8;">` +
      `Reply: <code>${listing.id} yes</code>  or  ` +
      `<code>${listing.id} no</code></p>` +
      `</div>`
  }).join('')

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8">
<title>Stagebase: ${count} listing(s) need manual social check</title></head>
<body style="font-family:system-ui,sans-serif;background:#0f0f11;color:#e8e8ea;
  padding:24px;margin:0;">
  <div style="max-width:540px;margin:0 auto;">
    <p style="color:#8080ff;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase · validator</p>
    <h1 style="font-size:20px;margin:0 0 8px;color:#e8e8ea;">
      ${count} listing${count === 1 ? '' : 's'} need manual social check
    </h1>
    <p style="margin:0 0 24px;color:#a0a0b8;font-size:14px;">
      These sites blocked the validator. Click each link to check manually,
      then reply to this email with your verdict.
    </p>
    ${listingRows}
    <div style="margin:24px 0 0;padding:16px;background:#1a1a2e;border-radius:6px;">
      <p style="margin:0 0 8px;font-size:13px;color:#e8e8ea;font-weight:600;">
        Reply with verdicts — one line per listing:
      </p>
      <pre style="margin:0;font-size:12px;color:#a0a0b8;white-space:pre-wrap;">${
        opts.listings.map(l => `  ${l.id} yes`).join('\n')
      }\n  (replace yes/no as appropriate)</pre>
    </div>
  </div>
</body>
</html>`

  const textListings = opts.listings.map(listing => {
    const lines: string[] = [
      `${listing.name} (${listing.day}) — ${listing.id}`,
    ]
    if (listing.urgentDate) {
      lines.push(`URGENT — event this ${listing.urgentDate}`)
    }
    listing.blockedLinks.forEach(bl => {
      lines.push(`  ${bl.url}  (${bl.reason})`)
    })
    lines.push(`  Reply: ${listing.id} yes  or  ${listing.id} no`)
    return lines.join('\n')
  }).join('\n\n')

  const text = [
    `Stagebase: ${count} listing${count === 1 ? '' : 's'} need manual social check`,
    '',
    'These sites blocked the validator. Click each link to check manually,',
    'then reply with your verdict.',
    '',
    textListings,
    '',
    'Reply to this email with your verdicts — one line per listing:',
    ...opts.listings.map(l => `  ${l.id} yes`),
    '(replace yes/no as appropriate)',
  ].join('\n')

  return sendEmail(opts.apiKey, {
    to: opts.to,
    subject: `Stagebase: ${count} listing${count === 1 ? '' : 's'} need manual social check`,
    html,
    text,
    fromEmail: 'validator@stagebase.app',
    fromName: 'Stagebase Validator',
    tags: ['validator-blocked'],
    headers: { 'Reply-To': replyTo },
  })
}
