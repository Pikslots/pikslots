import { MailerModule } from '@nestjs-modules/mailer';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/adapters/handlebars.adapter';
import { ConfigService } from '@nestjs/config';
import { join } from 'path';
import { Env } from '../config/env';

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
    template: {
      dir: join(__dirname, 'templates'),
      // The templates link a web font. Left on, the CSS inliner downloads that
      // stylesheet for every email with a blocking call, which freezes the
      // whole API for a second or more. Nothing from it reaches the email: the
      // inliner drops the link and the font rules, so the HTML is the same.
      adapter: new HandlebarsAdapter(undefined, {
        inlineCssOptions: { loadRemoteStylesheets: false },
      }),
      options: { strict: true },
    },
    // Shared snippets (e.g. {{> logo}}) — the adapter reads partials from the top-level options
    options: {
      partials: { dir: join(__dirname, 'templates', 'partials') },
    },
  }),
  inject: [ConfigService],
});
