<?php
/**
 * Comment enhancements: pinned comment sorting, author badge, and reply email notifications.
 * Preserves legacy Argon comment meta keys (`pinned`, `enable_mailnotice`).
 */

if (!defined('ABSPATH')) {
	exit;
}

/**
 * Sort pinned top-level comments to the top while preserving chronological order among peers.
 *
 * @param WP_Comment[] $comments
 * @return WP_Comment[]
 */
function liquid_glass_sort_pinned_comments(array $comments): array {
	$roots = $replies = array();
	foreach ($comments as $comment) {
		if ((int) $comment->comment_parent === 0) {
			$roots[] = $comment;
		} else {
			$replies[] = $comment;
		}
	}
	$newest_first = is_page_template('msgboard.php') || get_option('comment_order') === 'desc';
	usort($roots, static function (WP_Comment $a, WP_Comment $b) use ($newest_first): int {
		$ap = get_comment_meta((int) $a->comment_ID, 'pinned', true) === 'true' ? 1 : 0;
		$bp = get_comment_meta((int) $b->comment_ID, 'pinned', true) === 'true' ? 1 : 0;
		if ($ap !== $bp) {
			return $bp <=> $ap;
		}
		$order = strcmp((string) $a->comment_date_gmt, (string) $b->comment_date_gmt);
		// The guestbook reads newest first (its form sits on top); pinned messages still lead.
		return $newest_first ? -$order : $order;
	});
	return array_merge($roots, $replies);
}
add_filter('comments_array', 'liquid_glass_sort_pinned_comments', 20);

/**
 * Save reply email notification opt-in when a comment is posted.
 */
function liquid_glass_save_comment_mailnotice(int $comment_id): void {
	$enabled = isset($_POST['comment_post_mailnotice']) && $_POST['comment_post_mailnotice'] === 'true';
	update_comment_meta($comment_id, 'enable_mailnotice', $enabled ? 'true' : 'false');
}
add_action('comment_post', 'liquid_glass_save_comment_mailnotice', 10, 1);

/**
 * Generate an HMAC token for one-click unsubscribe links.
 */
function liquid_glass_unsub_token(int $comment_id): string {
	return hash_hmac('sha256', 'lg_unsub_' . $comment_id, wp_salt('nonce'));
}

/**
 * Send email notification to parent comment author when a reply is approved.
 */
function liquid_glass_notify_parent_on_reply(int $comment_id, $comment_approved): void {
	if ($comment_approved !== 1 && $comment_approved !== '1' && $comment_approved !== 'approve') {
		return;
	}
	$comment = get_comment($comment_id);
	if (!$comment || (int) $comment->comment_parent === 0) {
		return;
	}
	$parent = get_comment((int) $comment->comment_parent);
	if (!$parent || empty($parent->comment_author_email)) {
		return;
	}
	if (get_comment_meta((int) $parent->comment_ID, 'enable_mailnotice', true) !== 'true') {
		return;
	}
	if (strcasecmp((string) $parent->comment_author_email, (string) $comment->comment_author_email) === 0) {
		return;
	}
	if (get_comment_meta($comment_id, 'lg_mailnotice_sent', true) === '1') {
		return;
	}

	$post      = get_post((int) $comment->comment_post_ID);
	$site_name = wp_specialchars_decode(get_bloginfo('name'), ENT_QUOTES);
	$post_name = $post ? wp_specialchars_decode(get_the_title($post), ENT_QUOTES) : $site_name;
	$link      = get_comment_link($comment);
	$unsub_url = add_query_arg(
		array(
			'lg_unsub_comment' => (int) $parent->comment_ID,
			'token'            => liquid_glass_unsub_token((int) $parent->comment_ID),
		),
		home_url('/')
	);

	/* translators: 1: site name, 2: post title */
	$subject = sprintf(__('[%1$s] New reply on "%2$s"', 'liquid-glass'), $site_name, $post_name);
	$message = sprintf(
		/* translators: 1: parent author, 2: reply author, 3: post title, 4: reply content, 5: comment URL, 6: unsubscribe URL */
		__("Hi %1\$s,\n\n%2\$s replied to your comment on \"%3\$s\":\n\n%4\$s\n\nView reply: %5\$s\nUnsubscribe from future replies to this comment: %6\$s\n", 'liquid-glass'),
		$parent->comment_author,
		$comment->comment_author,
		$post_name,
		wp_strip_all_tags($comment->comment_content),
		$link,
		$unsub_url
	);

	if (wp_mail($parent->comment_author_email, $subject, $message)) {
		update_comment_meta($comment_id, 'lg_mailnotice_sent', '1');
	}
}
add_action('comment_post', 'liquid_glass_notify_parent_on_reply', 20, 2);
add_action('wp_set_comment_status', function (int $comment_id, string $status): void {
	if ($status === 'approve') {
		liquid_glass_notify_parent_on_reply($comment_id, 1);
	}
}, 20, 2);

/**
 * Handle one-click unsubscribe links safely.
 */
function liquid_glass_handle_comment_unsub(): void {
	if (!isset($_GET['lg_unsub_comment'], $_GET['token'])) {
		return;
	}
	$comment_id = absint($_GET['lg_unsub_comment']);
	$token      = sanitize_text_field(wp_unslash((string) $_GET['token']));
	if ($comment_id > 0 && hash_equals(liquid_glass_unsub_token($comment_id), $token)) {
		update_comment_meta($comment_id, 'enable_mailnotice', 'false');
		wp_die(
			esc_html__('You have been unsubscribed from reply notifications for this comment.', 'liquid-glass'),
			esc_html__('Unsubscribed', 'liquid-glass'),
			array('response' => 200)
		);
	}
	wp_die(
		esc_html__('Invalid or expired unsubscribe link.', 'liquid-glass'),
		esc_html__('Invalid Link', 'liquid-glass'),
		array('response' => 400)
	);
}
add_action('template_redirect', 'liquid_glass_handle_comment_unsub');

/**
 * Comment length limit in characters. 0 means no limit; users who can moderate are never limited.
 */
function liquid_glass_comment_max_length(): int {
	if (current_user_can('moderate_comments')) {
		return 0;
	}
	return max(0, min(65525, (int) lg_opt('comment_max_length', '1000')));
}

// Core checks the database byte limit separately. Count Unicode code points like the form.
function liquid_glass_comment_too_long(string $content): bool {
	$max = liquid_glass_comment_max_length();
	return $max > 0 && mb_strlen($content, 'UTF-8') > $max;
}

add_filter('pre_comment_approved', function ($approved, array $data) {
	$rest = function_exists('wp_is_rest_endpoint') ? wp_is_rest_endpoint() : (defined('REST_REQUEST') && REST_REQUEST);
	if (!$rest && !is_wp_error($approved) && liquid_glass_comment_too_long(wp_unslash($data['comment_content'] ?? ''))) {
		return new WP_Error('comment_content_column_length', __('Your comment is too long.', 'liquid-glass'), 400);
	}
	return $approved;
}, 10, 2);

// REST passes unslashed data and can skip wp_allow_comment().
add_filter('rest_pre_insert_comment', function ($data) {
	if (is_array($data) && liquid_glass_comment_too_long($data['comment_content'] ?? '')) {
		return new WP_Error('comment_content_column_length', __('Your comment is too long.', 'liquid-glass'), array('status' => 400));
	}
	return $data;
});

function liquid_glass_like_comment(): void {
	check_ajax_referer('lg_comment_like', 'nonce');
	$comment_id = isset($_POST['comment_id']) ? absint($_POST['comment_id']) : 0;
	$comment    = $comment_id ? get_comment($comment_id) : null;
	if (!$comment instanceof WP_Comment || $comment->comment_approved !== '1' || !liquid_glass_can_read_public_post((int) $comment->comment_post_ID)
		|| !liquid_glass_can_view_private_comment($comment_id)) {
		wp_send_json_error(array('message' => 'invalid comment'), 400);
	}
	liquid_glass_record_vote('comment', $comment_id, 'lg_likes');
}
add_action('wp_ajax_lg_like_comment', 'liquid_glass_like_comment');
add_action('wp_ajax_nopriv_lg_like_comment', 'liquid_glass_like_comment');

/**
 * "3 days ago" for recent comments, the date for older ones (the exact time stays in the
 * tooltip and the datetime attribute).
 */
function liquid_glass_comment_when(WP_Comment $comment): string {
	$ts = (int) get_comment_time('U', true, true, $comment);
	$ago = time() - $ts;
	if ($ago >= 0 && $ago < 30 * DAY_IN_SECONDS) {
		if ($ago < MINUTE_IN_SECONDS) {
			return __('Just now', 'liquid-glass');
		}
		/* translators: %s: human-readable time difference, e.g. "3 days" */
		return sprintf(__('%s ago', 'liquid-glass'), human_time_diff($ts, time()));
	}
	return get_comment_date('', $comment);
}
