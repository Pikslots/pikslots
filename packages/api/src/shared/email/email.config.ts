import { MailerModule } from '@nestjs-modules/mailer';
import type { MailerOptions } from '@nestjs-modules/mailer';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/adapters/handlebars.adapter';
import { ConfigService } from '@nestjs/config';
import { join } from 'path';
import { Env } from '../config/env';
import { emailHtmlToText } from './email.text';

/** Values every template can use without them being in its context. */
const EMAIL_HELPERS = {
  currentYear: () => new Date().getFullYear(), // read per email, so a running server moves on to the new year
};

/**
 * How every email is rendered, whatever sends it: the templates, their shared
 * snippets and the plain-text version. Tests render with the same options.
 */
export const EMAIL_RENDERING: Pick<
  MailerOptions,
  'template' | 'plugins' | 'options'
> = {
  template: {
    dir: join(__dirname, 'templates'),
    // The templates link a web font. Left on, the CSS inliner downloads that
    // stylesheet for every email with a blocking call, which freezes the
    // whole API for a second or more. Nothing from it reaches the email: the
    // inliner drops the link and the font rules, so the HTML is the same.
    adapter: new HandlebarsAdapter(EMAIL_HELPERS, {
      inlineCssOptions: { loadRemoteStylesheets: false },
    }),
    options: { strict: true },
  },
  // Runs after the template is rendered: adds the plain-text version of the email
  plugins: [
    {
      step: 'compile',
      plugin: (
        mail: { data: { html?: unknown; text?: unknown } },
        callback,
      ) => {
        const { html, text } = mail.data;
        if (!text && typeof html === 'string')
          mail.data.text = emailHtmlToText(html);
        callback();
      },
    },
  ],
  // Shared snippets (e.g. {{> logo}}) — the adapter reads partials from the top-level options
  options: {
    partials: { dir: join(__dirname, 'templates', 'partials') },
  },
};

export const EmailConfigModule = MailerModule.forRootAsync({
  useFactory: (config: ConfigService<Env, true>) => ({
    transport: {
      host: config.get('MAIL_HOST'),
      port: config.get('MAIL_PORT'),
      secure: false,
      auth: {
        user: config.get('MAIL_USER'),
        pass: config.get('MAIL_PASS'),
      },
    },
    defaults: {
      from: config.get('MAIL_FROM'),
    },
    ...EMAIL_RENDERING,
  }),
  inject: [ConfigService],
});
