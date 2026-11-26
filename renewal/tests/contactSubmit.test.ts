import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  INQUIRY_TYPES,
  checkAttachments,
  submitContact,
  validateContact,
} from '../src/lib/contact/submit.ts';

const valid = {
  name: '山田 花子',
  email: 'hanako@example.com',
  phone: '090-1234-5678',
  inquiry_type: 'product',
  message: '質問です',
};

test('問い合わせ種別は現行のフォームと送信先（send-mail）の対応表と同じ', () => {
  const current = readFileSync(
    new URL('../../src/components/ContactForm/ContactForm.tsx', import.meta.url),
    'utf8',
  );
  const currentTypes = [...current.matchAll(/\{ value: '([a-z_]+)', label: '([^']+)' \}/g)].map(
    (match) => ({ value: match[1], label: match[2] }),
  );
  assert.deepEqual(INQUIRY_TYPES, currentTypes);
  const sendMail = readFileSync(
    new URL('../../supabase/functions/send-mail/index.ts', import.meta.url),
    'utf8',
  );
  for (const type of INQUIRY_TYPES)
    assert.ok(sendMail.includes(`${type.value}: "${type.label}"`), type.value);
});

test('必須・メール形式・500文字以内を現行と同じ条件で確かめる', () => {
  assert.deepEqual(validateContact(valid, true), {});
  assert.deepEqual(
    Object.keys(
      validateContact({ name: '', email: '', phone: '', inquiry_type: '', message: '' }, false),
    ),
    ['name', 'email', 'phone', 'inquiry_type', 'message', 'privacy_policy'],
  );
  assert.equal(
    validateContact({ ...valid, email: 'hanako@example' }, true).email,
    'メールアドレスの形式が正しくありません。',
  );
  assert.equal(
    validateContact({ ...valid, email: 'a,b@example.com' }, true, true).email,
    'メールアドレスの形式が正しくありません。',
  );
  assert.deepEqual(validateContact({ ...valid, message: 'あ'.repeat(500) }, true), {});
  assert.equal(
    validateContact({ ...valid, message: 'あ'.repeat(501) }, true).message,
    'メッセージは500文字以内で入力してください。',
  );
});

test('画像は最大5枚・合計5MBまで。画像以外は除く', () => {
  const image = (size: number, type = 'image/png') =>
    new File([new Uint8Array(size)], 'a.png', { type });
  assert.deepEqual(
    checkAttachments([], [image(10), image(10, 'application/pdf')]).images.length,
    1,
  );
  assert.equal(
    checkAttachments([image(1), image(1), image(1)], [image(1), image(1), image(1)]).error,
    '最大5枚までアップロードできます',
  );
  assert.equal(
    checkAttachments([image(3 * 1024 * 1024)], [image(2 * 1024 * 1024 + 1)]).error,
    '合計ファイルサイズが5MBを超えています',
  );
  assert.equal(checkAttachments([image(3 * 1024 * 1024)], [image(2 * 1024 * 1024)]).error, null);
});

test('画像をアップロードしてから send-mail を1回だけ、現行と同じ形式で呼ぶ（通信は模擬）', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const doFetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response('{}', { status: 200 });
  }) as unknown as typeof fetch;
  const file = new File([new Uint8Array(4)], '写真 1.png', { type: 'image/png' });
  await submitContact(valid, [file], {
    doFetch,
    requestId: 'req-1',
    now: new Date('2026-11-27T01:00:00Z'),
  });

  assert.equal(calls.length, 2);
  const base = 'https://glwdbzwocxbezhzcegkt.supabase.co';
  assert.equal(
    calls[0].url,
    `${base}/storage/v1/object/contact-attachments/contact-attachments/2026-11-27/req-1/1_写真 1.png`,
  );
  const uploadHeaders = calls[0].init.headers as Record<string, string>;
  assert.equal(uploadHeaders['x-upsert'], 'false');
  assert.match(uploadHeaders.Authorization, /^Bearer eyJ/);
  const form = calls[0].init.body as FormData;
  assert.equal(form.get('cacheControl'), '3600');
  assert.equal((form.get('') as File).name, '写真 1.png');

  assert.equal(calls[1].url, `${base}/functions/v1/send-mail`);
  assert.equal(calls[1].init.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), {
    requestId: 'req-1',
    ...valid,
    image_urls: [
      encodeURI(
        `${base}/storage/v1/object/public/contact-attachments/contact-attachments/2026-11-27/req-1/1_写真 1.png`,
      ),
    ],
  });
});

test('アップロードか send-mail が失敗したら例外にし、失敗後は send-mail を呼ばない', async () => {
  const urls: string[] = [];
  const failing = (status: (url: string) => number) =>
    (async (url: string) => {
      urls.push(url);
      return new Response('{}', { status: status(url) });
    }) as unknown as typeof fetch;
  const file = new File([new Uint8Array(4)], 'a.png', { type: 'image/png' });
  await assert.rejects(
    submitContact(valid, [file], {
      doFetch: failing((url) => (url.includes('/storage/') ? 400 : 200)),
    }),
  );
  assert.ok(!urls.some((url) => url.includes('send-mail')));
  await assert.rejects(submitContact(valid, [], { doFetch: failing(() => 500) }));
});
