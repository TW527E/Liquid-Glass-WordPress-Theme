<?php
/**
 * Main index template: renders posts (and optionally shuoshuo) as Liquid Glass cards.
 */

if (!defined('ABSPATH')) {
	exit;
}

get_header();
?>

<?php if (have_posts()) : ?>
	<?php get_template_part('template-parts/post-stream', null, array('lead' => is_home() && !is_paged())); ?>
<?php else : ?>
	<section class="lg-card lg-glass lg-empty" data-lg-refract>
		<h2><?php esc_html_e('Nothing here yet', 'liquid-glass'); ?></h2>
		<p><?php esc_html_e('Check back later for new posts.', 'liquid-glass'); ?></p>
		<?php liquid_glass_empty_create_link(); ?>
	</section>
<?php endif; ?>

<?php
get_footer();
