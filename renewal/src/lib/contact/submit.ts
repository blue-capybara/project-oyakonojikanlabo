/**
 * お問い合わせの入力チェックと送信。現行の src/components/ContactForm/ContactForm.tsx の仕様をそのまま移しています。
 * 送信先（Supabase Storage・Function send-mail）、送信データ、上限値を変えるときは、現行側と supabase/functions/send-mail も合わせて確認してください。
 */
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../../config/site.ts';

// value は管理通知メールの宛先を振り分けるキーです（supabase/functions/send-mail の宛先・表示名と一致させる）
export const INQUIRY_TYPES = [
  { value: 'book_art_event', label: '絵本アート系イベントを掲載したい' },
  { value: 'product', label: '商品のことを聞きたい' },
  { value: 'product_defect', label: '商品の不良について' },
  { value: 'wholesale', label: '卸売りについて' },
  { value: 'pico', label: 'PICO豊中について' },
  { value: 'media', label: '取材、メディア関係のご相談' },
  { value: 'other', label: 'その他ご相談' },
] as const;

export const MAX_FILES = 5;
export const MAX_TOTAL_SIZE = 5 * 1024 * 1024;
export const MAX_MESSAGE_LENGTH = 500;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BUCKET = 'contact-attachments';

export interface ContactValues {
  name: string;
  email: string;
  phone: string;
  inquiry_type: string;
  message: string;
}
export type ContactField = keyof ContactValues | 'privacy_policy';
export type ContactErrors = Partial<Record<ContactField, string>>;

/** 画面の並び順。最初のエラーの項目へフォーカスを移すときに使います */
export const FIELD_ORDER: ContactField[] = [
  'name',
  'email',
  'phone',
  'inquiry_type',
  'message',
  'privacy_policy',
];

/**
 * 現行と同じ条件（必須・メール形式・500文字以内）で項目ごとのエラーを返します。
 * emailTypeMismatch は入力欄（type="email"）の標準の形式チェックの結果です（現行はブラウザーの検証も通していたため）。
 */
export const validateContact = (
  values: ContactValues,
  agreed: boolean,
  emailTypeMismatch = false,
): ContactErrors => {
  const errors: ContactErrors = {};
  if (!values.name) errors.name = 'お名前を入力してください。';
  if (!values.email) errors.email = 'メールアドレスを入力してください。';
  else if (emailTypeMismatch || !EMAIL_PATTERN.test(values.email))
    errors.email = 'メールアドレスの形式が正しくありません。';
  if (!values.phone) errors.phone = '電話番号を入力してください。';
  if (!INQUIRY_TYPES.some((type) => type.value === values.inquiry_type))
    errors.inquiry_type = 'お問い合わせ種別を選択してください。';
  if (!values.message) errors.message = 'お問い合わせ内容を入力してください。';
  else if (values.message.length > MAX_MESSAGE_LENGTH)
    errors.message = 'メッセージは500文字以内で入力してください。';
  if (!agreed) errors.privacy_policy = 'プライバシーポリシーへの同意が必要です。';
  return errors;
};

/** 画像の追加を確かめ、追加できない理由（なければ null）を返します。画像以外のファイルは現行と同じく黙って除きます。 */
export const checkAttachments = (current: File[], added: File[]) => {
  const images = added.filter((file) => file.type.startsWith('image/'));
  if (current.length + images.length > MAX_FILES)
    return { images: [], error: `最大${MAX_FILES}枚までアップロードできます` };
  const total = [...current, ...images].reduce((sum, file) => sum + file.size, 0);
  if (total > MAX_TOTAL_SIZE) return { images: [], error: '合計ファイルサイズが5MBを超えています' };
  return { images, error: null };
};

/** 現行の @supabase/supabase-js（2.52）の storage.from(bucket).upload(path, file) と同じ要求を送り、公開URLを返します。 */
const uploadAttachment = async (doFetch: typeof fetch, path: string, file: File) => {
  const body = new FormData();
  body.append('cacheControl', '3600');
  body.append('', file);
  const response = await doFetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'x-upsert': 'false',
    },
    body,
  });
  if (!response.ok)
    throw new Error(`添付画像のアップロードに失敗しました（HTTP ${response.status}）`);
  return encodeURI(`${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`);
};

/** 画像をアップロードしてから send-mail を1回だけ呼びます（現行と同じ順序・同じ送信データ）。失敗時は例外を投げます。 */
export const submitContact = async (
  values: ContactValues,
  files: File[],
  {
    doFetch = fetch,
    requestId = crypto.randomUUID(),
    now = new Date(),
  }: { doFetch?: typeof fetch; requestId?: string; now?: Date } = {},
) => {
  const uploadBasePath = `contact-attachments/${now.toISOString().slice(0, 10)}/${requestId}`;
  const imageUrls: string[] = [];
  for (const [index, file] of files.entries()) {
    imageUrls.push(
      await uploadAttachment(doFetch, `${uploadBasePath}/${index + 1}_${file.name}`, file),
    );
  }
  const response = await doFetch(`${SUPABASE_URL}/functions/v1/send-mail`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    body: JSON.stringify({ requestId, ...values, image_urls: imageUrls }),
  });
  if (!response.ok) throw new Error(`お問い合わせの送信に失敗しました（HTTP ${response.status}）`);
};
