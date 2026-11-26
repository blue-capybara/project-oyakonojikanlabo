/**
 * お問い合わせフォーム（/contact）。項目・必須・入力チェック・送信先は現行の ContactForm.tsx と同じです（処理は lib/contact/submit.ts）。
 * 現行との違いは表示だけです：1列の配置、エラーを項目の近くに表示、種別は標準のセレクト、結果は画面内に表示。
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PRIVACY_POLICY_PATH } from '../../config/site';
import {
  FIELD_ORDER,
  INQUIRY_TYPES,
  MAX_FILES,
  MAX_MESSAGE_LENGTH,
  MAX_TOTAL_SIZE,
  checkAttachments,
  submitContact,
  validateContact,
  type ContactErrors,
  type ContactField,
} from '../../lib/contact/submit';

interface Attachment {
  file: File;
  preview: string;
}
type Status = 'idle' | 'sending' | 'sent' | 'failed';

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

const ids = (...values: Array<string | false | null | undefined>) =>
  values.filter(Boolean).join(' ') || undefined;

const Badge = ({ required }: { required: boolean }) => (
  <span className={`field__badge${required ? ' field__badge--required' : ''}`}>
    {required ? '必須' : '任意'}
  </span>
);

const ContactForm = () => {
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [fileError, setFileError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [messageLength, setMessageLength] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const sendingRef = useRef(false);
  const statusRef = useRef<HTMLParagraphElement>(null);

  // 読み込み前（静的HTMLのみ）の送信を防ぐため、送信ボタンは準備ができてから有効にします
  useEffect(() => setReady(true), []);
  useEffect(() => {
    if (status === 'sent' || status === 'failed') statusRef.current?.focus();
  }, [status]);

  const clearError = (field: ContactField) =>
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const { images, error } = checkAttachments(
      attachments.map((item) => item.file),
      Array.from(list),
    );
    setFileError(error);
    if (images.length)
      setAttachments((current) => [
        ...current,
        ...images.map((file) => ({ file, preview: URL.createObjectURL(file) })),
      ]);
  };

  const removeFile = (index: number) => {
    setAttachments((current) => {
      URL.revokeObjectURL(current[index].preview);
      return current.filter((_, i) => i !== index);
    });
    setFileError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sendingRef.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? '');
    const values = {
      name: text('name'),
      email: text('email'),
      phone: text('phone'),
      inquiry_type: text('inquiry_type'),
      message: text('message'),
    };
    const email = form.elements.namedItem('email') as HTMLInputElement;
    const nextErrors = validateContact(
      values,
      data.get('privacy_policy') !== null,
      email.validity.typeMismatch,
    );
    setErrors(nextErrors);
    const first = FIELD_ORDER.find((field) => nextErrors[field]);
    if (first) {
      setStatus('idle');
      (form.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }
    sendingRef.current = true;
    setStatus('sending');
    try {
      await submitContact(
        values,
        attachments.map((item) => item.file),
      );
      // 現行の contact_submit イベントを引き継ぎます（本番のGTMがあるときだけ送られます）
      window.dataLayer?.push({ event: 'contact_submit', inquiry_type: values.inquiry_type });
      form.reset();
      attachments.forEach((item) => URL.revokeObjectURL(item.preview));
      setAttachments([]);
      setMessageLength(0);
      setFileError(null);
      setStatus('sent');
    } catch (error) {
      console.error(error);
      setStatus('failed');
    } finally {
      sendingRef.current = false;
    }
  };

  const totalSize = attachments.reduce((sum, item) => sum + item.file.size, 0);
  const field = (name: ContactField) => ({
    'aria-invalid': errors[name] ? true : undefined,
    onChange: () => clearError(name),
  });
  const errorText = (name: ContactField) =>
    errors[name] && (
      <p className="field__error" id={`contact-${name}-error`}>
        {errors[name]}
      </p>
    );

  return (
    <form
      className="contact-form"
      noValidate
      onSubmit={handleSubmit}
      aria-busy={status === 'sending'}
    >
      <div className="field">
        <label className="field__label" htmlFor="contact-name">
          お名前
          <Badge required />
        </label>
        <input
          className="field__input"
          id="contact-name"
          name="name"
          type="text"
          autoComplete="name"
          placeholder="山田 花子"
          aria-describedby={ids(errors.name && 'contact-name-error')}
          {...field('name')}
        />
        {errorText('name')}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="contact-email">
          メールアドレス
          <Badge required />
        </label>
        <input
          className="field__input"
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="example@email.com"
          aria-describedby={ids(errors.email && 'contact-email-error')}
          {...field('email')}
        />
        {errorText('email')}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="contact-phone">
          電話番号
          <Badge required />
        </label>
        <input
          className="field__input"
          id="contact-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="090-1234-5678"
          aria-describedby={ids(errors.phone && 'contact-phone-error')}
          {...field('phone')}
        />
        {errorText('phone')}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="contact-inquiry_type">
          お問い合わせ種別
          <Badge required />
        </label>
        <select
          className="field__input field__select"
          id="contact-inquiry_type"
          name="inquiry_type"
          defaultValue=""
          aria-describedby={ids(errors.inquiry_type && 'contact-inquiry_type-error')}
          {...field('inquiry_type')}
        >
          <option value="">選択してください</option>
          {INQUIRY_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
        {errorText('inquiry_type')}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="contact-message">
          お問い合わせ内容
          <Badge required />
        </label>
        <p className="field__hint" id="contact-message-hint">
          {MAX_MESSAGE_LENGTH}文字以内（
          <span className={messageLength > MAX_MESSAGE_LENGTH ? 'is-over' : undefined}>
            現在{messageLength}文字
          </span>
          ）
        </p>
        <textarea
          className="field__input field__textarea"
          id="contact-message"
          name="message"
          rows={8}
          placeholder="お問い合わせ内容を詳しくご記入ください"
          aria-describedby={ids('contact-message-hint', errors.message && 'contact-message-error')}
          aria-invalid={errors.message ? true : undefined}
          onChange={(event) => {
            setMessageLength(event.target.value.length);
            clearError('message');
          }}
        />
        {errorText('message')}
      </div>

      <div className="field">
        <label className="field__label" htmlFor="contact-attachments">
          画像添付
          <Badge required={false} />
        </label>
        <input
          className="visually-hidden"
          id="contact-attachments"
          type="file"
          multiple
          accept="image/*"
          aria-describedby={ids(
            'contact-attachments-hint',
            fileError && 'contact-attachments-error',
          )}
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = ''; // 削除した画像を選び直せるようにします
          }}
        />
        <label
          className={`dropzone${dragging ? ' is-dragging' : ''}`}
          htmlFor="contact-attachments"
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addFiles(event.dataTransfer.files);
          }}
        >
          <span className="dropzone__main">
            ファイルをドラッグ&amp;ドロップまたはクリックして選択
          </span>
          <span className="dropzone__sub" id="contact-attachments-hint">
            最大{MAX_FILES}枚まで、合計5MBまで（JPG、PNG、GIF対応）
          </span>
        </label>
        {fileError && (
          <p className="field__error" id="contact-attachments-error" role="alert">
            {fileError}
          </p>
        )}
        <p className="field__hint">使用容量: {(totalSize / (1024 * 1024)).toFixed(2)}MB / 5MB</p>
        <div className="usage" aria-hidden="true">
          <span style={{ width: `${Math.min(100, (totalSize / MAX_TOTAL_SIZE) * 100)}%` }} />
        </div>
        {attachments.length > 0 && (
          <ul className="previews" aria-label="添付する画像">
            {attachments.map((item, index) => (
              <li key={item.preview}>
                <img src={item.preview} alt={`添付画像${index + 1}：${item.file.name}`} />
                <button
                  type="button"
                  className="previews__remove"
                  onClick={() => removeFile(index)}
                  aria-label={`添付画像${index + 1}（${item.file.name}）を削除`}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="field field--consent">
        <div className="consent">
          <input
            id="contact-privacy_policy"
            name="privacy_policy"
            type="checkbox"
            aria-describedby={ids(errors.privacy_policy && 'contact-privacy_policy-error')}
            {...field('privacy_policy')}
          />
          <label htmlFor="contact-privacy_policy">
            <a href={PRIVACY_POLICY_PATH} target="_blank" rel="noopener">
              プライバシーポリシー<span className="visually-hidden">（新しいタブで開きます）</span>
            </a>
            に同意します
            <Badge required />
          </label>
        </div>
        {errorText('privacy_policy')}
      </div>

      <div className="contact-form__submit">
        <button type="submit" className="submit-button" disabled={!ready || status === 'sending'}>
          {status === 'sending' ? '送信中…' : '送信する'}
        </button>
        {status === 'sent' && (
          <p className="form-status form-status--done" role="status" tabIndex={-1} ref={statusRef}>
            お問い合わせを受け付けました。担当者からの返信をお待ちください。
          </p>
        )}
        {status === 'failed' && (
          <p className="form-status form-status--error" role="alert" tabIndex={-1} ref={statusRef}>
            送信に失敗しました。時間をおいて再度お試しください。
          </p>
        )}
      </div>
    </form>
  );
};

export default ContactForm;
