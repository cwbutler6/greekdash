import { Resend } from 'resend';

// Created on first send: Resend throws without an API key, and pages that only
// import this file must keep working
let resend: Resend | undefined;

// Define email template types for type safety
export type EmailTemplate = 'passwordReset' | 'chapterInvite' | 'memberApproval' | 'duesReminder' | 'duesReceipt' | 'chapterBroadcast' | 'donationConfirmation' | 'adminNotice' | 'memberMessage' | 'eventTickets';

// Names are typed by users, so they can't go into an HTML email as they are
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Emails load this from the live site, whichever copy of the app sends them
const logo = '<img src="https://www.greekdash.com/images/email-logo.png" alt="GreekDash" width="253" height="80" style="display: block; border: 0;">';

interface DuesLine {
  planName: string;
  formattedAmount: string;
  dueDate: string;
}

// Email templates
export const emailTemplates = {
  // Password reset template
  passwordReset: (resetLink: string, userName: string) => ({
    subject: 'Reset Your GreekDash Password',
    react: null, // We're using HTML for now, but could use React templates in the future
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        ${logo}
        <h2 style="color: #0b3038;">Reset Your GreekDash Password</h2>
        <p>Hello ${userName || 'there'},</p>
        <p>We received a request to reset your password for your GreekDash account. If you didn't make this request, you can safely ignore this email.</p>
        <p>To reset your password, click the button below (link expires in 1 hour):</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${resetLink}" style="background-color: #0b3038; color: white; padding: 12px 24px; text-decoration: none; border-radius: 0 0 0 12px; font-weight: bold;">Reset Password</a>
        </div>
        <p>Or copy and paste this link into your browser:</p>
        <p style="word-break: break-all; color: #0b3038;">${resetLink}</p>
        <p>This password reset link will expire in 1 hour for security reasons.</p>
        <p>If you have any questions, please contact support.</p>
        <p>Thank you,<br>The GreekDash Team</p>
      </div>
    `,
    text: `
      Reset Your GreekDash Password
      
      Hello ${userName || 'there'},
      
      We received a request to reset your password for your GreekDash account. If you didn't make this request, you can safely ignore this email.
      
      To reset your password, visit the following link (expires in 1 hour):
      
      ${resetLink}
      
      This password reset link will expire in 1 hour for security reasons.
      
      If you have any questions, please contact support.
      
      Thank you,
      The GreekDash Team
    `
  }),
  
  // Chapter invite template
  chapterInvite: (inviteLink: string, chapterName: string, inviterName: string, roleName: string) => ({
    subject: `You've been invited to join ${chapterName} on GreekDash`,
    react: null,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        ${logo}
        <h2 style="color: #0b3038;">Chapter Invitation</h2>
        <p>Hello,</p>
        <p><strong>${escapeHtml(inviterName)}</strong> has invited you to join <strong>${escapeHtml(chapterName)}</strong> as a <strong>${roleName}</strong> on GreekDash.</p>
        <p>GreekDash is a platform for managing fraternity and sorority chapter operations.</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${inviteLink}" style="background-color: #0b3038; color: white; padding: 12px 24px; text-decoration: none; border-radius: 0 0 0 12px; font-weight: bold;">Accept Invitation</a>
        </div>
        <p>Or copy and paste this link into your browser:</p>
        <p style="word-break: break-all; color: #0b3038;">${inviteLink}</p>
        <p>This invitation expires in 7 days.</p>
        <p>If you weren't expecting this invitation, you can ignore this email.</p>
        <p>Thank you,<br>The GreekDash Team</p>
      </div>
    `,
    text: `
      Chapter Invitation to ${chapterName}
      
      Hello,
      
      ${inviterName} has invited you to join ${chapterName} as a ${roleName} on GreekDash.
      
      GreekDash is a platform for managing fraternity and sorority chapter operations.
      
      To accept this invitation, visit the following link (expires in 7 days):
      
      ${inviteLink}
      
      If you weren't expecting this invitation, you can ignore this email.
      
      Thank you,
      The GreekDash Team
    `
  }),
  
  // Dues reminder
  duesReminder: (memberName: string, chapterName: string, dues: DuesLine[], note: string) => ({
    subject: `Dues reminder from ${chapterName}`,
    react: null,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0b3038;">Dues Reminder</h2>
        <p>Hello ${escapeHtml(memberName)},</p>
        <p>This is a reminder from <strong>${escapeHtml(chapterName)}</strong> about your dues:</p>
        ${dues.map((due) => `<p><strong>${escapeHtml(due.planName)}</strong><br>Amount: ${due.formattedAmount}<br>Due: ${due.dueDate}</p>`).join('')}
        ${note ? `<p style="white-space: pre-line;">${escapeHtml(note)}</p>` : ''}
        <p>Already paid? Let your chapter know so they can update their records.</p>
      </div>
    `,
    text: `Hello ${memberName},

This is a reminder from ${chapterName} about your dues:

${dues.map((due) => `${due.planName}\nAmount: ${due.formattedAmount}\nDue: ${due.dueDate}`).join('\n\n')}
${note ? `\n${note}\n` : ''}
Already paid? Let your chapter know so they can update their records.
`
  }),

  // Receipt for dues marked paid
  duesReceipt: (memberName: string, chapterName: string, planName: string, amount: string, paidDate: string, reference: string) => ({
    subject: `Dues receipt from ${chapterName}`,
    react: null,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0b3038;">Dues Receipt</h2>
        <p>Hello ${escapeHtml(memberName)},</p>
        <p><strong>${escapeHtml(chapterName)}</strong> has recorded your dues as paid:</p>
        <p><strong>${escapeHtml(planName)}</strong><br>Amount: ${amount}<br>Date recorded: ${paidDate}<br>Reference: ${reference}</p>
        <p>Keep this email for your records. If anything looks wrong, contact your chapter.</p>
      </div>
    `,
    text: `Hello ${memberName},

${chapterName} has recorded your dues as paid:

${planName}
Amount: ${amount}
Date recorded: ${paidDate}
Reference: ${reference}

Keep this email for your records. If anything looks wrong, contact your chapter.
`
  }),

  // Member approval notification
  memberApproval: (loginLink: string, chapterName: string, memberName: string) => ({
    subject: `Your membership has been approved for ${chapterName}`,
    react: null,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        ${logo}
        <h2 style="color: #0b3038;">Membership Approved</h2>
        <p>Hello ${escapeHtml(memberName)},</p>
        <p>Your membership request for <strong>${escapeHtml(chapterName)}</strong> has been approved!</p>
        <p>You now have access to the chapter's portal and resources.</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${loginLink}" style="background-color: #0b3038; color: white; padding: 12px 24px; text-decoration: none; border-radius: 0 0 0 12px; font-weight: bold;">Go to Chapter Portal</a>
        </div>
        <p>Or copy and paste this link into your browser:</p>
        <p style="word-break: break-all; color: #0b3038;">${loginLink}</p>
        <p>Thank you,<br>The GreekDash Team</p>
      </div>
    `,
    text: `
      Membership Approved for ${chapterName}
      
      Hello ${memberName},
      
      Your membership request for ${chapterName} has been approved!
      
      You now have access to the chapter's portal and resources.
      
      To access your chapter portal, visit:
      
      ${loginLink}
      
      Thank you,
      The GreekDash Team
    `
  }),
  
  // Something a chapter's admins need to act on
  adminNotice: (chapterName: string, subject: string, message: string, link: string, linkText: string) => ({
    subject,
    react: null,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        ${logo}
        <h2 style="color: #0b3038;">${escapeHtml(subject)}</h2>
        <p style="white-space: pre-line;">${escapeHtml(message)}</p>
        ${link ? `<p style="margin: 30px 0;"><a href="${link}" style="background-color: #0b3038; color: white; padding: 12px 24px; text-decoration: none; border-radius: 0 0 0 12px; font-weight: bold;">${escapeHtml(linkText)}</a></p>` : ''}
        <p style="font-size: 12px; color: #666;">You get this email because you are an admin of ${escapeHtml(chapterName)} on GreekDash.</p>
      </div>
    `,
    text: `${subject}

${message}
${link ? `\n${linkText}: ${link}\n` : ''}
You get this email because you are an admin of ${chapterName} on GreekDash.
`
  }),

  // Tickets for somebody who may have no account
  eventTickets: (ticket: { name: string; chapterName: string; eventTitle: string; eventTime: string; eventLocation: string; ticketCount: string; paymentNote: string; link: string }) => ({
    subject: `Your tickets for ${ticket.eventTitle}`,
    react: null,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        ${logo}
        <h2 style="color: #0b3038;">You're on the list</h2>
        <p>Hello ${escapeHtml(ticket.name)},</p>
        <p>You have ${ticket.ticketCount} for this event from <strong>${escapeHtml(ticket.chapterName)}</strong>:</p>
        <p><strong>${escapeHtml(ticket.eventTitle)}</strong><br>${ticket.eventTime}<br>${escapeHtml(ticket.eventLocation)}</p>
        ${ticket.paymentNote ? `<p style="border-left: 4px solid #f4732a; padding-left: 15px; white-space: pre-line;">${escapeHtml(ticket.paymentNote)}</p>` : ''}
        <p style="margin: 30px 0;"><a href="${ticket.link}" style="background-color: #0b3038; color: white; padding: 12px 24px; text-decoration: none; border-radius: 0 0 0 12px; font-weight: bold;">Show my tickets</a></p>
        <p>Open them at the door so an officer can check you in. If you can't come, you can cancel on the same page.</p>
        <p style="font-size: 12px; color: #666;">Anyone with this link can use your tickets, so only share it with your guests. Didn't sign up? Someone may have typed your address by mistake. Open the link to cancel.</p>
      </div>
    `,
    text: `You're on the list

Hello ${ticket.name},

You have ${ticket.ticketCount} for this event from ${ticket.chapterName}:

${ticket.eventTitle}
${ticket.eventTime}
${ticket.eventLocation}
${ticket.paymentNote ? `\n${ticket.paymentNote}\n` : ''}
Show your tickets at the door, or cancel them: ${ticket.link}

Anyone with this link can use your tickets, so only share it with your guests. Didn't sign up? Someone may have typed your address by mistake. Open the link to cancel.
`
  }),

  // One member writing to another from the directory
  memberMessage: (chapterName: string, subject: string, message: string, senderName: string) => ({
    subject,
    react: null,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0b3038;">Message from ${escapeHtml(senderName)}</h2>
        <p style="white-space: pre-line;">${escapeHtml(message)}</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
        <p style="font-size: 12px; color: #666;">Sent through GreekDash by a member of ${escapeHtml(chapterName)}. Your reply goes to them.</p>
      </div>
    `,
    text: `Message from ${senderName}

${message}

Sent through GreekDash by a member of ${chapterName}. Your reply goes to them.
`
  }),

  // Chapter broadcast message
  chapterBroadcast: (chapterName: string, subject: string, message: string, senderName: string) => ({
    subject: `${subject} - ${chapterName} Announcement`,
    react: null,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0b3038;">${escapeHtml(chapterName)} Announcement</h2>
        <p>Hello,</p>
        <div style="border-left: 4px solid #f4732a; padding-left: 15px; margin: 20px 0;">
          ${escapeHtml(message).replace(/\n/g, '<br>')}
        </div>
        <p>Sent by: ${escapeHtml(senderName)}</p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
        <p style="font-size: 12px; color: #666;">This is an official message from your chapter administrators on GreekDash.</p>
      </div>
    `,
    text: `
      ${chapterName} Announcement: ${subject}
      
      Hello,
      
      ${message}
      
      Sent by: ${senderName}
      
      This is an official message from your chapter administrators on GreekDash.
    `
  }),
  // Donation confirmation template
  donationConfirmation: (donorName: string, amount: number, chapterName: string, campaignTitle?: string, receiptUrl?: string) => ({
    subject: `Thank you for your donation to ${chapterName}`,
    react: null,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #0b3038;">Donation Confirmation</h2>
        <p>Dear ${donorName},</p>
        <p>Thank you for your generous donation to <strong>${chapterName}</strong>!</p>
        
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0;">
          <h3 style="margin: 0 0 10px 0; color: #1e293b;">Donation Details</h3>
          <p style="margin: 5px 0;"><strong>Amount:</strong> $${amount.toFixed(2)}</p>
          ${campaignTitle ? `<p style="margin: 5px 0;"><strong>Campaign:</strong> ${campaignTitle}</p>` : ''}
          <p style="margin: 5px 0;"><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
        </div>
        
        <p>Your contribution makes a meaningful difference and helps support our chapter's mission and activities.</p>
        
        ${receiptUrl ? `
        <div style="text-align: center; margin: 30px 0;">
          <a href="${receiptUrl}" style="background-color: #0b3038; color: white; padding: 12px 24px; text-decoration: none; border-radius: 0 0 0 12px; font-weight: bold;">View Receipt</a>
        </div>
        ` : ''}
        
        <p>If you have any questions about your donation, please don't hesitate to contact us.</p>
        
        <p>With gratitude,<br>The ${chapterName} Team</p>
        
        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
        <p style="font-size: 12px; color: #666; text-align: center;">This is a confirmation of your donation processed securely through Stripe.</p>
      </div>
    `,
    text: `
      Donation Confirmation - ${chapterName}
      
      Dear ${donorName},
      
      Thank you for your generous donation to ${chapterName}!
      
      Donation Details:
      Amount: $${amount.toFixed(2)}
      ${campaignTitle ? `Campaign: ${campaignTitle}\n` : ''}Date: ${new Date().toLocaleDateString()}
      
      Your contribution makes a meaningful difference and helps support our chapter's mission and activities.
      
      ${receiptUrl ? `View your receipt: ${receiptUrl}\n\n` : ''}If you have any questions about your donation, please don't hesitate to contact us.
      
      With gratitude,
      The ${chapterName} Team
      
      This is a confirmation of your donation processed securely through Stripe.
    `
  }),
};

// Interface for email data
interface EmailData {
  // For password reset and admin notices
  link?: string;
  linkText?: string;
  name?: string;
  
  // For chapter invites
  inviteLink?: string;
  chapterName?: string;
  inviterName?: string;
  roleName?: string;
  
  // For member approval
  loginLink?: string;
  memberName?: string;
  
  // For dues reminders
  dues?: DuesLine[];
  note?: string;
  
  // For dues receipts
  planName?: string;
  formattedAmount?: string;
  paidDate?: string;
  reference?: string;
  
  // For chapter broadcasts
  subject?: string;
  message?: string;
  senderName?: string;
  
  // For event tickets
  eventTitle?: string;
  eventTime?: string;
  eventLocation?: string;
  ticketCount?: string;
  paymentNote?: string;
  
  // For donation confirmation
  donorName?: string;
  amount?: number;
  campaignTitle?: string;
  receiptUrl?: string;
}

/**
 * Send an email using Resend
 * @param to Recipient email address
 * @param template Email template to use
 * @param data Template data
 * @returns Object with success status and info or error
 */
export async function sendEmail(
  to: string,
  template: EmailTemplate,
  data: EmailData,
  options: { replyTo?: string } = {}
) {
  try {
    // Determine which template to use and generate the email content
    let emailContent;
    
    switch (template) {
      case 'passwordReset':
        emailContent = emailTemplates.passwordReset(data.link || '', data.name || '');
        break;
      case 'chapterInvite':
        emailContent = emailTemplates.chapterInvite(
          data.inviteLink || '',
          data.chapterName || '',
          data.inviterName || '',
          data.roleName || 'Member'
        );
        break;
      case 'memberApproval':
        emailContent = emailTemplates.memberApproval(
          data.loginLink || '',
          data.chapterName || '',
          data.memberName || ''
        );
        break;
      case 'duesReminder':
        emailContent = emailTemplates.duesReminder(
          data.memberName || 'there',
          data.chapterName || '',
          data.dues || [],
          data.note || ''
        );
        break;
      case 'duesReceipt':
        emailContent = emailTemplates.duesReceipt(
          data.memberName || 'there',
          data.chapterName || '',
          data.planName || 'Dues',
          data.formattedAmount || '',
          data.paidDate || '',
          data.reference || ''
        );
        break;
      case 'chapterBroadcast':
        emailContent = emailTemplates.chapterBroadcast(
          data.chapterName || '',
          data.subject || 'Important Announcement',
          data.message || '',
          data.senderName || 'Chapter Admin'
        );
        break;
      case 'memberMessage':
        emailContent = emailTemplates.memberMessage(
          data.chapterName || '',
          data.subject || '',
          data.message || '',
          data.senderName || 'A member'
        );
        break;
      case 'eventTickets':
        emailContent = emailTemplates.eventTickets({
          name: data.name || 'there',
          chapterName: data.chapterName || '',
          eventTitle: data.eventTitle || '',
          eventTime: data.eventTime || '',
          eventLocation: data.eventLocation || '',
          ticketCount: data.ticketCount || '',
          paymentNote: data.paymentNote || '',
          link: data.link || '',
        });
        break;
      case 'adminNotice':
        emailContent = emailTemplates.adminNotice(
          data.chapterName || '',
          data.subject || '',
          data.message || '',
          data.link || '',
          data.linkText || 'Open GreekDash'
        );
        break;
      case 'donationConfirmation':
        emailContent = emailTemplates.donationConfirmation(
          data.donorName || 'Donor',
          data.amount || 0,
          data.chapterName || '',
          data.campaignTitle,
          data.receiptUrl
        );
        break;
      default:
        throw new Error(`Unknown email template: ${template}`);
    }
    
    // Send the email via Resend
    const { subject, html, text } = emailContent;
    
    const from = process.env.EMAIL_FROM || 'noreply@greekdash.com';
    
    resend ??= new Resend(process.env.RESEND_API_KEY);
    const result = await resend.emails.send({
      from,
      to,
      subject,
      html,
      text,
      replyTo: options.replyTo
    });
    
    if (result.error) {
      throw new Error(`Resend API error: ${result.error.message}`);
    }
    
    // Log email details in development mode
    if (process.env.NODE_ENV !== 'production') {
      console.log('Email sent successfully:', {
        to,
        subject,
        template,
        id: result.data?.id
      });
    }
    
    return { success: true, info: result.data };
  } catch (error) {
    console.error('Error sending email:', error);
    return { success: false, error };
  }
}

/** The most emails Resend takes in one request */
const BATCH_SIZE = 100;

/**
 * Send one announcement to many people, each in their own email.
 * Goes out in batches, because sending one by one hits the provider's speed limit.
 * Returns who it was sent to, so nobody is counted who wasn't reached.
 */
export async function sendBroadcast(
  recipients: string[],
  data: { chapterName: string; subject: string; message: string; senderName: string },
  options: { replyTo?: string } = {}
): Promise<{ sent: { email: string; id: string }[]; failed: string[] }> {
  const { subject, html, text } = emailTemplates.chapterBroadcast(
    data.chapterName,
    data.subject,
    data.message,
    data.senderName
  );
  const from = process.env.EMAIL_FROM || 'noreply@greekdash.com';
  const sent: { email: string; id: string }[] = [];
  const failed: string[] = [];

  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch = recipients.slice(i, i + BATCH_SIZE);
    try {
      resend ??= new Resend(process.env.RESEND_API_KEY);
      const result = await resend.batch.send(
        batch.map((to) => ({ from, to, subject, html, text, replyTo: options.replyTo }))
      );
      if (result.error) throw new Error(`Resend API error: ${result.error.message}`);
      batch.forEach((email, index) => sent.push({ email, id: result.data?.data[index]?.id ?? '' }));
    } catch (error) {
      console.error('Error sending broadcast:', error);
      failed.push(...batch);
    }
  }

  return { sent, failed };
}
