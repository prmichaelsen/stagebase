/**
 * Host-related email templates for Stagebase.
 *
 * Six email types:
 *   1. Sign-in link — sent when a host requests to sign in
 *   2. Review email — sent to hi@stagebase.app when a claim arrives
 *   3. Approval notification — sent to host when claim is approved
 *   4. Rejection notification — sent to host when claim is rejected
 *   5. Check-in email confirm — sent when a host sets a new check-in email
 *   6. Submission confirm — sent to submitter when a new mic is submitted
 *
 * From address: host@stagebase.app
 * Admin inbox:  hi@stagebase.app
 */

import { sendEmail } from './mandrill'
import { emailColorSchemeMeta, emailDarkStyles } from './email-styles'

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
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>Sign in to Stagebase</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase</p>
    <h1 class="sb-text" style="font-size:22px;margin:0 0 12px;color:#1a1a1a;">
      Sign in, ${opts.hostName}
    </h1>
    <p class="sb-muted" style="margin:0 0 24px;color:#575770;font-size:16px;">
      Click below to sign in. This link expires in 1 hour and can only
      be used once.
    </p>
    <a class="sb-btn-primary" href="${opts.signinUrl}"
       style="display:inline-block;background-color:#6b6bf5;color:#ffffff;
         padding:12px 24px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;border:3px solid #6b6bf5;">
      Sign in to Stagebase
    </a>
    <p style="margin:32px 0 0;font-size:12px;">
      <span class="sb-dimmed" style="color:#686880;">
        If you didn't request this, ignore this email.
      </span>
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
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>Claim review: ${opts.seriesName}</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:540px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase · host claim</p>
    <h1 class="sb-text" style="font-size:20px;margin:0 0 16px;color:#1a1a1a;">
      ${opts.seriesName}
    </h1>
    <table style="border-collapse:collapse;width:100%;margin:0 0 24px;">
      <tr>
        <td class="sb-muted" style="padding:6px 12px 6px 0;color:#575770;width:120px;">Name</td>
        <td class="sb-text" style="padding:6px 0;color:#1a1a1a;">${opts.hostName}</td>
      </tr>
      <tr>
        <td class="sb-muted" style="padding:6px 12px 6px 0;color:#575770;">Email</td>
        <td class="sb-text" style="padding:6px 0;color:#1a1a1a;">${opts.hostEmail}</td>
      </tr>
      <tr>
        <td class="sb-muted" style="padding:6px 12px 6px 0;color:#575770;">Role</td>
        <td class="sb-text" style="padding:6px 0;color:#1a1a1a;">${roleLabel(opts.role)}</td>
      </tr>
      <tr>
        <td class="sb-muted" style="padding:6px 12px 6px 0;color:#575770;">Method</td>
        <td class="sb-text" style="padding:6px 0;color:#1a1a1a;">
          ${methodLabel(opts.method)}${codeLine}${phoneLine}</td>
      </tr>
    </table>
    <div style="display:flex;gap:12px;">
      <a class="sb-btn-primary" href="${opts.approveUrl}"
         style="display:inline-block;background-color:#6b6bf5;color:#ffffff;
           padding:10px 20px;border-radius:6px;text-decoration:none;
           font-weight:600;font-size:15px;margin-right:12px;border:3px solid #6b6bf5;">
        Approve
      </a>
      <a class="sb-btn-secondary" href="${opts.rejectUrl}"
         style="display:inline-block;background-color:#ffffff;color:#3a3a8a;
           padding:10px 20px;border-radius:6px;text-decoration:none;
           font-weight:600;font-size:15px;border:3px solid #6b6bf5;">
        Reject
      </a>
    </div>
    <p style="margin:24px 0 0;font-size:12px;">
      <span class="sb-dimmed" style="color:#686880;">
        These links are single-use and expire in 72 hours.
      </span>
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
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>${headline}</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase</p>
    <h1 class="sb-text" style="font-size:22px;margin:0 0 12px;color:#1a1a1a;">
      ${headline}
    </h1>
    <p class="sb-muted" style="margin:0 0 24px;color:#575770;font-size:16px;">
      ${bodyText}
    </p>
    ${approved ? `<a class="sb-btn-primary" href="${opts.hostPendingUrl}"
       style="display:inline-block;background-color:#6b6bf5;color:#ffffff;
         padding:12px 24px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;border:3px solid #6b6bf5;">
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
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>Confirm your check-in email</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase</p>
    <h1 class="sb-text" style="font-size:22px;margin:0 0 12px;color:#1a1a1a;">
      Confirm your check-in email
    </h1>
    <p class="sb-muted" style="margin:0 0 24px;color:#575770;font-size:16px;">
      Hi ${opts.hostName}, click below to confirm this address for
      Stagebase check-in messages. This link expires in 24 hours.
    </p>
    <a class="sb-btn-primary" href="${opts.confirmUrl}"
       style="display:inline-block;background-color:#6b6bf5;color:#ffffff;
         padding:12px 24px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;border:3px solid #6b6bf5;">
      Confirm email
    </a>
    <p class="sb-muted" style="margin:32px 0 8px;font-size:13px;color:#575770;">
      Not you? <a class="sb-link" href="${opts.reachUrl}"
        style="color:#5252cc;text-decoration:underline;">Change how we reach you</a>.
    </p>
    <p style="margin:0;font-size:12px;">
      <span class="sb-dimmed" style="color:#686880;">
        If you didn&rsquo;t request this, ignore this email.
      </span>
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

// ── Submission confirmation (to submitter) ────────────────────────────────────

export interface SendSubmissionConfirmEmailOpts {
  to: string        // host email
  hostName: string
  micName: string
  venueName: string
  signinUrl: string // one-time link to sign in and track the submission
  apiKey: string
}

export async function sendSubmissionConfirmEmail(
  opts: SendSubmissionConfirmEmailOpts,
): Promise<{ ok: boolean; error?: string }> {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  ${emailColorSchemeMeta()}
  <title>Mic submitted — Stagebase</title>
  <style>${emailDarkStyles()}</style>
</head>
<body class="sb-bg" style="font-family:system-ui,sans-serif;background-color:#ffffff;
  color:#1a1a1a;padding:24px;margin:0;">
  <div style="max-width:480px;margin:0 auto;">
    <p class="sb-eyebrow" style="color:#5252cc;font-size:13px;text-transform:uppercase;
      letter-spacing:1px;margin:0 0 12px;">Stagebase</p>
    <h1 class="sb-text" style="font-size:22px;margin:0 0 12px;color:#1a1a1a;">
      We got it, ${opts.hostName}
    </h1>
    <p class="sb-muted" style="margin:0 0 8px;color:#575770;font-size:16px;">
      <strong class="sb-strong" style="color:#1a1a1a;">${opts.micName}</strong>
      at ${opts.venueName} has been submitted for review.
    </p>
    <p class="sb-muted" style="margin:0 0 24px;color:#575770;font-size:16px;">
      We review new listings within a few days. Once approved,
      it will appear on Stagebase. Click below to sign in and
      check on your submission.
    </p>
    <a class="sb-btn-primary" href="${opts.signinUrl}"
       style="display:inline-block;background-color:#6b6bf5;color:#ffffff;
         padding:12px 24px;border-radius:6px;text-decoration:none;
         font-weight:600;font-size:15px;border:3px solid #6b6bf5;">
      Sign in to Stagebase
    </a>
    <p style="margin:32px 0 0;font-size:12px;">
      <span class="sb-dimmed" style="color:#686880;">
        This sign-in link expires in 1 hour and can only be used once.
        Questions? Reply to this email.
      </span>
    </p>
  </div>
</body>
</html>`

  const text = [
    `We got it, ${opts.hostName}`,
    '',
    `${opts.micName} at ${opts.venueName} has been submitted for review.`,
    '',
    'We review new listings within a few days. Once approved, it will',
    'appear on Stagebase.',
    '',
    'Sign in to check on your submission (expires in 1 hour):',
    opts.signinUrl,
    '',
    'Questions? Reply to this email.',
  ].join('\n')

  return sendEmail(opts.apiKey, {
    to: opts.to,
    toName: opts.hostName,
    subject: `Submission received: ${opts.micName}`,
    html,
    text,
    fromEmail: 'host@stagebase.app',
    fromName: 'Stagebase',
    tags: ['host-submission-confirm'],
  })
}
