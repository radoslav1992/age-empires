import { TEXTS } from '../src/bg';
import { fill, type Value } from '../src/i18n';
import type { Env } from './http';

/** What only the server writes: emails, the payment page and link previews. They say "вие", unlike the game. */
export const SERVER_TEXTS: Record<string, string> = {
  // Emails about the account
  'Confirm your email': 'Потвърдете имейла си',
  'Confirm email': 'Потвърдете имейла',
  'Confirm this address for your Mud to Marble account.': 'Потвърдете този адрес за профила си в „От кал до мрамор“.',
  'The link works for 24 hours. If you did not create an account, ignore this email.': 'Връзката важи 24 часа. Ако не сте създавали профил, не обръщайте внимание на този имейл.',
  'Choose a new password': 'Изберете нова парола',
  'Someone asked to reset the password of your Mud to Marble account.': 'Някой поиска нова парола за профила ви в „От кал до мрамор“.',
  'The link works once, for 1 hour. If this was not you, ignore this email and your password stays the same.': 'Връзката важи веднъж, в рамките на 1 час. Ако не сте били вие, не обръщайте внимание на този имейл и паролата ви ще остане същата.',
  'Your email was changed': 'Имейлът ви е сменен',
  'Your Mud to Marble account now uses a different email address, so this one no longer signs in. If this was not you, someone else knows your password.': 'Профилът ви в „От кал до мрамор“ вече е с друг имейл адрес и с този не може да се влиза. Ако не сте били вие, някой друг знае паролата ви.',
  // Confirmation of a withdrawal
  'Your withdrawal is confirmed': 'Отказът ви от договора е потвърден',
  'You have withdrawn from a purchase in Mud to Marble. This is what we received:': 'Отказахте се от договора за покупка в „От кал до мрамор“. Ето какво получихме:',
  'Name: {0}': 'Име: {0}',
  'Purchase: {0}, {1} diamonds, bought on {2}': 'Покупка: {0}, {1} диаманта, купени на {2}',
  'Order: {0}': 'Поръчка: {0}',
  'Withdrawn: {0} diamonds': 'Върнати: {0} диаманта',
  'Withdrawn: {0} diamonds. The other {1} had been spent': 'Върнати: {0} диаманта. Останалите {1} вече бяха похарчени',
  'Received: {0} at {1} UTC': 'Получено: {0} в {1} UTC',
  'Refund: {0}': 'Възстановена сума: {0}',
  'none, because this was a test purchase and nothing was charged': 'няма, защото покупката беше пробна и нищо не е таксувано',
  'the price of {0} of {1} diamonds, to the card or account you paid with, within 14 days': 'цената на {0} от {1} диаманта, по картата или сметката, с която сте платили, в срок до 14 дни',
  '{0}, to the card or account you paid with. Banks usually need 5 to 10 business days': '{0}, по картата или сметката, с която сте платили. Обикновено на банките са нужни от 5 до 10 работни дни',
  'The diamonds have left your city. If anything here is wrong, write to {0}.': 'Диамантите вече не са в града ви. Ако нещо тук не е вярно, пишете на {0}.',
  // The payment page
  '{0}, {1} diamonds': '{0}, {1} диаманта',
  'Diamonds are added to your city at once and can only be used in Mud to Marble.': 'Диамантите се добавят в града ви веднага и могат да се използват само в „От кал до мрамор“.',
  'Mud to Marble: {0}': 'От кал до мрамор: {0}',
  // Link previews
  '{0}’s {1} city': 'Градът на {0}, {1}',
  'A {0} city': '{0}: ела да видиш този град',
  'Look around the city, then start your own.': 'Разгледай града, после започни свой.',
};

/** Translates for one request, because the same Worker answers players of both languages at once. */
export const textsIn = (bg: boolean) => (text: string, ...values: Value[]) => fill((bg && (SERVER_TEXTS[text] ?? TEXTS[text])) || text, values);

/** The game says in a header which language its page is in. */
export const isBulgarian = (req: Request) => req.headers.get('x-lang') === 'bg';

/** The address of the Bulgarian game's own, once BG_SITE names one. Until then it lives at /bg on the English one. */
export const bgSite = (env: Env) => (env.BG_SITE ? new URL(env.BG_SITE).origin : '');
export const onBgSite = (url: URL, env: Env) => !!env.BG_SITE && url.host === new URL(env.BG_SITE).host;

/** Where emails and the payment page lead back to. */
export function homeOf(req: Request, env: Env): string {
  const url = new URL(req.url);
  return onBgSite(url, env) ? bgSite(env) : isBulgarian(req) ? `${url.origin}/bg` : url.origin;
}
