<?php
/**
 * 署名付きプレビュー（CMSの ojl-series-preview.php）の追加の否定テスト。
 * WordPressを起動せず、CMSリポジトリのファイルを読み込むだけで、CMS側は変更しません。
 * 既存のCMSテスト（tests/series-preview-expiry.php）が扱う改ざん・別IDへの転用・期限切れ・
 * 12時間超・発行者の権限喪失に加え、ここでは次を確認します。
 *
 *   php tests/cms/preview-authorize.php [CMSの mu-plugins ディレクトリ]
 */
$dir = $argv[1] ?? dirname(__DIR__, 5) . '/cms-oyakonojikanlabo-jp/wp-content/mu-plugins';
if (!is_file($dir . '/ojl-series-preview.php')) {
	fwrite(STDERR, "ojl-series-preview.php が見つかりません: {$dir}\n");
	exit(2);
}
define('ABSPATH', __DIR__);
define('HOUR_IN_SECONDS', 3600);

$posts = [
	1 => (object) ['ID' => 1, 'post_type' => 'post', 'post_status' => 'draft'],
	2 => (object) ['ID' => 2, 'post_type' => 'post', 'post_status' => 'future'],
	3 => (object) ['ID' => 3, 'post_type' => 'post', 'post_status' => 'trash'],
	4 => (object) ['ID' => 4, 'post_type' => 'page', 'post_status' => 'draft'],
	5 => (object) ['ID' => 5, 'post_type' => 'ojl_series', 'post_status' => 'draft'],
	6 => (object) ['ID' => 6, 'post_type' => 'post', 'post_status' => 'publish'],
];
$editors = [7 => true, 8 => true];
function add_action(...$args) {}
function add_filter(...$args) {}
function wp_salt($scheme) { return 'test-only-preview-signing-key'; }
function get_post($id) { return $GLOBALS['posts'][$id] ?? null; }
function user_can($id, ...$args) { return !empty($GLOBALS['editors'][$id]); }
function add_query_arg($args, $url) { return $url . '?' . http_build_query($args); }
require $dir . '/ojl-series-preview.php';

$checks = 0;
function check($condition, $label) {
	if (!$condition) {
		fwrite(STDERR, '失敗: ' . $label . PHP_EOL);
		exit(1);
	}
	++$GLOBALS['checks'];
	echo '成功: ' . $label . PHP_EOL;
}
$sign = fn($payload) => base64_encode($payload) . '.' . hash_hmac('sha256', $payload, 'test-only-preview-signing-key');
$token = ojl_series_preview_token(1, 7);
[$payload, $signature] = explode('.', $token);
$claims = explode(':', base64_decode($payload));

check(ojl_series_preview_authorize(1, $token) === 7, '下書きの正しい署名は発行者IDを返す');
check(ojl_series_preview_authorize(2, ojl_series_preview_token(2, 7)) === 7, '予約投稿（future）も確認できる');
check(ojl_series_preview_authorize(6, ojl_series_preview_token(6, 7)) === 7, '公開済み記事の修正（自動保存）も確認できる');
check(ojl_series_preview_authorize(5, ojl_series_preview_token(5, 7)) === 7, '連載（ojl_series）も確認できる');

// 署名はそのままで、ペイロード（記事ID・発行者・期限）だけを書き換える
$swap_id = base64_encode('6:' . $claims[1] . ':' . $claims[2]) . '.' . $signature;
check(!ojl_series_preview_authorize(6, $swap_id), 'ペイロードの記事IDだけを差し替えた署名を拒否する');
$swap_user = base64_encode($claims[0] . ':8:' . $claims[2]) . '.' . $signature;
check(!ojl_series_preview_authorize(1, $swap_user), 'ペイロードの発行者だけを差し替えた署名を拒否する');
$extend = base64_encode($claims[0] . ':' . $claims[1] . ':' . ($claims[2] + 600)) . '.' . $signature;
check(!ojl_series_preview_authorize(1, $extend), 'ペイロードの期限だけを延長した署名を拒否する');

check(!ojl_series_preview_authorize(1, ''), '空のトークンを拒否する');
check(!ojl_series_preview_authorize(1, null), 'トークンなしを拒否する');
check(!ojl_series_preview_authorize(1, $payload), '署名部分のないトークンを拒否する');
check(!ojl_series_preview_authorize(1, $token . '.extra'), '区切りが多いトークンを拒否する');
check(!ojl_series_preview_authorize(1, '!!!.' . $signature), 'base64として不正なトークンを拒否する');
check(!ojl_series_preview_authorize(1, str_repeat('a', 257)), '長すぎるトークンを拒否する');
check(!ojl_series_preview_authorize(1, $sign('1:7')), '項目が不足した署名を拒否する');
check(!ojl_series_preview_authorize(1, strtoupper($payload) . '.' . $signature), '大文字小文字を変えたトークンを拒否する');

check(!ojl_series_preview_authorize(3, ojl_series_preview_token(3, 7)), 'ゴミ箱の記事は確認できない');
check(!ojl_series_preview_authorize(4, ojl_series_preview_token(4, 7)), '固定ページは署名付きプレビューの対象外');
check(!ojl_series_preview_authorize(99, ojl_series_preview_token(99, 7)), '存在しない記事は確認できない');
check(!ojl_series_preview_authorize(1, ojl_series_preview_token(1, 9)), '編集権限のないユーザーが発行した署名を拒否する');
unset($editors[7]);
check(!ojl_series_preview_authorize(1, $token), '発行後に権限を失った発行者の署名を拒否する');
check(ojl_series_preview_authorize(1, ojl_series_preview_token(1, 8)) === 8, '他の編集者の署名には影響しない');

echo "追加の否定テスト: {$checks}件に成功しました。" . PHP_EOL;
