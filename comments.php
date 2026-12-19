<?php
/**
 * Clean native WordPress comments template with pinned/author badges,
 * emoji & kaomoji picker, and reply email notification opt-in.
 */

if (!defined('ABSPATH')) {
	exit;
}

if (post_password_required()) {
	return;
}

if (!function_exists('liquid_glass_comment_item')) {
	function liquid_glass_comment_item($comment, $args, $depth): void {
		if (!liquid_glass_can_view_private_comment((int) $comment->comment_ID)) {
			return;
		}
		$tag       = ($args['style'] === 'div') ? 'div' : 'li';
		$post      = get_post((int) $comment->comment_post_ID);
		$is_author = $post && (int) $comment->user_id > 0 && (int) $comment->user_id === (int) $post->post_author;
		$is_pinned = get_comment_meta((int) $comment->comment_ID, 'pinned', true) === 'true';
		?>
		<<?php echo $tag; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?> id="comment-<?php comment_ID(); ?>" <?php comment_class('lg-comment' . ($is_pinned ? ' is-pinned' : '') . ($is_author ? ' is-by-author' : ''), $comment); ?>>
			<article id="div-comment-<?php comment_ID(); ?>" class="lg-comment__body">
				<?php echo get_avatar($comment, 80, '', '', array('class' => 'lg-comment__avatar', 'width' => 40, 'height' => 40)); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
				<div class="lg-comment__main">
					<header class="lg-comment__head">
						<span class="lg-comment__author"><?php echo get_comment_author_link($comment); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></span>
						<?php if ($is_author) : ?>
							<span class="lg-badge lg-badge--accent"><?php esc_html_e('Author', 'liquid-glass'); ?></span>
						<?php endif; ?>
						<?php if ($is_pinned) : ?>
							<span class="lg-badge lg-badge--pinned"><?php esc_html_e('Pinned', 'liquid-glass'); ?></span>
						<?php endif; ?>
						<a class="lg-comment__time" href="<?php echo esc_url(get_comment_link($comment, $args)); ?>" data-lg-cursor="highlight" data-lg-cursor-magnet="0">
							<time datetime="<?php echo esc_attr(get_comment_time('c', false, true, $comment)); ?>" title="<?php echo esc_attr(get_comment_date('', $comment) . ' ' . get_comment_time('', false, true, $comment)); ?>"><?php echo esc_html(liquid_glass_comment_when($comment)); ?></time>
						</a>
					</header>

					<div class="lg-comment__bubble">
						<?php if ($comment->comment_approved === '0') : ?>
							<p class="lg-comment__pending"><?php esc_html_e('Your comment is awaiting moderation.', 'liquid-glass'); ?></p>
						<?php endif; ?>
						<div class="lg-prose lg-comment__content" data-lg-foldable>
							<?php comment_text(); ?>
						</div>
					</div>

					<?php if ($comment->comment_approved === '1') :
						$likes = (int) get_comment_meta((int) $comment->comment_ID, 'lg_likes', true);
						?>
						<div class="lg-comment__actions">
							<button type="button" class="lg-comment__like" data-like-comment="<?php echo esc_attr((string) $comment->comment_ID); ?>" aria-pressed="false"
								data-label-template="<?php echo esc_attr__('Heart (%d)', 'liquid-glass'); ?>"
								data-error-text="<?php echo esc_attr__('Could not record your like. Please try again.', 'liquid-glass'); ?>"
								aria-label="<?php echo esc_attr(sprintf(__('Heart (%d)', 'liquid-glass'), $likes)); ?>" data-lg-cursor="highlight">
								<?php echo liquid_glass_icon('heart'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
								<span class="lg-comment__like-count"><?php echo $likes > 0 ? esc_html((string) $likes) : ''; ?></span>
							</button>
							<?php
							comment_reply_link(array_merge($args, array(
								'add_below' => 'div-comment',
								'depth'     => $depth,
								'max_depth' => $args['max_depth'],
								'before'    => '',
								'after'     => '',
							)));
							?>
						</div>
					<?php endif; ?>
				</div>
			</article>
		<?php
	}
}
?>

<?php
// The guestbook is a place to write, so its form comes first and the newest messages follow;
// on articles the discussion is read first and the form sits underneath.
$lg_guestbook = is_page_template('msgboard.php');
ob_start();
	$commenter = wp_get_current_commenter();
	$req       = (bool) get_option('require_name_email');
	$req_attr  = $req ? ' required aria-required="true"' : '';

	$emojis = array(
		'✨', '❤️', '🔥', '😂', '🥹', '😭', '🥰', '👍', '👏', '🎉', '🙏', '🤔', '😎', '🫶', '☕', '🌙',
		'(❁´◡`❁)', '(｡•̀ᴗ-)✧', '(๑•̀ㅂ•́)و✧', '(つ´ω`)つ', '(´；ω；`)', 'Σ(っ °Д °;)っ',
	);
	$emoji_buttons = '';
	foreach ($emojis as $em) {
		$emoji_buttons .= '<button type="button" class="lg-emoji-item" data-emoji-insert="' . esc_attr($em) . '" data-lg-cursor="highlight">' . esc_html($em) . '</button>';
	}

	$max_len   = function_exists('liquid_glass_comment_max_length') ? liquid_glass_comment_max_length() : 0;
	$len_attr  = $max_len > 0 ? ' data-maxchars="' . $max_len . '" aria-describedby="lg-comment-count"' : '';
	$len_count = $max_len > 0
		? '<p id="lg-comment-count" class="lg-comment-form__count" data-comment-count data-max="' . $max_len . '" data-too-long="'
			/* translators: %s: number of characters over the limit. */
			. esc_attr__('This comment is %s characters too long.', 'liquid-glass') . '">'
			/* translators: 1: characters typed, 2: character limit. */
			. esc_html(sprintf(__('%1$s / %2$s', 'liquid-glass'), '0', number_format_i18n($max_len))) . '</p>'
		: '';

	$prompts = array(
		__('Say something nice…', 'liquid-glass'),
		__('What did you think? 💭', 'liquid-glass'),
		__('Just passing by? Say hi 👋', 'liquid-glass'),
		__('Leave a footprint here 👣', 'liquid-glass'),
		__('Questions, thoughts, a kaomoji — all welcome (｡•̀ᴗ-)✧', 'liquid-glass'),
	);
	$prompt = $prompts[array_rand($prompts)];

	$comment_field = '<div class="lg-comment-form__field lg-comment-form__field--message">'
		. '<div class="lg-comment-form__label-row">'
		. '<label for="comment">' . esc_html__('Comment', 'liquid-glass') . '</label>'
		. '<div class="lg-emoji-wrap">'
		. '<button type="button" class="lg-pill lg-emoji-toggle" data-emoji-toggle aria-expanded="false" aria-controls="lg-emoji-panel" data-lg-cursor="highlight">'
		. liquid_glass_icon('smile') . '<span>' . esc_html__('Emoji', 'liquid-glass') . '</span></button>'
		. '<div id="lg-emoji-panel" class="lg-emoji-panel lg-glass" data-emoji-panel hidden>' . $emoji_buttons . '</div>'
		. '</div></div>'
		. '<textarea id="comment" name="comment" class="lg-field" rows="4" required placeholder="' . esc_attr($prompt) . '"' . $len_attr . '></textarea>'
		. $len_count
		. '</div>'
		. '<label class="lg-comment-form__optin" data-lg-cursor="off">'
		. '<input type="checkbox" name="comment_post_mailnotice" value="true" />'
		. '<span>' . esc_html__('Notify me by email when someone replies', 'liquid-glass') . '</span>'
		. '</label>';

	comment_form(array(
		'class_form'           => 'comment-form lg-comment-form',
		'title_reply'          => $lg_guestbook ? __('Write a message', 'liquid-glass') : __('Leave a reply', 'liquid-glass'),
		'title_reply_before'   => '<h3 id="reply-title" class="lg-comments__reply-title">',
		'title_reply_after'    => '</h3>',
		'comment_notes_before' => '<p class="lg-comment-form__note">' . esc_html__('Your email address will not be published.', 'liquid-glass') . '</p>',
		'comment_field'        => $comment_field,
		'fields'               => array(
			'author' => '<p class="lg-comment-form__field lg-comment-form__field--id"><label for="author">' . esc_html__('Name', 'liquid-glass') . ($req ? ' *' : '') . '</label><input id="author" name="author" type="text" class="lg-field" value="' . esc_attr($commenter['comment_author']) . '"' . $req_attr . ' /></p>',
			'email'  => '<p class="lg-comment-form__field lg-comment-form__field--id"><label for="email">' . esc_html__('Email', 'liquid-glass') . ($req ? ' *' : '') . '</label><input id="email" name="email" type="email" class="lg-field" value="' . esc_attr($commenter['comment_author_email']) . '"' . $req_attr . ' /></p>',
			'url'    => '<p class="lg-comment-form__field lg-comment-form__field--id"><label for="url">' . esc_html__('Website', 'liquid-glass') . '</label><input id="url" name="url" type="url" class="lg-field" value="' . esc_attr($commenter['comment_author_url']) . '" /></p>',
		),
		'class_submit'         => 'lg-btn lg-btn--accent',
		'label_submit'         => __('Post Comment', 'liquid-glass'),
	));
$lg_form_html = (string) ob_get_clean();
?>
<section id="comments" class="lg-card lg-glass lg-comments<?php echo $lg_guestbook ? ' lg-comments--guestbook' : ''; ?>" data-lg-refract>
	<?php if ($lg_guestbook && comments_open()) {
		echo $lg_form_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		$lg_form_html = '';
	} ?>
	<?php if (!have_comments() && comments_open()) : ?>
		<div class="lg-comments__empty">
			<span class="lg-comments__empty-icon" aria-hidden="true">💬</span>
			<p class="lg-comments__empty-title"><?php echo esc_html($lg_guestbook ? __('The guestbook is waiting for its first message', 'liquid-glass') : __('No comments yet', 'liquid-glass')); ?></p>
			<p class="lg-comments__empty-text"><?php esc_html_e('Be the first to say something — the first one is always remembered ✨', 'liquid-glass'); ?></p>
		</div>
	<?php endif; ?>

	<?php if (have_comments()) : ?>
		<h2 class="lg-comments__title">
			<?php
			$count = get_comments_number();
			/* translators: %s: comment count */
			echo esc_html(sprintf(_n('%s Comment', '%s Comments', $count, 'liquid-glass'), number_format_i18n($count)));
			?>
		</h2>

		<ol class="lg-comment-list">
			<?php
			wp_list_comments(array(
				'style'             => 'ol',
				'short_ping'        => true,
				'reverse_top_level' => false, // The pinned sort already applies the requested order.
				'callback'          => 'liquid_glass_comment_item',
			));
			?>
		</ol>

		<?php if (get_comment_pages_count() > 1 && get_option('page_comments')) : ?>
			<nav class="lg-comment-nav" aria-label="<?php esc_attr_e('Comment navigation', 'liquid-glass'); ?>">
				<div class="lg-comment-nav__prev"><?php previous_comments_link('&larr; ' . __('Older comments', 'liquid-glass')); ?></div>
				<div class="lg-comment-nav__next"><?php next_comments_link(__('Newer comments', 'liquid-glass') . ' &rarr;'); ?></div>
			</nav>
		<?php endif; ?>
	<?php endif; ?>

	<?php if (!comments_open() && get_comments_number() > 0 && post_type_supports(get_post_type(), 'comments')) : ?>
		<p class="lg-comments__closed"><?php esc_html_e('Comments are closed.', 'liquid-glass'); ?></p>
	<?php endif; ?>

	<?php echo $lg_form_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
</section>
