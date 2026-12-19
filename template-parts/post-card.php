<?php
/**
 * Post card used in home, archive, and search loops.
 *
 * Variants ($args['variant']):
 *  - 'featured': the home page cover story; title over the photo.
 *  - 'side':     the two smaller stories beside the cover story.
 *  - default:    a waterfall card; the photo keeps its own (clamped) shape.
 *
 * The title link stretches over the whole card, so the card is one click target; category and
 * tag links sit above that layer and stay clickable on their own.
 */

if (!defined('ABSPATH')) {
	exit;
}

$post_id   = get_the_ID();
$variant   = (string) ($args['variant'] ?? '');
$is_lead   = $variant === 'featured';
$is_side   = $variant === 'side';
$cover     = liquid_glass_post_cover($post_id, $is_lead ? 'full' : 'large');
$cover_url = $cover['url'];
$ratio     = liquid_glass_cover_ratio($cover);
$tags      = get_the_tags($post_id);
$read_mins = liquid_glass_reading_time($post_id);
$show_rt   = lg_opt('show_readingtime', 'true') === 'true'
	&& get_post_meta($post_id, 'argon_hide_readingtime', true) !== 'true'
	&& !has_shortcode((string) get_post_field('post_content', $post_id), 'hide_reading_time');
// The default category ("Uncategorized") adds no navigation value; don't repeat it as chrome.
$default_cat = (int) get_option('default_category');
$categories  = array_values(array_filter((array) get_the_category($post_id), static function ($c) use ($default_cat) {
	return (int) $c->term_id !== $default_cat;
}));
$card_class = 'lg-card lg-glass lg-post-card'
	. ($is_lead ? ' lg-post-card--featured' : '')
	. ($is_side ? ' lg-post-card--side' : '')
	. ($cover_url !== '' ? ' has-cover' : ' no-cover');
$card_style = $ratio > 0 ? '--lg-cover-r: ' . $ratio . ';' : '';
$hue        = ($post_id * 47) % 360;
?>
<article id="post-<?php the_ID(); ?>" <?php post_class($card_class); ?> data-lg-refract data-lg-cursor="lift"<?php if ($card_style !== '') : ?> style="<?php echo esc_attr($card_style); ?>"<?php endif; ?>>
	<?php if ($cover_url !== '') : ?>
		<div class="lg-post-card__cover-link" aria-hidden="true">
			<img class="lg-post-card__cover" src="<?php echo esc_url($cover_url); ?>"<?php if ($cover['srcset'] !== '') : ?> srcset="<?php echo esc_attr($cover['srcset']); ?>" sizes="<?php echo esc_attr($is_lead ? '(min-width: 900px) 760px, 100vw' : '(min-width: 900px) 420px, 100vw'); ?>"<?php endif; ?><?php if ($cover['width'] > 0) : ?> width="<?php echo (int) $cover['width']; ?>" height="<?php echo (int) $cover['height']; ?>"<?php endif; ?> alt="" <?php echo $is_lead ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'; ?> />
		</div>
	<?php else :
		$title_text = trim(wp_strip_all_tags(get_the_title()));
		$initial    = $title_text !== '' ? mb_substr($title_text, 0, 1) : '·';
		?>
		<div class="lg-post-card__cover-link lg-post-card__art" aria-hidden="true" style="--art-hue: <?php echo (int) $hue; ?>;">
			<span class="lg-post-card__art-glyph"><?php echo esc_html($initial); ?></span>
		</div>
	<?php endif; ?>

	<div class="lg-post-card__body">
		<header class="lg-post-card__header">
			<?php if (!empty($categories) || is_sticky()) : ?>
				<p class="lg-post-card__kicker">
					<?php if (is_sticky()) : ?>
						<span class="lg-badge lg-badge--accent"><?php esc_html_e('Pinned', 'liquid-glass'); ?></span>
					<?php endif; ?>
					<?php if (!empty($categories)) : ?>
						<a class="lg-post-card__cat" href="<?php echo esc_url(get_category_link($categories[0]->term_id)); ?>" data-lg-cursor="highlight" data-lg-cursor-magnet="0"><?php echo esc_html($categories[0]->name); ?></a>
					<?php endif; ?>
				</p>
			<?php endif; ?>

			<h2 class="lg-post-card__title">
				<a class="lg-post-card__link" href="<?php the_permalink(); ?>"><?php the_title(); ?></a>
			</h2>

			<div class="lg-meta">
				<span class="lg-meta__item">
					<?php echo liquid_glass_icon('calendar'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					<time datetime="<?php echo esc_attr(get_the_date(DATE_W3C)); ?>"><?php echo esc_html(get_the_date()); ?></time>
				</span>
				<?php if ($show_rt) : ?>
					<span class="lg-meta__item">
						<?php echo liquid_glass_icon('clock'); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						<span><?php echo esc_html(sprintf(_n('%d min read', '%d min read', $read_mins, 'liquid-glass'), $read_mins)); ?></span>
					</span>
				<?php endif; ?>
			</div>
		</header>

		<?php if (!$is_side) : ?>
			<div class="lg-post-card__excerpt">
				<?php the_excerpt(); ?>
			</div>
		<?php endif; ?>

		<?php if (!$is_side && is_array($tags) && count($tags) > 0) : ?>
			<div class="lg-tags lg-post-card__tags">
				<?php foreach (array_slice($tags, 0, 3) as $tag) : ?>
					<a class="lg-tag" href="<?php echo esc_url(get_tag_link($tag->term_id)); ?>" data-lg-cursor="highlight" data-lg-cursor-magnet="0">#<?php echo esc_html($tag->name); ?></a>
				<?php endforeach; ?>
			</div>
		<?php endif; ?>
	</div>
</article>
