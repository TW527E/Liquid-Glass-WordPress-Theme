<?php
/**
 * Post stream shared by the home page, archives and search.
 *
 * $args['lead'] (bool): on the first home page, the first three posts form a magazine front
 * (one cover story with the title over the photo, two smaller stories beside it). Everything
 * else goes into a balanced waterfall that src/masonry.ts lays out; without JavaScript the
 * waterfall stays a plain grid.
 */

if (!defined('ABSPATH')) {
	exit;
}

global $wp_query;
$posts    = is_array($wp_query->posts) ? $wp_query->posts : array();
$use_lead = !empty($args['lead']);
$lead_ids = array();

if ($use_lead) {
	foreach ($posts as $p) {
		if ($p->post_type === 'post' && !post_password_required($p)) {
			$lead_ids[] = (int) $p->ID;
		}
		if (count($lead_ids) === 3) {
			break;
		}
	}
}
$rest = array_values(array_filter($posts, static function ($p) use ($lead_ids) {
	return !in_array((int) $p->ID, $lead_ids, true);
}));

if ($lead_ids !== array()) : ?>
	<section class="lg-lead lg-lead--<?php echo count($lead_ids); ?>" aria-label="<?php esc_attr_e('Latest stories', 'liquid-glass'); ?>">
		<?php
		foreach ($lead_ids as $i => $id) {
			$GLOBALS['post'] = get_post($id); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			setup_postdata($GLOBALS['post']);
			get_template_part('template-parts/post-card', null, array('variant' => $i === 0 ? 'featured' : 'side'));
		}
		wp_reset_postdata();
		?>
	</section>
<?php endif; ?>

<?php if ($rest !== array()) : ?>
	<?php if ($lead_ids !== array()) : ?>
		<h2 class="lg-section-label lg-stream__label"><?php esc_html_e('More stories', 'liquid-glass'); ?></h2>
	<?php endif; ?>
	<div class="lg-stream lg-masonry" data-lg-masonry>
		<?php
		foreach ($rest as $p) {
			$GLOBALS['post'] = $p; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			setup_postdata($p);
			if ($p->post_type === 'shuoshuo') {
				get_template_part('template-parts/shuoshuo-card');
			} else {
				get_template_part('template-parts/post-card');
			}
		}
		wp_reset_postdata();
		?>
	</div>
<?php endif; ?>

<?php
if ($posts !== array()) {
	liquid_glass_pagination();
}
